import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DUENA, VERTICAL, ready, visit } from './helpers';

// La foto de Google de una alumna en el panel (2026-12-28): la CSP deja su dominio y, si la foto no carga, sale la inicial.
// Nada sale a internet: `page.route` contesta por Google (la CSP se revisa antes, en el navegador).

/** ¿Carga aquí una foto de esta dirección? */
const carga = (page: Page, src: string) =>
  page.evaluate((s) => new Promise<boolean>((r) => {
    const img = new Image();
    img.onload = () => r(true);
    img.onerror = () => r(false);
    img.src = s;
  }), src);

test.describe('La CSP y la foto de Google', () => {
  test.use({ extraHTTPHeaders: { 'x-real-ip': '10.0.0.61' } });
  test('al entrar se pasa al panel sin cargar la página otra vez, y ahí la foto de Google carga', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Es la misma cabecera en los dos anchos');
    await page.route(/^https:\/\/[a-z0-9.]+\.googleusercontent\.com\//, (r) => r.fulfill({ contentType: 'image/jpeg', body: readFileSync(VERTICAL) }));
    await page.goto('/entrar');
    await page.evaluate(() => void ((window as unknown as { laMisma: boolean }).laMisma = true));
    await page.locator('#email').fill('ximena@prueba.mx');
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await ready(page);
    expect(await page.evaluate(() => (window as unknown as { laMisma?: boolean }).laMisma), 'es la misma página de Entrar').toBe(true);
    expect(await carga(page, 'https://lh3.googleusercontent.com/a/prueba=s96-c')).toBe(true);
    expect(await carga(page, 'https://lh4.googleusercontent.com/a/prueba=s96-c'), 'solo ese dominio').toBe(false);
  });

  test('el panel lleva una sola CSP, con ese dominio; la app de la alumna, sin él', async ({ request }, info) => {
    test.skip(info.project.name !== 'computadora', 'Es la misma cabecera en los dos anchos');
    const base = new URL(info.project.use.baseURL!);
    const csp = async (path: string, host: string) => {
      const r = await request.get(`http://127.0.0.1:${base.port}${path}`, { headers: { 'x-forwarded-host': host }, maxRedirects: 0 });
      return r.headersArray().filter((x) => x.name.toLowerCase() === 'content-security-policy').map((x) => x.value);
    };
    for (const [path, host, si] of [['/panel/alumnas', base.host, true], ['/entrar', base.host, true], ['/entrar', `reservas.${base.host}`, false], ['/cuenta', `reservas.${base.host}`, false]] as const) {
      const todas = await csp(path, host);
      expect(todas, `${host}${path}`).toHaveLength(1);
      expect(todas[0].includes('https://lh3.googleusercontent.com'), `${host}${path}`).toBe(si);
    }
  });
});

test.describe('Si la foto no carga, la inicial', () => {
  test.use({ storageState: DUENA });
  const FOTO = '**/reservas/estudio-arcos.webp';
  const conFoto = (page: Page) => page.getByRole('region', { name: /^Para celebrar hoy/ }).getByRole('button', { name: /^Regina.*Su clase 100/ });

  test('también si falló antes de que React tomara la página', async ({ page }) => {
    let fallo = () => {};
    const yaFallo = new Promise<void>((r) => (fallo = r));
    await page.route(FOTO, (r) => r.abort());
    page.on('requestfailed', (r) => r.url().includes('estudio-arcos') && fallo());
    // El código llega después de la falla: `onError` ya no se entera.
    await page.route('**/_next/static/**/*.js*', async (r) => {
      await yaFallo;
      await r.continue();
    });
    await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
    await expect(conFoto(page).getByText('R', { exact: true })).toBeVisible();
    await expect(conFoto(page).locator('img')).toHaveCount(0);
  });

  test('si carga, se queda la foto', async ({ page }) => {
    await visit(page, '/panel/muestrario/inicio?estado=celebrar-muchas');
    await expect.poll(() => conFoto(page).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  });
});
