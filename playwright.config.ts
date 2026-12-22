import { defineConfig, devices } from '@playwright/test'

// Teste le site généré : lancer `npm run generate` avant.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:4180' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npx serve .output/public -l 4180', port: 4180, reuseExistingServer: true },
})
