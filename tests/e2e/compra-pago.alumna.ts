import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type Response, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { cerrarYaEntraste, entrarComo, escribirCodigo, pedirCodigo, ready, visit } from './alumna-helpers';

/*
 * Pago (T3 del plan de las pantallas de la compra, paso 7 y R2), con la escena de la compra (E2E_ESCENA_COMPRA=1) y la
 * pasarela simulada. Lo que la pantalla enseña lo dice el servidor: la prueba mueve el simulado (la página de prueba o la
 * pieza de prueba) y mira lo que la página pinta después.
 *
 * - «Ir a pagar» → la página de prueba → no pasa (sin saldo) → regresa con ?volvio=1 → el error con su motivo →
 *   «Intentar otra vez» → la pieza de prueba → sin internet («Sin internet.», el botón apagado) → paga → el resultado.
 * - La vuelta completa a la primera (`e2eVuelta`): «Ir a pagar» → «Atrás» sin pagar («Confirmando») → paga en la
 *   página de prueba → regresa → el resultado.
 * - Recarga con el pago enviado (`e2ePagar`): la marca `?volvio=<hora>` va en la dirección antes de mandarlo, así que la página
 *   nueva dice «Confirmando», sin la pieza (no se paga dos veces), y luego la Reserva hecha (tenía su lugar).
 * - Ponerse al día (`router.refresh()`) no regresa `?volvio=1` a la dirección (`e2eMudo`: su cobro no contesta).
 * - La compra cerrada: «Esta compra se cerró.» y «Empezar otra vez».
 * - Con la página abierta y la compra pasada de su hora (`e2eVencer`): su lugar se cierra sin tocar la pieza (lo que
 *   llevaba escrito sigue ahí) y «Esta compra se cerró.» llega solo. En las pruebas no corre el reloj de pagos, que es quien la vence en producción: aquí la cierra el servidor porque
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
  await cerrarContrasenaNueva(page);
  return page;
}

/** Lo mismo, pero entra directo a su compra (la liga de un aviso), sin pasar por el Horario. `alLlegar` corre al llegar, antes de cerrar la hoja de la contraseña. */
async function entrarASuCompra(browser: Browser, info: TestInfo, c: { email: string; saleId: string | null }, alLlegar?: (page: Page) => Promise<void>): Promise<Page> {
  const page = await otraVentana(browser, info);
  await visit(page, `/compra/${c.saleId}`);
  await page.waitForURL((u) => u.pathname.startsWith('/entrar'));
  await ready(page);
  await pedirCodigo(page, c.email);
  await escribirCodigo(page);
  await page.waitForURL((u) => u.pathname === `/compra/${c.saleId}`);
  // Lo que dura poco (como «Revisando tu lugar…», 15 s) se mira antes de esperar y cerrar la hoja de la contraseña.
  await alLlegar?.(page);
  await cerrarContrasenaNueva(page);
  return page;
}

/** Una ventana nueva al ancho del proyecto; con `sesion`, ya adentro. */
function otraVentana(browser: Browser, info: TestInfo, sesion?: Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>): Promise<Page> {
  const { viewport, userAgent, baseURL, isMobile, hasTouch } = info.project.use;
  const compu = info.project.name === 'alumna-computadora';
  return browser.newPage({ viewport: compu ? { width: 1280, height: 900 } : viewport, userAgent, baseURL, isMobile, hasTouch, deviceScaleFactor: 1, storageState: sesion });
}

