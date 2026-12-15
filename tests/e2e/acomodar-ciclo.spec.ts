import { expect, test } from '@playwright/test';
import { SALE_AL_PUBLICAR } from '../../src/components/publish/listo-publicar';
import { DUENA, uploadPhoto, VERTICAL, visit } from './helpers';

// Cuando la foto tardaba en llegar, abrir "Acomodar" a veces entraba en un ciclo de React ("Maximum update depth
// exceeded") y la hoja dejaba de responder. Pasaba en una de cada cuatro pruebas así; con el arreglo, en ninguna.
test.describe('Acomodar, con la foto llegando tarde', () => {
  test.use({ storageState: DUENA });

  test('abrir y cerrar la hoja varias veces no entra en un ciclo', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Basta un tamaño.');
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && /Maximum update depth/.test(m.text())) errores.push(m.text());
    });
    await page.route(/\/fotos\//, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });

    // Una ficha nueva con una foto acercada y movida, como al subirla de verdad, ya guardada.
    const name = 'Ciclo Acomodar';
    await visit(page, '/panel/equipo');
    await page.getByRole('button', { name: 'Agregar al equipo' }).click();
    const add = page.getByRole('dialog', { name: 'Agregar al equipo' });
    await add.getByLabel('Nombre como sale en la página').fill(name);
    await add.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await uploadPhoto(page, VERTICAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText(`Listo. ${SALE_AL_PUBLICAR}`, { exact: true })).toBeVisible();

    const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
    for (let vez = 1; vez <= 6; vez++) {
      await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
      await expect(sheet.getByRole('button', { name: 'Usar así' }), `vez ${vez}`).toBeEnabled({ timeout: 20_000 });
      await sheet.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕ de Acomodar la foto, sin «Cancelar» (D-69; crítica 1, 2026-12-15)
      await expect(sheet).toBeHidden();
    }
    expect(errores).toEqual([]);

    // Se quita del equipo para no dejarla.
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    await page.getByRole('dialog', { name: /^¿Quitar a Ciclo\sAcomodar/ }).getByRole('button', { name: 'Sí, quitar del equipo' }).click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
  });
});
