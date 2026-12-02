import { expect, type Page } from '@playwright/test';

export { ready, revisarAccesibilidad, visit } from './helpers';

/** La sesión de Sofía, que guarda alumna.setup.ts. */
export const ALUMNA = 'tests/e2e/.auth/alumna.json';
/** El panel, por su dirección (el baseURL de estos proyectos es la de la alumna). */
export const PANEL_URL = 'http://localhost:3100';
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
