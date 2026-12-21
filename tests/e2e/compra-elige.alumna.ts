import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { entrarComo, visit } from './alumna-helpers';

/*
 * Elige tu paquete (N2, T2 del plan de las pantallas de la compra). Con la escena de la compra (E2E_ESCENA_COMPRA=1) y su
 * cuenta e2e de la clase llena (`compra-e2e-llena-<proyecto>`): las cuentas de las fotos no se tocan (R11). El orden
 * importa (workers: 1): primero lo que no crea nada (sin red, la clase llena, la que ya cerró) y al final «Continuar», que
 * sí empieza una compra (sin clase: no aparta ningún lugar de la escena). «Continuar» con clase va con su propia cuenta
 * (`compra-e2e-continuar-<proyecto>`) y su propia clase (`claseE2e`, ninguna de las fotos).
 * Lo que solo mira o cambia sin comprar (la clase que cierra, «Atrás», las flechas) entra con `compra-e2e-elige-<proyecto>`:
 * con una sola cuenta para todo se pasaba del tope de códigos por correo (5 cada 15 min: cada cuenta usa 4 como máximo; las «medidas» van con `elige`).
 */
test.skip(process.env.E2E_ESCENA_COMPRA !== '1', 'Solo con la escena de la compra.');

const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const compu = (info: TestInfo) => info.project.name === 'alumna-computadora';
const correo = (info: TestInfo, caso: 'llena' | 'elige' = 'llena') => `compra-e2e-${caso}-${compu(info) ? 'computadora' : 'telefono'}@prueba.mx`;
/** La vista que se ve en este proyecto: celular (`cel`) o computadora (`pc`). */
const vista = (page: Page, info: TestInfo) => page.locator(`[data-vista="${compu(info) ? 'pc' : 'cel'}"]`);

/** Entra con código y cierra «Ya entraste» (la hoja de la contraseña nueva): su ✕ la quita para esta sesión. */
async function entrar(browser: Browser, info: TestInfo, correo: string): Promise<Page> {
  const page = await entrarComo(browser, info, correo);
  const hoja = page.getByRole('dialog').filter({ hasText: 'contraseña' });
  if (await hoja.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) {
    await hoja.getByRole('button', { name: /Cerrar/ }).first().click();
    await hoja.waitFor({ state: 'hidden' });
  }
  return page;
}

/** Marca «12 clases» y toca «Continuar». */
async function continuarCon12(v: Locator) {
  await v.getByRole('radio', { name: /12 clases/ }).click();
  await expect(v.getByRole('radio', { name: /12 clases/ })).toHaveAttribute('aria-checked', 'true');
  await v.locator('[data-continuar]').click();
}

/** Corta la acción de «Continuar» (la POST con `next-action`) como si no hubiera internet. */
async function sinRed(page: Page) {
  await page.route('**/comprar**', async (route) => {
    const r = route.request();
    if (r.method() === 'POST' && r.headers()['next-action']) await route.abort('internetdisconnected');
    else await route.continue();
  });
}

