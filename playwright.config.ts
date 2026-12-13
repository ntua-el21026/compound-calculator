import { defineConfig } from '@playwright/test'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL,
    colorScheme: 'light',
    viewport: { width: 1440, height: 960 },
    trace: 'off',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    ...(process.env.WEBKIT === '1'
      ? [
          {
            name: 'webkit',
            use: {
              browserName: 'webkit' as const,
              launchOptions: { executablePath: process.env.WEBKIT_BIN },
            },
          },
        ]
      : []),
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
      },
})
