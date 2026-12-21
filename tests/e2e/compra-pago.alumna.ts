import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type Response, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { entrarComo, ready, visit } from './alumna-helpers';

/*
 * Pago (T3 del plan de las pantallas de la compra, paso 7 y R2), con la escena de la compra (E2E_ESCENA_COMPRA=1) y la
 * pasarela simulada. Lo que la pantalla enseña lo dice el servidor: la prueba mueve el simulado (la página de prueba o la
 * pieza de prueba) y mira lo que la página pinta después.
 *
 * - «Ir a pagar» → la página de prueba → no pasa (sin saldo) → regresa con ?volvio=1 → el error con su motivo →
 *   «Intentar otra vez» → la pieza de prueba → sin internet («Sin internet.», el botón apagado) → paga → el resultado.
 * - La compra cerrada: «Esta compra se cerró.» y «Empezar otra vez».
 * - Con la página abierta y la compra pasada de su hora (`e2eVencer`): su lugar se cierra y «Esta compra se cerró.» llega
 *   solo. En las pruebas no corre el reloj de pagos, que es quien la vence en producción: aquí la cierra el servidor porque
 *   ella empieza otra en otra ventana. Que el reloj la vence lo prueba tests/escena-compra-e2e.test.ts con la misma compra.
 * - Caso 9 de la spec 3b (§11.4): desde Pago, cada salida es una carga completa con la CSP de siempre (una sola, sin la de
 *   la compra).
 *
 * Ninguna usa las cuentas de las fotos (R11): cada proyecto tiene las suyas (`e2e…`), con una sola compra.
 */

test.skip(process.env.E2E_ESCENA_COMPRA !== '1', 'Solo con la escena de la compra (E2E_ESCENA_COMPRA=1).');
test.setTimeout(180_000);

/**
 * Entra con su código. Las cuentas de la escena ya tienen contraseña, así que entrar con código abre «Tu contraseña nueva.»
 * (Ya entraste): se espera la hoja y se cierra con su ✕ (como compra-recibos.alumna.ts).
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
const proyecto = (n: string) => (n === 'alumna-computadora' ? 'computadora' : 'telefono');
const cuenta = (e: DatosEscenaCompra, email: string) => Object.values(e.cuentas).find((c) => c.email === email)!;
/** Lo que dice el boleto si su lugar venció (`PERDIO.tiempo` de compra-textos.ts). */
const PERDIO_POR_TIEMPO = 'Se acabó el tiempo de tu lugar.';
const botonPago = (page: Page) => page.locator('[data-boton-pago]:visible');

/** Abre una página y devuelve su respuesta (para mirar sus encabezados). */
async function abrir(page: Page, path: string): Promise<Response | null> {
  const r = await page.goto(path);
  await ready(page);
  return r;
}

/** La CSP de una respuesta, una sola, sin su nonce (cambia en cada carga). */
function csp(r: Response | null): string[] {
  return (r?.headers() ? Object.entries(r.headers()) : []).filter(([k]) => k.toLowerCase() === 'content-security-policy').map(([, v]) => v.replace(/'nonce-[^']+'/g, "'nonce'"));
}

test('Pago: no pasa, intenta otra vez con la pieza, sin internet, y paga', async ({ browser }, info) => {
  const e = escena();
  const c = cuenta(e, `compra-e2e-redirigido-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}`);

  // Cobro en la página de la pasarela: el renglón y «Ir a pagar».
  await expect(page.getByText('Pagas en la página segura de Conekta y regresas aquí.')).toBeVisible();
  await expect(botonPago(page)).toHaveText(/^Ir a pagar · \$/);
  await botonPago(page).click();
  await page.waitForURL(/\/dev\/pasarela\//);
  await page.getByLabel(/Motivo del rechazo/).selectOption('fondos');
  await page.getByRole('button', { name: /Rechazar el intento/ }).click();

  // De regreso: lo dice el servidor.
  await page.waitForURL(/\/compra\/[^/?]+/);
  await ready(page);
  await expect(page.locator('[data-aviso-pago]')).toContainText('No pasó tu pago. No se te cobró.');
  await expect(page.locator('[data-aviso-pago]')).toContainText('Tu tarjeta no tiene saldo suficiente.');
  await expect(page.locator('[data-boleto-compra]:visible').getByText('no es reembolsable')).toBeVisible();
  await expect(botonPago(page)).toHaveText(/^Intentar otra vez · \$/);
  // La marca de la vuelta se quita (y el router no la vuelve a poner): recargar después no diría «Confirmando».
  await expect(page).not.toHaveURL(/volvio=1/);

  // «Intentar otra vez»: un cobro nuevo (sin la marca de «Ir a pagar»), con la pieza de prueba.
  await botonPago(page).click();
  await expect(page.locator('[data-pieza-cobro]')).toBeVisible({ timeout: 20_000 });
  await expect(page).not.toHaveURL(/volvio=1/);
  // La página nueva ya hidratada (antes, la pantalla todavía no escucha la red).
  await ready(page);
  await expect(botonPago(page)).toHaveText(/^Pagar \$/);

  // Sin internet: el aviso y el botón apagado; con la señal de vuelta, se va.
  await page.context().setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'Sin internet.' })).toBeVisible();
  await expect(botonPago(page)).toHaveAttribute('aria-disabled', 'true');
  await page.context().setOffline(false);
  await expect(page.getByText('Sin internet.')).toHaveCount(0, { timeout: 15_000 });

  // Paga con la pieza: «Pagando…» y la página pinta el resultado que dice el servidor.
  await page.getByLabel('Pagar', { exact: true }).check();
  await botonPago(page).click();
  await expect(page.locator('[data-resultado-compra^="pagada_"]')).toBeAttached({ timeout: 30_000 });
  await page.close();
});

