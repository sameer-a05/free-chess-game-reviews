import { chromium, test as base, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:https'
import { connect, createServer as createProxy, type AddressInfo, type Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

type Network = { proxy: string; args: string[] }

export const test = base.extend<{ root: string; network: Network }>({
  // Block external traffic from the test profile. Extension tabs can issue
  // requests that never reach Playwright's route handlers.
  network: async ({}, use) => use({ proxy: 'http://127.0.0.1:1', args: [] }),
  context: async ({ network }, use) => {
    // EXTENSION_DIR runs the suite on an extracted release ZIP instead of the build.
    const dir = resolve(process.env.EXTENSION_DIR ?? '.output/chrome-mv3')
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      executablePath: process.env.CHROMIUM_PATH,
      headless: true,
      viewport: { width: 1280, height: 800 },
      proxy: { server: network.proxy },
      args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`, ...network.args],
    })
    await use(context)
    await context.close()
  },
  root: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
    await use('chrome-extension://' + new URL(worker.url()).host)
  },
})

const listen = async (server: Server) => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  return (server.address() as AddressInfo).port
}

type Api = { requests: string[]; reply: (path: string) => unknown }

/**
 * api.chess.com as a local HTTPS server, reached through the browser's proxy.
 * Playwright sometimes never intercepts a tab opened by the extension, so
 * context.route cannot be trusted there. This needs no interception, and the tab
 * keeps its own fetch and host permission. Everything else stays blocked.
 */
export const servedTest = test.extend<{ api: Api; apiProxy: string }>({
  api: async ({}, use) => use({ requests: [], reply: () => undefined }),
  apiProxy: async ({ api }, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'fcr-api-'))
    const [key, cert] = [join(dir, 'key.pem'), join(dir, 'cert.pem')]
    execFileSync(
      'openssl',
      ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=api.chess.com', '-keyout', key, '-out', cert],
      { stdio: 'pipe' },
    )
    const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
      api.requests.push(`${req.method} ${req.url}`)
      const body = api.reply(req.url!)
      res.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body ?? {}))
    })
    rmSync(dir, { recursive: true })
    const port = await listen(server)
    const proxy = createProxy((client) => {
      client.on('error', () => {})
      client.once('data', (head) => {
        if (!head.toString().startsWith('CONNECT api.chess.com:443 ')) return client.destroy()
        const upstream = connect(port, '127.0.0.1', () => {
          client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
          client.pipe(upstream).pipe(client)
        })
        upstream.on('error', () => client.destroy())
        client.on('close', () => upstream.destroy())
      })
    })
    await use('http://127.0.0.1:' + (await listen(proxy)))
    proxy.close()
    server.close()
  },
  network: async ({ apiProxy }, use) =>
    use({ proxy: apiProxy, args: ['--ignore-certificate-errors'] }),
})
export { expect }