async function cerrarContrasenaNueva(page: Page): Promise<void> {
  const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
  await expect(hoja).toBeVisible({ timeout: 45_000 });
  await cerrarYaEntraste(page, hoja);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const proyecto = (n: string) => (n === 'alumna-computadora' ? 'computadora' : 'telefono');
const cuenta = (e: DatosEscenaCompra, email: string) => Object.values(e.cuentas).find((c) => c.email === email)!;
/** Lo que dice el boleto si su lugar venció (`PERDIO.tiempo` de compra-textos.ts). */
const PERDIO_POR_TIEMPO = 'Se acabó el tiempo de tu lugar.';
/** La marca que pone la pasarela («1»), no la hora que pone Pago (`volvio=17…`). */
const VOLVIO_1 = /volvio=1(?!\d)/;
/** Lo que tarda en saberse cómo quedó un pago: si hubo otra consulta hace menos de 10 s, la siguiente espera su turno. */
const HASTA_SABER = { timeout: 45_000 };
/** Ya pagada sin clase: su resultado, y la dirección ya sin la marca. */
async function pagadaSinClase(page: Page) {
  await expect(page.locator('[data-resultado-compra="pagada_sin_clase"]')).toBeVisible(HASTA_SABER);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ya tienes tus 12 clases.');
  await expect(page.locator('[data-pago]')).toHaveCount(0);
  await expect(page).not.toHaveURL(/volvio=/);
}
const botonPago = (page: Page) => page.locator('[data-boton-pago]:visible');
/** Dónde empieza la tarjeta dentro de la página y cuánto mide la liga de transferir, en celular, tableta y computadora. Regresa al ancho de antes. */
async function medidasDePago(page: Page) {
  const antes = page.viewportSize()!;
  const medidas: Record<number, { tarjeta: number; liga: number }> = {};
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    medidas[width] = await page.evaluate(() => ({
      tarjeta: document.querySelector('[data-pieza-cobro]')!.getBoundingClientRect().top + window.scrollY,
      liga: document.querySelector('[data-liga-transferir]')!.getBoundingClientRect().height,
    }));
  }
  await page.setViewportSize(antes);
  return medidas;
}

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
  await expect(page.locator('[data-aviso-pago]')).toContainText('No pasó tu pago. No se te cobró.', HASTA_SABER);
  await expect(page.locator('[data-aviso-pago]')).toContainText('Tu tarjeta no tiene saldo suficiente.');
  await expect(page.locator('[data-boleto-compra]:visible').getByText('no es reembolsable')).toBeVisible();
  await expect(botonPago(page)).toHaveText(/^Intentar otra vez · \$/);
  // La marca de la vuelta se quita (y el router no la vuelve a poner): recargar después no diría «Confirmando».
  await expect(page).not.toHaveURL(/volvio=/);

  // «Intentar otra vez»: un cobro nuevo (sin la marca de «Ir a pagar»), con la pieza de prueba.
  await botonPago(page).click();
  await expect(page.locator('[data-pieza-cobro]')).toBeVisible({ timeout: 20_000 });
  await expect(page).not.toHaveURL(/volvio=/);
  // La página nueva ya hidratada (antes, la pantalla todavía no escucha la red).
  await ready(page);
  await expect(botonPago(page)).toHaveText(/^Pagar \$/);

  // Sin internet: el aviso y el botón apagado; con la señal de vuelta, se va.
  await page.context().setOffline(true);
  await expect(page.getByRole('alert').filter({ hasText: 'Sin internet.' })).toBeVisible();
  await expect(botonPago(page)).toHaveAttribute('aria-disabled', 'true');
  await page.context().setOffline(false);
  await expect(page.getByText('Sin internet.')).toHaveCount(0, { timeout: 15_000 });

  // Paga con la pieza: «Pagando…» y la página pinta el resultado que dice el servidor.
  await page.getByLabel('Pagar', { exact: true }).check();
  await botonPago(page).click();
  await pagadaSinClase(page);
  await page.close();
});

