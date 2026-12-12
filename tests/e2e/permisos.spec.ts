import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, ready, revisarAccesibilidad, sinHuesos, visit } from './helpers';
import { crearPuestoConPantalla, quitarPuestoConPantalla, unico } from './puestos-comun';

// Permisos, lado «Personas» (plan de Ajustes, B1): la pista «Personas | Puestos» en la dirección (decisión 21), el botón de
// filtro por puesto (D-43) y la tabla o la lista. Con los datos de siempre (Ximena, Coach Prueba…): nada se guarda (salvo los
// dos puestos que una prueba pone y quita), así que corre en los dos proyectos. Los conteos cambian con lo que hagan otras pruebas: se buscan con \d+.
test.use({ storageState: DUENA });

const pista = (page: Page) => page.getByRole('radiogroup', { name: 'Qué ver' });
const filtro = (page: Page) => page.getByRole('button', { name: /^Cuáles ver:/ });

/** En computadora el filtro abre ahí mismo (un menú); en celular, una hoja. */
async function abrirFiltro(page: Page, isMobile: boolean) {
  await filtro(page).click();
  const caja = isMobile ? page.getByRole('dialog', { name: 'Cuáles ver' }) : page.getByRole('menu', { name: 'Cuáles ver' });
  await expect(caja).toBeVisible();
  return caja;
}
const opciones = (caja: Locator, isMobile: boolean) =>
  isMobile ? caja.getByRole('group', { name: 'Cuáles ver' }).getByRole('button') : caja.getByRole('menuitemradio');

