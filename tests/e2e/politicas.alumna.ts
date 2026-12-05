import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/** En celular abre la sección (cerrada al llegar); en computadora ya se ve, no hay nada que abrir. */
async function abrirSeccion(page: Page, titulo: string) {
  if (esComputadora(page)) return;
  const boton = page.getByRole('heading', { level: 2 }).getByRole('button', { name: titulo, exact: true });
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
}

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
      await page.getByRole('main').getByRole('link', { name: 'Cuenta', exact: true }).click();
    } else {
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
      await page.getByRole('link', { name: 'Regresar a Tu cuenta' }).click();
    }
    await expect(page).toHaveURL(/\/cuenta$/);
  });
});

// Para la comprobación visual (Step 9). Solo con CAPTURAS=1; quedan en fidelidad/alumna/ (no va a git).
test.describe('capturas', () => {
  test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
  // A tamaño real (390 px de ancho en celular), como las del dibujo.
  test.use({ deviceScaleFactor: 1 });

  async function foto(page: Page, nombre: string) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
    await page.screenshot({ path: `fidelidad/alumna/${esComputadora(page) ? 'computadora' : 'celular'}/2f-${nombre}.png`, fullPage: true });
  }

  test('sin cuenta', async ({ page }) => {
    if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/cuenta/politicas');
    await foto(page, 'terminos-sin-cuenta');
    await abrirSeccion(page, 'Política de Cancelación');
    await foto(page, 'terminos-abierta');
    await visit(page, '/cuenta/politicas?ver=privacidad');
    await foto(page, 'privacidad-sin-cuenta');
  });

  test.describe('con cuenta', () => {
    test.use({ storageState: ALUMNA });
    test('con cuenta', async ({ page }) => {
      if (esComputadora(page)) await page.setViewportSize({ width: 1280, height: 800 });
      await visit(page, '/cuenta/politicas');
      await foto(page, 'terminos-con-cuenta');
      await abrirSeccion(page, 'Política de Cancelación');
      await foto(page, 'terminos-abierta-con-cuenta');
      await visit(page, '/cuenta/politicas?ver=privacidad');
      await foto(page, 'privacidad-con-cuenta');
    });
  });
});