test('Pago: la vuelta completa: paga en la página de la pasarela y regresa a su resultado', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-vuelta-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}`);
  await botonPago(page).click();
  await page.waitForURL(/\/dev\/pasarela\//);

  // «Atrás» sin pagar: «Ir a pagar» dejó la marca, así que no sale otra vez el botón sin saber si pagó.
  await page.goBack();
  await expect(page).toHaveURL(/\/compra\/[^/?]+\?volvio=\d{13}$/);
  await expect(page.locator('[data-pago]')).toHaveAttribute('data-pago', 'confirmando', HASTA_SABER);
  await expect(page.getByRole('button', { name: /^Ir a pagar/ })).toHaveCount(0);
  await page.goForward();
  await page.waitForURL(/\/dev\/pasarela\//);
  // La página de prueba no lleva `data-hydrated`: se espera a que su botón ya tenga a React.
  const pagar = page.getByRole('button', { name: 'Pagar', exact: true });
  await expect.poll(() => pagar.evaluate((b) => Object.keys(b).some((k) => k.startsWith('__reactProps')))).toBe(true);

  // Paga y regresa sola, con la marca de la pasarela.
  const regreso = page.waitForRequest((r) => r.isNavigationRequest() && r.url().includes(`/compra/${c.saleId}`) && VOLVIO_1.test(r.url()));
  await pagar.click();
  await regreso;
  await pagadaSinClase(page);
  // Recargar da lo mismo.
  await page.reload();
  await pagadaSinClase(page);
  await page.close();
});

// `e2ePagar` (y `e2eVencer`) caducan `MINUTOS_LUGAR` (20) minutos después de la siembra, que es lo más que dejan los ajustes
// (`minutosApartado`): esta prueba y las de `e2ePagar` deben correr dentro de ese tiempo, una sola vez por siembra. Pasado
// ese tiempo hay que sembrar otra vez.
test('Pago: recarga con el pago enviado: «Confirmando» sin la pieza, y luego el resultado', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-pagar-${proyecto(info.project.name)}@prueba.mx`);
  const page = await entrar(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}`);
  await expect(page.locator('[data-pieza-cobro]')).toBeVisible();
  await expect(page).not.toHaveURL(/volvio=/);

  // El pago sale del navegador y se queda en camino: no llega al servidor hasta que la prueba lo suelta, después de recargar.
  let soltar = () => {};
  const suelto = new Promise<void>((listo) => (soltar = listo));
  let enviados = 0;
  let llego: Promise<number> | undefined;
  await page.route(`**/compra/${c.saleId}*`, async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.postData()?.includes('"accion":"pagar"')) return route.fallback();
    enviados++;
    // Desde Node `reservas.localhost` no existe: se pide a 127.0.0.1 con la dirección de la alumna en `host`.
    const url = new URL(r.url());
    const host = url.host;
    url.hostname = '127.0.0.1';
    llego = suelto.then(() => route.fetch({ url: url.toString(), headers: { ...r.headers(), host } })).then((x) => x.status());
    await llego;
  });
  const liga = page.locator('[data-liga-transferir]');
  await expect(liga).toBeVisible();
  const antes = await medidasDePago(page);
  await botonPago(page).click();
  await expect.poll(() => enviados).toBe(1);
  await expect(botonPago(page)).toHaveText('Pagando…');
  // «¿Prefieres transferir?» se esconde guardando su lugar: la tarjeta no se mueve, y no se puede tocar ni enfocar.
  await expect(liga).toBeHidden();
  expect(await medidasDePago(page)).toEqual(antes);
  expect(
    await liga.evaluate((e: HTMLElement) => {
      e.focus();
      const c = e.getBoundingClientRect();
      return { enfocada: document.activeElement === e, tocada: e.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2)) };
    }),
  ).toEqual({ enfocada: false, tocada: false });
  await expect(page).toHaveURL(/[?&]volvio=\d{13}(&|$)/);

  await page.reload();
  await ready(page);
  await expect(page.locator('[data-pago]')).toHaveAttribute('data-pago', 'confirmando');
  await expect(page.locator('[data-pieza-cobro]')).toHaveCount(0);
  await expect(botonPago(page)).toHaveCount(0);

  // El pago llega: la página lo dice sola, sin mandarlo otra vez.
  soltar();
  await expect.poll(() => llego).toBe(200);
  // En celular es la página; en computadora, la ventana sobre el horario.
  await expect(page.getByRole('heading', { name: 'Te esperamos, Sofía.' })).toBeVisible(HASTA_SABER);
  await expect(page).not.toHaveURL(/volvio=/);
  expect(enviados).toBe(1);
  await page.close();
});

test('Pago: ponerse al día no regresa `?volvio=1` a la dirección', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-mudo-${proyecto(info.project.name)}@prueba.mx`);
  // Sin cerrar «Ya entraste»: sale otra vez en su compra, y al cerrarla ahí la página se pone al día (`router.refresh()`).
  const page = await entrarComo(browser, info, c.email);
  await visit(page, `/compra/${c.saleId}?volvio=1`);
  await expect(page.locator('[data-pago]')).toHaveAttribute('data-pago', 'confirmando');
  // La marca ya va con su hora.
  await expect(page).toHaveURL(/[?&]volvio=\d{13}(&|$)/);
  const hora = new URL(page.url()).searchParams.get('volvio');

  const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
  await expect(hoja).toBeVisible({ timeout: 45_000 });
  const alDia = page.waitForResponse((r) => r.request().method() === 'GET' && r.request().headers()['rsc'] === '1' && r.url().includes(`/compra/${c.saleId}`));
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const r = await alDia;
  expect(r.ok()).toBe(true);
  expect(r.url()).not.toMatch(VOLVIO_1);
  await r.finished();
  // Se sigue mirando un rato: antes regresaba al pintar lo nuevo.
  for (let i = 0; i < 6; i++) {
    expect(new URL(page.url()).searchParams.get('volvio')).toBe(hora);
    await page.waitForTimeout(500);
  }
  await expect(page.locator('[data-pago]')).toHaveAttribute('data-pago', 'confirmando');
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

