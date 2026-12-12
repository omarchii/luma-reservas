import { expect, test, type Page } from '@playwright/test';
import { DUENA, revisarAccesibilidad, visit } from './helpers';

// Permisos, lado «Puestos» (plan de Ajustes, B2): una tarjeta por puesto, en su orden, que abre «con qué empieza» (B3) y de
// la que se regresa a «Puestos» (decisiones 21 y 27). Otras pruebas pueden crear puestos agregados: los tres primeros no cambian.
test.use({ storageState: DUENA });

const tarjetas = (page: Page) => page.getByRole('list', { name: 'Puestos' }).getByRole('link');
const radio = (page: Page, nombre: string) => page.getByRole('radiogroup', { name: 'Qué ver' }).getByRole('radio', { name: nombre });

test('una tarjeta por puesto, en su orden, con cuántos permisos trae y quién lo tiene', async ({ page }) => {
  await visit(page, '/panel/usuarios');
  await radio(page, 'Puestos').click();
  await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos$/);
  await expect(tarjetas(page).nth(0)).toHaveAccessibleName(/^Coach\s*Empieza con \d+ permisos?\s*(\d+ personas?|Nadie todavía)$/);
  await expect(tarjetas(page).nth(1)).toHaveAccessibleName(/^Recepción\s*Empieza con /);
  await expect(tarjetas(page).nth(2)).toHaveAccessibleName(/^Gerencia\s*Empieza con /);
  await expect(page.getByRole('link', { name: 'Agregar un puesto' })).toHaveAttribute('href', '/panel/usuarios/puestos/nuevo');
  await revisarAccesibilidad(page);
});

test('tocar una tarjeta abre con qué empieza; al regresar, Permisos sigue en «Puestos»', async ({ page }) => {
  await visit(page, '/panel/usuarios?lado=puestos');
  await tarjetas(page).nth(1).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\/puestos\/recepcion$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/panel\/usuarios\?lado=puestos$/);
  await expect(radio(page, 'Puestos')).toHaveAttribute('aria-checked', 'true');
  // Con el teclado (§24): las tarjetas son enlaces; Enter abre.
  await tarjetas(page).first().focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/panel\/usuarios\/puestos\/coach$/);
});

test('cuántas columnas: una en celular; en computadora dos a 1024 con el menú abierto y tres a 1280', async ({ page, isMobile }) => {
  await visit(page, '/panel/usuarios?lado=puestos');
  const columnas = async () => new Set(await Promise.all([0, 1, 2].map(async (i) => Math.round((await tarjetas(page).nth(i).boundingBox())!.x)))).size;
  if (isMobile) {
    expect(await columnas()).toBe(1);
    await expect(page.getByText(/^\d+ puestos?$/)).toBeVisible();
    // 16 del renglón a la primera tarjeta (p7, medido en el dibujo), ya sin moverse.
    const aire = async () => {
      const boton = (await page.getByRole('link', { name: 'Agregar un puesto' }).boundingBox())!;
      return Math.round((await tarjetas(page).first().boundingBox())!.y - boton.y - boton.height);
    };
    await expect.poll(aire).toBe(16);
    return;
  }
  await expect(page.getByText(/^\d+ puestos?$/)).toBeHidden();
  await page.context().addCookies([{ name: 'luma_menu', value: 'abierto', url: new URL(page.url()).origin }]);
  await page.setViewportSize({ width: 1024, height: 768 });
  await visit(page, '/panel/usuarios?lado=puestos');
  expect(await columnas()).toBe(2);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(columnas).toBe(3);
});

test('a 1024 con la letra «Más grande» siguen de dos en dos, nada se corta y «N puestos» vuelve junto al botón', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Es de computadora.');
  await visit(page, '/panel/usuarios?lado=puestos');
  await page.context().addCookies([{ name: 'luma_menu', value: 'abierto', url: new URL(page.url()).origin }]);
  await page.setViewportSize({ width: 1024, height: 768 });
  await visit(page, '/panel/usuarios?lado=puestos');
  await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  const x = async (i: number) => Math.round((await tarjetas(page).nth(i).boundingBox())!.x);
  expect(await x(1)).toBeGreaterThan(await x(0));
  expect(await x(2)).toBe(await x(0));
  // Como en celular: la pista a todo lo ancho y debajo la cuenta y el botón.
  await expect(page.getByText(/^\d+ puestos?$/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('a 390 con la letra «Más grande» se quita la cuenta y el botón llena su renglón', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Es del celular.');
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, '/panel/usuarios?lado=puestos');
  await page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  await expect(page.getByText(/^\d+ puestos?$/)).toBeHidden();
  const boton = (await page.getByRole('link', { name: 'Agregar un puesto' }).boundingBox())!;
  const tarjeta = (await tarjetas(page).first().boundingBox())!;
  expect(Math.abs(boton.width - tarjeta.width)).toBeLessThanOrEqual(1);
  // «N personas» en un solo renglón, sin salirse de su tarjeta.
  const gente = (await tarjetas(page).first().getByText(/^\d+ personas?$/).boundingBox())!;
  expect(gente.height).toBeLessThan(30);
  expect(gente.x + gente.width).toBeLessThanOrEqual(tarjeta.x + tarjeta.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('con el ratón la tarjeta sube y la flecha avanza; al apretar se hunde; con movimiento reducido, nada', async ({ page, isMobile }) => {
  test.skip(isMobile, 'El ratón es de computadora.');
  const tarjeta = tarjetas(page).first();
  const como = () =>
    tarjeta.evaluate((a) => {
      const e = getComputedStyle(a);
      return { sube: e.translate, hunde: e.scale, flecha: getComputedStyle(a.querySelector(':scope > svg')!).translate };
    });
  for (const reducido of [false, true]) {
    await page.emulateMedia({ reducedMotion: reducido ? 'reduce' : 'no-preference' });
    await visit(page, '/panel/usuarios?lado=puestos');
    await tarjeta.hover();
    const quieta = { sube: expect.stringMatching(/^(none|0px( 0px)?)$/), hunde: expect.stringMatching(/^(none|1( 1)?)$/), flecha: expect.stringMatching(/^(none|0px( 0px)?)$/) };
    await expect.poll(como).toEqual(reducido ? quieta : { sube: '0px -2px', hunde: 'none', flecha: '3px' });
    await page.mouse.down();
    await expect.poll(async () => (await como()).hunde).toEqual(reducido ? expect.stringMatching(/^(none|1( 1)?)$/) : '0.98');
    // Se suelta fuera de la tarjeta: no abre nada.
    await page.mouse.move(2, 2);
    await page.mouse.up();
  }
});
