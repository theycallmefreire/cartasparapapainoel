import { defineConfig } from '@playwright/test';

// Testes de ponta a ponta: abrem o site montado num navegador de verdade e
// clicam como uma pessoa faria, contra uma API de mentira (e2e/mock-api.mjs).
// Rodar: npm run test:e2e   (a primeira vez: npx playwright install chromium)
const PORT = 4317;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1, // a API de teste guarda estado: um teste por vez
  reporter: [['list']],
  timeout: 20_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 900 },
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: 'node e2e/mock-api.mjs',
    port: PORT,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
  },
});
