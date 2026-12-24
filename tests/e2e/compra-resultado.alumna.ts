import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { entrarComo, visit } from './alumna-helpers';

/*
 * El resultado de la compra (T4 del plan de las pantallas de la compra), con la escena de la compra (E2E_ESCENA_COMPRA=1):
 * - Pagó tarde y su clase sigue con lugar: «Reservar la de las …» la lleva a su Reserva hecha con carga completa (R2), y su
 *   compra, al volver a abrirla, es la Reserva hecha con su recibo, también de salida con carga completa.
 * - Con una oferta viva: «Tomar mi lugar», igual.
 * - El aviso viejo: la clase que el estudio canceló y la que ya pasó llevan a la clase, y ahí se quedan.
 * - La compra vieja (R25): con su paquete acabado, abrirla termina en su recibo (`e2eVieja`).
 *
 * Cada proyecto y cada caso con su propia cuenta (R11): `e2eReservar`, `e2eTomar`, `e2eHechaCancelada` y `e2eHechaPasada`.
 * Ninguna es de las fotos. Reservar y tomar cambian datos: no se repiten sin sembrar otra vez.
 */

test.skip(process.env.E2E_ESCENA_COMPRA !== '1', 'Solo con la escena de la compra (E2E_ESCENA_COMPRA=1).');
test.setTimeout(120_000);

const compu = (info: TestInfo) => info.project.name === 'alumna-computadora';
const cuenta = (info: TestInfo, caso: 'reservar' | 'tomar' | 'hecha-cancelada' | 'hecha-pasada') => {
  const e = JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
  const email = `compra-e2e-${caso}-${compu(info) ? 'computadora' : 'telefono'}@prueba.mx`;
  const c = Object.values(e.cuentas).find((x) => x.email === email);
  if (!c?.saleId || !c.classId) throw new Error(`La escena de la compra no trae la compra con clase de ${email}.`);
  return { email, compra: `/compra/${c.saleId}`, clase: `/clase/${c.classId}` };
};

/**
 * Entra con su código, cierra «Tu contraseña nueva.» (las cuentas de la escena ya tienen contraseña) y deja dichas las dos
 * preguntas de la primera reserva: aquí se prueba la compra, y saldrían encima. Al cerrar puede salir «Se liberó tu lugar»
 * (`e2eTomar`): en la compra no sale.
 */
async function entrar(browser: Browser, info: TestInfo, correo: string): Promise<Page> {
  const page = await entrarComo(browser, info, correo);
  const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
  await expect(hoja).toBeVisible({ timeout: 45_000 });
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(hoja).toBeHidden();
  await page.evaluate(() => {
    localStorage.setItem('luma-alumna-recordatorio', '1');
    localStorage.setItem('luma-alumna-instalar', '1');
  });
  return page;
}

const resultado = (page: Page, estado: string) => page.locator(`[data-resultado-compra="${estado}"]`);
// En celular es el título de la página (h1); en computadora, el de su ventana (h2): lo mismo, «Te esperamos, Sofía.».
const teEsperamos = (page: Page) => page.getByRole('heading', { name: /^Te esperamos, / }).filter({ visible: true });

/** Toca algo que debe cambiar de página con carga completa: la página nueva llega como documento, no por el router. */
async function conCargaCompleta(page: Page, ruta: string, toca: () => Promise<void>) {
  const [doc] = await Promise.all([
    page.waitForResponse((r) => r.request().isNavigationRequest() && r.request().resourceType() === 'document' && new URL(r.url()).pathname === ruta, { timeout: 30_000 }),
    toca(),
  ]);
  expect(doc.ok(), ruta).toBe(true);
  await expect(page).toHaveURL((u) => u.pathname === ruta);
}

/** Su compra ya reservada: la Reserva hecha con su recibo, el menú en Reservar, y «Ver mis clases» con carga completa. */
async function suReservaHecha(page: Page, info: TestInfo, compra: string) {
  await visit(page, compra);
  await expect(resultado(page, 'pagada_con_reserva')).toBeAttached();
  await expect(teEsperamos(page)).toBeVisible();
  if (compu(info)) {
    const ventana = page.getByRole('dialog', { name: /^Te esperamos, / });
    await expect(ventana.getByText('La confirmación y tu recibo van en camino a tu correo. Te quedan 11 clases.')).toBeVisible();
    // Detrás de la ventana, el horario: el menú marca Reservar, y solo esa.
    await expect(page.locator('nav[aria-label="Secciones"] [aria-current="page"]')).toHaveAttribute('aria-label', 'Reservar');
    await conCargaCompleta(page, '/mis-clases', () => ventana.getByRole('button', { name: 'Ver mis clases' }).click());
  } else {
    await expect(page.getByText('El recibo va en camino a tu correo.').filter({ visible: true })).toBeVisible();
    await conCargaCompleta(page, '/mis-clases', () => page.getByRole('link', { name: 'Ver mis clases' }).click());
  }
}

