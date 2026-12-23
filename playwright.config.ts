import { defineConfig, devices } from '@playwright/test'

const viteUrl = 'http://127.0.0.1:5173'
const fastifyUrl = 'http://127.0.0.1:3000'

export default defineConfig({
  testDir: './frontend/e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: '.cache/playwright',
  projects: [
    { name: 'vite', testIgnore: '**/booking.e2e.ts', use: { ...devices['Desktop Chrome'], baseURL: viteUrl } },
    { name: 'fastify', use: { ...devices['Pixel 7'], baseURL: fastifyUrl } },
  ],
  webServer: [
    { command: 'vite frontend', url: viteUrl },
    {
      command: 'node frontend/e2e/serve-e2e.mjs',
      url: fastifyUrl,
      timeout: 60_000,
    },
  ],
})
