import { expect, test } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El armazón', () => {
  test.use({ storageState: ALUMNA });

  test('barra de abajo en celular, menú a un lado en computadora', async ({ page }) => {
    await visit(page, '/');
    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const menu = page.getByRole('complementary', { name: 'Menú' });
    // Solo una de las dos navegaciones existe a cada ancho (la otra está oculta).
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await expect(secciones).toHaveCount(1);
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    await expect(secciones.getByRole('link', { name: 'Mis clases' })).toBeVisible();
    await expect(secciones.getByRole('link', { name: 'Paquetes' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(menu).toBeVisible();
      await expect(menu.getByText('Sofía Martínez')).toBeVisible();
      // Las mismas cuatro del celular; el nombre de abajo solo dice quién eres (sin botón de salir).
      await expect(secciones.getByRole('link')).toHaveCount(4);
      await expect(menu.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
    } else {
      await expect(menu).toBeHidden();
    }
    await expect(secciones.getByRole('link', { name: 'Cuenta' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('en computadora, Cuenta abre Tu cuenta y ahí está Cerrar sesión', async ({ page }) => {
    test.skip(!esComputadora(page), 'El menú de un lado es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    await visit(page, '/');
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await expect(secciones.getByRole('link')).toHaveText(['Reservar', 'Mis clases', 'Paquetes', 'Cuenta']);
    await secciones.getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect(secciones.getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('complementary', { name: 'Menú' }).getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  });

  test('de 1024 a 1199 px el menú se queda en puros íconos, con su nombre', async ({ page }) => {
    test.skip(!esComputadora(page), 'El menú de un lado es de computadora');
    await page.setViewportSize({ width: 1100, height: 800 });
    await visit(page, '/');
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    for (const nombre of ['Reservar', 'Mis clases', 'Paquetes', 'Cuenta']) {
      await expect(secciones.getByRole('link', { name: nombre })).toBeVisible();
    }
    await expect(page.getByRole('complementary', { name: 'Menú' })).toHaveCSS('width', '76px');
  });

  test('en computadora, la página sube al cambiar de sección y no al moverse dentro de una', async ({ page }) => {
    test.skip(!esComputadora(page), 'La entrada es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    const animacion = () => page.locator('[data-pagina]').first().evaluate((el) => getComputedStyle(el).animationName);
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await visit(page, '/');
    // Primera carga: quieta.
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    expect(await animacion()).not.toBe('a-pagina');
    // Dentro de la misma sección (del horario a una clase): quieta.
    await page.getByRole('main').getByRole('link', { name: /\. Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/clase\//);
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    expect(await animacion()).not.toBe('a-pagina');
    // De Reservar a Cuenta: sube.
    await secciones.getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect.poll(animacion).toBe('a-pagina');
  });

  test('al abrir la app se renueva su sesión de 90 días', async ({ page }) => {
    // Lo hace RefreshAlumnaSession, montado en el layout de la app: sin él la cookie no se renueva.
    const renovada = page.waitForRequest('**/api/alumna/auth/get-session');
    await visit(page, '/');
    await renovada;
  });

  test('con sesión, Entrar lleva a donde iba', async ({ page }) => {
    await page.goto('/entrar?volver=/paquetes');
    await expect(page).toHaveURL(/\/paquetes$/);
  });
});

/** La página que no existe (dibujo `p404`): título de 30 en celular y 40 en computadora, texto de 18 y botón de 200 mínimo. */
test('la 404 con las medidas de su dibujo', async ({ page }) => {
  await page.goto('/esta-pagina-no-existe');
  const titulo = page.getByRole('heading', { level: 1, name: 'Uy, aquí no hay nada.' });
  await expect(titulo).toHaveCSS('font-size', esComputadora(page) ? '40px' : '30px');
  // Un solo renglón en los dos anchos (33 y 44): con 36 se partía en dos en celular.
  expect((await titulo.boundingBox())!.height).toBeCloseTo(esComputadora(page) ? 44 : 33, 0);
  const apoyo = page.getByText('Puede que la liga esté incompleta o que la página ya no exista.');
  await expect(apoyo).toHaveCSS('font-size', '18px');
  await expect(apoyo).toHaveCSS('line-height', '29.25px');
  // Repartido parejo en dos renglones (D-60): a 1280 «exista.» quedaba sola.
  await expect(apoyo).toHaveCSS('text-wrap-style', 'balance');
  expect((await page.getByRole('link', { name: 'Ir al horario' }).boundingBox())!.width).toBe(200);
  // «LÜMA» arriba, en la cabecera de 72 (80 en computadora).
  const cabecera = page.getByRole('banner');
  await expect(cabecera).toHaveText('LÜMA');
  expect((await cabecera.boundingBox())!.height).toBe(esComputadora(page) ? 80 : 72);
});

/** En tableta (600 a 1023) la 404 de la alumna va en la columna de tableta (`.tel.tab`: 560 con 20 por lado): el texto, en un renglón (`e-404-768`). */
test('la 404 en tableta: el texto en un renglón', async ({ page }) => {
  test.skip(esComputadora(page), 'Un solo ancho de tableta basta');
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/esta-pagina-no-existe');
  const apoyo = page.getByText('Puede que la liga esté incompleta o que la página ya no exista.');
  await expect(apoyo).toBeVisible();
  expect((await apoyo.boundingBox())!.height, 'un solo renglón de 29.25').toBeCloseTo(29.25, 0);
  // El título, el texto y el botón al centro de la pantalla.
  const centro = (c: { x: number; width: number }) => c.x + c.width / 2;
  expect(Math.abs(centro((await apoyo.boundingBox())!) - 384)).toBeLessThan(1);
  expect(Math.abs(centro((await page.getByRole('link', { name: 'Ir al horario' }).boundingBox())!) - 384)).toBeLessThan(1);
});
