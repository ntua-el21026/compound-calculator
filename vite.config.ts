import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import vercel from './vercel.json' with { type: 'json' }

export default defineConfig({
  plugins: [react()],
  test: { include: ['tests/**/*.test.ts'] },
  // Production allows self-hosted fonts and images, including small subsets, only by URL.
  build: { target: ['es2022', 'safari16.4'], assetsInlineLimit: 0 },
  preview: {
    headers: Object.fromEntries(
      vercel.headers
        .filter((rule) => rule.source === '/(.*)')
        .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
    ),
  },
})