/** Pago listo con su clase pendiente: el boleto cargado, su clase y, en computadora, Paquetes marcada. */
async function pendiente(page: Page, info: TestInfo, compra: string) {
  await visit(page, compra);
  const r = resultado(page, 'pagada_clase_pendiente');
  await expect(r.getByRole('heading', { level: 1 })).toHaveText('Ya tienes tus 12 clases.');
  await expect(r.locator('[data-boleto-cargado]')).toContainText('clases te quedan');
  await expect(r.locator('[data-clase-resultado]')).toBeVisible();
  await expect(r.locator('[data-liga-resultado]')).toHaveText('Elegir otra clase');
  if (compu(info)) await expect(page.locator('nav[aria-label="Secciones"] [aria-current="page"]')).toHaveAttribute('aria-label', 'Paquetes');
  return r;
}

test('Pago listo: «Reservar la de las …» termina en su Reserva hecha', async ({ browser }, info) => {
  const c = cuenta(info, 'reservar');
  const page = await entrar(browser, info, c.email);
  const r = await pendiente(page, info, c.compra);
  const boton = r.locator('[data-boton-resultado]');
  await expect(boton).toHaveText(/^Reservar la de las? \d{1,2}:\d{2} [AP]M$/);
  await conCargaCompleta(page, `${c.clase}/hecha`, () => boton.click());
  await expect(teEsperamos(page)).toBeVisible();
  await suReservaHecha(page, info, c.compra);
  await page.close();
});

test('Pago listo: «Tomar mi lugar» termina en su Reserva hecha', async ({ browser }, info) => {
  const c = cuenta(info, 'tomar');
  const page = await entrar(browser, info, c.email);
  const r = await pendiente(page, info, c.compra);
  await expect(r.locator('[data-clase-resultado]')).toContainText('Te lo guardamos hasta');
  const boton = r.locator('[data-boton-resultado]');
  await expect(boton).toHaveText('Tomar mi lugar');
  await conCargaCompleta(page, `${c.clase}/hecha`, () => boton.click());
  await expect(teEsperamos(page)).toBeVisible();
  await suReservaHecha(page, info, c.compra);
  await page.close();
});

for (const [caso, titulo] of [
  ['hecha-cancelada', 'Esa clase ya no está en el horario.'],
  ['hecha-pasada', 'Esta clase ya empezó.'],
] as const) {
  test(`Un aviso viejo (${caso}): lleva a la clase y ahí se queda`, async ({ browser }, info) => {
    const c = cuenta(info, caso);
    const page = await entrar(browser, info, c.email);
    // Cada página que se pide: la compra y la clase, una vez cada una (sin ciclo).
    const pedidas: string[] = [];
    page.on('request', (r) => {
      if (r.isNavigationRequest() && r.frame() === page.mainFrame()) pedidas.push(new URL(r.url()).pathname);
    });
    await visit(page, c.compra);
    await expect(page).toHaveURL((u) => u.pathname === c.clase);
    await expect(page.getByRole('heading', { name: titulo }).filter({ visible: true })).toBeVisible();
    await expect(teEsperamos(page)).toHaveCount(0);
    expect(pedidas).toEqual([c.compra, c.clase]);
    await page.close();
  });
}

// R25: la compra vieja (12 clases pagadas y las 12 tomadas) abierta desde un aviso o una liga no enseña «Ya tienes tus 12
// clases.»: termina en su recibo. Cuenta propia por proyecto (`e2eVieja`); solo mira, no cambia nada.
test('Una compra vieja, con su paquete ya acabado: abrir /compra/<id> termina en su recibo', async ({ browser }, info) => {
  const e = JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
  const email = `compra-e2e-vieja-${compu(info) ? 'computadora' : 'telefono'}@prueba.mx`;
  const c = Object.values(e.cuentas).find((x) => x.email === email);
  if (!c?.saleId) throw new Error(`La escena de la compra no trae la compra vieja de ${email}.`);
  const page = await entrar(browser, info, email);
  await visit(page, `/compra/${c.saleId}`);
  await expect(page).toHaveURL((u) => u.pathname === `/cuenta/pagos/${c.saleId}`);
  await expect(page.locator('[data-resultado-compra]')).toHaveCount(0);
  await page.close();
});
