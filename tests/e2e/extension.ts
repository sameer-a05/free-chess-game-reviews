import { chromium, test as base, expect } from '@playwright/test'
import { resolve } from 'node:path'

export const test = base.extend<{ root: string }>({
  context: async ({}, use) => {
    // EXTENSION_DIR runs the suite on an extracted release ZIP instead of the build.
    const dir = resolve(process.env.EXTENSION_DIR ?? '.output/chrome-mv3')
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      executablePath: process.env.CHROMIUM_PATH,
      headless: true,
      viewport: { width: 1280, height: 800 },
      // Block external traffic from the test profile. Extension tabs can issue
      // requests before Playwright attaches its route handlers.
      proxy: { server: 'http://127.0.0.1:1' },
      args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
    })
    await use(context)
    await context.close()
  },
  root: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
    await use('chrome-extension://' + new URL(worker.url()).host)
  },
})
export { expect }
