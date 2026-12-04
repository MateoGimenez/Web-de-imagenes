import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de punta a punta. Por defecto contra el entorno de desarrollo (`pnpm dev`):
 * si ya está levantado lo reutiliza, si no lo levanta solo.
 *
 * Variables:
 *   E2E_BASE_URL   web a probar (por defecto http://localhost:5173)
 *   MAILPIT_URL    bandeja de Mailpit para leer los emails (por defecto http://localhost:8025)
 *   E2E_PAYMENTS   "mock" (por defecto) prueba la compra con la pasarela de prueba;
 *                  "off" la saltea (por ejemplo, contra un stack con Stripe en modo test)
 *   E2E_HOST_RULES  reglas de DNS para Chromium, p. ej. "MAP minio 127.0.0.1" para ver las fotos
 *                   del bucket de docker compose desde el navegador de la máquina
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const useDevServer = !process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './tests',
  // Cada prueba crea sus propias cuentas: pueden correr en paralelo sin pisarse.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  use: {
    baseURL,
    locale: 'es-AR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...(process.env.E2E_HOST_RULES && {
      launchOptions: { args: [`--host-resolver-rules=${process.env.E2E_HOST_RULES}`] },
    }),
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  ...(useDevServer && {
    webServer: {
      command: 'pnpm --dir .. dev',
      // Las pruebas crean varios fotógrafos (en el sitio real solo el admin puede serlo) y
      // compran con la pasarela de prueba (en el sitio real se paga por transferencia).
      env: { CREATOR_SIGNUP: 'open', PAYMENT_PROVIDER: 'mock' },
      url: `${baseURL}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  }),
});
