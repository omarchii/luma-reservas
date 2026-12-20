import { expect, test } from '@playwright/test';
import { ALUMNA, elegirDia, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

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

  // `e-bar-*` de la 4c (aprobado el 2026-12-11), como la del panel (D-29 y D-30): flota a 12 de las orillas, 68 de alto,
  // se esconde al bajar 8 px y regresa al subir o al llegar hasta abajo; ahí lo último de la página queda 24 arriba de ella.
  test('en celular la barra flota, se esconde al bajar y regresa al subir o hasta abajo, donde no tapa nada', async ({ page }) => {
    test.skip(esComputadora(page), 'La barra de abajo es del celular');
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    const caja = async () => (await barra.boundingBox())!;
    for (const [w, h] of [[390, 844], [360, 740]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await visit(page, '/cuenta'); // Tu cuenta: larga en los dos anchos (Mis clases de Sofía no rueda).
      await expect(barra).toBeVisible();
      // 12 de cada orilla y de abajo (sin zona segura), 68 de alto, redonda, blanca al 86 % con su línea.
      expect(await caja(), `a ${w}`).toEqual({ x: 12, y: h - 12 - 68, width: w - 24, height: 68 });
      await expect(barra).toHaveCSS('border-radius', /^(\d{3,}|[\d.]+e\+\d+)px$/);
      await expect(barra).toHaveCSS('background-color', /^(rgba\(255, 255, 255, 0\.86\)|oklab\(0\.999\d* [-\d.e]+ [-\d.e]+ \/ 0\.86\))$/);
      await expect(barra).toHaveCSS('backdrop-filter', 'blur(14px)');
      // C3 (crítica 1): pareja, 0.42 s.
      await expect(barra).toHaveCSS('transition-duration', '0.42s');
      await expect(barra).toHaveCSS('transition-timing-function', 'cubic-bezier(0.4, 0, 0.2, 1)');
      // Los botones: 56 de alto (68 − 6 − 6), el de la página en arena.
      const activa = barra.getByRole('link', { name: 'Cuenta' });
      expect((await activa.boundingBox())!.height).toBe(56);
      await expect(activa).toHaveAttribute('aria-current', 'page');
    }
    const y0 = (await caja()).y;
    // Hasta abajo la barra regresa (grupo 13, abajo): para ver que se esconde, se baja menos de lo que rueda la página.
    // A 360 × 740 Tu cuenta rueda 198 px (Linux y Windows, desde la tanda 4): con 200 tocaba fondo y la barra regresaba.
    const BAJA = 120;
    const rueda = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(rueda, 'Tu cuenta rueda más de lo que se baja; si no, toca fondo y la barra regresa').toBeGreaterThan(BAJA + 20);
    // Un movimiento chico (5 px) no la mueve; bajar 8 o más la esconde, abajo de la pantalla.
    await page.evaluate(() => window.scrollTo(0, 5));
    await page.waitForTimeout(450);
    expect((await caja()).y).toBe(y0);
    await page.evaluate((b) => window.scrollTo(0, b), BAJA);
    await expect.poll(async () => (await caja()).y).toBeGreaterThanOrEqual(740);
    // Subir 8 o más la regresa.
    await page.evaluate((b) => window.scrollTo(0, b - 50), BAJA);
    await expect.poll(async () => (await caja()).y).toBe(y0);
    // 4c, quinta página, grupo 13 (`h-fin-*`): hasta abajo regresa aunque venga bajando, sin tener que subir; lo último de
    // la página queda 24 arriba de ella. Primero se esconde a medio camino, para que regrese por llegar al fondo.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.evaluate((b) => window.scrollTo(0, b), BAJA);
    await expect.poll(async () => (await caja()).y).toBeGreaterThanOrEqual(740);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(async () => (await caja()).y).toBe(y0);
    const fin = await page.evaluate(() => {
      // Lo último que se ve de la página: el borde de abajo más bajo de lo que hay dentro de <main>.
      const cosas = [...document.querySelectorAll('main *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height > 0 && (!e.firstElementChild || ['svg', 'img', 'button', 'input'].includes(e.tagName.toLowerCase())));
      return Math.max(...cosas.map((e) => e.getBoundingClientRect().bottom));
    });
    expect(Math.round(y0 - fin), 'lo último, 24 arriba de la barra').toBe(24);

    // Con el foco dentro, regresa aunque se haya bajado.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300); // que la barra lea la posición de arriba antes de bajar otra vez
    await page.evaluate((b) => window.scrollTo(0, b), BAJA);
    await expect.poll(async () => (await caja()).y).toBeGreaterThanOrEqual(740);
    await barra.getByRole('link', { name: 'Paquetes' }).focus();
    await expect.poll(async () => (await caja()).y).toBe(y0);

    // Con «reducir movimiento» no se esconde (sin tocar fondo, donde regresaría de todos modos).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await visit(page, '/cuenta');
    await page.evaluate((b) => window.scrollTo(0, b), BAJA);
    await page.waitForTimeout(450);
    expect((await caja()).y).toBe(y0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Tableta (D-58): pegada abajo, de orilla a orilla, y no se esconde.
    await page.setViewportSize({ width: 768, height: 1024 });
    await visit(page, '/mis-clases');
    const t = await caja();
    expect({ x: t.x, width: t.width, abajo: Math.round(t.y + t.height) }).toEqual({ x: 0, width: 768, abajo: 1024 });
    await page.evaluate(() => window.scrollTo(0, 300));
    await page.waitForTimeout(450);
    expect((await caja()).y).toBe(t.y);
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
    // El primer ícono a 96, como con el menú abierto (`e-sal-1024`, `c-mis-1024`).
    expect(Math.round((await secciones.getByRole('link', { name: 'Reservar' }).boundingBox())!.y)).toBe(96);
    // `h-sal-1024` de la 4c: la tarjeta del saldo en su número, de 52 × 46, con 10 × 6 de relleno y el número de 26 en su
    // renglón de 26 (antes el renglón se quedaba en 38 y la tarjeta medía 58).
    const saldo = await page.getByRole('complementary', { name: 'Menú' }).locator('[data-saldo-num]').evaluate((n) => {
      const t = n.parentElement!;
      const s = getComputedStyle(t);
      return { ancho: t.getBoundingClientRect().width, alto: t.getBoundingClientRect().height, relleno: `${s.paddingTop} ${s.paddingLeft}`, letra: getComputedStyle(n).fontSize, renglon: n.getBoundingClientRect().height };
    });
    expect(saldo).toEqual({ ancho: 52, alto: 46, relleno: '10px 6px', letra: '26px', renglon: 26 });
  });

  // `a-cta-1280` y `e-x-*`: abajo del menú, la tarjeta del saldo a 24 del renglón del nombre, que mide 52 y queda a 24 de abajo.
  test('el pie del menú de computadora: la tarjeta a 24 del nombre y el nombre a 24 de abajo', async ({ page }) => {
    test.skip(!esComputadora(page), 'El menú de un lado es de computadora');
    for (const w of [1100, 1280]) {
      await page.setViewportSize({ width: w, height: 800 });
      await visit(page, '/');
      const pie = await page.getByRole('complementary', { name: 'Menú' }).evaluate((m) => {
        const [tarjeta, yo] = [...m.lastElementChild!.children].map((e) => e.getBoundingClientRect());
        return { aire: Math.round(yo.top - tarjeta.bottom), alto: Math.round(yo.height), abajo: Math.round(800 - yo.bottom) };
      });
      expect(pie, `a ${w}`).toEqual({ aire: 24, alto: 52, abajo: 24 });
    }
  });

  // La entrada de página usa los cuadros de las piezas (`a-sube`, alumna.css): el [data-pagina] solo la recibe por `.a-pagina`.
  test('en computadora, la página sube al cambiar de sección y no al moverse dentro de una', async ({ page }) => {
    test.skip(!esComputadora(page), 'La entrada es de computadora');
    await page.setViewportSize({ width: 1280, height: 800 });
    const animacion = () => page.locator('[data-pagina]').first().evaluate((el) => getComputedStyle(el).animationName);
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await visit(page, '/');
    // Primera carga: quieta.
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    expect(await animacion()).not.toBe('a-sube');
    // Dentro de la misma sección (del horario a una clase): quieta. En un día con clases que reservar: de noche, hoy puede
    // traer solo lo que ya pasó.
    await elegirDia(page, 0);
    expect(await animacion()).not.toBe('a-sube');
    await page.getByRole('main').getByRole('link', { name: /\. Reservar$/ }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/clase\//);
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    expect(await animacion()).not.toBe('a-sube');
    // De Reservar a Cuenta: sube.
    await secciones.getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect.poll(animacion).toBe('a-sube');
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
