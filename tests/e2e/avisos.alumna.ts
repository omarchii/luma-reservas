import { expect, test } from '@playwright/test';
import { ANCHOS, revisarAccesibilidad, sesionAvisos, visit } from './alumna-helpers';

// Cada ancho con su alumna (scripts/e2e-prepare.ts): abrir la bandeja deja vistos sus avisos, así que las pruebas no
// dependen del orden ni del otro proyecto.
for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`la campana (${ancho})`, () => {
    test.use({ storageState: sesionAvisos('campana', ancho) });
    test.beforeEach(({}, info) => test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho'));

    test('está en las pestañas y dice cuántos nuevos hay', async ({ page }) => {
      for (const ruta of ['/', '/mis-clases', '/paquetes', '/cuenta']) {
        await visit(page, ruta);
        const campana = page.getByRole(ancho === 'compu' ? 'button' : 'link', { name: /^Tus avisos/ }).filter({ visible: true });
        await expect(campana).toHaveCount(1);
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
      }
    });

    if (ancho === 'compu') {
      test('abre la bandeja ahí mismo y la deja vista', async ({ page }) => {
        await visit(page, '/paquetes');
        // El nombre cambia al abrirla (ya no hay nuevos): se busca por el principio y el número se revisa aparte.
        const campana = page.getByRole('button', { name: /^Tus avisos/ });
        await expect(campana).toHaveAccessibleName('Tus avisos, 2 nuevos');
        await campana.click();
        const panel = page.getByRole('dialog', { name: 'Tus avisos' });
        await expect(panel.getByText('Aceptamos tu pausa')).toBeVisible();
        await expect(panel.getByText('2 nuevos')).toBeVisible();
        await expect(panel.getByRole('region', { name: 'Nuevos' }).getByRole('link')).toHaveCount(2);
        await expect(page).toHaveURL(/\/paquetes$/);
        await revisarAccesibilidad(page);
        await page.keyboard.press('Escape');
        await expect(panel).toHaveCount(0);
        await expect(campana).toBeFocused();
        await expect(campana).toHaveAccessibleName('Tus avisos');
        await campana.click();
        await expect(panel.getByRole('region', { name: 'Ya los viste' })).toBeVisible();
        await expect(panel.getByRole('link', { name: 'Elegir qué me avisan' })).toHaveAttribute('href', '/cuenta/avisos');
        // Un aviso que lleva a la página donde ya está (/paquetes) igual cierra el panel.
        await panel.getByRole('link', { name: /Aceptamos tu pausa/ }).click();
        await expect(panel).toHaveCount(0);
        await expect(page).toHaveURL(/\/paquetes$/);
      });

      test('si no se pudo cargar, «Reintentar»', async ({ page }) => {
        await visit(page, '/');
        await page.context().setOffline(true);
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
        await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus avisos.' })).toBeVisible();
        await page.context().setOffline(false);
        await page.getByRole('button', { name: 'Reintentar' }).click();
        await expect(page.getByRole('dialog', { name: 'Tus avisos' }).getByRole('region').first()).toBeVisible();
      });
    }
  });
}
