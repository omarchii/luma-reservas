import { defineConfig, devices } from '@playwright/test';

// Límite de Better Auth: 5 inicios de sesión por minuto. Por eso la sesión de cada persona se guarda
// una sola vez (proyecto "preparar": dueña, coach y la cuenta de cuenta.spec.ts, 3 de los 5) y las pruebas
// la reutilizan; solo una prueba más entra por la pantalla.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // La máquina de la CI es más lenta que una computadora.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: { baseURL: 'http://localhost:3100', locale: 'es-MX' },
  projects: [
    { name: 'preparar', testMatch: /preparar\.setup\.ts/ },
    // Entre 768 y 1023 px: armazón del celular con pantalla de tableta (iPad Mini vertical, 768×1024, en Chromium: es el único navegador instalado).
    // Va antes de computadora: ahí se gastan los avisos de la coach, y "Sin leer" necesita verlos sin leer.
    { name: 'tableta', use: { ...devices['iPad Mini'], defaultBrowserType: 'chromium' }, testMatch: /.*\.tableta\.ts/, dependencies: ['preparar'] },
    { name: 'computadora', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.spec\.ts/, dependencies: ['preparar'] },
    { name: 'telefono', use: { ...devices['Pixel 7'] }, testMatch: /.*\.spec\.ts/, dependencies: ['preparar'] },
    // Al final: la historia de las solicitudes deja avisos a la dueña y a la coach que las otras pruebas no esperan.
    { name: 'solicitudes', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.flujo\.ts/, dependencies: ['computadora', 'telefono', 'tableta'] },
  ],
  workers: 1,
  // En la CI se intenta una vez más: una carga lenta no frena una publicación, pero queda marcada como "flaky".
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  webServer: {
    // Si Playwright se lanzó con `npx -p pnpm …`, pnpm ya está en el PATH.
    command: 'pnpm e2e:server',
    url: 'http://localhost:3100/entrar',
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: 'pglite:./.pglite-e2e',
      BETTER_AUTH_URL: 'http://localhost:3100',
      EMAIL_PROVIDER: 'console',
      PHOTO_STORAGE: 'local',
      PHOTO_DIR: '.fotos-e2e',
      // Publicar con el simulador. Las pruebas escriben "falla" en este archivo para probar el error (publicar.spec.ts).
      PUBLISH_PROVIDER: 'simulado',
      PUBLISH_SIMULATED_SECONDS: '2',
      PUBLISH_SIMULATED_FILE: '.publicar-simulado-e2e',
    },
  },
});
