import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
import { DEPTH_STANDARD } from '../../src/lib/config'
const positions = JSON.parse(readFileSync('tests/fixtures/engine-positions.json', 'utf8'))
test('real Stockfish WASM signs and mates including Black to move', async ({ page, root }) => {
  for (const { fen, move, result, kind } of positions) {
    await page.goto(root + '/review.html')
    await page
      .locator('#pgn')
      .fill(`[SetUp "1"]\n[FEN "${fen}"]\n[Result "${result}"]\n\n1. ${move} ${result}`)
    await page.locator('#paste button').click()
    const start = page.locator('#evaluation')
    await expect(start).toHaveAttribute('data-depth', String(DEPTH_STANDARD), { timeout: 60000 })
    const evaluation = await start.innerText()
    if (kind === 'positive') expect(parseFloat(evaluation)).toBeGreaterThan(5)
    else if (kind === 'negative') expect(parseFloat(evaluation)).toBeLessThan(-5)
    else if (kind === 'even') expect(Math.abs(parseFloat(evaluation))).toBeLessThan(1)
    else expect(evaluation).toBe(kind)
  }
})
