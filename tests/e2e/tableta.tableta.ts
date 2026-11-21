import { expect, test } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad as revisar, visit } from './helpers';

// Entre 768 y 1023 px el panel usa el armazón del celular (barra de abajo, sin menú lateral) con más espacio.
// Solo se lee, no se guarda nada: así no cambia lo que esperan las demás pruebas.
test.use({ storageState: DUENA });

test('Inicio: barra de abajo en lugar del menú lateral, y "Más" abre Mi cuenta', async ({ page }) => {
  await visit(page, '/panel');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: /^Más/ }).click();
  const more = page.getByRole('dialog', { name: 'Más' });
  await expect(more.getByRole('link', { name: /Mi cuenta$/ })).toBeVisible();
});

test('Publicar: la pastilla de arriba lleva a la página, no al panel lateral', async ({ page }) => {
  await visit(page, '/panel');
  await page.getByRole('banner').locator('a[href="/panel/publicar"]').click();
  await expect(page).toHaveURL(/\/panel\/publicar$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

async function abrirAcomodar(page: import('@playwright/test').Page) {
  await visit(page, '/panel/equipo');
  await page.getByRole('link', { name: /Gaby/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: /Gaby/ })).toBeVisible();
  await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Cargando tu foto…')).toHaveCount(0);
  return sheet;
}

test('Equipo: la hoja de Acomodar muestra "Usar así" y "Mover abajo" sin bajar', async ({ page }) => {
  const sheet = await abrirAcomodar(page);
  await expect(sheet.getByRole('button', { name: 'Mover abajo' })).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole('button', { name: 'Usar así' })).toBeInViewport({ ratio: 1 });
  await sheet.getByRole('button', { name: 'Cancelar' }).click();
  await expect(sheet).toBeHidden();
});

test.describe('con una coach', () => {
  test.use({ storageState: COACH });
  // Los avisos de la coach en la base de prueba aparecen sin leer; solo mirarlos no los marca.
  test('Avisos: "Sin leer" lleva su pastilla', async ({ page }) => {
    await visit(page, '/panel/avisos');
    const link = page.getByRole('navigation', { name: 'Filtrar avisos' }).getByRole('link', { name: /^Sin leer/ });
    await expect(link).toBeVisible();
    await expect(link).toHaveAccessibleName(/^Sin leer\s*\d+$/);
    // La pastilla se ve con el número; el lector lo lee en el nombre del enlace, no dos veces.
    await expect(link).toContainText(/\d/);
    await expect(link.locator('span[aria-hidden]')).toHaveText(/^\d+$/);
  });
});

test('Accesibilidad en Inicio y en la hoja de Acomodar', async ({ page }) => {
  await visit(page, '/panel');
  await revisar(page);
  const sheet = await abrirAcomodar(page);
  await revisar(page);
  await sheet.getByRole('button', { name: 'Cancelar' }).click();
});