test.describe('Elige tu paquete', () => {
  test('sin red: la frase sola junto al botón, que vuelve a servir', async ({ browser }, info) => {
    const e = escena();
    const page = await entrar(browser, info, correo(info));
    await visit(page, `/comprar?clase=${e.clases.clase.id}`);
    await sinRed(page);
    const v = vista(page, info);
    await continuarCon12(v);
    const frase = v.getByText('Parece que no hay internet.');
    await expect(frase).toBeVisible();
    await expect(v.getByText('Revisa tu conexión y vuelve a intentar.')).toBeVisible();
    await expect(v.locator('[data-continuar]')).toBeEnabled();
    // La ✕ vuelve a servir (no se queda apagada como mientras esperaba).
    await expect(page.getByRole('link', { name: /errar|egresar/ }).filter({ visible: true })).toHaveCount(1);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  });

  test('la clase se llenó o ya cerró: la hoja, con «Comprar solo el paquete»', async ({ browser }, info) => {
    const e = escena();
    const page = await entrar(browser, info, correo(info));
    await visit(page, `/comprar?clase=${e.clases.llena.id}`);
    const v = vista(page, info);
    await continuarCon12(v);
    const hoja = page.getByRole('dialog');
    await expect(hoja).toBeVisible();
    await expect(hoja.getByRole('heading')).toHaveText('La clase se llenó.');
    await expect(hoja.getByRole('button', { name: 'Comprar solo el paquete' })).toBeVisible();
    await expect(hoja.getByRole('link', { name: 'Ver el horario' })).toBeVisible();
    // Sin negación (D-69): solo sale, con su ✕.
    await expect(hoja.getByRole('button', { name: /^No/ })).toHaveCount(0);
    const caja = (await hoja.boundingBox())!;
    const alto = page.viewportSize()!.height;
    if (compu(info)) expect(Math.round(caja.width)).toBe(520);
    else expect(caja.height).toBeLessThanOrEqual(Math.floor(alto * 0.85) + 1);
    // «Comprar solo el paquete»: la misma página sin la clase y con el paquete marcado.
    await hoja.getByRole('button', { name: 'Comprar solo el paquete' }).click();
    await expect(page).toHaveURL(/\/comprar\?paquete=/);
    await expect(hoja).toBeHidden();
    await expect(v.getByRole('radio', { name: /12 clases/ })).toHaveAttribute('aria-checked', 'true');

    // La que ya cerró al abrir la página va como sin clase (no sale en «Tu clase»); «Ya no se puede reservar.» queda para la
    // que cierra mientras la página está abierta (la contesta el servidor al tocar «Continuar», `clase_cerrada`).
    if (e.clases.cerro) {
      await visit(page, `/comprar?clase=${e.clases.cerro.id}`);
      await expect(v.getByRole('radio', { name: /12 clases/ })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Tu clase' }).filter({ visible: true })).toHaveCount(0);
    }
    await page.close();
  });

  test('la clase cierra con la página abierta: «Ya no se puede reservar.», dicho por el servidor', async ({ browser }, info) => {
    const { cerro, claseE2e } = escena().clases;
    // La siembra completa deja las dos en todas las horas y días del barrido: si falta una, la escena está mal, no se salta.
    expect(cerro, 'La escena no trae `cerro` (ver `sinSembrar`)').toBeTruthy();
    expect(claseE2e, 'La escena no trae `claseE2e` (ver `sinSembrar`)').toBeTruthy();
    const page = await entrar(browser, info, correo(info, 'elige'));
    await visit(page, `/comprar?clase=${claseE2e!.id}`);
    const v = vista(page, info);
    await expect(page.getByRole('region', { name: 'Tu clase' }).filter({ visible: true })).toHaveCount(1);
    // Al tocar «Continuar» se pide la que ya cerró, con su hora: el servidor contesta como si cerrara con la página abierta.
    let cambiada = false;
    await page.route('**/comprar**', async (route) => {
      const r = route.request();
      const cuerpo = r.postData();
      if (r.method() !== 'POST' || !r.headers()['next-action'] || !cuerpo?.includes(claseE2e!.id)) return route.continue();
      cambiada = cuerpo.includes(claseE2e!.startsAt);
      await route.continue({ postData: cuerpo.replaceAll(claseE2e!.id, cerro!.id).replaceAll(claseE2e!.startsAt, cerro!.startsAt) });
    });
    await continuarCon12(v);
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading')).toHaveText('Ya no se puede reservar.');
    await expect(hoja.getByText('Las reservas ya cerraron.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Comprar solo el paquete' })).toBeVisible();
    expect(cambiada, 'el pedido llevaba la clase y su hora').toBe(true);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  });

  test('«Atrás» desde Pago con la página guardada: se carga de nuevo, no queda ocupada', async ({ browser }, info) => {
    const page = await entrar(browser, info, correo(info, 'elige'));
    await visit(page, '/comprar');
    await page.evaluate(() => {
      (window as typeof window & { __sinCarga?: boolean }).__sinCarga = true;
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    // Mientras recarga, la página vieja ya no contesta: sigue preguntando.
    await expect.poll(() => page.evaluate(() => (window as typeof window & { __sinCarga?: boolean }).__sinCarga ?? null).catch(() => true), { timeout: 20_000 }).toBeNull();
    await expect(vista(page, info).getByRole('radio', { name: /12 clases/ })).toBeVisible();
    await page.close();
  });

  test('las flechas en las tarjetas de celular: mueven el foco y marcan', async ({ browser }, info) => {
    test.skip(compu(info), 'Las tarjetas de celular.');
    const page = await entrar(browser, info, correo(info, 'elige'));
    await visit(page, '/comprar');
    const tarjetas = vista(page, info).getByRole('radio');
    await tarjetas.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(tarjetas.nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(tarjetas.nth(1)).toBeFocused();
    await expect(tarjetas.first()).toHaveAttribute('aria-checked', 'false');
    await page.close();
  });

  test('medidas del dibujo: la tarjeta marcada, la columna de tableta y el botón pegado', async ({ browser }, info) => {
    test.skip(compu(info), 'Celular y tableta.');
    const e = escena();
    const page = await entrar(browser, info, correo(info, 'elige'));
    await visit(page, `/comprar?clase=${e.clases.llena.id}`);
    const v = vista(page, info);
    // Abre sin marcar: el botón apagado dice «Elige un paquete».
    await expect(v.locator('[data-continuar]')).toBeDisabled();
    await expect(v.locator('[data-continuar]')).toHaveText('Elige un paquete');
    await v.getByRole('radio', { name: /12 clases/ }).click();
    await expect(v.locator('[data-continuar]')).toHaveText('Continuar · $2,100');
    // `.gn-b-o.on`: contorno carbón de 2 (borde de 1 y sombra de 1).
    const on = v.getByRole('radio', { checked: true });
    await expect(on).toHaveCSS('border-top-width', '1px');
    await expect(on).toHaveCSS('border-top-color', 'rgb(44, 44, 44)');
    await expect(on).toHaveCSS('box-shadow', /rgb\(44, 44, 44\) 0px 0px 0px 1px/);
    // `.gn-b-pie`: pegado abajo en celular, 20 de aire bajo el botón.
    const boton = (await v.locator('[data-continuar]').boundingBox())!;
    expect(Math.round(page.viewportSize()!.height - (boton.y + boton.height))).toBe(20);
    // Tableta: la columna de 560 (`.tel.tab`; el pie la ocupa entera).
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect.poll(async () => Math.round((await v.locator('[data-continuar]').locator('..').boundingBox())!.width)).toBe(560);
    await page.close();
  });

  test('medidas del dibujo en computadora: 16 entre la pregunta, las fichas, la tarjeta y lo que sigue', async ({ browser }, info) => {
    test.skip(!compu(info), 'Computadora.');
    const e = escena();
    const page = await entrar(browser, info, correo(info));
    await visit(page, `/comprar?clase=${e.clases.llena.id}`);
    const v = vista(page, info);
    const caja = async (l: Locator) => (await l.boundingBox())!;
    const pregunta = await caja(v.getByText('¿Cuántas clases quieres?'));
    const fichas = await caja(v.getByRole('radiogroup'));
    const tarjeta = await caja(v.locator('section').filter({ has: page.locator('[data-continuar]') }));
    const cada = await caja(v.locator('section').filter({ hasText: 'Lo que te sale cada clase' }));
    // `.ln.pc .pe{gap:16px}`; la tarjeta recomendada baja 8 más por su sello (`.pe-d.rec{margin-top:8px}`).
    expect(Math.round(fichas.y - (pregunta.y + pregunta.height))).toBe(16);
    expect(Math.round(tarjeta.y - (fichas.y + fichas.height))).toBe(24);
    expect(Math.round(cada.y - (tarjeta.y + tarjeta.height))).toBe(16);
    // Las palomitas de la tarjeta: renglones de 21 como el dibujo (hereda 14 × 1,5), no los 20 de `text-sm` de Paquetes.
    const palomitas = v.locator('section').filter({ has: page.locator('[data-continuar]') }).locator('li');
    for (const alto of await palomitas.evaluateAll((ls) => ls.map((l) => l.getBoundingClientRect().height))) expect(Math.round(alto)).toBe(21);
    await expect(palomitas.first()).toHaveCSS('line-height', '21px');
    // «Continuar» en la tarjeta, 12 bajo «$175 por clase» (`.gn-b-d .pe-b .btn{margin-top:12px}`), y la ✕ de 44.
    await expect(v.locator('[data-continuar]')).toHaveText('Continuar');
    await page.close();
  });

  test('«Continuar · $2,100» empieza la compra y llega a Pago con carga completa', async ({ browser }, info) => {
    const page = await entrar(browser, info, correo(info));
    await visit(page, '/comprar');
    const v = vista(page, info);
    await v.getByRole('radio', { name: /12 clases/ }).click();
    if (!compu(info)) await expect(v.locator('[data-continuar]')).toHaveText('Continuar · $2,100');
    // Una marca en la ventana: con carga completa (R2) se pierde.
    await page.evaluate(() => ((window as typeof window & { __sinCarga?: boolean }).__sinCarga = true));
    await v.locator('[data-continuar]').click();
    await page.waitForURL(/\/compra\/[0-9a-f-]{36}$/);
    await page.waitForLoadState('load');
    expect(await page.evaluate(() => (window as typeof window & { __sinCarga?: boolean }).__sinCarga ?? null)).toBeNull();
    await page.close();
  });

  test('con clase: «Continuar» aparta su lugar en la clase y llega a Pago', async ({ browser }, info) => {
    const clase = escena().clases.claseE2e;
    test.skip(!clase, 'La escena no encontró la clase de las e2e (ver `sinSembrar`).');
    const page = await entrar(browser, info, `compra-e2e-continuar-${compu(info) ? 'computadora' : 'telefono'}@prueba.mx`);
    // Lo que abre Elegir lugar sin paquete con su clase («Elegir paquete», N1, que pinta T8): Elige tu paquete con la clase.
    await visit(page, `/comprar?clase=${clase!.id}`);
    const v = vista(page, info);
    await expect(page.getByRole('region', { name: 'Tu clase' }).filter({ visible: true })).toHaveCount(1);
    await continuarCon12(v);
    await page.waitForURL(/\/compra\/[0-9a-f-]{36}$/);
    await page.waitForLoadState('load');
    await expect(page.getByRole('timer', { name: /^Tu lugar está apartado./ }).filter({ visible: true })).toHaveCount(1);
    await page.close();
  });
});
