import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';
import { abrirSeccion } from './paginas-comun';

/**
 * Lo que se ve: en el DOM van las dos formas (secciones que se abren y texto corrido), una oculta por ancho. Un texto
 * se busca entero: «LÜMA Pilates» también está dentro de la intro y de Salud y Seguridad.
 */
const visible = (page: Page, texto: string | RegExp) => page.getByText(texto, { exact: typeof texto === 'string' }).filter({ visible: true });

test.describe('sin cuenta', () => {
  test('Términos: sus pestañas, la fecha, las negritas y el contacto del estudio, sin armazón', async ({ page }) => {
    await visit(page, '/cuenta/politicas');
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    const pestanas = page.getByRole('navigation', { name: 'Términos y privacidad' });
    await expect(pestanas.getByRole('link', { name: 'Términos' })).toHaveAttribute('aria-current', 'page');
    await expect(pestanas.getByRole('link', { name: 'Privacidad' })).not.toHaveAttribute('aria-current');
    await expect(page.getByText('Última actualización: 31 de octubre de 2026')).toBeVisible();
    // Sin párrafo de entrada (D-62): bajo la fecha van directo las secciones, sin un renglón vacío en medio.
    await expect(page.getByText(/Bienvenida a LÜMA Pilates/)).toHaveCount(0);
    expect(await page.locator('[data-politicas] > p').count()).toBe(0);
    // Sin cuenta: la marca y «Entrar»; ni barra ni menú.
    await expect(page.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Menú' })).toHaveCount(0);
    await revisarAccesibilidad(page);

    await abrirSeccion(page, 'Política de Cancelación');
    await expect(page.locator('b').filter({ hasText: /^Cancelaciones sin cargo:$/ }).filter({ visible: true })).toBeVisible();
    await abrirSeccion(page, 'Contacto');
    await expect(visible(page, 'LÜMA Pilates')).toBeVisible();
    await expect(visible(page, 'lumapilates.cun@gmail.com')).toBeVisible();
    await expect(visible(page, /^WhatsApp \+52 998/)).toBeVisible();
  });

  test('Privacidad: la pestaña va en la dirección', async ({ page }) => {
    await visit(page, '/cuenta/politicas');
    await page.getByRole('navigation', { name: 'Términos y privacidad' }).getByRole('link', { name: 'Privacidad' }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas\?ver=privacidad$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Aviso de privacidad' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Términos y privacidad' }).getByRole('link', { name: 'Privacidad' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('Última actualización: 5 de diciembre de 2026')).toBeVisible();
    await expect(page.getByText(/^En LÜMA Pilates, respetamos tu privacidad/)).toBeVisible();
    await abrirSeccion(page, 'Información que Recopilamos');
    await expect(page.locator('b').filter({ hasText: /^Datos de salud:$/ }).filter({ visible: true })).toBeVisible();
    // Lo de las copias de seguridad al borrar los datos de salud (2026-12-05).
    await abrirSeccion(page, 'Protección de Datos');
    await expect(page.getByText(/Pueden quedarse un tiempo en las copias de seguridad/).filter({ visible: true })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('en celular: una sección por renglón, todas cerradas al llegar, sin índice', async ({ page }) => {
    test.skip(esComputadora(page), 'En computadora va todo corrido');
    await visit(page, '/cuenta/politicas');
    const botones = page.getByRole('heading', { level: 2 }).getByRole('button');
    await expect(botones).toHaveCount(9);
    for (const b of await botones.all()) await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('navigation', { name: 'En esta página' })).toBeHidden();
    // Se abre y se cierra.
    await abrirSeccion(page, 'Paquetes');
    await expect(visible(page, /^Las clases no utilizadas no son reembolsables/)).toBeVisible();
    await botones.filter({ hasText: 'Paquetes' }).click();
    await expect(visible(page, /^Las clases no utilizadas no son reembolsables/)).toHaveCount(0);
  });

  test('en computadora: todo corrido, columna de 620 y el índice fijo que marca lo que se lee', async ({ page }) => {
    test.skip(!esComputadora(page), 'En celular no hay índice');
    await visit(page, '/cuenta/politicas');
    const indice = page.getByRole('navigation', { name: 'En esta página' });
    await expect(indice.getByRole('link')).toHaveCount(9);
    await expect(indice.getByRole('link', { name: 'Reservaciones' })).toHaveAttribute('aria-current', 'location');
    // Medidas del dibujo (mas-2f.css, .f2-pols-g): 620 de texto, 72 de aire y 260 de índice.
    const col = (await page.locator('[data-politicas]').boundingBox())!;
    const ind = (await indice.boundingBox())!;
    expect(Math.round(col.width)).toBe(620);
    expect(Math.round(ind.width)).toBe(260);
    expect(Math.round(ind.x - (col.x + col.width))).toBe(72);

    // Tocar «Contacto» baja hasta él y lo marca; el índice se queda arriba, a 32 px.
    await indice.getByRole('link', { name: 'Contacto' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Contacto' })).toBeInViewport();
    await expect(indice.getByRole('link', { name: 'Contacto' })).toHaveAttribute('aria-current', 'location');
    expect(Math.round((await indice.boundingBox())!.y)).toBe(32);

    // Al moverse ella misma (la rueda), marca la sección cuyo título ya pasó.
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, -50);
    await page.evaluate(() => document.getElementById('salud-y-seguridad')!.scrollIntoView({ block: 'start' }));
    await expect(indice.getByRole('link', { name: 'Salud y Seguridad' })).toHaveAttribute('aria-current', 'location');
    await expect(indice.getByRole('link', { name: 'Contacto' })).not.toHaveAttribute('aria-current');
    await revisarAccesibilidad(page);
  });
});

test.describe('con cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('desde Tu cuenta, dentro del armazón, y de regreso', async ({ page }) => {
    await visit(page, '/cuenta');
    // Renglón en celular, tarjeta del mosaico en computadora: las dos están en el DOM.
    await page.getByRole('link', { name: /Términos y privacidad/ }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/cuenta\/politicas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Entrar' })).toHaveCount(0);
    await revisarAccesibilidad(page);
    if (esComputadora(page)) {
      await expect(page.getByRole('navigation', { name: 'En esta página' })).toBeVisible();
      // «Cuenta · Términos y privacidad», con la liga de 14 en 500 como las demás hijas de Cuenta (`CuentaMigas`).
      const miga = page.getByRole('main').getByRole('link', { name: 'Cuenta', exact: true });
      await expect(miga).toHaveCSS('font-size', '14px');
      await expect(miga).toHaveCSS('font-weight', '500');
      await expect(miga).toHaveCSS('line-height', '21px');
      await miga.click();
    } else {
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
      await page.getByRole('link', { name: 'Regresar a Cuenta' }).click();
    }
    await expect(page).toHaveURL(/\/cuenta$/);
  });
});
