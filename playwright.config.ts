import { defineConfig, devices } from '@playwright/test'

const URL = 'http://localhost:4173'
// locally the installed Chrome is enough, CI downloads its own Chromium
const channel = process.env.CI ? undefined : 'chrome'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: URL, channel, trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } }
  ],
  webServer: {
    command: 'npm --prefix backend run start:e2e',
    url: `${URL}/api/health`,
    timeout: 120_000
  }
})
