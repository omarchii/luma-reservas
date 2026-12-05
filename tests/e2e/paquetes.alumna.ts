import { expect, test, type Page } from '@playwright/test';
import { ALUMNA, NUNCA, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

/**
 * Tu paquete: en celular, su sección arriba de la página; en computadora, la columna derecha. La página pinta las dos
 * versiones y esconde una con CSS: `getByRole` no ve la escondida, `getByText` sí (por eso los `filter({ visible: true })`).
 */
const tuPaquete = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Tu paquete' }) : page.getByRole('region', { name: 'Tu paquete' }));

test.describe('Paquetes, con quien ya tomó clase', () => {
  test.use({ storageState: ALUMNA });

  test('su paquete en el boleto, con «Ver movimientos» (sin «Congelar»: vive en Mis clases), y lo que vende el estudio sin comprar', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText(/^clases? te queda/)).toBeVisible();
    await expect(tu.getByText(/^de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveAttribute('href', '/paquetes?ver=movimientos');
    await expect(tu.getByRole('link', { name: 'Congelar' })).toHaveCount(0);
    await expect(page.getByText('Bueno saber', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Si viajas', { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Comprar/ })).toHaveCount(0);
    await expect(page.getByText('Clase muestra')).toHaveCount(0);
    if (esComputadora(page)) {
      const fichas = page.getByRole('radiogroup', { name: '¿Cuántas clases quieres?' });
      // Abre con el recomendado elegido.
      await expect(fichas.getByRole('radio', { checked: true })).toHaveCount(1);
      await expect(page.getByText('Recomendado').filter({ visible: true })).toBeVisible();
      await fichas.getByRole('radio', { name: '16 clases' }).click();
      await expect(fichas.getByRole('radio', { name: '16 clases' })).toBeChecked();
      await expect(page.getByRole('heading', { name: 'Para venir 2 o 3 veces por semana.' })).toBeVisible();
      await expect(page.getByText('Lo que te sale cada clase')).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Más clases' })).toBeVisible();
      await expect(page.getByText('12 clases', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });

  test('«Ver movimientos» abre la lista y se cierra de regreso', async ({ page }) => {
    await visit(page, '/paquetes');
    await tuPaquete(page).getByRole('link', { name: 'Ver movimientos' }).click();
    const hoja = page.getByRole('dialog', { name: /movimientos/ });
    await expect(hoja.getByText('Tus movimientos.')).toBeVisible();
    await expect(hoja.getByText(/^Te quedan \d+ de 12 · vence \d+ \w+$/)).toBeVisible();
    await expect(hoja.getByText('Paquete de 12 clases', { exact: true })).toBeVisible();
    // Sofía trae ocho movimientos sembrados (e2e-prepare.ts): se ven cinco y el alta, la más vieja, queda detrás de
    // «Ver los N movimientos». Al tocarlo, el botón desaparece y el foco pasa al primer renglón nuevo.
    await expect(hoja.getByText('Recibiste tu paquete de 12 clases')).toHaveCount(0);
    await hoja.getByRole('button', { name: /^Ver los \d+ movimientos$/ }).click();
    await expect(hoja.getByRole('listitem').nth(5)).toBeFocused();
    await expect(hoja.getByText('Recibiste tu paquete de 12 clases')).toBeVisible();
    await expect(hoja.getByText('Reservaste una clase').first()).toBeVisible();
    await expect(hoja.getByText('Aquí sale cada clase que reservas o cancelas y cada paquete que recibes.')).toBeVisible();
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page).toHaveURL(/\/paquetes$/);
    await expect(tuPaquete(page).getByRole('link', { name: 'Ver movimientos' })).toBeFocused();
  });
});

test.describe('Paquetes, con quien nunca ha tenido paquete', () => {
  test.use({ storageState: NUNCA });

  test('«Aún sin paquete», sin pie, y sale la clase muestra', async ({ page }) => {
    await visit(page, '/paquetes');
    const tu = tuPaquete(page);
    await expect(tu.getByText('Aún sin paquete')).toBeVisible();
    await expect(tu.getByText('Elige el tuyo')).toBeVisible();
    await expect(tu.getByRole('link', { name: 'Ver movimientos' })).toHaveCount(0);
    if (esComputadora(page)) await expect(page.getByRole('radio', { name: 'Clase muestra' })).toBeVisible();
    else {
      await expect(page.getByRole('heading', { name: 'Elige tu paquete' })).toBeVisible();
      await expect(page.getByText('Clase muestra', { exact: true }).filter({ visible: true })).toBeVisible();
    }
    await revisarAccesibilidad(page);
  });
});
