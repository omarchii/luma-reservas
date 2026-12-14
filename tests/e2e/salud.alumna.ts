import { expect, test, type Locator, type Page } from '@playwright/test';
import { ALUMNA, aireDelError, aireEntre, alumnaLista, avisoArriba, esComputadora, iconoDelError, letraGrande, revisarAccesibilidad, tomaElFoco, visit } from './alumna-helpers';

test('Tu salud: abre con lo del alta, guardarla con su permiso y borrarla', async ({ page, context }) => {
  await alumnaLista(page, 'salud');
  await visit(page, '/cuenta/datos');
  // Lo de salud ya no se salta en el alta: llega con su permiso. A13 del C8: a la vista dice «Actualizar»; el lector oye de qué es.
  await expect(page.getByRole('link', { name: /^Actualizar/ })).toHaveAccessibleName('Actualizar tu salud');
  await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();

  // En computadora, la ventana sobre Mis datos (sin navegar); en celular, su página.
  let tuSalud: Locator;
  if (esComputadora(page)) {
    tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
    await expect(tuSalud).toBeVisible();
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    expect((await tuSalud.boundingBox())!.width).toBe(540);
  } else {
    await expect(page).toHaveURL(/\/cuenta\/salud$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    tuSalud = page.locator('main');
  }
  await expect(tuSalud.getByText('Cuéntale a tu coach cómo llegas.')).toBeVisible();
  // Lo que guardó Conócete: «No», «No», su permiso con fecha y el contacto vacío.
  await expect(tuSalud.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
  await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toBeVisible();
  await revisarAccesibilidad(page);

  const lesion = tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
  await expect(lesion.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');
  await expect(tuSalud.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');
  await expect(tuSalud.getByLabel('Su nombre')).toHaveValue('');
  await lesion.getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla derecha');
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  // Se escribe sin lada, como en Mis datos: al guardar queda el número completo («+52 998 112 2244»).
  await tuSalud.getByLabel('Su celular').fill('998 112 2244');

  await test.step('sin la casilla no se guarda: el aviso del alta, a 10 px de la casilla', async () => {
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    const sinPermiso = tuSalud.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
    await expect(sinPermiso).toBeVisible();
    // La ventana de computadora crece 160 ms al salir el aviso (bloque 14, F1): se mide ya quieta.
    await expect.poll(() => page.evaluate(() => (document.querySelector<HTMLElement>('[role="dialog"]')?.style.height ?? '') === '')).toBe(true);
    // Desde el renglón de la casilla (su padre). En celular mide 44 (`.casilla{min-height:44px}`) y el texto ocupa dos
    // renglones; en la ventana de computadora, el aviso cuelga de la casilla (`i-avc-*`): el renglón mide lo que su cuadro
    // (24) o lo que su texto, si toma dos renglones.
    const renglon = tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ }).locator('..');
    const texto = renglon.locator('label:not([aria-hidden])');
    const altoTexto = Math.round((await texto.boundingBox())!.height);
    expect(Math.round((await renglon.boundingBox())!.height)).toBe(esComputadora(page) ? Math.max(24, altoTexto) : 44);
    expect(await aireEntre(renglon, sinPermiso)).toBe(10);
    // La liga «Aviso de privacidad», como el alta, y nunca partida en dos renglones (un renglón de 21 de alto).
    const liga = texto.getByRole('link', { name: /Aviso de privacidad/ });
    await expect(liga).toBeVisible();
    expect(Math.round((await liga.boundingBox())!.height)).toBeLessThanOrEqual(22);
    expect(await aireEntre(sinPermiso, tuSalud.getByRole('button', { name: 'Guardar' }))).toBeGreaterThanOrEqual(16);
    // C3: la casilla con error lleva el borde y un aro de 1 px en tierra (`.perm.falta .casilla>i`).
    const casilla = renglon.locator('label[aria-hidden]');
    // El borde cambia de color con su transición (300 ms): se espera a que termine.
    await expect.poll(() => casilla.evaluate((c) => getComputedStyle(c).borderTopColor)).toBe('rgb(156, 84, 73)');
    expect(await casilla.evaluate((c) => getComputedStyle(c).boxShadow)).toContain('rgb(156, 84, 73) 0px 0px 0px 1px');
    // C4: el ícono junto al primer renglón y a 6 px del texto.
    expect(await iconoDelError(sinPermiso)).toMatchObject({ arriba: 2, hueco: 6 });
  });

  await test.step('sin internet, el aviso bajo «Guardar» a 16 px', async () => {
    // En computadora se toca en 44 de alto aunque el renglón mida menos: 8 px arriba del texto también marca la casilla.
    await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: esComputadora(page) ? -8 : 4 } });
    await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).toBeChecked();
    await context.setOffline(true);
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    const error = tuSalud.locator('#salud-falla');
    await expect(error).toBeVisible();
    expect((await aireDelError(error)).arriba).toBe(16);
    expect(await iconoDelError(error)).toMatchObject({ arriba: 2, hueco: 6 });
    await context.setOffline(false);
  });

  await test.step('guarda: el aviso arriba y la fecha del permiso', async () => {
    await tuSalud.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
    await avisoArriba(page);
    if (esComputadora(page)) {
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
      await expect(page.getByRole('link', { name: /^Actualizar/ })).toHaveAccessibleName('Actualizar tu salud');
      await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
    }
    await expect(tuSalud.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
    // El permiso ya venía del alta: lo que prueba que llegó lo leído de nuevo es la casilla, otra vez sin marcar.
    await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).not.toBeChecked();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');
    // En el campo, el celular de México va sin la lada: a 390 px con «+52» no cabía.
    await expect(tuSalud.getByLabel('Su celular')).toHaveValue('998 112 2244');
  });

  await test.step('borrar pregunta antes; «No, dejarlos» no toca nada', async () => {
    await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
    const pregunta = page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' });
    await expect(pregunta).toBeVisible();
    // Una ventana sola: en computadora la de Tu salud ya se cerró.
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(pregunta.getByText('Tu contacto de emergencia se queda.')).toBeVisible();
    await revisarAccesibilidad(page);
    await pregunta.getByRole('button', { name: 'No, dejarlos' }).click();
    await expect(pregunta).toHaveCount(0);
    await expect(tuSalud.getByLabel('Cuéntanos cuál')).toHaveValue('Rodilla derecha');
  });

  await test.step('«Sí, borrar»: el aviso arriba, lesión y embarazo sin marcar y el contacto se queda', async () => {
    await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
    await page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' }).getByRole('button', { name: 'Sí, borrar' }).click();
    // `h-av-sal-*` de la 4c: corto en celular y tableta; en computadora, el largo.
    await expect(page.getByText(esComputadora(page) ? 'Borramos tus datos de salud. Tu contacto de emergencia se quedó.' : 'Listo: borramos lo de tu salud.')).toBeVisible();
    await avisoArriba(page);
    // El botón que abrió la pregunta ya no está: el foco va a lo que queda a la vista (la liga de Tu salud en
    // computadora, el título de la página en celular), no a la página entera.
    await expect
      .poll(() => page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.textContent?.trim()}`))
      .toBe(esComputadora(page) ? 'A Llenarlo tu salud' : 'H1 Tu salud');
    if (esComputadora(page)) {
      // Revisión de las tandas 4 y 5 de la 4c, punto 5: con el aviso largo las migas se apagan y el teclado tampoco las alcanza.
      await expect(page.locator('[data-aviso]')).toBeVisible();
      await expect(page.locator('[data-apaga-con-aviso~="migas"]')).toHaveCSS('opacity', '0');
      await expect.poll(() => tomaElFoco(page.locator('[data-apaga-con-aviso~="migas"] a')), { message: 'las migas apagadas, fuera del teclado' }).toBe(false);
      await expect(page.getByText('Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.')).toBeVisible();
      await page.getByRole('link', { name: 'Llenarlo tu salud', exact: true }).click();
    }
    await expect(tuSalud.getByText(/^Borraste tus datos de salud el \d+ de \w+\. Si quieres, cuéntanos de nuevo\.$/)).toBeVisible();
    await expect(lesion.getByRole('button', { name: 'Sí' })).toHaveAttribute('aria-pressed', 'false');
    await expect(lesion.getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'false');
    await expect(tuSalud.getByLabel('Su nombre')).toHaveValue('Laura Martínez');
    await expect(tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' })).toHaveCount(0);
  });
});

test.describe('la dirección /cuenta/salud, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('en computadora pasa a /cuenta/datos sin recargar, con la ventana abierta; al cerrarla, Mis datos', async ({ page }) => {
    test.skip(!esComputadora(page), 'Solo en computadora');
    await visit(page, '/cuenta/salud');
    await expect(page.getByRole('dialog', { name: 'Tu salud' })).toBeVisible();
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    // Un solo formulario montado.
    await expect(page.locator('form#tu-salud')).toHaveCount(1);
    // Una marca en la ventana: si algo recargara la página, se perdería.
    await page.evaluate(() => ((window as unknown as { sinRecargar: string }).sinRecargar = 'misma'));
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/cuenta\/datos$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mis datos' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { sinRecargar?: unknown }).sinRecargar)).toBe('misma');
  });
});

// B1 de la revisión del 2026-12-04: llegar por /cuenta/salud, guardar y que el aviso de «Listo» se quede (con una
// alumna propia: guarda datos de salud y no se toca a Sofía).
test('en computadora, por /cuenta/salud: guarda, el aviso se queda y el siguiente cambio también avisa', async ({ page }) => {
  test.skip(!esComputadora(page), 'Solo en computadora');
  await alumnaLista(page, 'salud-ruta');
  await visit(page, '/cuenta/salud');
  const tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
  await expect(tuSalud).toBeVisible();
  await tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'No' }).click();
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  const listo = page.getByText('Listo: guardamos lo de tu salud.');
  await expect(listo).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Ya llegó lo leído de nuevo (la fecha del permiso) y el aviso sigue ahí: la vista no se volvió a montar.
  await expect(page.getByText(/^Nos diste tu permiso el \d+ de \w+ de \d{4}\.$/)).toBeVisible();
  await expect(listo).toBeVisible();
  await avisoArriba(page);

  await page.getByRole('button', { name: 'Cambiar nombre y apellido' }).click();
  const hoja = page.getByRole('dialog', { name: 'Tu nombre' });
  await hoja.getByLabel('Nombre', { exact: true }).fill('Renata Sofía');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
  // En la tarjeta de sus datos (el menú de computadora también dice su nombre).
  await expect(page.getByRole('region', { name: 'Tus datos' }).getByText('Renata Sofía Solís')).toBeVisible();
  await expect(page.getByText('Listo: cambiamos tu nombre.')).toBeVisible();
});

test.describe('la dirección /cuenta/salud en celular, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('en celular es su página, con la ✕ a Mis datos en lugar de la campana', async ({ page }) => {
    test.skip(esComputadora(page), 'Solo en celular');
    await visit(page, '/cuenta/salud');
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    await expect(page.locator('form#tu-salud')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Regresar a Mis datos' })).toHaveAttribute('href', '/cuenta/datos');
    await revisarAccesibilidad(page);
  });

  // D-60 (A4): en una pieza de menos de 310 px «lesión o molestia?» no cabía junto a «No / Sí».
  test('«No / Sí»: a 390 junto a la pregunta; a 360, abajo y al centro', async ({ page }) => {
    test.skip(esComputadora(page), 'Solo en celular');
    await visit(page, '/cuenta/salud');
    await expect(page.getByText('Tu contacto de emergencia', { exact: true })).toBeVisible();
    const pregunta = page.locator('main').getByText('¿Tienes alguna lesión o molestia?', { exact: true });
    const botones = page.locator('main').getByRole('group', { name: '¿Tienes alguna lesión o molestia?' });
    const cajas = async () => ({ p: (await pregunta.boundingBox())!, b: (await botones.boundingBox())! });
    await expect(pregunta).toHaveCSS('text-wrap-style', 'balance');
    const a390 = await cajas();
    expect(a390.b.x).toBeGreaterThan(a390.p.x + a390.p.width);
    expect(a390.b.y + a390.b.height / 2).toBeCloseTo(a390.p.y + a390.p.height / 2, 0);
    await page.setViewportSize({ width: 360, height: 800 });
    const a360 = await cajas();
    expect(a360.b.y).toBeCloseTo(a360.p.y + a360.p.height + 10, 0);
    // Al centro de la pieza (la pregunta la llena a lo ancho).
    expect(a360.b.x + a360.b.width / 2).toBeCloseTo(a360.p.x + a360.p.width / 2, 0);
  });

  // C8 (cuenta-17): a 360, en dos columnas, «Laura Martínez» y «998 000 0000» se cortaban. Sin lugar, uno debajo del otro.
  test('el contacto de emergencia: a 390 lado a lado; a 360 uno debajo del otro y lo escrito cabe entero', async ({ page }) => {
    test.skip(esComputadora(page), 'Solo en celular');
    await visit(page, '/cuenta/salud');
    const nombre = page.getByLabel('Su nombre');
    const celular = page.getByLabel('Su celular');
    await nombre.fill('Laura Martínez');
    await celular.fill('998 000 0000');
    const cabe = (campo: typeof nombre) => campo.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth);
    expect((await nombre.boundingBox())!.y).toBe((await celular.boundingBox())!.y);
    expect(await cabe(nombre)).toBe(true);
    expect(await cabe(celular)).toBe(true);
    await page.setViewportSize({ width: 360, height: 800 });
    expect((await celular.boundingBox())!.y).toBeGreaterThan((await nombre.boundingBox())!.y);
    expect(await cabe(nombre)).toBe(true);
    expect(await cabe(celular)).toBe(true);
  });
});

/**
 * C1 de la comparación del 2f: con el permiso ya dado, la ventana de Tu salud llega a su tope (90 % del alto) y el pie
 * («Guardar» y «Borrar…») va fijo abajo. Sin la casilla, el error tiene que quedar a la vista, sobre el pie: la ventana
 * baja hasta él. En celular (la página) también tiene que verse.
 */
test('sin la casilla, con el permiso ya dado: el error queda a la vista, sobre el pie', async ({ page }) => {
  if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
  await alumnaLista(page, 'salud-pie');
  await visit(page, '/cuenta/datos');
  await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  const tuSalud = esComputadora(page) ? page.getByRole('dialog', { name: 'Tu salud' }) : page.locator('main');
  await tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla izquierda, operada en 2024');
  await tuSalud.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  await tuSalud.getByLabel('Su celular').fill('+1 415 555 2671');
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
  if (esComputadora(page)) await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  await expect(tuSalud.getByText(/^Nos diste tu permiso el/)).toBeVisible();
  // Ya llegó lo leído de nuevo: el formulario se volvió a montar y la casilla nace sin marcar. (El permiso ya venía del
  // alta, así que la fecha sola no prueba que llegó; sin esperar esto, «Guardar» caía antes de que se montara otra vez.)
  await expect(tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ })).not.toBeChecked();
  // Uno de otro país lleva su lada.
  await expect(tuSalud.getByLabel('Su celular')).toHaveValue('+1 415 555 2671');

  const guardar = tuSalud.getByRole('button', { name: 'Guardar' });
  await guardar.click();
  const sinPermiso = tuSalud.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
  await expect(sinPermiso).toBeVisible();
  // Lo que tapa abajo: en la ventana, el pie fijo (el padre de «Guardar»); en la página, el borde de la pantalla.
  const tapa = async () =>
    esComputadora(page) ? (await guardar.locator('..').boundingBox())!.y : page.viewportSize()!.height;
  await expect
    .poll(async () => {
      const e = (await sinPermiso.boundingBox())!;
      return Math.round(e.y + e.height) <= Math.round(await tapa());
    })
    .toBe(true);
  const e = (await sinPermiso.boundingBox())!;
  // Y arriba no se sale: se ve entero.
  const arriba = esComputadora(page) ? (await tuSalud.boundingBox())!.y : 0;
  expect(e.y).toBeGreaterThanOrEqual(arriba);
  // La ventana llegó a su tope: con la lesión en «Sí» la casilla no cabía en 90 % (720) y la ventana usa lo justo de más para
  // que se vea entera al abrir (opción 1 del usuario, 2026-12-12).
  if (esComputadora(page)) {
    const [alto, tope] = await tuSalud.evaluate((v) => [v.getBoundingClientRect().height, parseFloat(getComputedStyle(v).maxHeight)]);
    expect(alto).toBeCloseTo(tope, 0);
    expect(alto).toBeGreaterThan(720);
  }
});

// Comparación de la tanda 4 de la 4c (parte A, 3): a 1024 × 768 la ventana llega a su tope y, sin contestar nada, el aviso
// de la casilla quedaba a 6 px de «Guardar», con el pie fijo encima. La ventana baja hasta él, sin que el primer aviso se
// salga por arriba, y queda con el aire de cuando todo cabe (16 al pie y 12 del degradado: 28 al botón).
test('a 1024 × 768, sin contestar nada: el aviso de la casilla queda a 28 px de «Guardar» y el primero a la vista', async ({ page }) => {
  test.skip(!esComputadora(page), 'La ventana es de computadora');
  await page.setViewportSize({ width: 1024, height: 768 });
  await alumnaLista(page, 'salud-1024');
  await visit(page, '/cuenta/datos');
  await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  const tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
  await tuSalud.getByRole('button', { name: 'Borrar mis datos de salud' }).click();
  await page.getByRole('dialog', { name: '¿Borrar tus datos de salud?' }).getByRole('button', { name: 'Sí, borrar' }).click();
  await page.getByRole('link', { name: 'Llenarlo tu salud', exact: true }).click();
  await expect(tuSalud.getByText(/^Borraste tus datos de salud el/)).toBeVisible();
  const guardar = tuSalud.getByRole('button', { name: 'Guardar' });
  await guardar.click();
  const sinPermiso = tuSalud.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
  const primero = tuSalud.getByRole('alert').filter({ hasText: /^Elige No o Sí\.$/ }).first();
  await expect(sinPermiso).toBeVisible();
  await expect.poll(async () => aireEntre(sinPermiso, guardar)).toBeGreaterThanOrEqual(28);
  expect((await primero.boundingBox())!.y).toBeGreaterThanOrEqual((await tuSalud.boundingBox())!.y);
});

// Sexta página de la 4c, puntos 3 y 15, con la corrección del usuario (2026-12-12): en celular y tableta (la página), la
// casilla y su aviso van fuera de la tarjeta blanca, debajo de ella, alineados con su orilla y a 16 (el aire entre los
// bloques de la página). De 768 para arriba el aviso cuelga de la casilla: renglón de 24 si el texto cabe en uno, aviso a
// 10 y a 13 del texto.
for (const ancho of [390, 768]) {
  test(`Tu salud a ${ancho}: la casilla fuera de la tarjeta, con su liga, y su aviso`, async ({ page }) => {
    test.skip(esComputadora(page), 'La página es de celular y tableta');
    await page.setViewportSize({ width: ancho, height: ancho === 390 ? 844 : 1024 });
    await alumnaLista(page, `salud-tarjeta-${ancho}`);
    await visit(page, '/cuenta/salud');
    const form = page.locator('form#tu-salud');
    const tarjeta = form.locator('> div').first();
    await expect(tarjeta).toContainText('¿Estás embarazada?');
    const casilla = page.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ });
    const renglon = casilla.locator('..');
    // Fuera de la tarjeta: no la contiene, va 16 abajo y empieza en su misma orilla.
    await expect(tarjeta.getByRole('checkbox')).toHaveCount(0);
    const t = (await tarjeta.boundingBox())!;
    const r = (await renglon.boundingBox())!;
    expect(Math.round(r.y - (t.y + t.height))).toBe(16);
    expect(Math.round(r.x)).toBe(Math.round(t.x));
    await expect(renglon.getByRole('link', { name: /Aviso de privacidad/ })).toBeVisible();

    await page.getByRole('button', { name: 'Guardar' }).click();
    const aviso = page.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' });
    await expect(aviso).toBeVisible();
    // El aviso también fuera de la tarjeta, bajo la casilla, a 10 de su renglón.
    await expect(tarjeta.getByText('Marca la casilla para guardar lo de tu salud.')).toHaveCount(0);
    expect(await aireEntre(renglon, aviso)).toBe(10);
    const texto = renglon.locator('label:not([aria-hidden])');
    const altoTexto = Math.round((await texto.boundingBox())!.height);
    if (ancho === 390) {
      expect(Math.round((await renglon.boundingBox())!.height)).toBe(44);
    } else {
      expect(Math.round((await renglon.boundingBox())!.height)).toBe(Math.max(24, altoTexto));
      if (altoTexto <= 22) expect(await aireEntre(texto, aviso)).toBe(13);
      // Se toca en 44 de alto: 8 px arriba del texto también la marca.
      await texto.click({ position: { x: 4, y: -8 } });
      await expect(casilla).toBeChecked();
      await expect(aviso).toHaveCount(0);
    }
  });
}

// Revisión de las tandas 4 y 5 de la 4c, punto 1: de 768 para arriba la casilla se toca en 44 de alto con un `::before` que
// cubre el renglón del texto; la liga «Aviso de privacidad» queda encima de él: se abre en otra pestaña y la casilla no se
// marca. Los 44 de la casilla siguen. No se guarda nada (Sofía).
test.describe('Tu salud de 768 para arriba, con Sofía', () => {
  test.use({ storageState: ALUMNA });

  test('la liga «Aviso de privacidad» se abre sin marcar la casilla, y la casilla se sigue tocando en 44', async ({ page }) => {
    const compu = esComputadora(page);
    await page.setViewportSize(compu ? { width: 1280, height: 800 } : { width: 768, height: 1024 });
    await visit(page, '/cuenta/salud');
    const tuSalud = compu ? page.getByRole('dialog', { name: 'Tu salud' }) : page.locator('main');
    const casilla = tuSalud.getByRole('checkbox', { name: /Acepto que LÜMA guarde/ });
    await expect(casilla).not.toBeChecked();
    const texto = casilla.locator('..').locator('label:not([aria-hidden])');
    const [pestana] = await Promise.all([page.context().waitForEvent('page', { timeout: 5_000 }), texto.getByRole('link', { name: /Aviso de privacidad/ }).click({ timeout: 5_000 })]);
    await pestana.waitForLoadState();
    await expect(pestana).toHaveURL(/\/cuenta\/politicas\?ver=privacidad$/);
    await pestana.close();
    await expect(casilla).not.toBeChecked();
    // 8 px arriba del texto, fuera de la liga, todavía la marca.
    await texto.click({ position: { x: 4, y: -8 } });
    await expect(casilla).toBeChecked();
  });
});

// La Red de las tandas 4 y 5 de la 4c (`2f-salud-con`, `2f-salud-sin-internet`): en la ventana de computadora con la lesión
// en «Sí» (la más alta), al abrir, la casilla con su liga «Aviso de privacidad» se ve entera, sobre el pie fijo de «Guardar»
// (su degradado incluido), y no a medias debajo de él. Opción 1 del usuario (2026-12-12): solo si no cabe, la ventana usa
// más alto y sus márgenes de arriba y abajo bajan lo justo (de 40 a unos 31 a 1280 × 800; de 38 a unos 15 a 1024 × 768); a
// 1440 × 900 ya cabía y no cambia (su tope sigue en 90 %).
test('la ventana de Tu salud con la lesión en «Sí»: al abrir, la casilla con su liga se ve entera sobre el pie', async ({ page }) => {
  test.skip(!esComputadora(page), 'La ventana es de computadora');
  await page.setViewportSize({ width: 1280, height: 800 });
  await alumnaLista(page, 'salud-casilla-entera');
  await visit(page, '/cuenta/datos');
  await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  let tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
  await tuSalud.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await tuSalud.getByLabel('Cuéntanos cuál').fill('Rodilla izquierda, operada en 2024');
  await tuSalud.getByLabel('Su nombre').fill('Laura Martínez');
  await tuSalud.getByLabel('Su celular').fill('998 112 2244');
  await tuSalud.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await tuSalud.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
  const medidas: string[] = [];
  const quedan: number[] = [];
  for (const [width, height] of [[1280, 800], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await visit(page, '/cuenta/datos');
    await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
    tuSalud = page.getByRole('dialog', { name: 'Tu salud' });
    await expect(tuSalud).toBeVisible();
    await expect(tuSalud).toHaveCSS('translate', 'none');
    await expect.poll(() => tuSalud.evaluate((v) => v.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'))).toBe(true);
    // Lo de abajo del texto de la casilla (sus renglones, la liga incluida) contra lo de arriba del pie (donde empieza su degradado).
    const sobra = await tuSalud.evaluate((v) => {
      const texto = v.querySelector('#tu-salud-permiso')!.parentElement!.querySelector('label:not([aria-hidden])')!;
      const r = document.createRange();
      r.selectNodeContents(texto);
      const abajo = Math.max(...[...r.getClientRects()].map((q) => q.bottom));
      const pie = v.querySelector('button[type="submit"][form="tu-salud"]')!.parentElement!.getBoundingClientRect().top;
      const caja = v.getBoundingClientRect();
      return { abajo, pie, scroll: v.scrollTop, arriba: caja.top, margenAbajo: innerHeight - caja.bottom, tope: getComputedStyle(v).maxHeight, propio: v.style.maxHeight };
    });
    medidas.push(`${width}×${height}: texto hasta ${sobra.abajo.toFixed(1)}, pie desde ${sobra.pie.toFixed(1)}, rodada ${sobra.scroll}, márgenes ${sobra.arriba.toFixed(1)} y ${sobra.margenAbajo.toFixed(1)}, tope ${sobra.tope}`);
    quedan.push(sobra.pie - sobra.abajo);
    // Al centro y dentro de la pantalla.
    expect(Math.abs(sobra.arriba - sobra.margenAbajo), medidas.join(' | ')).toBeLessThanOrEqual(1);
    expect(sobra.arriba, medidas.join(' | ')).toBeGreaterThanOrEqual(0);
    if (width === 1440) {
      // Ya cabía: nada cambia, ni su tope (90 % de 900) ni sus márgenes (lo que mida, al centro).
      expect([sobra.propio, sobra.tope], medidas.join(' | ')).toEqual(['', '810px']);
    } else {
      // Lo justo: la casilla queda a 2 px o menos del pie, no más (la ventana no crece de más).
      expect(sobra.pie - sobra.abajo, medidas.join(' | ')).toBeLessThanOrEqual(2);
    }
  }
  expect(Math.min(...quedan), medidas.join(' | ')).toBeGreaterThanOrEqual(0);
});

// Bloque 14, F («Tu salud», la cabeza cortada; dibujo p14, `p14fpc`, `p14fbajo`, `p14fgr` y `p14fpp`, aprobado el 2026-12-13):
// al tocar «Guardar» sin la casilla, en computadora la cabeza («Mis datos», «Tu salud» y la ✕) y el pie se quedan quietos y
// rueda solo lo de en medio, lo mínimo; la ventana crece en 160 ms si tiene lugar y deja 12 px de orilla; el foco pasa a la
// casilla. Con la lesión escrita: 1280 × 800, 740 → 770 sin rodar; 1024 × 768, 740 → 744 y rueda hasta el final.
async function conLaLesion(page: Page, nombre: string) {
  await alumnaLista(page, nombre);
  await visit(page, '/cuenta/datos');
  const pc = esComputadora(page);
  if (pc) await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
  else await visit(page, '/cuenta/salud');
  const s = pc ? page.getByRole('dialog', { name: 'Tu salud' }) : page.locator('main');
  await s.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'Sí' }).click();
  await s.getByLabel('Cuéntanos cuál').fill('Rodilla izquierda, operada en 2024');
  await s.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
  await s.getByLabel('Su nombre').fill('Laura Martínez');
  await s.getByLabel('Su celular').fill('998 310 2244');
  await s.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await s.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Listo: guardamos lo de tu salud.')).toBeVisible();
}

/** La ventana de Tu salud: su caja, la cabeza, lo de en medio (lo que rueda) y el pie. */
const medirLaVentana = (v: Locator) =>
  v.evaluate((d) => {
    const medio = d.querySelector('form#tu-salud')!.parentElement!.parentElement!;
    const cabeza = medio.previousElementSibling!;
    const r = d.getBoundingClientRect();
    const t = d.querySelector('h2')!.getBoundingClientRect();
    const x = d.querySelector('button[aria-label="Cerrar"]')!.getBoundingClientRect();
    const pie = d.querySelector('button[form="tu-salud"]')!.parentElement!.getBoundingClientRect();
    const aviso = document.getElementById('tu-salud-permiso-error')?.getBoundingClientRect() ?? null;
    return {
      arriba: r.top,
      abajo: innerHeight - r.bottom,
      alto: r.height,
      titulo: t.top - r.top,
      tituloArriba: t.top,
      x: x.top - r.top,
      rueda: getComputedStyle(d).overflowY,
      rodado: medio.scrollTop,
      max: medio.scrollHeight - medio.clientHeight,
      linea: getComputedStyle(cabeza, '::after').opacity,
      avisoAlPie: aviso ? pie.top - aviso.bottom : null,
      foco: document.activeElement?.id ?? '',
    };
  });

test.describe('Tu salud en computadora: la cabeza quieta (bloque 14, F1 y F2)', () => {
  for (const [width, height, rueda] of [
    [1280, 800, false],
    [1024, 768, true],
    [1440, 900, false],
    [1280, 720, true],
    [1280, 640, true],
    [1024, 560, true],
  ] as const) {
    test(`a ${width} × ${height}, «Guardar» sin la casilla: la cabeza y el pie se quedan, ${rueda ? 'rueda lo de en medio' : 'nada rueda'}`, async ({ page }) => {
      test.skip(!esComputadora(page), 'La ventana es de computadora');
      await page.setViewportSize({ width: 1280, height: 800 });
      await conLaLesion(page, `salud-f1-${width}-${height}`);
      await page.setViewportSize({ width, height });
      await visit(page, '/cuenta/datos');
      await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
      const v = page.getByRole('dialog', { name: 'Tu salud' });
      await expect(v).toHaveCSS('translate', 'none');
      const antes = await medirLaVentana(v);
      expect(antes.rueda, 'la ventana ya no rueda entera').toBe('hidden');
      await v.getByRole('button', { name: 'Guardar' }).click();
      await expect(v.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' })).toBeVisible();
      await page.waitForTimeout(500);
      const d = await medirLaVentana(v);
      const todo = JSON.stringify({ antes, d });
      // La cabeza no se movió dentro de la ventana: el título y la ✕ enteros, donde estaban.
      expect(d.titulo, todo).toBeCloseTo(antes.titulo, 0);
      expect(d.x, todo).toBeCloseTo(antes.x, 0);
      expect(d.tituloArriba, todo).toBeGreaterThanOrEqual(0);
      // El aviso, entero sobre el pie; la ventana, al centro, con 12 px o más de orilla; el foco, en la casilla.
      expect(d.avisoAlPie!, todo).toBeGreaterThanOrEqual(0);
      expect(Math.min(d.arriba, d.abajo), todo).toBeGreaterThanOrEqual(11.5);
      expect(Math.abs(d.arriba - d.abajo), todo).toBeLessThanOrEqual(1);
      expect(d.foco, todo).toBe('tu-salud-permiso');
      // Lo mínimo: si cabe, no rueda; si no, lo de en medio rueda hasta el final y la cabeza lleva su línea fina.
      if (rueda) {
        expect(d.rodado, todo).toBeGreaterThan(0);
        expect(d.rodado, todo).toBeCloseTo(d.max, 0);
        expect(d.linea, todo).toBe('1');
      } else {
        expect(d.rodado, todo).toBe(0);
        expect(d.linea, todo).toBe('0');
        expect(d.alto, todo).toBeGreaterThan(antes.alto);
      }
    });
  }

  test('la ventana crece en 160 ms; con movimiento reducido, de golpe', async ({ page }) => {
    test.skip(!esComputadora(page), 'La ventana es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    await conLaLesion(page, 'salud-f1-crece');
    for (const reducido of [false, true]) {
      await page.emulateMedia({ reducedMotion: reducido ? 'reduce' : 'no-preference' });
      await visit(page, '/cuenta/datos');
      await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
      const v = page.getByRole('dialog', { name: 'Tu salud' });
      await expect(v).toHaveCSS('translate', 'none');
      const antes = await v.evaluate((d) => (d as HTMLElement).offsetHeight);
      // En el primer cuadro después del clic: la transición ya va y la ventana aún no llega (no se mide a reloj).
      const [aMedio, transicion] = await v.evaluate(
        (d) =>
          new Promise<[number, string]>((listo) => {
            d.querySelector<HTMLButtonElement>('button[form="tu-salud"]')!.click();
            requestAnimationFrame(() => listo([(d as HTMLElement).offsetHeight, (d as HTMLElement).style.transition]));
          }),
      );
      await page.waitForTimeout(400);
      const despues = await v.evaluate((d) => (d as HTMLElement).offsetHeight);
      const todo = JSON.stringify({ reducido, antes, aMedio, despues, transicion });
      expect(despues, todo).toBeGreaterThan(antes + 20);
      if (reducido) {
        expect(transicion, todo).toBe('');
        expect(aMedio, todo).toBeCloseTo(despues, 0);
      }
      else {
        expect(transicion, todo).toMatch(/^height 0?\.16s|^height 160ms/);
        expect(aMedio, todo).toBeGreaterThanOrEqual(antes - 1);
        expect(aMedio, todo).toBeLessThan(despues);
      }
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('con la letra al 150 %: la ✕, «No / Sí» y los campos no crecen; los textos sí, y nada se encima', async ({ page }) => {
    test.skip(!esComputadora(page), 'La ventana es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    await conLaLesion(page, 'salud-f2-150');
    await visit(page, '/cuenta/datos');
    await letraGrande(page);
    await page.getByRole('link', { name: 'Actualizar tu salud', exact: true }).click();
    const v = page.getByRole('dialog', { name: 'Tu salud' });
    await expect(v).toHaveCSS('translate', 'none');
    await v.getByRole('button', { name: 'Guardar' }).click();
    await page.waitForTimeout(500);
    const m = await v.evaluate((d) => {
      const caja = (s: string) => d.querySelector(s)!.getBoundingClientRect();
      const x = caja('button[aria-label="Cerrar"]');
      const t = caja('h2');
      const no = d.querySelector('[role="group"] button')!.getBoundingClientRect();
      const campo = caja('#tu-salud-contacto');
      const cabeza = d.querySelector('form#tu-salud')!.parentElement!.parentElement!.previousElementSibling!.getBoundingClientRect();
      return {
        x: [x.width, x.height],
        titulo: getComputedStyle(d.querySelector('h2')!).fontSize,
        pregunta: getComputedStyle(d.querySelector('#tu-salud-lesion')!).fontSize,
        no: no.height,
        noLetra: getComputedStyle(d.querySelector('[role="group"] button')!).fontSize,
        guardar: d.querySelector('button[form="tu-salud"]')!.getBoundingClientRect().height,
        campo: campo.height,
        cabeza: cabeza.height,
        encima: t.right > x.left - 1,
      };
    });
    const todo = JSON.stringify(m);
    expect(m.x, todo).toEqual([40, 40]);
    expect(m.titulo, todo).toBe('42px');
    expect(m.pregunta, todo).toBe('25.5px');
    expect(m.campo, todo).toBe(54);
    expect(m.no, todo).toBeGreaterThanOrEqual(44);
    expect(m.noLetra, todo).toBe('21px');
    expect(m.guardar, todo).toBeGreaterThanOrEqual(57);
    expect(Math.round(m.cabeza), todo).toBe(121);
    expect(m.encima, todo).toBe(false);
  });
});

// F3: en celular y tableta Tu salud es página. Al tocar «Guardar» sin la casilla, si el aviso queda entero y a 16 px o más de
// la barra de abajo, la página no se mueve; si no, rueda solo lo que falte (1023 × 768 con la lesión escrita: 12 px).
test('F3, la página: al tocar «Guardar» sin la casilla se mueve solo si el aviso quedó tapado', async ({ page }) => {
  const anchos = esComputadora(page) ? ([[1023, 768], [768, 1024], [600, 960]] as const) : ([[390, 844]] as const);
  await conLaLesion(page, 'salud-f3');
  for (const [width, height] of anchos) {
    await page.setViewportSize({ width, height });
    await visit(page, '/cuenta/salud');
    await expect(page.getByRole('heading', { level: 1, name: 'Tu salud' })).toBeVisible();
    await page.waitForTimeout(300);
    // Como quien llegó hasta «Guardar»: la página rodada lo justo para verlo entero, a 16 de la barra. Se toca sin que
    // Playwright ruede la página por su cuenta.
    const antes = await page.evaluate(() => {
      const g = document.querySelector<HTMLButtonElement>('button[form="tu-salud"]')!;
      const b = document.querySelector<HTMLElement>('[data-alumna-dock]')!;
      const barra = innerHeight - b.offsetHeight - parseFloat(getComputedStyle(b).bottom);
      window.scrollBy(0, Math.max(0, g.getBoundingClientRect().bottom - (barra - 16)));
      return Math.round(scrollY);
    });
    await page.waitForTimeout(400);
    await page.locator('main').getByRole('button', { name: 'Guardar' }).evaluate((b: HTMLButtonElement) => b.click());
    await expect(page.getByRole('alert').filter({ hasText: 'Marca la casilla para guardar lo de tu salud.' })).toBeVisible();
    await page.waitForTimeout(500);
    const d = await page.evaluate(() => {
      const a = document.getElementById('tu-salud-permiso-error')!.getBoundingClientRect();
      // Donde queda la barra a la vista (en celular se esconde al bajar y regresa al subir).
      const b = document.querySelector<HTMLElement>('[data-alumna-dock]')!;
      const barra = innerHeight - b.offsetHeight - parseFloat(getComputedStyle(b).bottom);
      return { scrollY: Math.round(scrollY), aire: Math.round(barra - a.bottom), foco: document.activeElement?.id };
    });
    const todo = JSON.stringify({ width, height, antes, d });
    expect(d.foco, todo).toBe('tu-salud-permiso');
    expect(d.aire, todo).toBeGreaterThanOrEqual(15);
    // Lo mínimo: o no se movió, o quedó justo a 16 de la barra.
    if (d.scrollY !== antes) expect(d.aire, todo).toBeLessThanOrEqual(17);
    if (width === 390) expect(d.scrollY, todo).toBe(antes);
  }
});
