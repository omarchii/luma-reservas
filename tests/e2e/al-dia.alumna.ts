import { expect, test, type Page, type Request } from '@playwright/test';
import { ALUMNA, elegirDia, visit } from './alumna-helpers';

// 5a, F12: la app de la alumna se pone al día sola al volver tras un rato fuera (y a la medianoche de Cancún, que prueba
// tests/alumna-al-dia.test.ts con el reloj falso: el servidor de pruebas no cambia de día). Sin nada que se vea: vuelve a
// leer (`router.refresh()`), sin recargar la página y sin perder el día elegido de la tira.
test.use({ storageState: ALUMNA });

/** La pestaña se esconde o se vuelve a ver (el navegador de pruebas siempre se ve). */
const verse = (page: Page, visible: boolean) =>
  page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { value: v ? 'visible' : 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visible);

/** Una lectura de la pantalla de Next (no un prefetch de una liga). */
const esLectura = (r: Request) => r.headers()['rsc'] === '1' && !r.headers()['next-router-prefetch'] && new URL(r.url()).pathname === '/';

test('Reservar: al volver tras un rato fuera vuelve a leer, sin recargar ni perder el día elegido; un momento fuera, nada', async ({ page }) => {
  await page.clock.install({ time: new Date() });
  await visit(page, '/?vista=dia');
  await elegirDia(page, 1);
  const url = page.url();
  // Una recarga entera lo borraría.
  await page.evaluate(() => ((window as unknown as { __sigue: boolean }).__sigue = true));
  const lecturas: string[] = [];
  page.on('request', (r) => {
    if (esLectura(r)) lecturas.push(r.url());
  });

  // Un cambio de pestaña de unos segundos: nada.
  await verse(page, false);
  await page.clock.fastForward(10_000);
  await verse(page, true);
  await page.clock.fastForward(1_000);
  await page.waitForTimeout(500);
  expect(lecturas).toEqual([]);

  // Más de un minuto fuera: una lectura.
  await verse(page, false);
  await page.clock.fastForward(61_000);
  const lectura = page.waitForRequest(esLectura);
  await verse(page, true);
  await lectura;
  await expect.poll(() => lecturas.length).toBe(1);
  expect(page.url()).toBe(url);
  expect(await page.evaluate(() => (window as unknown as { __sigue?: boolean }).__sigue)).toBe(true);
  await expect(page.getByRole('group', { name: 'Días' }).getByRole('button', { pressed: true })).toHaveCount(1);
});
