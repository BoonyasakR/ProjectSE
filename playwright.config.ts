import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:3000', actionTimeout: 10_000, ...devices['Pixel 7'] },
  webServer: {
    command: 'npm run build && npm run start',
    url: 'http://localhost:3000/login',
    // QR ต้องชี้มาที่เซิร์ฟเวอร์ของเทสต์ แม้ .env.local ตั้งชื่อเครื่องไว้ให้มือถือสแกน
    env: { SITE_URL: 'http://localhost:3000' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