test('Pago: con la página abierta, su lugar vence sin tocar la pieza, y la compra se cierra sola', async ({ browser }, info) => {
  const c = cuenta(escena(), `compra-e2e-vencer-${proyecto(info.project.name)}@prueba.mx`);
  // Sin pasar por el Horario: ahí, un lugar que ya llegó a cero se cierra solo.
  // «Revisando tu lugar…» vive 15 s (hasta el primer sondeo): se comprueba apenas llega, con la hoja de la contraseña todavía abierta.
  const page = await entrarASuCompra(browser, info, c, async (p) => {
    await expect(p.locator('[data-pago]')).toHaveAttribute('data-pago', 'por_pagar_con_lugar');
    await expect(p.locator('[data-boleto-compra]:visible')).toContainText('Revisando tu lugar…');
  });
  const pago = page.locator('[data-pago]');
  const boleto = page.locator('[data-boleto-compra]:visible');
  await expect(pago).toHaveAttribute('data-pago', 'por_pagar_con_lugar');
  // Ya iba a pagar: lo que eligió en la pieza (en la de verdad, su tarjeta) no se le puede ir.
  await page.getByLabel('Rechazar el intento (el cobro sigue)').check();
  await page.getByRole('combobox', { name: 'Motivo' }).selectOption('vencida');
  const pieza = (await page.locator('[data-pieza-cobro]').elementHandle())!;
  // El sondeo le pregunta al servidor (cada 15 s con la pieza abierta), que lo cierra por tiempo.
  await expect(pago).toHaveAttribute('data-pago', 'por_pagar_sin_lugar', { timeout: 30_000 });
  await expect(boleto).toContainText(PERDIO_POR_TIEMPO);
  await expect(boleto).not.toContainText('Revisando tu lugar…');
  expect(await pieza.evaluate((n) => n.isConnected && n === document.querySelector('[data-pieza-cobro]')), 'la pieza es la misma').toBe(true);
  await expect(page.getByLabel('Rechazar el intento (el cobro sigue)')).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Motivo' })).toHaveValue('vencida');
  await expect(botonPago(page)).toHaveText(/^Pagar \$/);
  await expect(botonPago(page)).not.toHaveAttribute('aria-disabled', 'true');

  // En otra ventana empieza otra compra: el servidor cierra esta. La primera, sin tocarla, lo dice.
  const otra = await otraVentana(browser, info, await page.context().storageState());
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
  const c = cuenta(escena(), `compra-e2e-salidas-${proyecto(info.project.name)}@prueba.mx`);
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

  // «¿Prefieres transferir?» (parte w): la hoja dice con quién hablar y al cerrarla Pago sigue igual, sin salir de la compra.
  await abrir(page, `/compra/${c.saleId}`);
  const liga = page.getByRole('button', { name: '¿Prefieres transferir?' });
  const hoja = page.getByRole('dialog', { name: /^Para transferir/ });
  await liga.click();
  await expect(hoja).toBeVisible();
  await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=Hola.*transferencia/);
  await expect(hoja.getByRole('link', { name: /^Llamar al estudio, [\d ]+$/ })).toHaveAttribute('href', /^tel:\+?\d+$/);
  await page.keyboard.press('Escape');
  await expect(hoja).toHaveCount(0);
  await expect(liga).toBeFocused();
  await liga.click();
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/compra/${c.saleId}$`));
  await expect(botonPago(page)).toHaveText(/^Pagar/);
  await page.close();
});
