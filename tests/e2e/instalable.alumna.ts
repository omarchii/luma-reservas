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

    // La pestaña (D-59): la página enlaza /icon.svg y /favicon.ico (los de src/app, del panel), y por la dirección de la
    // alumna salen los de la opción elegida (src/app/alumna/icono-pestana e icono-favicon). Sin elegir, la de inicio: la
    // Ü gruesa en carbón sobre marfil. Ningún otro ícono en la página.
    const iconos = page.locator('link[rel="icon"]');
    await expect(iconos).toHaveCount(2);
    const hrefs = await iconos.evaluateAll((ls) => ls.map((l) => l.getAttribute('href') ?? ''));
    expect(hrefs.map((h) => h.split('?')[0]).sort()).toEqual(['/favicon.ico', '/icon.svg']);
    for (const href of hrefs) {
      const r = await pedir(page, href);
      expect(r.status, href).toBe(200);
      expect(r.cache, href).toBe('no-cache');
    }
    const pestana = await pedir(page, '/icon.svg');
    expect(pestana.type).toContain('image/svg+xml');
    expect(pestana.text).toContain('<rect width="512" height="512" rx="112" fill="#f9f3e8"/>');
    expect(pestana.text).toContain('stroke="#2c2c2c" stroke-width="54"');
    expect((await pedir(page, '/favicon.ico')).type).toContain('image/x-icon');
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
