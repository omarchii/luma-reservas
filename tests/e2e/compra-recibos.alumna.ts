import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { entrarComo, visit } from './alumna-helpers';

/*
 * Pagos y recibos (T5; spec 3b §8): desde Tu cuenta, la lista y un recibo; el recibo de otra alumna da 404, en la página y
 * en el PDF. Solo con la escena de la compra (`E2E_ESCENA_COMPRA=1`), con cuentas propias de e2e (R11): `e2eRecibos` (una
 * compra de 12 clases pagada en línea) y `e2eAjeno`, por proyecto.
 */

test.skip(process.env.E2E_ESCENA_COMPRA !== '1', 'Solo con la escena de la compra (E2E_ESCENA_COMPRA=1).');

/**
 * Entra con su código. Las cuentas de la escena ya tienen contraseña, así que entrar con código abre «Tu contraseña nueva.»
 * (Ya entraste): se espera la hoja y se cierra con su ✕.
 */
async function entrar(browser: Browser, info: TestInfo, correo: string): Promise<Page> {
  const page = await entrarComo(browser, info, correo);
  const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
  await expect(hoja).toBeVisible({ timeout: 45_000 });
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return page;
}
/**
 * Pide con `fetch` desde la página (su sesión y su origen): Node no resuelve `reservas.localhost`, el navegador sí, así que
 * `page.request` no llega.
 */
async function pedir(page: Page, url: string) {
  return page.evaluate(async (u) => {
    const r = await fetch(u);
    const cuerpo = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, tipo: r.headers.get('content-type'), disposicion: r.headers.get('content-disposition'), cache: r.headers.get('cache-control'), inicio: String.fromCharCode(...cuerpo.subarray(0, 5)) };
  }, url);
}
const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const proyecto = (nombre: string) => (nombre === 'alumna-computadora' ? 'computadora' : 'telefono');
/** La cuenta con su recibo, la de este proyecto. */
const deRecibos = (e: DatosEscenaCompra, info: TestInfo) => e.cuentas[`e2eRecibos-${proyecto(info.project.name)}`];

test('Tu cuenta → Pagos y recibos → su recibo, y la ✕ regresa', async ({ browser }, info) => {
  const page = await entrar(browser, info, deRecibos(escena(), info).email);
  await visit(page, '/cuenta');
  await page.getByRole('link', { name: /Pagos y recibos/ }).click();
  await page.waitForURL('**/cuenta/pagos');
  await expect(page.getByRole('heading', { level: 1, name: 'Pagos y recibos' })).toBeVisible();
  // La lista: la más nueva arriba; cada compra con recibo abre el suyo.
  const filas = page.getByRole('link', { name: /Ver recibo$/ });
  await expect(filas).toHaveCount(1);
  await expect(filas.first()).toHaveAccessibleName(/^12 clases, /);
  if (proyecto(info.project.name) === 'computadora') {
    // `.gp-col`: la columna de 820 en computadora.
    const caja = await page.locator('[data-pagos]').boundingBox();
    expect(caja?.width).toBe(820);
  }
  await filas.first().click();
  await page.waitForURL(/\/cuenta\/pagos\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tu recibo' })).toBeVisible();
  await expect(page.getByText('Vigencia')).toBeVisible();
  await expect(page.getByRole('link', { name: /Descargar/ })).toHaveAttribute('href', /^\/api\/alumna\/recibos\/[0-9a-f-]{36}$/);
  // La ✕ del recibo regresa a la lista.
  await page.getByRole('link', { name: /^Regresar a / }).click();
  await page.waitForURL('**/cuenta/pagos');
  await page.close();
});

test('el recibo de otra alumna no existe para ella: 404 en la página y en el PDF (spec 3b §11)', async ({ browser }, info) => {
  const e = escena();
  const ajena = deRecibos(e, info).saleId;
  expect(ajena).toBeTruthy();
  const page = await entrar(browser, info, e.cuentas[`e2eAjeno-${proyecto(info.project.name)}`].email);
  const r = await page.goto(`/cuenta/pagos/${ajena}`);
  expect(r?.status()).toBe(404);
  await expect(page.getByText('Tarjeta terminada en')).toHaveCount(0);
  // Con su sesión, el PDF de la venta ajena tampoco existe.
  await visit(page, '/cuenta');
  const pdf = await pedir(page, `/api/alumna/recibos/${ajena}`);
  expect(pdf.status).toBe(404);
  expect(pdf.inicio).not.toBe('%PDF-');
  await page.close();
});

test('«Descargar» baja el PDF de su recibo; sin sesión, 401', async ({ browser }, info) => {
  const e = escena();
  const c = deRecibos(e, info);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/cuenta/pagos/${c.saleId}`);
  const href = await page.getByRole('link', { name: /Descargar/ }).getAttribute('href');
  expect(href).toBe(`/api/alumna/recibos/${c.saleId}`);
  const r = await pedir(page, href!);
  expect(r.status).toBe(200);
  expect(r.tipo).toBe('application/pdf');
  expect(r.disposicion).toMatch(/^attachment; filename="recibo-[A-Z0-9-]+\.pdf"$/);
  expect(r.cache).toBe('no-store');
  expect(r.inicio).toBe('%PDF-');
  // Sin sesión, nada.
  const sin = await browser.newContext({ baseURL: info.project.use.baseURL });
  const otra = await sin.newPage();
  expect((await otra.goto(href!))?.status()).toBe(401);
  await sin.close();
  await page.close();
});