test('Pago: la compra cerrada', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-cerrada-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta compra se cerró.');
  await expect(page.getByText('No se te cobró nada.')).toBeVisible();
  await expect(botonPago(page)).toHaveText('Empezar otra vez');
  await expect(page.getByLabel('Regresar a Elige tu paquete')).toHaveCount(0);
  await page.close();
});

test('Pago: con la página abierta, su lugar vence y la compra se cierra, sin tocar nada', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-vencer-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}`);
  const pago = page.locator('[data-pago]');
  const boleto = page.locator('[data-boleto-compra]:visible');

  // Su lugar llegó a cero y nadie lo ha cerrado.
  await expect(pago).toHaveAttribute('data-pago', 'por_pagar_con_lugar');
  await expect(boleto).toContainText('Revisando tu lugar…');
  // El sondeo le pregunta al servidor (cada 15 s con la pieza abierta), que lo cierra por tiempo.
  await expect(pago).toHaveAttribute('data-pago', 'por_pagar_sin_lugar', { timeout: 30_000 });
  await expect(boleto).toContainText(PERDIO_POR_TIEMPO);
  await expect(boleto).not.toContainText('Revisando tu lugar…');

  // En otra ventana empieza otra compra: el servidor cierra esta. La primera, sin tocarla, lo dice.
  const { viewport, userAgent, baseURL, isMobile, hasTouch } = info.project.use;
  const otra = await browser.newPage({ viewport, userAgent, baseURL, isMobile, hasTouch, storageState: await page.context().storageState() });
  await visit(otra, '/comprar');
  const v = otra.locator(`[data-vista="${info.project.name === 'alumna-computadora' ? 'pc' : 'cel'}"]`);
  await v.getByRole('radio', { name: /12 clases/ }).click();
  await expect(v.getByRole('radio', { name: /12 clases/ })).toHaveAttribute('aria-checked', 'true');
  await v.locator('[data-continuar]').click();
  await otra.waitForURL(/\/compra\/[0-9a-f-]{36}$/);
  expect(otra.url()).not.toContain(c.saleId!);
  await expect(pago).toHaveAttribute('data-pago', 'cerrada', { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Esta compra se cerró.');
  await expect(page.getByText('No se te cobró nada.')).toBeVisible();
  await expect(botonPago(page)).toHaveText('Empezar otra vez');
  await expect(page.locator('[data-pieza-cobro]')).toHaveCount(0);
  await otra.close();
  await page.close();
});

test('Pago: cada salida es una carga completa con la CSP de siempre (caso 9)', async ({ browser }, info) => {
  // Solo abre su compra por pagar y sale: no paga ni la cierra.
  const c = cuenta(escena(), `compra-e2e-pagar-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  const base = csp(await abrir(page, '/cuenta'));
  expect(base).toHaveLength(1);
  const compu = info.project.name === 'alumna-computadora';
  const salidas: [string, (p: Page) => Promise<void>][] = [
    ['Regresar', (p) => p.getByLabel('Regresar a Elige tu paquete').locator('visible=true').click()],
    ['la ✕', (p) => p.getByLabel('Cerrar', { exact: true }).locator('visible=true').click()],
    ...(compu ? ([['el menú', (p: Page) => p.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Mis clases' }).click()]] as [string, (p: Page) => Promise<void>][]) : []),
  ];
  for (const [nombre, salir] of salidas) {
    const enCompra = csp(await abrir(page, `/compra/${c.saleId}`));
    expect(enCompra, 'la compra lleva su propia CSP').toHaveLength(1);
    const [doc] = await Promise.all([page.waitForResponse((r) => r.request().isNavigationRequest() && r.request().resourceType() === 'document' && !r.url().includes('/compra/')), salir(page)]);
    expect(csp(doc), nombre).toEqual(base);
  }
  await page.close();
});
