import { test, expect } from './extension'
test('button follows SPA navigation and opens a review tab', async ({ page, context }) => {
  await context.route('https://www.chess.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><body>Game</body>' }),
  )
  await page.goto('https://www.chess.com/game/live/123456789')
  const button = page.getByRole('button', { name: 'Free Review' })
  await expect(button).toBeVisible()
  await page.evaluate(() => history.pushState({}, '', '/play/online'))
  await expect(button).toHaveCount(0)
  await page.evaluate(() => history.pushState({}, '', '/game/daily/4567?foo=bar'))
  const opened = context.waitForEvent('page')
  await button.click()
  const tab = await opened
  await expect(tab).toHaveURL(/review.html\?gameId=4567&type=daily/)
  await expect(tab.locator('body')).toContainText('4567')
})
