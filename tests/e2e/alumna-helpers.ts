import { expect, type Page } from '@playwright/test';

export { ready, revisarAccesibilidad, visit } from './helpers';

/** La sesión de Sofía, que guarda alumna.setup.ts. */
export const ALUMNA = 'tests/e2e/.auth/alumna.json';
/** El puerto del servidor de pruebas: 3100, o el que dé E2E_PORT (cada sesión con navegador usa el suyo; ver README). */
export const PUERTO = process.env.E2E_PORT ?? '3100';
/** El panel, por su dirección (el baseURL de estos proyectos es la de la alumna). */
export const PANEL_URL = `http://localhost:${PUERTO}`;
/** El código fijo del servidor de pruebas (ALUMNA_CODIGO_FIJO en playwright.config.ts). */
export const CODIGO = '482917';
export const SOFIA = 'sofia@prueba.mx';
export const CARLA = 'carla@prueba.mx';

/** ¿Esta prueba corre al ancho de computadora (1024 px o más)? */
export const esComputadora = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Un correo distinto por proyecto: las dos corridas (celular y computadora) comparten la base. */
export const correoDe = (page: Page, nombre: string) => `${nombre}-${esComputadora(page) ? 'compu' : 'cel'}@prueba.mx`;

/** En Entrar: escribe el correo y pide el código. */
export async function pedirCodigo(page: Page, correo: string) {
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByRole('button', { name: 'Enviarme un código' }).click();
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
}

/** En «Escribe tu código»: al sexto número, entra sola. */
export async function escribirCodigo(page: Page, codigo = CODIGO) {
  await page.getByLabel('Tu código de 6 números').fill(codigo);
}

/** Pide algo con el fetch del navegador (Node no resuelve reservas.localhost en Windows). Antes hay que estar en una página. */
export async function pedir(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, type: response.headers.get('content-type') ?? '', text: await response.text() };
  }, path);
}

/** El código de respuesta al abrir una dirección. */
export async function codigoDe(page: Page, url: string) {
  const response = await page.goto(url);
  return response?.status();
}

/** Las sesiones de las alumnas del 2c. Las guarda reservar.alumna.setup.ts. */
export const NUEVA_CEL = 'tests/e2e/.auth/nueva-cel.json';
export const NUEVA_COMPU = 'tests/e2e/.auth/nueva-compu.json';
export const SIN_CLASES_CEL = 'tests/e2e/.auth/sinclases-cel.json';
export const SIN_CLASES_COMPU = 'tests/e2e/.auth/sinclases-compu.json';
export const NUNCA = 'tests/e2e/.auth/nunca.json';
/** Solo computadora: su paquete venció con clases sin usar. */
export const VENCIDA_COMPU = 'tests/e2e/.auth/vencida-compu.json';
export const CORREOS_2C: Record<string, string> = {
  [NUEVA_CEL]: 'primera-cel@prueba.mx',
  [NUEVA_COMPU]: 'primera-compu@prueba.mx',
  [SIN_CLASES_CEL]: 'sinclases-cel@prueba.mx',
  [SIN_CLASES_COMPU]: 'sinclases-compu@prueba.mx',
  [NUNCA]: 'nunca@prueba.mx',
  [VENCIDA_COMPU]: 'vencida-compu@prueba.mx',
};

/** Los dos proyectos de la alumna, con la sesión que le toca a cada ancho. */
export const ANCHOS = [
  ['alumna-telefono', 'cel'],
  ['alumna-computadora', 'compu'],
] as const;

/**
 * En el horario con cuenta: pasa a «Ver el día», elige el día `dia` de la tira (0 es hoy) y abre la primera
 * clase que se puede reservar. Devuelve la dirección de Elegir lugar.
 */
export async function abrirUnaClase(page: Page, dia = 1) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  await page.getByRole('group', { name: 'Días' }).getByRole('button').nth(dia).click();
  // En computadora el menú también tiene un «Reservar»: solo las clases de la página.
  await page.getByRole('main').getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}/);
  return page.url();
}

/**
 * I10: dónde quedó el aviso de «Listo». `top` es su borde de arriba ya quieto; `centro` y `panel`, el centro del aviso
 * y el del panel (`main`, sin el menú). En computadora, centrado: `centro` y `panel` iguales (±1) y `top` 6.
 */
export async function lugarDelAviso(page: Page): Promise<{ lado: string | null; top: number; centro: number; panel: number }> {
  const aviso = page.locator('[data-aviso]');
  await expect(aviso).toBeVisible();
  // Se mide quieto: la animación lo mueve 16 px al salir.
  await aviso.evaluate((a) => Promise.all(a.getAnimations().map((x) => x.finished)));
  return aviso.evaluate((a) => {
    const c = a.getBoundingClientRect();
    const m = document.querySelector('main')!.getBoundingClientRect();
    return { lado: a.getAttribute('data-aviso'), top: Math.round(c.top), centro: Math.round(c.left + c.width / 2), panel: Math.round(m.left + m.width / 2) };
  });
}