test('abre en «Personas»; la pista cambia de lado en la dirección y se maneja con el teclado', async ({ page }) => {
  await visit(page, '/panel/usuarios');
  await expect(pista(page).getByRole('radio', { name: 'Personas' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('link', { name: 'Agregar persona' })).toHaveAttribute('href', '/panel/usuarios/nueva');
  await pista(page).getByRole('radio', { name: 'Puestos' }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos$/);
  await expect(filtro(page)).toHaveCount(0);
  await page.reload();
  await ready(page);
  await expect(pista(page).getByRole('radio', { name: 'Puestos' })).toHaveAttribute('aria-checked', 'true');
  await pista(page).getByRole('radio', { name: 'Puestos' }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(pista(page).getByRole('radio', { name: 'Personas' })).toBeFocused();
  await expect(pista(page).getByRole('radio', { name: 'Personas' })).toHaveAttribute('aria-checked', 'true');
  await expect(page).toHaveURL(/\/panel\/usuarios$/);
});

test('el filtro: los puestos en su orden con cuántas personas, y al regresar de una cuenta sigue igual', async ({ page, isMobile }) => {
  await visit(page, '/panel/usuarios');
  await expect(filtro(page)).toHaveAccessibleName(/^Cuáles ver: Todas\s*\d+ personas?$/);
  const caja = await abrirFiltro(page, isMobile);
  const ops = opciones(caja, isMobile);
  // En la hoja de celular, el nombre y cuántas, sin frase (ELECCIONES-P10, «Cuáles ver»); en el menú, con su frase.
  const frase = (f: string) => (isMobile ? '' : `${f}\\s*`);
  await expect(ops.nth(0)).toHaveAccessibleName(new RegExp(`^Todas\\s*${frase('Todo el equipo')}\\d+ personas?$`));
  await expect(ops.nth(1)).toHaveAccessibleName(new RegExp(`^Gerencia\\s*${frase('.+')}\\d+ personas?$`));
  await expect(ops.nth(2)).toHaveAccessibleName(new RegExp(`^Recepción\\s*${frase('.+')}\\d+ personas?$`));
  await expect(ops.nth(3)).toHaveAccessibleName(new RegExp(`^Coaches\\s*${frase('.+')}\\d+ personas?$`));
  await ops.nth(3).click();
  await expect(caja).toBeHidden();
  await expect(page).toHaveURL(/\/panel\/usuarios\?puesto=coach$/);
  await expect(filtro(page)).toHaveAccessibleName(/^Cuáles ver: Coaches\s*\d+ personas?$/);
  if (!isMobile) await expect(filtro(page)).toBeFocused();
  await expect(page.getByRole('link', { name: /Coach Prueba/ })).toBeVisible();
  await expect(page.locator('[data-persona="ximena@prueba.mx"]')).toHaveCount(0);
  // Decisión 21: de la cuenta de alguien se regresa a Permisos como estaba.
  await page.getByRole('link', { name: /Coach Prueba/ }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\/[^/?]+$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/panel\/usuarios\?puesto=coach$/);
  await expect(filtro(page)).toHaveAccessibleName(/^Cuáles ver: Coaches/);
  await expect(page.locator('[data-persona="ximena@prueba.mx"]')).toHaveCount(0);
});

test('el menú y la hoja: el teclado, el lector y Escape (§24)', async ({ page, isMobile }) => {
  await visit(page, '/panel/usuarios');
  const caja = await abrirFiltro(page, isMobile);
  if (!isMobile) {
    await expect(caja.getByRole('menuitemradio', { name: /^Todas/ })).toBeFocused();
    await expect(caja.getByRole('menuitemradio', { name: /^Todas/ })).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(caja.getByRole('menuitemradio', { name: /^Gerencia/ })).toBeFocused();
    await page.keyboard.press('End');
    await expect(caja.getByRole('menuitemradio').last()).toBeFocused();
  }
  await revisarAccesibilidad(page);
  await page.keyboard.press('Escape');
  await expect(caja).toBeHidden();
  if (!isMobile) await expect(filtro(page)).toBeFocused();
});

test('la hoja del filtro se recorre y no pasa del alto de la pantalla (con más de ocho puestos, §24)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'La hoja es del celular.');
  await page.setViewportSize({ width: 390, height: 420 });
  await visit(page, '/panel/usuarios');
  const hoja = await abrirFiltro(page, true);
  const caja = async () => (await hoja.boundingBox())!;
  // Ya sin moverse: al abrir sube 48 px.
  await expect.poll(async () => { const c = await caja(); return c.y + c.height; }).toBeLessThanOrEqual(421);
  expect((await caja()).y).toBeGreaterThanOrEqual(0);
  const ultima = opciones(hoja, true).last();
  await ultima.scrollIntoViewIfNeeded();
  await expect(ultima).toBeInViewport();
  await ultima.click();
  await expect(hoja).toBeHidden();
});

test('el menú queda encima de la tabla, no pasa del borde de abajo y se cierra al tocar fuera', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'El menú es de computadora.');
  await page.setViewportSize({ width: 1280, height: 560 });
  // Con los tres de siempre el menú cabe entero: dos más, para que se recorra sin contar con lo que dejen otras pruebas.
  const claves: string[] = [];
  for (const nombre of ['Redes', 'Ventas']) claves.push(await crearPuestoConPantalla(page, unico(nombre, info), [{ grupo: 'Tu página', permiso: 'Editar el equipo' }]));
  await visit(page, '/panel/usuarios');
  await sinHuesos(page);
  // Con el teclado: si el botón todavía va entrando, un clic de Playwright recorre la página y entonces el menú sí cabe entero.
  await filtro(page).focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Cuáles ver' });
  await expect(menu).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(async () => { const c = (await menu.locator('..').boundingBox())!; return c.y + c.height; }).toBeLessThanOrEqual(560);
  // Lo que está a la vista del menú se puede tocar (lo de abajo, que también entra con su animación, no lo tapa).
  await menu.getByRole('menuitemradio').last().hover();
  await menu.getByRole('menuitemradio', { name: /^Recepción/ }).hover();
  // Aquí el menú ya no cabe y se recorre: el teclado también entra.
  expect(await menu.locator('..').evaluate((m) => m.scrollHeight - m.clientHeight)).toBeGreaterThan(0);
  await revisarAccesibilidad(page);
  await page.getByRole('heading', { level: 1 }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/panel\/usuarios$/);
  for (const clave of claves) await quitarPuestoConPantalla(page, clave);
});

test('Tab y Mayús Tab salen del menú, lo cierran y siguen desde el botón', async ({ page, isMobile }) => {
  test.skip(isMobile, 'El menú es de computadora.');
  await visit(page, '/panel/usuarios');
  await expect(filtro(page)).toHaveAttribute('aria-haspopup', 'menu');
  const menu = page.getByRole('menu', { name: 'Cuáles ver' });
  for (const [tecla, sigue] of [['Tab', page.getByRole('link', { name: 'Agregar persona' })], ['Shift+Tab', filtro(page)]] as const) {
    await filtro(page).focus();
    await page.keyboard.press('Enter');
    await expect(menu.getByRole('menuitemradio', { name: /^Todas/ })).toBeFocused();
    await page.keyboard.press(tecla);
    await expect(menu).toBeHidden();
    await expect(sigue).toBeFocused();
  }
});

test('tocar fuera cierra el menú y el toque no se pierde', async ({ page, isMobile }) => {
  test.skip(isMobile, 'El menú es de computadora.');
  await visit(page, '/panel/usuarios');
  await abrirFiltro(page, false);
  await pista(page).getByRole('radio', { name: 'Puestos' }).click();
  await expect(page).toHaveURL(/\?lado=puestos$/);
  await pista(page).getByRole('radio', { name: 'Personas' }).click();
  await abrirFiltro(page, false);
  // Un renglón de la tabla, por su orilla derecha: el menú no lo tapa ahí.
  const fila = (await page.locator('[role=row][data-persona]').nth(1).boundingBox())!;
  await page.mouse.click(fila.x + fila.width - 40, fila.y + fila.height / 2);
  await expect(page).toHaveURL(/\/panel\/usuarios\/[^/?]+$/);
});

