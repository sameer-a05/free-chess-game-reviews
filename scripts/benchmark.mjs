// Run after npm run build. Use a fresh temporary Chromium profile for each review.
// node scripts/benchmark.mjs [built-extension-directory] [repetitions] [40,80,110] [--flags]
//
// Flags (all optional; each becomes a query parameter read only by the review page):
//   --lanes=3        fix the lane count. 3 is the "4-core laptop profile" (plan 4.2).
//   --label=text     free-form tag copied into every output line.
// Extra --key=value flags are passed through as query parameters as well, so a
// debug option added to the review page can be benchmarked without editing this file.
//
// One JSON line per review on stdout. Times are milliseconds from PGN submission.
// The timing breakdown comes from the page's own performance.measure entries:
// stockfish-ready (worker startup), stockfish-primary and stockfish-comparison
// (one per search, with the position index), review:first-ten and review:final.
// Pasted PGNs only. The only network use is the Lichess cloud (C1) when the build
// has it on; pass --cloud=off to keep a run fully local. Archive wait and fetch are
// measured separately by scripts/archive-delay.mjs.
//
// On a shared machine, run one game and one profile at a time through the CPU lock
// (scripts/heavy.mjs). BENCH_RUN=n numbers the output lines from n.
import { chromium } from '@playwright/test'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const flags = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [key, ...value] = a.slice(2).split('=')
      return [key, value.join('=') || 'true']
    }),
)
const label = flags.label
delete flags.label
const dir = resolve(positional[0] || '.output/chrome-mv3')
const runs = Number(positional[1] || 3)
const firstRun = Number(process.env.BENCH_RUN || 1)
const games = (positional[2] || '40,80,110').split(',').map(Number)
const query = new URLSearchParams(flags).toString()

/** Private memory (MB) of this Chromium instance: the browser process whose
 * command line names our profile directory, plus all of its child processes.
 * Windows (private bytes, one CIM query) and macOS (RSS, one ps call); elsewhere undefined. */
function memoryMb(profile) {
  if (process.platform === 'darwin') return residentMb(profile)
  if (process.platform !== 'win32') return
  try {
    const out = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,PrivatePageCount,CommandLine | ConvertTo-Json -Compress",
      ],
      { encoding: 'utf8', maxBuffer: 64 << 20 },
    )
    const all = [].concat(JSON.parse(out))
    const root = all.find((p) => p.CommandLine?.includes(profile) && !p.CommandLine.includes('--type='))
    if (!root) return
    const tree = new Set([root.ProcessId])
    for (let grew = true; grew; ) {
      grew = false
      for (const p of all)
        if (!tree.has(p.ProcessId) && tree.has(p.ParentProcessId)) grew = tree.add(p.ProcessId)
    }
    const bytes = all.filter((p) => tree.has(p.ProcessId)).reduce((a, p) => a + Number(p.PrivatePageCount), 0)
    return Math.round(bytes / 1048576)
  } catch {}
}

/** macOS: resident memory (RSS, MB) of the same process tree, from one `ps` call.
 * RSS counts shared pages in every process, so it reads higher than Windows'
 * private bytes. Compare it only with other macOS runs. */
function residentMb(profile) {
  try {
    const all = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,rss=,command='], {
      encoding: 'utf8',
      maxBuffer: 64 << 20,
    })
      .split('\n')
      .map((line) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line))
      .filter(Boolean)
      .map(([, pid, ppid, rss, command]) => ({ pid: +pid, ppid: +ppid, kb: +rss, command }))
    const root = all.find((p) => p.command.includes(profile) && !p.command.includes('--type='))
    if (!root) return
    const tree = new Set([root.pid])
    for (let grew = true; grew; ) {
      grew = false
      for (const p of all) if (!tree.has(p.pid) && tree.has(p.ppid)) grew = tree.add(p.pid)
    }
    return Math.round(all.filter((p) => tree.has(p.pid)).reduce((a, p) => a + p.kb, 0) / 1024)
  } catch {}
}

