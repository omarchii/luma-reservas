import { expect, test, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { CODIGO, alumnaLista, cerrarCreaTuContrasena, avisoArriba, correoDe, esComputadora, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';
import { sinHuesos } from './helpers';

/*
 * Casos para romper el 2f-cuenta en el navegador: el cambio de correo, el borrado de los datos de salud y los avisos
 * de «Listo». Los que no necesitan navegador están en tests/casos-fable-2f.test.ts. La lista completa, con el porqué
 * de cada caso: research\revisiones\casos-2f-cuenta-2026-12-05.md (en luma-docs).
 *
 * Un caso que pasa es un `test`. El que enseña un error va con `rompe` (es `test.fixme`) y un comentario «ROMPE», con
 * el archivo y la línea: la app no se arregla aquí. Para verlos fallar, CASOS_ROMPE=1 los corre como pruebas normales;
 * al arreglar uno, su `rompe` pasa a `test`. Los cinco que rompían (19, 19b, 26, 28 y el 12 sin navegador) se
 * arreglaron el 2026-12-05; `rompe` se queda para los que salgan después.
 *
 * Cada prueba tiene su alumna (por ancho). Ya no hace falta una IP por prueba: con el código fijo de las pruebas, el
 * tope por IP del cambio de correo es el de entrar (`codesPerIp`, 200), no 20 (2026-12-05).
 */

/** Un caso que hoy falla: no corre (`test.fixme`), salvo con CASOS_ROMPE=1. */
// Hoy ningún caso rompe: se queda para los que salgan después.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const rompe = process.env.CASOS_ROMPE ? test : test.fixme;

const NO_COINCIDE = 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?';
const YA_NO_SIRVE = 'Ese código ya no sirve. Pide uno nuevo.';
const TOPE = 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.';
const TOMADO = 'Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.';
const GUARDADA = 'Listo: guardamos lo de tu salud.';
/** El aviso al borrar su salud (`h-av-sal-*` de la 4c): corto en celular y tableta, el largo en computadora. */
const borrada = (page: Page) => (esComputadora(page) ? 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.' : 'Listo: borramos lo de tu salud.');
/** Cuánto se queda el aviso de «Listo» si nadie lo toca: `AVISO_DURA_MS` de src/components/alumna/aviso-listo.tsx. */
const AVISO_DURA_MS = 6000;

/**
 * «Escribe tu código.» de «Tu correo nuevo»: en la ventana de computadora, «Lo mandamos a <correo>. Se confirma solo…» y
 * «Mientras…», como el 2f; en celular y tableta (`i-cor-*` de la 4c), la pieza de Entrar: un renglón con «Lo mandamos a
 * <correo>.» (o solo el correo, si no cabe) y sin las notas de abajo.
 */
async function mandadoA(page: Page, codigo: Locator, correo: string) {
  if (esComputadora(page)) return expect(codigo.getByText(`Lo mandamos a ${correo}. Se confirma solo al sexto número.`)).toBeVisible();
  const renglon = codigo.locator('[data-correo-mandado]');
  await expect(renglon).toBeVisible();
  await expect(renglon).toContainText(correo);
}

/** Pidió otro código: en computadora, «Te mandamos un código nuevo.» bajo las casillas; en celular y tableta, el renglón de arriba. */
const otroMandado = (page: Page, codigo: Locator) =>
  expect(codigo.getByText(esComputadora(page) ? 'Te mandamos un código nuevo.' : 'Te mandamos otro. Búscalo en Spam.')).toBeVisible();

/** «Mientras, sigues entrando con <correo>.»: solo en la ventana de computadora (en celular y tableta se quitó, `i-cor-*`). */
const mientras = (page: Page, hoja: Locator, correo: string) => {
  const nota = hoja.getByText(`Mientras, sigues entrando con ${correo}.`);
  return esComputadora(page) ? expect(nota).toBeVisible() : expect(nota).toBeHidden();
};

/** Otro aparato (otro navegador, sin la sesión del primero): entra con ese correo y espera a salir de Entrar. */
async function otroAparato(browser: Browser, info: TestInfo, correo: string): Promise<Page> {
  const { viewport, baseURL, userAgent } = info.project.use;
  const otra = await browser.newPage({ viewport, baseURL, userAgent });
  await visit(otra, '/entrar');
  await pedirCodigo(otra, correo);
  await escribirCodigo(otra);
  return otra;
}

const tusDatos = (page: Page) => page.locator('section[aria-label="Tus datos"]');
const tarjetaSalud = (page: Page) => page.locator('section[aria-label="Tu salud"]');
const aviso = (page: Page) => page.locator('[data-aviso]');

/** Abre «Cambiar correo», escribe el correo nuevo y pide el código. Devuelve la hoja. */
async function pedirCambio(page: Page, nuevo: string): Promise<Locator> {
  if ((await page.getByRole('dialog').count()) === 0) await page.getByRole('button', { name: 'Cambiar correo' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByLabel('Tu correo nuevo').fill(nuevo);
  await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
  return hoja;
}

/** Tu salud: la página en celular; en computadora, la ventana sobre Mis datos. */
const tuSaludDe = (page: Page) => (esComputadora(page) ? page.getByRole('dialog', { name: 'Tu salud' }) : page.locator('main'));
const lesionDe = (tuSalud: Locator) => tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });

/**
 * En Tu salud ya abierta: «Sí», cuál, el permiso y «Guardar». Espera el aviso. El embarazo también se contesta siempre
 * (2026-12-12): si viene sin contestar (después de borrar), «No».
 */
async function guardarLesion(page: Page, cual: string) {
  const tuSalud = tuSaludDe(page);
  await lesionDe(tuSalud).getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill(cual);
  const embarazo = tuSalud.getByRole('group', { name: '¿Estás embarazada?' });
  if ((await embarazo.locator('[aria-pressed="true"]').count()) === 0) await embarazo.getByRole('button', { name: 'No' }).click();
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(aviso(page).filter({ hasText: GUARDADA })).toBeVisible();
}

/** Desde Mis datos, abre Tu salud con la liga de su tarjeta («Llenarlo» o «Actualizar»; el lector oye «… tu salud»). */
async function abrirTuSalud(page: Page) {
  await tarjetaSalud(page).getByRole('link').click();
  if (esComputadora(page)) await expect(page.getByRole('dialog', { name: 'Tu salud' })).toBeVisible();
  else await expect(page).toHaveURL(/\/cuenta\/salud$/);
}

/**
 * Anota cada aviso de «Listo» en el momento en que entra a la página: su texto, si su región (`role="status"`) estaba
 * escondida para el lector de pantalla (dentro de algo con `aria-hidden` o `inert`) y cuántos avisos había a la vez.
 */
async function espiarAvisos(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { avisosVistos: { texto: string; escondido: boolean; aLaVez: number }[] };
    w.avisosVistos = [];
    const vistos = new WeakSet<Element>();
    new MutationObserver(() => {
      const todos = document.querySelectorAll('[data-aviso]');
      for (const a of todos) {
        if (vistos.has(a)) continue;
        vistos.add(a);
        const region = a.closest('[role="status"]');
        w.avisosVistos.push({ texto: a.querySelector('span')?.textContent ?? '', escondido: !region || !!region.closest('[aria-hidden="true"], [inert]'), aLaVez: todos.length });
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}
const avisosVistos = (page: Page) => page.evaluate(() => (window as unknown as { avisosVistos: { texto: string; escondido: boolean; aLaVez: number }[] }).avisosVistos);

// ───────────────────────── El cambio de correo ─────────────────────────

// Caso 14. Pide el código para un correo y, antes de escribirlo, otra persona crea su cuenta con ese mismo correo
// (lo escribió mal y era de alguien más, o una amiga se le adelantó). Al confirmar no cambia nada, lo dice junto al
// código y le da cómo escribirle al estudio. Su correo de siempre sigue siendo el suyo.
test('cambiar el correo: si otra cuenta se queda con ese correo antes de confirmar, lo dice, ofrece «Escríbenos» y no cambia nada', async ({ page, browser }, info) => {
  const antes = await alumnaLista(page, 'casos-ganan');
  await visit(page, '/cuenta/datos');
  const nuevo = correoDe(page, 'casos-ganan-nuevo');
  const hoja = await pedirCambio(page, nuevo);
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  await expect(codigo).toBeVisible();

  const otra = await otroAparato(browser, info, nuevo);
  await expect(otra.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  await otra.close();

  await codigo.getByLabel('Tu código de 6 números').fill(CODIGO);
  await expect(codigo.getByRole('alert').filter({ hasText: TOMADO })).toBeVisible();
  const wa = codigo.getByRole('link', { name: 'Escríbenos' });
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=Hola%2C%20soy%20Renata%20Sol%C3%ADs\.%20Quiero%20cambiar%20mi%20correo/);
  await expect(wa).toHaveAttribute('target', '_blank');
  // A1 del C8: el lector sabe que se abre en WhatsApp.
  await expect(wa).toHaveAccessibleName('Escríbenos (se abre en WhatsApp)');
  // No es un código muerto: no hay que pedir otro, hay que escribir otro correo.
  await expect(codigo.getByLabel('Tu código de 6 números')).toBeEnabled();
  await mientras(page, codigo, antes);
  await codigo.getByRole('button', { name: 'Escribir otro correo' }).click();
  await expect(hoja.getByLabel('Tu correo nuevo')).toHaveValue(nuevo);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(aviso(page)).toHaveCount(0);
  await expect(tusDatos(page).getByText(antes)).toBeVisible();
  // Y sigue siendo así al volver a leer.
  await visit(page, '/cuenta/datos');
  await expect(tusDatos(page).getByText(antes)).toBeVisible();
});

// Revisión de la 1a de la 4c, punto 1: sin señal no se supo si era el bueno. El mismo código, pegado otra vez, se manda.
test('cambiar el correo: sin internet al confirmar, el mismo código pegado otra vez sí se manda', async ({ page, context }) => {
  await alumnaLista(page, 'casos-sin-red');
  await visit(page, '/cuenta/datos');
  const nuevo = correoDe(page, 'casos-sin-red-nuevo');
  await pedirCambio(page, nuevo);
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  const casillas = codigo.getByLabel('Tu código de 6 números');
  await expect(casillas).toBeEnabled();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((t) => navigator.clipboard.writeText(t), CODIGO);
  await context.setOffline(true);
  try {
    await casillas.fill(CODIGO);
    await expect(codigo.getByRole('alert').filter({ hasText: 'Parece que no hay internet.' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await expect(casillas).toHaveValue(CODIGO);
  await casillas.focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tusDatos(page).getByText(nuevo)).toBeVisible();
});

// Casos 15 a 18, con una sola alumna (el tope cuenta los códigos de toda la prueba: 5 por alumna cada 15 minutos).
test('cambiar el correo: el código agotado, pedir otro, su otro aparato y el tope de códigos', async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const antes = await alumnaLista(page, 'casos-codigo');
  const nuevo = correoDe(page, 'casos-codigo-nuevo');
  // Su otro aparato, con la sesión abierta desde antes.
  const otra = await otroAparato(browser, info, antes);
  await cerrarCreaTuContrasena(otra);
  await otra.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await visit(otra, '/cuenta/datos');
  await expect(tusDatos(otra).getByText(antes)).toBeVisible();
  await visit(page, '/cuenta/datos');

  // Caso 15. Lo escribe con mayúsculas y espacios (el teclado del celular pone la primera en mayúscula y un espacio al
  // autocompletar): es el mismo correo, en minúsculas, en lo que dice la hoja y en lo que se guarda.
  await pedirCambio(page, `  ${nuevo.toUpperCase()} `);
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  await mandadoA(page, codigo, nuevo);
  const casillas = codigo.getByLabel('Tu código de 6 números');

  await test.step('caso 16: tres códigos equivocados y, al cuarto intento, el código ya no sirve aunque sea el bueno', async () => {
    for (const malo of ['111111', '222222', '333333']) {
      await casillas.fill(malo);
      await expect(codigo.getByRole('alert').filter({ hasText: NO_COINCIDE })).toBeVisible();
      await expect(casillas).toBeEnabled();
    }
    await casillas.fill(CODIGO);
    await expect(codigo.getByRole('alert').filter({ hasText: YA_NO_SIRVE })).toBeVisible();
    // Las casillas se apagan y lo único que queda es pedir otro: el foco va a ese botón.
    await expect(casillas).toBeDisabled();
    await expect(codigo.getByRole('button', { name: 'Enviarme otro código' })).toBeFocused();
    await expect(codigo.getByText(/^Reenviar en/)).toHaveCount(0);
    // Y no cambió nada: su otro aparato sigue viendo el correo de siempre.
    await visit(otra, '/cuenta/datos');
    await expect(tusDatos(otra).getByText(antes)).toBeVisible();
  });

  await test.step('caso 16: «Enviarme otro código» la saca del atasco y con el código nuevo cambia el correo', async () => {
    await codigo.getByRole('button', { name: 'Enviarme otro código' }).click();
    await otroMandado(page, codigo);
    await expect(casillas).toBeEnabled();
    await expect(casillas).toHaveValue('');
    await expect(codigo.getByText(/^Reenviar en 0:\d\d$/)).toBeVisible();
    await casillas.fill(CODIGO);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(aviso(page).filter({ hasText: esComputadora(page) ? `Listo. Desde ahora entras con ${nuevo}.` : 'Listo: cambiamos tu correo.' })).toBeVisible();
    await expect(tusDatos(page).getByText(nuevo)).toBeVisible();
  });

  await test.step('caso 17: su otro aparato sigue dentro, en la misma cuenta, y ya dice el correo nuevo', async () => {
    await visit(otra, '/cuenta/datos');
    await expect(otra).toHaveURL(/\/cuenta\/datos$/);
    await expect(tusDatos(otra).getByText(nuevo)).toBeVisible();
    await expect(tusDatos(otra).getByText(antes)).toHaveCount(0);
    // La hoja de cambiar correo de ese aparato ya parte del nuevo.
    await otra.getByRole('button', { name: 'Cambiar correo' }).click();
    if (esComputadora(otra)) await expect(otra.getByRole('dialog').getByText(`Mientras, sigues entrando con ${nuevo}.`)).toBeVisible();
    else await expect(otra.getByRole('dialog', { name: 'Tu correo nuevo' })).toBeVisible();
    await otra.close();
  });

  await test.step('caso 18: al sexto código en 15 minutos, pide esperar junto al campo y no pasa al código', async () => {
    // El aviso de «Listo» ya se fue solo o se quita al abrir la hoja (caso 28): no hay que cerrarlo.
    // Ya van 2 códigos (el primero y el reenvío). Tres más, cada uno a otro correo.
    for (let i = 3; i <= 5; i++) {
      const hoja = await pedirCambio(page, correoDe(page, `casos-tope-${i}`));
      await expect(page.getByRole('dialog', { name: 'Escribe tu código.' })).toBeVisible();
      await hoja.getByRole('button', { name: 'Escribir otro correo' }).click();
    }
    const hoja = await pedirCambio(page, correoDe(page, 'casos-tope-6'));
    await expect(hoja.getByText(TOPE)).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Tu correo nuevo' })).toBeVisible();
    await expect(hoja.getByLabel('Tu correo nuevo')).toHaveAttribute('aria-invalid', 'true');
    // Su correo sigue siendo el que confirmó.
    await page.keyboard.press('Escape');
    await expect(tusDatos(page).getByText(nuevo)).toBeVisible();
  });
});

// Caso 19. Un correo largo no cabe en un renglón y no tiene dónde partirse (los navegadores no parten en el punto ni en
// la arroba). Rompía (arreglado el 2026-12-05):
//  - en el aviso «Listo. Desde ahora entras con <correo>.» el correo pasaba por encima de la ✕ y, en celular, se
//    cortaba en la orilla de la pantalla (a 390 px desde unas 36 letras; a 1440, desde unas 49). Ahora el texto del
//    aviso parte donde haga falta (src/components/alumna/aviso-listo.tsx);
//  - en la hoja «Escribe tu código.», «Lo mandamos a <correo>…» se salía de la hoja, que quedaba con desplazamiento a
//    los lados (con 59 letras, en los dos anchos). Ahora el correo se parte antes de la arroba y, si no basta, donde
//    haga falta, como el renglón «Correo» de Mis datos (src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx).
// También se miran, ya con el correo largo, «Mientras, sigues entrando con…» y la tarjeta de Mis datos.
test('con un correo largo, el aviso de «Listo», la hoja del código y Mis datos no se desbordan', async ({ page }) => {
  await alumnaLista(page, 'casos-largo');
  await visit(page, '/cuenta/datos');
  const ancho = esComputadora(page) ? 'c' : 't';
  const cabe = (l: Locator) => l.evaluate((e) => e.scrollWidth - e.clientWidth);
  /** Lo de adentro no pasa de la orilla derecha de `caja` (lo que esconde `overflow` no cuenta en `scrollWidth`). */
  const dentro = (hijo: Locator, caja: Locator) =>
    Promise.all([hijo.evaluate((e) => e.getBoundingClientRect().right), caja.evaluate((e) => e.getBoundingClientRect().right)]).then(([h, c]) => Math.round(h - c));
  const largos = [`ana.sofia.martinez.lopez01.${ancho}@prueba.mx`, `maria.fernanda.gonzalez.hernandez.${ancho}@correodelaempresa.prueba.mx`];
  for (const nuevo of largos) {
    await pedirCambio(page, nuevo);
    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await expect(codigo).toBeVisible();
    await mandadoA(page, codigo, nuevo);
    // La hoja no se desplaza a los lados.
    expect.soft(await cabe(codigo), `la hoja con ${nuevo}`).toBeLessThanOrEqual(0);
    await codigo.getByLabel('Tu código de 6 números').fill(CODIGO);
    // En celular y tableta el aviso ya no lleva el correo (`h-av-cor-*` de la 4c): «Listo: cambiamos tu correo.».
    await expect(aviso(page).filter({ hasText: esComputadora(page) ? nuevo : 'Listo: cambiamos tu correo.' })).toBeVisible();
    // El texto del aviso cabe en su lugar: no se sale de la tarjeta, ni la tarjeta de la pantalla.
    const texto = aviso(page).locator('span').first();
    expect.soft(await cabe(texto), `el aviso con ${nuevo}`).toBeLessThanOrEqual(0);
    expect.soft(await dentro(texto, aviso(page)), `el aviso con ${nuevo}, en su tarjeta`).toBeLessThanOrEqual(-14);
    expect.soft(await aviso(page).evaluate((e) => e.getBoundingClientRect().right), `el aviso con ${nuevo}, en la pantalla`).toBeLessThanOrEqual(page.viewportSize()!.width);
    // Mis datos, con el correo largo en su renglón.
    await expect(tusDatos(page).getByText(nuevo)).toBeVisible();
    expect.soft(await dentro(tusDatos(page).getByText(nuevo), tusDatos(page)), `Mis datos con ${nuevo}`).toBeLessThanOrEqual(0);
    // Se va solo: el siguiente empieza sin aviso.
    await expect(aviso(page)).toHaveCount(0, { timeout: AVISO_DURA_MS + 2000 });
  }
  // «Mientras, sigues entrando con <el largo>.», en los dos pasos de la hoja (solo en computadora: en celular y tableta se quitó).
  const largo = largos[1];
  await page.getByRole('button', { name: 'Cambiar correo' }).click();
  const hoja = page.getByRole('dialog', { name: 'Tu correo nuevo' });
  await mientras(page, hoja, largo);
  expect.soft(await cabe(hoja), 'la hoja del correo nuevo').toBeLessThanOrEqual(0);
  await pedirCambio(page, correoDe(page, 'casos-largo-otro'));
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  await mientras(page, codigo, largo);
  expect.soft(await cabe(codigo), 'la hoja del código con «Mientras…»').toBeLessThanOrEqual(0);
  // Y la página no quedó más ancha que la pantalla.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// Revisión del 2026-12-05 al arreglo del caso 19: un correo normal no se parte. Si no cabe al final del renglón, baja
// entero al siguiente (como `correo-cel` del dibujo); solo uno que no cabe en un renglón se parte, antes de la arroba si
// se puede. Se mira en la hoja del código («Lo mandamos a…»), el aviso de «Listo» y «Mientras, sigues entrando con…»;
// en el renglón «Correo» de Mis datos, que va solo o partido justo antes de la arroba.
test('un correo normal se queda entero, en un solo renglón, en la hoja del código, el aviso, «Mientras…» y Mis datos', async ({ page }) => {
  await alumnaLista(page, 'casos-entero');
  await visit(page, '/cuenta/datos');
  // Los mismos largos en los dos anchos; en computadora cambia la primera letra (cada correo es de una sola cuenta).
  const comun = (c: string) => (esComputadora(page) ? `x${c.slice(1)}` : c);
  /** El texto de `l`, renglón por renglón (cada letra con su altura en la pantalla). */
  const lineas = (l: Locator) =>
    l.evaluate((e) => {
      const out = new Map<number, string>();
      const textos = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      const r = document.createRange();
      for (let t = textos.nextNode(); t; t = textos.nextNode()) {
        for (let i = 0; i < (t.textContent ?? '').length; i++) {
          r.setStart(t, i);
          r.setEnd(t, i + 1);
          const top = Math.round(r.getBoundingClientRect().top);
          out.set(top, (out.get(top) ?? '') + t.textContent![i]);
        }
      }
      return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    });
  const renglones = async (l: Locator) => (await lineas(l)).length;
  for (const correo of ['sofia.martinez@prueba.mx', 'valeria.hernandez1@prueba.mx', 'karla.rdz.01@prueba.mx'].map(comun)) {
    await pedirCambio(page, correo);
    const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
    await mandadoA(page, codigo, correo);
    // En computadora el renglón de celular está en la página, escondido: se mira el que se ve.
    const enCodigo = esComputadora(page) ? codigo.getByText(correo, { exact: true }).filter({ visible: true }) : codigo.locator('[data-correo-mandado]');
    expect.soft(await renglones(enCodigo), `«Lo mandamos a…» con ${correo}`).toBe(1);
    await codigo.getByLabel('Tu código de 6 números').fill(CODIGO);
    // En computadora el aviso lleva el correo, en un renglón. En celular y tableta ya no lo lleva (`h-av-cor-*` de la 4c).
    if (esComputadora(page)) {
      const enAviso = aviso(page).getByText(correo, { exact: true });
      await expect(enAviso).toBeVisible();
      expect.soft((await lineas(enAviso)).length, `el aviso con ${correo}`).toBe(1);
    } else {
      await expect(aviso(page).filter({ hasText: 'Listo: cambiamos tu correo.' })).toBeVisible();
      await expect(aviso(page).getByText(correo)).toHaveCount(0);
    }
    await expect(tusDatos(page).getByText(correo, { exact: true })).toBeVisible();
    // En Mis datos el correo va solo en su renglón: en celular, si no cabe junto a «Cambiar», se parte justo antes de la
    // arroba (mas-2f.css), nunca a la mitad.
    const enDatos = await lineas(tusDatos(page).getByText(correo, { exact: true }));
    expect.soft(enDatos.length === 1 || (enDatos.length === 2 && enDatos[1].startsWith('@')), `Mis datos con ${correo}: ${enDatos.join(' | ')}`).toBe(true);
    // «Mientras, sigues entrando con…», ya con este correo (solo en computadora).
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await mientras(page, hoja, correo);
    if (esComputadora(page)) expect.soft(await renglones(hoja.getByText(correo, { exact: true })), `«Mientras…» con ${correo}`).toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

// Caso 19b. Con el código agotado toca «Enviarme otro código»: el botón desaparece y el foco vuelve a las casillas para
// escribir el nuevo. Rompía (arreglado el 2026-12-05): el foco llegaba a las casillas y unos 10 ms después lo recogía la
// hoja entera (al quitarse el botón que lo tenía, Base UI lo reclama): con teclado había que tabular y en celular no se
// abría el teclado. Ahora `reenviar` pinta de una vez y enfoca las casillas (src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx).
test('con el código agotado, al pedir otro el foco vuelve a las casillas', async ({ page }) => {
  await alumnaLista(page, 'casos-foco');
  await visit(page, '/cuenta/datos');
  await pedirCambio(page, correoDe(page, 'casos-foco-nuevo'));
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  const casillas = codigo.getByLabel('Tu código de 6 números');
  for (const malo of ['111111', '222222', '333333']) {
    await casillas.fill(malo);
    await expect(codigo.getByRole('alert').filter({ hasText: NO_COINCIDE })).toBeVisible();
  }
  await casillas.fill(CODIGO);
  await expect(codigo.getByRole('alert').filter({ hasText: YA_NO_SIRVE })).toBeVisible();
  await codigo.getByRole('button', { name: 'Enviarme otro código' }).click();
  await otroMandado(page, codigo);
  await expect(casillas).toBeEnabled();
  await expect(casillas).toBeFocused();
  // Y se queda ahí: la hoja no lo reclama un instante después.
  await page.waitForTimeout(300);
  await expect(casillas).toBeFocused();
});

// Tras un código equivocado el foco vuelve a las casillas, con los números seleccionados: al escribir, el primero los
// reemplaza. Rompía en aparatos lentos (lo destapó la CI el 2026-12-09, foto 2f-correo-2-mal): el foco se pedía en un
// requestAnimationFrame que a veces llegaba con las casillas aún deshabilitadas. Aquí ese frame llega siempre antes de que
// React pinte: si alguien vuelve a pedirlo así, la prueba falla (como en Entrar, entrar.alumna.ts).
test('cambiar el correo: tras un código equivocado el foco vuelve a las casillas, con los números seleccionados', async ({ page }) => {
  await alumnaLista(page, 'casos-foco-mal');
  await visit(page, '/cuenta/datos');
  await pedirCambio(page, correoDe(page, 'casos-foco-mal-nuevo'));
  const codigo = page.getByRole('dialog', { name: 'Escribe tu código.' });
  await expect(codigo).toBeVisible();
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (!String(cb).includes('codigo')) return raf(cb);
      queueMicrotask(() => cb(performance.now()));
      return 0;
    };
  });
  const casillas = codigo.getByLabel('Tu código de 6 números');
  await casillas.fill(String(CODIGO) === '111111' ? '222222' : '111111');
  await expect(codigo.getByRole('alert').filter({ hasText: NO_COINCIDE })).toBeVisible();
  await expect(casillas).toBeFocused();
  expect(await casillas.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 6]);
});

// ───────────────────────── Borrar los datos de salud ─────────────────────────

// Caso 20. Lo que promete la pregunta («No se pueden recuperar»), mirado como lo vive ella: después de borrar, la
// lesión no vuelve a salir por ningún lado (ni con «atrás» y «adelante» del navegador, que enseñan lo que ya se
// había cargado, ni al recargar), y al llenarla otra vez empieza en blanco, con un permiso nuevo.
test('Tu salud: después de borrar, la lesión no regresa con «atrás», «adelante» ni al recargar, y se puede llenar otra vez', async ({ page }) => {
  await alumnaLista(page, 'casos-salud');
  const cel = !esComputadora(page);
  const tuSalud = tuSaludDe(page);
  await visit(page, '/cuenta/datos');
  await abrirTuSalud(page);
  await guardarLesion(page, 'Rodilla derecha');

  if (cel) {
    await test.step('«atrás» después de guardar: Mis datos ya dice que dio su permiso', async () => {
      await page.goBack();
      await expect(page).toHaveURL(/\/cuenta\/datos$/);
      await expect(tarjetaSalud(page).getByText(/^Nos diste tu permiso el/)).toBeVisible();
      await expect(tarjetaSalud(page).getByRole('link', { name: 'Actualizar tu salud', exact: true })).toBeVisible();
      // El aviso era de la otra página: no la sigue.
      await expect(aviso(page)).toHaveCount(0);
      await page.goForward();
      await expect(page).toHaveURL(/\/cuenta\/salud$/);
      await expect(aviso(page)).toHaveCount(0);
    });
  } else {
    await abrirTuSalud(page);
  }
  await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');

  await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
  await page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' }).getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(aviso(page).filter({ hasText: borrada(page) })).toBeVisible();
  // Un solo aviso: el de «guardamos» de antes no se queda junto al de «borramos».
  await expect(aviso(page)).toHaveCount(1);

  if (cel) {
    await test.step('«atrás» y «adelante» después de borrar: ni el permiso ni la lesión', async () => {
      await expect(tuSalud.getByText(/^Borraste tus datos de salud el/)).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/cuenta\/datos$/);
      await expect(tarjetaSalud(page).getByText('Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.')).toBeVisible();
      await expect(tarjetaSalud(page).getByText(/Nos diste tu permiso/)).toHaveCount(0);
      await page.goForward();
      await expect(page).toHaveURL(/\/cuenta\/salud$/);
    });
  } else {
    await expect(tarjetaSalud(page).getByText('Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.')).toBeVisible();
    await abrirTuSalud(page);
  }
  const sinLesion = async () => {
    await expect(tuSalud.getByText(/^Borraste tus datos de salud el/)).toBeVisible();
    await expect(lesionDe(tuSalud).getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'false');
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('Rodilla derecha');
    await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toHaveCount(0);
  };
  await sinLesion();

  await test.step('al recargar sigue borrado', async () => {
    await visit(page, '/cuenta/datos');
    await expect(tarjetaSalud(page).getByText('Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.')).toBeVisible();
    await abrirTuSalud(page);
    await sinLesion();
  });

  await test.step('la llena otra vez: empieza en blanco, pide el permiso de nuevo y guarda lo nuevo', async () => {
    await lesionDe(tuSalud).getByRole('button', { name: 'Sí' }).click();
    // El campo nace vacío: no trae lo que borró.
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('');
    await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).not.toBeChecked();
    await guardarLesion(page, 'Hombro izquierdo');
    if (!cel) await abrirTuSalud(page);
    await expect(tuSalud.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
    await expect(tuSalud.getByText(/Borraste tus datos de salud/)).toHaveCount(0);
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Hombro izquierdo');
    await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toBeVisible();
  });
});

// En computadora, si abre Tu salud justo después de guardar, antes de que llegue lo que Mis datos vuelve a leer (en un
// aparato lento tarda), la ventana salía con lo de antes: vacía, sin «Nos diste tu permiso» (lo destapó la CI el
// 2026-12-09, en el caso 20 y el 21). Aquí lo leído tarda 3 s: la ventana tiene que salir con lo recién guardado.
test('Tu salud en computadora: abierta antes de que llegue lo leído otra vez, sale con lo recién guardado', async ({ page }) => {
  test.skip(!esComputadora(page), 'En celular Tu salud es su propia página: se lee al abrirla');
  await alumnaLista(page, 'casos-salud-lenta');
  const tuSalud = tuSaludDe(page);
  await visit(page, '/cuenta/datos');
  await abrirTuSalud(page);
  await page.route('**/cuenta/datos*', async (route) => {
    if (route.request().headers()['rsc']) await new Promise((ok) => setTimeout(ok, 3000));
    await route.continue();
  });
  await guardarLesion(page, 'Hombro izquierdo');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await abrirTuSalud(page);
  await expect(tuSalud.getByText(/^Nos diste tu permiso el/)).toBeVisible();
  await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Hombro izquierdo');
  await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toBeVisible();
});

// Caso 21. Tiene la pregunta de borrar abierta y, desde otro aparato, cierra todas sus sesiones (o la sesión venció).
// «Sí, borrar» ya no puede borrar: no debe decir «Borramos tus datos de salud», y al entrar de nuevo sus datos siguen
// ahí, con «Borrar mis datos de salud» a la mano.
test('Tu salud: con la sesión cerrada desde otro aparato, «Sí, borrar» no dice que borró y la manda a entrar; sus datos siguen', async ({ page, browser }, info) => {
  test.setTimeout(120_000);
  const correo = await alumnaLista(page, 'casos-sesion');
  const tuSalud = tuSaludDe(page);
  await visit(page, '/cuenta/datos');
  await abrirTuSalud(page);
  await guardarLesion(page, 'Rodilla derecha');
  if (esComputadora(page)) await abrirTuSalud(page);
  await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
  const pregunta = page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' });
  await expect(pregunta).toBeVisible();

  const otra = await otroAparato(browser, info, correo);
  await cerrarCreaTuContrasena(otra);
  await otra.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await visit(otra, '/cuenta/datos');
  await otra.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
  await expect(otra).toHaveURL(/\/entrar$/);
  await otra.close();

  await pregunta.getByRole('button', { name: 'Sí, borrar' }).click();
  await expect(page).toHaveURL(/\/entrar/);
  await expect(page.getByText(borrada(page))).toHaveCount(0);

  // Entra otra vez: no se borró nada.
  await pedirCodigo(page, correo);
  // Sin «Crea tu contraseña»: se le ofreció (y cerró) en el otro aparato, y la oferta se hace una sola vez.
  await escribirCodigo(page);
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await visit(page, '/cuenta/datos');
  // La hoja se abre un cuadro después de hidratar: primero la página entera (sin su «Cargando» y con Tu salud) y dos cuadros
  // más, y entonces se ve que no salió.
  await sinHuesos(page);
  await expect(tarjetaSalud(page).getByText(/^Nos diste tu permiso el/)).toBeVisible();
  await page.evaluate(() => new Promise((listo) => requestAnimationFrame(() => requestAnimationFrame(listo))));
  await expect(page.getByRole('dialog', { name: 'Crea tu contraseña.' })).toHaveCount(0);
  await abrirTuSalud(page);
  await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');
  await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toBeVisible();
});

// ───────────────────────── Los avisos de «Listo» ─────────────────────────

// Casos 22 a 25, con una sola alumna.
test('el aviso de «Listo»: uno a la vez, se lee al aparecer, se cierra con una hoja abierta y no regresa al volver a la página', async ({ page }) => {
  await alumnaLista(page, 'casos-aviso');
  await visit(page, '/cuenta/datos');
  await espiarAvisos(page);
  const guardarNombre = async (nombre: string) => {
    await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
    await hoja.getByLabel('Nombre', { exact: true }).fill(nombre);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(tusDatos(page).getByText(`${nombre} Solís`)).toBeVisible();
  };

  await test.step('caso 22: un aviso tras otro (el mismo texto dos veces y luego otro): siempre uno solo, el último', async () => {
    await guardarNombre('Renata Uno');
    await expect(aviso(page).filter({ hasText: 'Listo: cambiamos tu nombre.' })).toBeVisible();
    await guardarNombre('Renata Dos');
    await expect(aviso(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Cambiar cumpleaños' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu cumpleaños' });
    await hoja.getByLabel('Mes').selectOption('05');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(aviso(page).filter({ hasText: 'Listo: cambiamos tu cumpleaños.' })).toBeVisible();
    await expect(aviso(page)).toHaveCount(1);
    await avisoArriba(page);
  });

  await test.step('caso 23: el lector de pantalla lo dice: cada aviso entró a una región viva que no estaba escondida', async () => {
    const vistos = await avisosVistos(page);
    // El segundo «cambiamos tu nombre» es un aviso nuevo (se vuelve a decir), no el mismo de antes.
    expect(vistos.map((v) => v.texto)).toEqual(['Listo: cambiamos tu nombre.', 'Listo: cambiamos tu nombre.', 'Listo: cambiamos tu cumpleaños.']);
    // Sale mientras la hoja todavía se está yendo (Base UI la deja 500 ms): la página ya no está escondida para el lector.
    expect(vistos.filter((v) => v.escondido)).toEqual([]);
    expect(vistos.every((v) => v.aLaVez === 1)).toBe(true);
    // La región es `role="status"` (se dice sin quitarle el turno a lo demás) y dentro no hay nada que tocar.
    await expect(page.locator('[role="status"]').filter({ has: aviso(page) })).toHaveCount(1);
    await expect(aviso(page).locator('a, button')).toHaveCount(0);
  });

  // Desde el 2026-12-05, abrir otra hoja quita el aviso de antes (caso 28): ya no queda un aviso encima de la hoja que
  // se pueda tocar por error. Antes esta prueba miraba que su ✕ lo cerrara a él y no a la hoja.
  await test.step('caso 24: con el aviso arriba abre otra hoja: el aviso se quita y la hoja queda sola', async () => {
    await expect(aviso(page)).toBeVisible();
    await page.getByRole('button', { name: 'Cambiar celular' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu celular' });
    await expect(hoja).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(aviso(page)).toHaveCount(0);
  });

  await test.step('caso 25: se va a otra pantalla con el aviso abierto y regresa con «atrás»: el aviso no vuelve a salir', async () => {
    await guardarNombre('Renata Tres');
    await expect(aviso(page)).toBeVisible();
    // Por el menú (la barra de abajo en celular, el de un lado en computadora), que el aviso no tapa.
    await page.getByRole('navigation', { name: 'Secciones' }).filter({ visible: true }).getByRole('link', { name: 'Paquetes' }).click();
    await expect(page).toHaveURL(/\/paquetes$/);
    await expect(aviso(page)).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    await expect(tusDatos(page).getByText('Renata Tres Solís')).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
  });
});

// Caso 26. En celular el aviso salía a 14 px de arriba, justo encima de la ✕ que regresa, y hasta que se iba (a los 6
// segundos, src/components/alumna/aviso-listo.tsx) la única salida de la pantalla no se podía tocar. Desde D-60 va bajo la
// cabecera: se va solo igual, y la ✕ responde aunque el aviso siga a la vista.
test('en celular, el aviso de «Listo» se va solo y nunca tapa la ✕ que regresa', async ({ page }) => {
  test.skip(esComputadora(page), 'Solo en celular');
  await alumnaLista(page, 'casos-tapa');
  await visit(page, '/cuenta/salud');
  await guardarLesion(page, 'Rodilla derecha');
  await avisoArriba(page);
  // Con el aviso a la vista, la ✕ se puede tocar (Playwright no da el clic si algo la tapa).
  const regresar = page.getByRole('link', { name: 'Regresar a Mis datos' });
  await regresar.click({ trial: true, timeout: 1000 });
  await expect(aviso(page)).toBeVisible();
  // Sin cerrarlo, se va solo.
  await expect(aviso(page)).toHaveCount(0, { timeout: AVISO_DURA_MS + 2000 });
  await regresar.click({ timeout: 3000 });
  await expect(page).toHaveURL(/\/cuenta\/datos$/);
});

// El aviso que se va solo (2026-12-05): mientras el cursor está encima, se queda (WCAG 2.2.1); al salir sigue su cuenta.
// Desde el 2026-12-11 no lleva ✕: mide un renglón (40 px en computadora, 4c `e-av-*`) y no tapa el primer «Cambiar» de
// Mis datos.
test('el aviso de «Listo» se queda mientras el cursor está en él, y luego se va solo', async ({ page }) => {
  test.skip(!esComputadora(page), 'En celular no hay cursor');
  test.setTimeout(90_000);
  await alumnaLista(page, 'casos-se-va');
  await visit(page, '/cuenta/datos');
  const guardarNombre = async (nombre: string) => {
    await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
    const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
    await hoja.getByLabel('Nombre', { exact: true }).fill(nombre);
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(aviso(page)).toBeVisible();
  };

  await guardarNombre('Renata Cursor');
  expect((await aviso(page).boundingBox())!.height).toBe(40);
  await aviso(page).hover();
  await page.waitForTimeout(AVISO_DURA_MS + 1000);
  await expect(aviso(page)).toBeVisible();
  await page.mouse.move(5, page.viewportSize()!.height - 5);
  await expect(aviso(page)).toHaveCount(0, { timeout: AVISO_DURA_MS + 2000 });
});

// Caso 27. En computadora el aviso va bajo el título y al centro de la columna: no tapa la letra de nada que se toque en
// Mis datos (con la ✕ medía 62 y tapaba la «C» del primer «Cambiar»). Se mide la letra, no los 44 px de alto del toque.
test('en computadora, el aviso de «Listo» no tapa la letra de ningún botón ni liga de Mis datos', async ({ page }) => {
  test.skip(!esComputadora(page), 'Solo en computadora');
  await alumnaLista(page, 'casos-tapa-compu');
  await visit(page, '/cuenta/datos');
  await abrirTuSalud(page);
  await guardarLesion(page, 'Rodilla derecha');
  await avisoArriba(page);
  const tapados = await page.evaluate(() => {
    const a = document.querySelector('[data-aviso]')!;
    const out: string[] = [];
    for (const el of document.querySelectorAll('a, button, input, select, textarea')) {
      if (a.contains(el)) continue;
      const letra = document.createRange();
      letra.selectNodeContents(el.querySelector(':scope > span:not(.sr-only)') ?? el);
      const caja = letra.getBoundingClientRect();
      // Lo que se ve es la letra: la mayúscula de Outfit mide 0.7 de su tamaño; lo demás de la caja es aire.
      const aire = Math.max(0, (caja.height - parseFloat(getComputedStyle(el).fontSize) * 0.7) / 2);
      const r = { left: caja.left, right: caja.right, top: caja.top + aire, bottom: caja.bottom - aire, width: caja.width, height: caja.height };
      const t = a.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top) out.push((el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim());
    }
    return out;
  });
  expect(tapados).toEqual([]);
});

// Caso 28. Guarda su salud («Listo: guardamos lo de tu salud.» arriba), cambia algo y guarda otra vez, ahora sin
// internet. Rompía (arreglado el 2026-12-05): bajo el botón decía que no hay internet y arriba seguía «Listo: guardamos
// lo de tu salud.», aunque lo último NO se guardó. Ahora el aviso de antes se quita al volver a guardar (celular,
// src/app/alumna/(app)/cuenta/salud/salud-ruta.tsx) y al abrir otra hoja (computadora, la ventana de Tu salud,
// src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx).
test('si el siguiente guardado falla, no se queda arriba el «Listo» del anterior', async ({ page, context }) => {
  await alumnaLista(page, 'casos-miente');
  const tuSalud = tuSaludDe(page);
  await visit(page, '/cuenta/datos');
  await abrirTuSalud(page);
  await guardarLesion(page, 'Rodilla derecha');
  if (esComputadora(page)) await abrirTuSalud(page);
  // Ya con lo guardado a la vista (en celular el formulario se vuelve a montar al llegar lo leído de nuevo). El permiso ya
  // venía del alta: lo que prueba que se montó otra vez es la casilla, que nace sin marcar.
  await expect(tuSalud.getByText(/^Nos diste tu permiso el/)).toBeVisible();
  await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).not.toBeChecked();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla derecha y hombro');
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await context.setOffline(true);
  // El «Listo» de antes sigue a la vista justo antes de guardar (si se hubiera ido solo, esta prueba no probaría nada).
  // En computadora ya se quitó al volver a abrir la ventana de Tu salud: eso es parte del arreglo.
  if (esComputadora(page)) await expect(aviso(page)).toHaveCount(0);
  else await expect(aviso(page).filter({ hasText: GUARDADA })).toBeVisible();
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(tuSalud.locator('#salud-falla')).toBeVisible();
  await context.setOffline(false);
  await expect(aviso(page).filter({ hasText: GUARDADA })).toHaveCount(0);
});