test('en celular, el foco va a la hoja y regresa al botón', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'La hoja es del celular.');
  await visit(page, '/panel/usuarios');
  await expect(filtro(page)).toHaveAttribute('aria-haspopup', 'dialog');
  const hoja = await abrirFiltro(page, true);
  await expect(hoja.getByRole('heading', { name: 'Cuáles ver' })).toBeFocused();
  await hoja.getByRole('button', { name: /^Coaches/ }).click();
  await expect(hoja).toBeHidden();
  await expect(filtro(page)).toBeFocused();
});

test('con movimiento reducido nada se hunde ni avanza', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/panel/usuarios');
  const apretada = async (l: Locator) => {
    await l.hover();
    await page.mouse.down();
    const escala = await l.evaluate((e) => getComputedStyle(e).scale);
    await page.mouse.move(2, 2); // se suelta afuera: no la elige
    await page.mouse.up();
    return escala;
  };
  if (isMobile) expect(await apretada(page.locator('li[data-persona] a').first())).toMatch(/^(none|1|100%)$/);
  else {
    const fila = page.locator('[role=row][data-persona]').first();
    await fila.hover();
    expect(await fila.locator('svg').last().evaluate((e) => getComputedStyle(e).translate)).toMatch(/^(none|0px)$/);
  }
  const caja = await abrirFiltro(page, isMobile);
  expect(await apretada(opciones(caja, isMobile).nth(1))).toMatch(/^(none|1|100%)$/);
});

test('un puesto que ya no existe en la dirección abre en «Todas»', async ({ page }) => {
  await visit(page, '/panel/usuarios?puesto=p_noexiste00');
  await expect(filtro(page)).toHaveAccessibleName(/^Cuáles ver: Todas/);
});

test('a 1024 con el menú abierto la tabla ya no enseña «Qué puede cambiar» (D-46); a 1280, todo', async ({ page, isMobile }) => {
  test.skip(isMobile, 'La tabla es de computadora.');
  await visit(page, '/panel/usuarios');
  await page.context().addCookies([{ name: 'luma_menu', value: 'abierto', url: new URL(page.url()).origin }]);
  await page.setViewportSize({ width: 1024, height: 768 });
  await visit(page, '/panel/usuarios');
  const tabla = page.getByRole('table', { name: 'Personas del equipo' });
  await expect(tabla.getByRole('columnheader', { name: 'Puesto' })).toBeVisible();
  await expect(tabla.getByRole('columnheader', { name: 'Qué puede cambiar' })).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(tabla.getByRole('columnheader', { name: 'Qué puede cambiar' })).toBeVisible();
  await expect(tabla.getByRole('columnheader', { name: 'Entró por última vez' })).toBeVisible();
});

test('a 1024 con la letra «Más grande» nada se corta: el estado baja debajo del nombre', async ({ page, isMobile }) => {
  test.skip(isMobile, 'La tabla es de computadora.');
  await visit(page, '/panel/usuarios');
  await page.context().addCookies([{ name: 'luma_menu', value: 'abierto', url: new URL(page.url()).origin }]);
  await page.setViewportSize({ width: 1024, height: 768 });
  await visit(page, '/panel/usuarios');
  await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  const tabla = page.getByRole('table', { name: 'Personas del equipo' });
  const fila = tabla.locator('[data-persona="ximena@prueba.mx"]');
  const nombre = (await fila.getByText('Ximena', { exact: true }).boundingBox())!;
  const estado = (await fila.getByText('Activa', { exact: true }).boundingBox())!;
  expect(estado.y).toBeGreaterThan(nombre.y + nombre.height);
  expect(Math.abs(estado.x - nombre.x)).toBeLessThanOrEqual(1);
  expect(await tabla.evaluate((t) => t.scrollWidth - t.clientWidth)).toBeLessThanOrEqual(0);
  // Arriba, el filtro y «Agregar persona» tampoco se enciman: bajan debajo de la pista.
  const f = (await filtro(page).boundingBox())!;
  const agregar = (await page.getByRole('link', { name: 'Agregar persona' }).boundingBox())!;
  expect(f.x + f.width).toBeLessThanOrEqual(agregar.x);
  expect(f.y).toBeGreaterThan((await pista(page).boundingBox())!.y + 40);
});

test('accesibilidad de «Personas», con y sin filtro', async ({ page }) => {
  await visit(page, '/panel/usuarios');
  await sinHuesos(page);
  await revisarAccesibilidad(page);
  await visit(page, '/panel/usuarios?puesto=coach');
  await sinHuesos(page);
  await revisarAccesibilidad(page);
});
