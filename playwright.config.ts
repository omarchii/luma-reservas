import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/**
 * El puerto del servidor de pruebas: 3100, o el que dé E2E_PORT. Cada sesión con navegador usa el suyo
 * (E2E_PORT=3101 pnpm test:e2e); la base, las fotos y la sesión guardada viven en la carpeta de cada worktree.
 */
const PUERTO = process.env.E2E_PORT ?? '3100';
/** La app de las alumnas, por su dirección. Chromium resuelve solo cualquier *.localhost. */
const ALUMNA = `http://reservas.localhost:${PUERTO}`;

/**
 * La compra de la alumna (plan de las pantallas de la compra, T0): con E2E_ESCENA_COMPRA=1 la siembra arma la escena del
 * dibujo (scripts/e2e-datos-escena-compra.ts) y el servidor cobra con el simulado, con la pieza de prueba dentro de la app.
 * La llave del simulado se inventa en cada corrida (nunca va en el repo): se fija aquí una vez, en el proceso principal,
 * para que los procesos de las pruebas la hereden y la sepan si firman algo. Sin la bandera, todo arranca como siempre.
 */
const ESCENA_COMPRA = process.env.E2E_ESCENA_COMPRA === '1';
if (ESCENA_COMPRA) process.env.PAGOS_SIMULADO_LLAVE ??= randomBytes(24).toString('hex');

/** La prueba que abre toda una semana de Clases: corre sola, en su proyecto. */
const SEMANA_ABRIR = /clases-semana-abrir\.spec\.ts/;

