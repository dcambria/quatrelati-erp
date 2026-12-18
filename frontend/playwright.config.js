// @ts-check
// =====================================================
// Playwright Test Configuration
// v1.2.0 - Execução serial para máxima estabilidade
// =====================================================
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 2,
  workers: 1, // Executar serialmente para não sobrecarregar o servidor
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: process.env.PLAYWRIGHT_CHANNEL ? 'off' : 'retain-on-failure', // o vídeo exige o ffmpeg do Playwright, que o Chrome instalado dispensa
    actionTimeout: 15000,
    navigationTimeout: 30000,
  },
  projects: [
    {
      name: 'chromium',
      // PLAYWRIGHT_CHANNEL=chrome usa o Google Chrome instalado (o preflight.sh faz isso quando ele existe)
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
    },
  ],
  timeout: 90000,
  expect: {
    timeout: 15000,
  },
});
