import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { entrarComo, visit } from './alumna-helpers';

/*
 * Pagos y recibos (T5; spec 3b §8): desde Tu cuenta, la lista y un recibo; el recibo de otra alumna da 404. Solo con la
 * escena de la compra (`E2E_ESCENA_COMPRA=1`). La cuenta `recibos` es de fotos: aquí solo se lee, no se cambia nada.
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
const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const proyecto = (nombre: string) => (nombre === 'alumna-computadora' ? 'computadora' : 'telefono');

test('Tu cuenta → Pagos y recibos → su recibo, y la ✕ regresa', async ({ browser }, info) => {
  const page = await entrar(browser, info, escena().cuentas.recibos.email);
  await visit(page, '/cuenta');
  await page.getByRole('link', { name: /Pagos y recibos/ }).click();
  await page.waitForURL('**/cuenta/pagos');
  await expect(page.getByRole('heading', { level: 1, name: 'Pagos y recibos' })).toBeVisible();
  // La lista: la más nueva arriba; cada compra con recibo abre el suyo.
  const filas = page.getByRole('link', { name: /Ver recibo$/ });
  await expect(filas).toHaveCount(5);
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

test('el recibo de otra alumna no existe para ella: 404', async ({ browser }, info) => {
  const e = escena();
  const ajena = e.cuentas.recibos.saleId;
  expect(ajena).toBeTruthy();
  const page = await entrar(browser, info, e.cuentas[`e2eAjeno-${proyecto(info.project.name)}`].email);
  const r = await page.goto(`/cuenta/pagos/${ajena}`);
  expect(r?.status()).toBe(404);
  await expect(page.getByText('Tarjeta terminada en')).toHaveCount(0);
  await page.close();
});

test('«Descargar» baja el PDF de su recibo; sin sesión, 401', async ({ browser }, info) => {
  const e = escena();
  const page = await entrar(browser, info, e.cuentas.recibos.email);
  await visit(page, `/cuenta/pagos/${e.cuentas.recibos.saleId}`);
  const href = await page.getByRole('link', { name: /Descargar/ }).getAttribute('href');
  expect(href).toBe(`/api/alumna/recibos/${e.cuentas.recibos.saleId}`);
  const r = await page.request.get(href!);
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('application/pdf');
  expect(r.headers()['content-disposition']).toMatch(/^attachment; filename="recibo-R-[\w-]+\.pdf"$/);
  expect(r.headers()['cache-control']).toBe('no-store');
  expect((await r.body()).subarray(0, 5).toString()).toBe('%PDF-');
  // Sin sesión, nada.
  const sin = await browser.newContext({ baseURL: info.project.use.baseURL });
  expect((await sin.request.get(href!)).status()).toBe(401);
  await sin.close();
  await page.close();
});