// Límite de Better Auth: 5 inicios de sesión por minuto. Por eso la sesión de cada persona se guarda
// una sola vez y las pruebas la reutilizan. El proyecto "preparar" entra con cinco cuentas: la dueña, la coach y la de
// cuenta.spec.ts (3 de los 5 de esta máquina), y Recepción y la coach de Clases, cada una con su propia IP de mentira
// (preparar.setup.ts). Solo una prueba más entra por la pantalla.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // La máquina de la CI es más lenta que una computadora.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: 'es-MX',
    // Las capturas de la red (pnpm red) se comparan punto por punto: sin «partial raster», Chromium vuelve a pintar entero lo
    // que cambia y el suavizado de los bordes curvos sale igual en dos corridas (si no, a veces cambia ±1 en unas esquinas).
    ...(process.env.CAPTURAS ? { launchOptions: { args: ['--disable-partial-raster'] } } : {}),
    // Con E2E_TRAZAS=1 (hora.yml siempre; la CI si la variable del repo E2E_TRAZAS vale 1), la traza de cada intento que
    // falla y de cada reintento. 'on-first-retry' no basta: graba solo el reintento, que corre con la base ya cambiada por el
    // primer intento, y la falla de verdad es la del primero. No va siempre porque se graba en todas las pruebas, pasen o no
    // (medido el 2026-12-14 en la imagen de la CI: +0,3 s por prueba, un 25 a 40 % más; sin capturas ni instantáneas, igual).
    // Sin ella, la CI guarda los pasos de lo que falla (scripts/playwright-pasos.ts, sin costo) y el error-context.md.
    // Todo sube cifrado (scripts/trazas-empacar.sh) y se baja con pnpm trazas <id de corrida>.
    ...(process.env.E2E_TRAZAS === '1' ? { trace: 'retain-on-failure-and-retries' as const } : {}),
  },
  projects: [
    { name: 'preparar', testMatch: /preparar\.setup\.ts/ },
    // Entra una vez como alumna y guarda la sesión (tests/e2e/alumna.setup.ts).
    { name: 'alumna-preparar', testMatch: /alumna\.setup\.ts/, use: { baseURL: ALUMNA } },
    // Entre 768 y 1023 px: armazón del celular con pantalla de tableta (iPad Mini vertical, 768×1024, en Chromium: es el único navegador instalado).
    // Se listó antes de computadora por la prueba de «Sin leer», que ya no existe: hoy no hay razón para ese orden (se deja así).
    { name: 'tableta', use: { ...devices['iPad Mini'], defaultBrowserType: 'chromium' }, testMatch: /.*\.tableta\.ts/, dependencies: ['preparar'] },
    { name: 'computadora', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.spec\.ts/, testIgnore: SEMANA_ABRIR, dependencies: ['preparar'] },
    { name: 'telefono', use: { ...devices['Pixel 7'] }, testMatch: /.*\.spec\.ts/, testIgnore: SEMANA_ABRIR, dependencies: ['preparar'] },
    // Lo que solo falla en Safari (Mac), con WebKit (primera crítica del panel, 2026-12-15). Sus archivos son los *.safari.ts.
    { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } }, testMatch: /.*\.safari\.ts/, dependencies: ['preparar'] },
    // Aparte y al final: abre días que las otras pruebas de Clases esperan ver sin abrir.
    { name: 'semana-abrir', use: { ...devices['Desktop Chrome'] }, testMatch: SEMANA_ABRIR, dependencies: ['computadora', 'telefono'] },
    // Al final: la historia de las solicitudes deja avisos a la dueña y a la coach que las otras pruebas no esperan.
    { name: 'solicitudes', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.flujo\.ts/, dependencies: ['computadora', 'telefono', 'tableta'] },
    // Al final de todo (plan de Ajustes, C6): guarda cambios de fondo de verdad en los Términos, que les piden aceptarlos
    // a todas las alumnas. Entra solo (con su propia x-real-ip). Sola: --project=al-final --no-deps.
    { name: 'al-final', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.alfinal\.ts/, dependencies: ['solicitudes', 'alumna-telefono', 'alumna-computadora'] },
    // La app de las alumnas, a los dos anchos de la spec: 390 y 1440 px. Sus archivos son los *.alumna.ts.
    { name: 'alumna-telefono', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, baseURL: ALUMNA }, testMatch: /.*\.alumna\.ts/, dependencies: ['alumna-preparar'] },
    { name: 'alumna-computadora', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: ALUMNA }, testMatch: /.*\.alumna\.ts/, dependencies: ['alumna-preparar'] },
  ],
  workers: 1,
  // En la CI se intenta una vez más: una carga lenta no frena una publicación, pero queda marcada como "flaky".
  retries: process.env.CI ? 1 : 0,
  // En la CI, además, los pasos de cada intento que falla o se reintenta (scripts/playwright-pasos.ts).
  reporter: process.env.CI ? [['list'], ['github'], ['./scripts/playwright-pasos.ts']] : 'list',
  webServer: {
    // Si Playwright se lanzó con `npx -p pnpm …`, pnpm ya está en el PATH.
    command: 'pnpm e2e:server',
    url: `http://localhost:${PUERTO}/entrar`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: 'pglite:./.pglite-e2e',
      BETTER_AUTH_URL: `http://localhost:${PUERTO}`,
      E2E_PORT: PUERTO,
      // El muestrario de las piezas solo existe aquí (src/lib/panel/muestrario.ts).
      E2E: '1',
      // Lo mismo, para el navegador (Next lo escribe en el código del cliente): el interruptor de las cuentas de los avisos
      // de la alumna en las capturas (src/components/alumna/use-cuenta-pausable.ts).
      NEXT_PUBLIC_E2E: '1',
      ALUMNA_HOST: `reservas.localhost:${PUERTO}`,
      // El código para entrar es siempre este (solo fuera de producción; ver fixedCode en src/lib/alumna-auth.ts).
      ALUMNA_CODIGO_FIJO: '482917',
      // La lista corta de contraseñas conocidas: el navegador y la CI no salen a internet (contraseña de la alumna, §8).
      ALUMNA_FILTRADAS_LOCAL: '1',
      // Un Google de mentira para que salga su botón. Ninguna prueba lo toca.
      GOOGLE_CLIENT_ID: 'e2e',
      GOOGLE_CLIENT_SECRET: 'e2e',
      EMAIL_PROVIDER: 'console',
      PHOTO_STORAGE: 'local',
      PHOTO_DIR: '.fotos-e2e',
      // Publicar con el simulador. Las pruebas escriben "falla" en este archivo para probar el error (publicar.spec.ts).
      PUBLISH_PROVIDER: 'simulado',
      PUBLISH_SIMULATED_SECONDS: '2',
      PUBLISH_SIMULATED_FILE: '.publicar-simulado-e2e',
      // La compra (T0): cobrar con el simulado y su llave de esta corrida; la pieza de prueba dentro de Pago, y las compras
      // de la escena marcadas para salir a la página de prueba («Ir a pagar»), en el mismo servidor.
      ...(ESCENA_COMPRA ? { PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: process.env.PAGOS_SIMULADO_LLAVE!, PAGOS_SIMULADO_PANTALLA: 'embebido' } : {}),
    },
  },
});
