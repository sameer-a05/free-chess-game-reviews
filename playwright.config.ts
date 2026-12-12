import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180000,
  expect: { timeout: 10000 },
  workers: 2,
  reporter: 'list',
  fullyParallel: true,
})
