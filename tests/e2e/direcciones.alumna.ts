import { expect, test } from '@playwright/test';
import { ALUMNA, PANEL_URL, codigoDe } from './alumna-helpers';

// Spec, sección 2: lo de un lado da 404 en el otro. No necesita sesión.
test.describe('Dos direcciones, un sistema', () => {
  test('por la dirección de la alumna no existe nada del panel', async ({ page }) => {
    for (const path of ['/panel', '/panel/equipo', '/api/auth/get-session', '/api/public/site', '/olvide-mi-contrasena', '/alumna', '/alumna/entrar']) {
      expect(await codigoDe(page, path), path).toBe(404);
    }
  });

  // Una 404 por lado (D-60). A la de la alumna se llega con lo que es del panel o con una dirección que no existe.
  test('la 404 de la alumna lleva al horario y a Escríbenos; la del panel, al inicio', async ({ page }) => {
    for (const path of ['/panel', '/esta-pagina-no-existe', '/cuenta/no-existe']) {
      expect(await codigoDe(page, path), path).toBe(404);
      await expect(page.getByText('Página no encontrada')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
      await expect(page).toHaveTitle('No encontramos esa página · LÜMA Pilates');
      await expect(page.getByRole('link')).toHaveText(['Ir al horario', 'Escríbenos']);
    }
    expect(await codigoDe(page, `${PANEL_URL}/esta-pagina-no-existe`)).toBe(404);
    await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
    await expect(page).toHaveTitle('No encontramos esa página · LÜMA Pilates');
    await expect(page.getByRole('link')).toHaveText(['Ir al inicio']);
  });

  // Una liga cortada que se abre con mala señal: la 404 viene entera en el HTML, sin esperar al JavaScript. También con
  // lo que parece un archivo (`/algo.png`), que no pasa por la carpeta de la alumna.
  test.describe('sin JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('la 404 de la alumna llega completa en el HTML', async ({ page }) => {
      for (const path of ['/esta-pagina-no-existe', '/cuenta/no-existe', '/panel', '/algo.png', '/instalar.html']) {
        expect(await codigoDe(page, path), path).toBe(404);
        await expect(page.getByText('Página no encontrada')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
        await expect(page.getByRole('link')).toHaveText(['Ir al horario', 'Escríbenos']);
      }
    });
  });

  test('«Escríbenos» de la 404, sin sesión, abre el WhatsApp del estudio', async ({ page }) => {
    await page.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'WhatsApp' }));
    await page.goto('/esta-pagina-no-existe');
    await page.getByRole('link', { name: 'Escríbenos' }).click();
    await expect(page).toHaveURL(/^https:\/\/wa\.me\/52\d{10}\?text=Hola/);
  });

  test('por la dirección del panel no existe nada de la alumna', async ({ page }) => {
    for (const path of ['/alumna', '/alumna/entrar', '/alumna/manifest.webmanifest', '/sin-conexion', '/api/alumna/auth/ok', '/sw.js', '/mis-clases', '/cuenta']) {
      expect(await codigoDe(page, `${PANEL_URL}${path}`), path).toBe(404);
    }
  });

  test('por la dirección del panel, el manifiesto es el del panel', async ({ page }) => {
    // Con page.request y no con pedir(): es otra dirección y un fetch desde la página chocaría con CORS.
    const res = await page.request.get(`${PANEL_URL}/manifest.webmanifest`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'LÜMA Pilates · Panel', start_url: '/panel' });
  });

  test('en las dos responden la salud del servidor y los archivos', async ({ page }) => {
    for (const base of ['', PANEL_URL]) {
      expect(await codigoDe(page, `${base}/api/salud`), `${base}/api/salud`).toBe(200);
      expect(await codigoDe(page, `${base}/favicon.ico`), `${base}/favicon.ico`).toBe(200);
    }
  });

  test('las cuentas de la alumna solo se atienden por su dirección', async ({ page }) => {
    expect(await codigoDe(page, '/api/alumna/auth/ok')).toBe(200);
    expect(await codigoDe(page, `${PANEL_URL}/api/auth/ok`)).toBe(200);
  });
});

test.describe('la 404, con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('una página suya con un id que no es, también (sin sesión manda antes a Entrar)', async ({ page }) => {
    expect(await codigoDe(page, '/clase/no-existe')).toBe(404);
    await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
    // El título de la 404, no el de la página que la llama («Elige tu lugar»).
    await expect(page).toHaveTitle('No encontramos esa página · LÜMA Pilates');
    await expect(page.getByRole('link')).toHaveText(['Ir al horario', 'Escríbenos']);
  });

  test('«Ir al horario» abre el horario', async ({ page }) => {
    await page.goto('/esta-pagina-no-existe');
    await page.getByRole('link', { name: 'Ir al horario' }).click();
    await expect(page).toHaveURL(/^http:\/\/reservas\.localhost:\d+\/$/);
    await expect(page.getByRole('group', { name: 'Días' })).toBeVisible();
  });

  test('«Escríbenos» abre el de su cuenta', async ({ page }) => {
    await page.goto('/esta-pagina-no-existe');
    await page.getByRole('link', { name: 'Escríbenos' }).click();
    await expect(page).toHaveURL(/\/cuenta\/escribenos$/);
    await expect(page.getByRole('heading', { level: 1, name: '¿En qué te ayudamos?' })).toBeVisible();
  });
});
