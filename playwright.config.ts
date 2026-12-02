
import { defineConfig } from '@playwright/test'

const fromDist = process.env.DBMODELER_E2E_DIST === '1'

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL: 'http://127.0.0.1:4173/dbmodeler/',
    launchOptions: { executablePath: process.env.DBMODELER_CHROMIUM || undefined },
  },
  webServer: fromDist ? undefined : {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/dbmodeler/',
    reuseExistingServer: !process.env.CI,
  },
})
