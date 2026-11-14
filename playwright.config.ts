import { defineConfig, devices } from '@playwright/test'

// Parcours testés sur l'appli en mode démo (données fictives, sans Supabase).
const chrome = process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {}

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:4174', trace: 'retain-on-failure' },
  webServer: {
    command: 'VITE_DEMO=1 npx vite build --outDir dist-demo && npx vite preview --outDir dist-demo --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], ...chrome } },
    ...(process.env.CHROME_PATH ? [] : [{ name: 'iphone', use: { ...devices['iPhone 13'] } }]),
  ],
})
