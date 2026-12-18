import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
if (existsSync('.env')) process.loadEnvFile()
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 45000,
  use: { viewport: { width: 1440, height: 900 }, screenshot: 'only-on-failure' },
})
