// Run the extension's own TypeScript (src/lib) in Node: jiti loads the sources,
// `browser.runtime.getURL` maps to the Stockfish builds in node_modules, and a
// small Worker stand-in runs each engine as a Node child process speaking UCI.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, basename } from 'node:path'
// jiti comes with vitest and wxt (devDependencies), so `npm ci` installs it.
import { createJiti } from 'jiti'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const counters = { engines: 0, searches: 0, comparisons: 0 }

class NodeWorker {
  constructor(url) {
    const file = resolve(ROOT, 'node_modules/stockfish/bin', basename(url))
    counters.engines++
    this.child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.child.stdout.setEncoding('utf8')
    let buffer = ''
    this.child.stdout.on('data', (chunk) => {
      buffer += chunk
      let at
      while ((at = buffer.indexOf('\n')) >= 0) {
        const data = buffer.slice(0, at).trim()
        buffer = buffer.slice(at + 1)
        if (data) this.onmessage?.({ data })
      }
    })
    this.child.on('error', (e) => this.onerror?.(e))
  }
  postMessage(message) {
    if (/MultiPV value 2/.test(message)) this.pair = true
    if (/^go /.test(message)) {
      counters.searches++
      if (this.pair) counters.comparisons++
    }
    this.child.stdin.write(message + '\n')
  }
  terminate() {
    this.child.kill()
  }
}

globalThis.Worker = NodeWorker
globalThis.browser = { runtime: { getURL: (path) => path } }
console.debug = () => {}

const jiti = createJiti(import.meta.url)
export const load = (path) => jiti.import(resolve(ROOT, path))
