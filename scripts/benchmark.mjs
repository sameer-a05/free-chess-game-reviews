// Run after npm run build. Use a fresh temporary Chromium profile for each review.
// node scripts/benchmark.mjs [built-extension-directory] [repetitions] [40,80,110]
import { chromium } from '@playwright/test'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const dir = resolve(process.argv[2] || '.output/chrome-mv3')
const runs = Number(process.argv[3] || 3)
const games = (process.argv[4] || '40,80,110').split(',').map(Number)
for (let run = 1; run <= runs; run++)
  for (const plies of games) {
    const pgn = readFileSync('tests/fixtures/benchmark/' + plies + '.pgn', 'utf8')
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      executablePath: process.env.CHROMIUM_PATH,
      viewport: { width: 1280, height: 800 },
      args: ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    })
    try {
      const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
      const page = await context.newPage()
      const version = await worker.evaluate(() => chrome.runtime.getManifest().version)
      await page.goto(new URL('review.html', worker.url()).href)
      await page.locator('#pgn').fill(pgn)
      const environment = {
        version,
        run,
        plies,
        cpu: cpus()[0].model,
        cores: await page.evaluate(() => navigator.hardwareConcurrency),
      }
      console.error('Starting cold run', JSON.stringify(environment))
      await page.evaluate(() => {
        const start = performance.now()
        const time = () => Math.round(performance.now() - start)
        const metrics = (window.benchmark = {
          workers: 0,
          searches: 0,
          comparisons: 0,
          comparisonMs: 0,
          depths: [],
        })
        window.Worker = class extends Worker {
          constructor(...args) {
            super(...args)
            metrics.workers++
            this.addEventListener('message', ({ data }) => {
              if (data === 'readyok') metrics.readyMs ??= time()
              if (this.pair && /^bestmove /.test(data))
                metrics.comparisonMs += time() - this.started
            })
          }
          postMessage(message, ...args) {
            if (/MultiPV value 2/.test(message)) this.pair = true
            if (/^go depth/.test(message)) {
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
      page.on('console', (m) => {
        if (m.text().startsWith('benchmark progress')) console.error(m.text())
      })
      await page.waitForFunction(
        () => window.benchmark.finalMs || document.querySelector('.recovery [role=alert]'),
        null,
        { timeout: 1200000 },
      )
      const stats = await page.evaluate(() => window.benchmark)
      assert(stats.finalMs, await page.locator('body').innerText())
      assert.equal(stats.depths.length, plies + 1)
      assert(stats.depths.every((d) => d === 18 || d === 0))
      console.log(JSON.stringify({ ...environment, ...stats }))
    } finally {
      await context.close()
    }
  }
