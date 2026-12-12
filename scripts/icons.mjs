import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chromium' })
const page = await browser.newPage()
await page.setContent(
  '<style>body{margin:0}svg{display:block;width:100%;height:100%}</style>' +
    readFileSync('scripts/icon.svg', 'utf8'),
)
for (const s of [16, 32, 48, 128]) {
  await page.setViewportSize({ width: s, height: s })
  await page.screenshot({ omitBackground: true, path: 'public/icons/' + s + '.png' })
}
await browser.close()
