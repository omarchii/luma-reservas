import { expect, test } from '@playwright/test';
import { ALUMNA, CARLA, SOFIA, esComputadora, escribirCodigo, pedirCodigo, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('Tu cuenta', () => {
  test.use({ storageState: ALUMNA });

  test('su correo y cerrar sesión', async ({ page }) => {
    await visit(page, '/cuenta');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();
    await expect(main.getByText(SOFIA)).toBeVisible();
    await expect(main.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    await expect(main.getByText(/LÜMA Pilates · .+ · Cancún/)).toBeVisible();
    if (!esComputadora(page)) {
      await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' })).toHaveAttribute('aria-current', 'page');
    }
    await revisarAccesibilidad(page);
  });
});

test.describe('Cerrar sesión', () => {
  // Con su propia cuenta: cerrar la sesión de Sofía dejaría sin sesión a las demás pruebas.
  test('entra, regresa a donde iba, y al salir la sesión deja de valer', async ({ page }) => {
    await visit(page, '/entrar?volver=/cuenta');
    await pedirCodigo(page, CARLA);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tu cuenta' })).toBeVisible();

    // Su cookie, para probar al final que la sesión murió en el servidor y no solo en el navegador.
    const token = (await page.context().cookies()).find((c) => c.name === 'luma-alumna.session_token');
    expect(token).toBeDefined();

    // «Cerrar sesión» vive en Tu cuenta, en celular y en computadora (el menú de un lado ya no lo trae).
    await page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/3100\/$/);
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible();

    await page.context().addCookies([token!]);
    await page.goto('/cuenta');
    await expect(page).toHaveURL(/\/entrar$/);
  });
});
