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

  // El recortador avisa un recorte de 0 × 0 si se vuelve a medir antes de que llegue la foto: con él se prendía «Usar así»
  // y el servidor lo rechazaba.
  test('mientras la foto no llega, «Usar así» sigue apagado y dice que está cargando', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Basta un tamaño.');
    const name = 'Lenta Acomodar';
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

    // La foto se queda en camino hasta que la prueba la suelta.
    let soltar = () => {};
    const suelta = new Promise<void>((r) => (soltar = r));
    await page.route(/\/fotos\//, async (route) => {
      if (route.request().resourceType() === 'image') await suelta;
      await route.continue();
    });
    const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
    const usar = sheet.getByRole('button', { name: 'Usar así' });
    const cargando = sheet.getByText('Cargando tu foto…');
    await page.getByRole('button', { name: 'Acomodar', exact: true }).click();
    await expect(cargando).toBeVisible();

    // Cambiar el alto de la ventana hace que el recortador se vuelva a medir, todavía sin foto.
    const { width, height } = page.viewportSize()!;
    await page.setViewportSize({ width, height: height - 160 });
    await page.waitForTimeout(800); // lo que tarda en avisar de más: aquí se espera que no pase nada
    await expect(cargando).toBeVisible();
    await expect(usar).toBeDisabled();

    // Llega la foto: se prende y lo que manda sí se guarda.
    soltar();
    await expect(usar).toBeEnabled();
    await expect(cargando).toHaveCount(0);
    const guardada = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/fotos/acomodar');
    await usar.click();
    expect((await guardada).status()).toBe(200);
    await expect(sheet).toBeHidden();

    // Se guarda y se quita del equipo para no dejarla.
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    await page.getByRole('dialog', { name: /^¿Quitar a Lenta\sAcomodar/ }).getByRole('button', { name: 'Sí, quitar del equipo' }).click();
    await expect(page).toHaveURL(/\/panel\/equipo$/);
  });
});
