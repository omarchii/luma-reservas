import { expect, test } from '@playwright/test';
import { pedir, visit } from './alumna-helpers';

test.describe('App instalable', () => {
  test('la página enlaza su manifiesto, que dice cómo se instala', async ({ page }) => {
    await visit(page, '/entrar');
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');

    // Por la dirección de la alumna es el suyo, no el del panel (src/app/manifest.ts).
    const res = await pedir(page, '/manifest.webmanifest');
    expect(res.status).toBe(200);
    expect(res.type).toContain('application/manifest+json');
    const manifest = JSON.parse(res.text) as { orientation?: string; icons: { src: string; purpose: string }[] };
    expect(manifest).toMatchObject({ id: '/', name: 'LÜMA Pilates', description: 'Reserva tus clases de Pilates Reformer en LÜMA, Cancún.', short_name: 'LÜMA', start_url: '/', scope: '/', display: 'standalone', background_color: '#f9f3e8', theme_color: '#f9f3e8' });
    expect(manifest.orientation).toBeUndefined();
    expect(manifest.icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
    for (const icon of manifest.icons) {
      const img = await pedir(page, icon.src);
      expect(img.status, icon.src).toBe(200);
      expect(img.type, icon.src).toContain('image/png');
    }
    // El del iPhone (apple-touch-icon): la página lo enlaza en /apple-icon.png (Next le suma ?…), y por la dirección de la
    // alumna esa dirección la sirve src/app/alumna/icono-apple con el ícono elegido en Ajustes y sin guardarlo en caché
    // (la estática de Next diría otra cosa: `no-cache, no-store` aquí y `public, max-age=0, must-revalidate` en producción).
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /^\/apple-icon\.png(\?|$)/);
    const apple = await pedir(page, '/apple-icon.png');
    expect(apple.status).toBe(200);
    expect(apple.type).toContain('image/png');
    expect(apple.cache).toBe('no-cache');
  });

  test('el service worker se registra', async ({ page }) => {
    await visit(page, '/entrar');
    const sw = await pedir(page, '/sw.js');
    expect(sw.status).toBe(200);
    expect(sw.type).toContain('javascript');
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration('/')));
  });

  test('sin internet, enseña «Sin conexión»', async ({ page, context }) => {
    await visit(page, '/entrar');
    // El service worker toma la página en cuanto se activa (clients.claim).
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto('/cuenta').catch(() => undefined);
    await expect(page.getByRole('heading', { name: 'Sin conexión.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
    await context.setOffline(false);
  });
});
