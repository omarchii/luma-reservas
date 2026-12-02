import { expect, test } from '@playwright/test';
import { PANEL_URL, codigoDe } from './alumna-helpers';

// Spec, sección 2: lo de un lado da 404 en el otro. No necesita sesión.
test.describe('Dos direcciones, un sistema', () => {
  test('por la dirección de la alumna no existe nada del panel', async ({ page }) => {
    for (const path of ['/panel', '/panel/equipo', '/api/auth/get-session', '/api/public/site', '/olvide-mi-contrasena', '/alumna', '/alumna/entrar']) {
      expect(await codigoDe(page, path), path).toBe(404);
    }
    await expect(page.getByRole('heading', { name: 'Uy, aquí no hay nada.' })).toBeVisible();
    await expect(page.getByText('Página no encontrada')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir al inicio' })).toBeVisible();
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
