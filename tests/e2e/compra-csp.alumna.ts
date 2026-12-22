import { expect, test } from '@playwright/test';
import { ALUMNA, visit } from './alumna-helpers';

/*
 * La CSP de la compra no sale de `/compra/*` aunque la salida la haga el router (T4e, R2; spec 3b §11.4): la guarda del layout
 * de la alumna carga la página entera. Una compra que no existe da la 404 de la alumna, que se carga en `/compra/…` y cuyo
 * «Ir al horario» es una liga del router: la salida más corta sin sembrar nada. Los encabezados, en compra-csp.spec.ts.
 */
test.use({ storageState: ALUMNA });

test('salir de /compra con el router acaba en una carga completa, con la CSP de siempre y una sola vez', async ({ page }) => {
  // Los documentos que se piden, en orden (los pedidos del router no son navegaciones).
  const documentos: string[] = [];
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documentos.push(new URL(r.url()).pathname);
  });
  const compra = '/compra/00000000-0000-4000-8000-000000000000';
  await visit(page, compra);
  // Lo que sigue se espera en el documento nuevo: esta marca se va con el viejo, que alcanza a pintar el horario.
  await page.evaluate(() => void Object.assign(window, { documentoViejo: true }));
  const [horario] = await Promise.all([
    page.waitForResponse((r) => r.request().isNavigationRequest() && r.request().resourceType() === 'document' && new URL(r.url()).pathname === '/', { timeout: 30_000 }),
    page.getByRole('link', { name: 'Ir al horario' }).click(),
  ]);
  const csp = (await horario.headersArray()).filter((h) => h.name.toLowerCase() === 'content-security-policy');
  expect(csp).toHaveLength(1);
  await page.waitForFunction(() => !('documentoViejo' in window));
  await expect(page.getByRole('group', { name: 'Días' })).toBeVisible();
  expect(documentos).toEqual([compra, '/']);

  // Ya fuera de la compra, moverse por la app no vuelve a cargar la página.
  await page.locator('html[data-hydrated]').waitFor();
  await page.locator('a[href="/paquetes"]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL((u) => u.pathname === '/paquetes');
  expect(documentos).toEqual([compra, '/']);
});