for (let run = firstRun; run < firstRun + runs; run++)
  for (const plies of games) {
    const pgn = readFileSync('tests/fixtures/benchmark/' + plies + '.pgn', 'utf8')
    const profile = mkdtempSync(join(tmpdir(), 'fcr-bench-'))
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium',
      headless: true,
      executablePath: process.env.CHROMIUM_PATH,
      viewport: { width: 1280, height: 800 },
      args: [
        '--disable-extensions-except=' + dir,
        '--load-extension=' + dir,
      ],
    })
    try {
      const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
      const page = await context.newPage()
      const version = await worker.evaluate(() => chrome.runtime.getManifest().version)
      await page.goto(new URL('review.html' + (query ? '?' + query : ''), worker.url()).href)
      await page.locator('#pgn').fill(pgn)
      const idleMb = memoryMb(profile)
      const environment = {
        version,
        ...(label && { label }),
        ...(query && { options: flags }),
        run,
        plies,
        cpu: cpus()[0].model.trim(),
        cores: await page.evaluate(() => navigator.hardwareConcurrency),
      }
      console.error('Starting cold run', JSON.stringify(environment))
      await page.evaluate(() => {
        const start = performance.now()
        const time = () => Math.round(performance.now() - start)
        const metrics = (window.benchmark = {
          start,
          workers: 0,
          searches: 0,
          comparisons: 0,
          comparisonMs: 0,
          depths: [],
          peakWorkers: 0,
        })
        let live = 0
        window.Worker = class extends Worker {
          constructor(...args) {
            super(...args)
            metrics.workers++
            metrics.peakWorkers = Math.max(metrics.peakWorkers, ++live)
            this.addEventListener('message', ({ data }) => {
              if (data === 'readyok') metrics.readyMs ??= time()
              if (this.pair && /^bestmove /.test(data))
                metrics.comparisonMs += time() - this.started
            })
          }
          terminate() {
            live--
            return super.terminate()
          }
          postMessage(message, ...args) {
            // The comparison can run on its own worker or switch the lane's worker.
            const lines = /MultiPV value (\d+)/.exec(message)
            if (lines) this.pair = lines[1] !== '1'
            if (/^go /.test(message)) {
              metrics.searches++
              if (this.pair) metrics.comparisons++
              this.started = time()
            }
            return super.postMessage(message, ...args)
          }
        }
        const debug = console.debug
        console.debug = (...args) => {
          if (args[0] === 'Stockfish position') {
            metrics.depths[args[1]] = args[3]
            if (args[1] === 1) metrics.firstMs = time()
            if (args[1] === 10) metrics.firstTenMs = time()
            if (args[1] % 10 === 0) debug('benchmark progress', args[1], time())
            metrics.lastPositionMs = time()
          }
          debug(...args)
        }
        const observer = new MutationObserver(() => {
          if (document.querySelector('.insights')) metrics.layoutMs ??= time()
          if (document.querySelector('.insights.overview')) metrics.summaryMs ??= time()
          if (document.querySelector('#start-review:enabled')) metrics.startMs ??= time()
          if (document.querySelector('#status')?.textContent?.includes('Analysis complete')) {
            metrics.finalMs = time()
            observer.disconnect()
          }
        })
        observer.observe(document.querySelector('#app'), {
          childList: true,
          subtree: true,
          attributes: true,
        })
        document.querySelector('#paste').requestSubmit()
      })
      // Memory: once before submission (idle) and once at about a third and two
      // thirds of the game, while every lane is busy. The peak is the larger.
      const memory = { idleMb: idleMb, samplesMb: [] }
      page.on('console', (m) => {
        if (!m.text().startsWith('benchmark progress')) return
        console.error(m.text())
        const i = Number(m.text().split(' ')[2])
        if (Math.abs(i - plies / 3) < 5 || Math.abs(i - (2 * plies) / 3) < 5) {
          const mb = memoryMb(profile)
          if (mb) memory.samplesMb.push(mb)
        }
      })
      await page.waitForFunction(
        () => window.benchmark.finalMs || document.querySelector('.recovery [role=alert]'),
        null,
        { timeout: 1200000 },
      )
      const stats = await page.evaluate(() => {
        const metrics = window.benchmark
        const at = (entry) => Math.round(entry.startTime + entry.duration - metrics.start)
        const measures = performance.getEntriesByType('measure')
        const named = (name) => measures.filter((m) => m.name === name)
        const sum = (list) => Math.round(list.reduce((a, m) => a + m.duration, 0))
        const max = (list) => Math.round(Math.max(0, ...list.map((m) => m.duration)))
        const ready = named('stockfish-ready')
        const primary = named('stockfish-primary')
        const comparison = named('stockfish-comparison')
        // A position's latency inside its lane: its primary search plus any
        // comparison searches for the same index (the lane waits for both).
        const perPosition = new Map()
        for (const m of [...primary, ...comparison]) {
          const i = m.detail?.index
          perPosition.set(i, (perPosition.get(i) ?? 0) + m.duration)
        }
        let slowest = { index: -1, ms: 0 }
        for (const [index, ms] of perPosition)
          if (ms > slowest.ms) slowest = { index, ms: Math.round(ms) }
        const slowestPrimary = primary.reduce((a, m) => (m.duration > (a?.duration ?? 0) ? m : a), undefined)
        const cloud = named('cloud-eval')
        const final = named('review:final')[0]
        const firstTen = named('review:first-ten')[0]
        const { start, ...rest } = metrics
        return {
          ...rest,
          workerStartMs: { count: ready.length, max: max(ready), sum: sum(ready) },
          primarySearches: primary.length,
          primaryMs: sum(primary),
          comparisonSearches: comparison.length,
          comparisonSearchMs: sum(comparison),
          slowestPrimaryMs: slowestPrimary ? Math.round(slowestPrimary.duration) : 0,
          slowestPrimaryIndex: slowestPrimary?.detail?.index,
          slowestPosition: slowest,
          cappedSearches: [...primary, ...comparison].filter((m) => m.detail?.capped).length,
          cloud: {
            requests: cloud.length,
            hits: cloud.filter((m) => m.detail?.result === 'hit').length,
            stop: cloud.at(-1)?.detail?.result,
            ms: sum(cloud),
          },
          firstTenMeasureMs: firstTen ? at(firstTen) : undefined,
          reviewFinalMs: final ? at(final) : undefined,
          // Time between the last engine result and the "Analysis complete" status
          // (grading, saving the cache, rendering).
          finishUiMs: metrics.finalMs - (final ? at(final) : metrics.lastPositionMs),
        }
      })
      assert(stats.finalMs, await page.locator('body').innerText())
      assert.equal(stats.depths.length, plies + 1)
      // Positions published below the preset depth (capped by the budget).
      const cappedCount = stats.depths.filter((d) => d > 0 && d < 18).length
      const depthCounts = {}
      for (const d of stats.depths) depthCounts[d] = (depthCounts[d] ?? 0) + 1
      const peak = Math.max(0, ...memory.samplesMb)
      console.log(
        JSON.stringify({
          ...environment,
          ...stats,
          depthCounts,
          cappedCount,
          memory: { ...memory, peakAboveIdleMb: memory.idleMb && peak ? peak - memory.idleMb : undefined },
        }),
      )
    } finally {
      await context.close()
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    }
  }
