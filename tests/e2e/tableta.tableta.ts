import { expect, test } from '@playwright/test';
import { DUENA, revisarAccesibilidad as revisar, visit } from './helpers';

// Entre 768 y 1023 px el panel usa el armazón del celular (barra de abajo, sin menú lateral) con más espacio.
// Solo se lee, no se guarda nada: así no cambia lo que esperan las demás pruebas.
test.use({ storageState: DUENA });

// Alumnas: tarea 5, ya tiene pantalla: Gerencia tiene cinco partes y Cuenta pasa a «Más» (barraDe).
test('Inicio: barra de abajo en lugar del menú lateral, y «Más» lleva a Cuenta', async ({ page }) => {
  await visit(page, '/panel');
  await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('button', { name: 'Más' }).click();
  await page.getByRole('navigation', { name: 'Más secciones' }).getByRole('link', { name: /Tu cuenta$/ }).click();
  await expect(page).toHaveURL(/\/panel\/cuenta$/);
});

test('Publicar: el renglón de Ajustes lleva a la página, no al panel lateral', async ({ page }) => {
  await visit(page, '/panel/ajustes');
  await page.getByRole('main').locator('a[href="/panel/publicar"]').click();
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
  await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕ de Acomodar la foto, sin «Cancelar» (D-69; crítica 1, 2026-12-15)
  await expect(sheet).toBeHidden();
});

test('Accesibilidad en Inicio y en la hoja de Acomodar', async ({ page }) => {
  await visit(page, '/panel');
  await revisar(page);
  const sheet = await abrirAcomodar(page);
  await revisar(page);
  await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕ de Acomodar la foto, sin «Cancelar» (D-69; crítica 1, 2026-12-15)
});
