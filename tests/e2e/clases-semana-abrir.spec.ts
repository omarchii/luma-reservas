import { expect, test, type Page } from '@playwright/test';
import { DUENA, datosClases, enClases, visit } from './helpers';

// Abre de verdad los días de una semana, que las otras pruebas de Clases pueden esperar ver sin abrir: por eso va en su
// proyecto, `semana-abrir` (playwright.config.ts), cuando ya terminaron `computadora` y `telefono`.
const semana = (page: Page) => page.locator('[data-vista="semana"]');
const abrir = (page: Page) => semana(page).getByRole('button', { name: 'Abrir ya toda la semana' });

test.describe.serial('Gerencia abre la semana', () => {
  test.use({ storageState: DUENA });
  // Gasta estado (abre días de la base): un reintento encontraría la semana ya abierta.
  test.describe.configure({ retries: 0 });

  test('sin red: lo dice y la semana se queda como estaba', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.semanaAbrir.lunes }));
    await page.route('**/panel/clases**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await abrir(page).click();
    await expect(page.getByText('No se pudo abrir. Revisa tu internet y vuelve a intentar.')).toBeVisible();
    await expect(abrir(page)).toBeEnabled();
    await expect(semana(page).locator('[data-dia]').first()).toBeVisible();
  });

  test('«Abrir ya toda la semana» y «Deshacer»', async ({ page }) => {
    const d = datosClases();
    await visit(page, enClases({ semana: d.semanaAbrir.lunes }));
    await expect(abrir(page)).toBeVisible();
    // Los días después de lo armado siguen diciendo «Se abre el …»: el servidor no los abre.
    const fechas = await semana(page).locator('[data-dia]').evaluateAll((els) => els.map((e) => e.getAttribute('data-dia') ?? ''));
    const despues = fechas.filter((f) => f > d.armadoHasta).length;
    const sinAbrir = semana(page).locator('[data-dia]').filter({ hasText: 'Se abre el' });
    const antes = await sinAbrir.count();
    expect(antes, 'la semana de `semanaAbrir` trae días por abrir').toBeGreaterThan(despues);
    await abrir(page).click();
    await expect(page.getByText(/^Listo\. Las alumnas ya pueden reservar hasta el /)).toBeVisible();
    await expect(sinAbrir).toHaveCount(despues);
    await expect(abrir(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(sinAbrir).toHaveCount(antes);
  });
});
