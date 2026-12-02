import { expect, test } from '@playwright/test';
import { ALUMNA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

test.describe('El armazón', () => {
  test.use({ storageState: ALUMNA });

  test('barra de abajo en celular, menú a un lado en computadora', async ({ page }) => {
    await visit(page, '/');
    // En celular el título es el día («Hoy, lunes 30»); en computadora, «Horario» (plan del 2c, lectura 19).
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const menu = page.getByRole('complementary', { name: 'Menú' });
    // Solo una de las dos navegaciones existe a cada ancho (la otra está oculta).
    const secciones = page.getByRole('navigation', { name: 'Secciones' });
    await expect(secciones).toHaveCount(1);
    await expect(secciones.getByRole('link', { name: 'Reservar' })).toHaveAttribute('aria-current', 'page');
    await expect(secciones.getByRole('link', { name: 'Mis clases' })).toBeVisible();
    await expect(secciones.getByRole('link', { name: 'Paquetes' })).toBeVisible();
    if (esComputadora(page)) {
      await expect(menu).toBeVisible();
      await expect(menu.getByText('Sofía Martínez')).toBeVisible();
      await expect(menu.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
      await expect(secciones.getByRole('link', { name: 'Cuenta' })).toHaveCount(0);
    } else {
      await expect(menu).toBeHidden();
      await expect(secciones.getByRole('link', { name: 'Cuenta' })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('al abrir la app se renueva su sesión de 90 días', async ({ page }) => {
    // Lo hace RefreshAlumnaSession, montado en el layout de la app: sin él la cookie no se renueva.
    const renovada = page.waitForRequest('**/api/alumna/auth/get-session');
    await visit(page, '/');
    await renovada;
  });

  test('con sesión, Entrar lleva a donde iba', async ({ page }) => {
    await page.goto('/entrar?volver=/paquetes');
    await expect(page).toHaveURL(/\/paquetes$/);
  });
});
