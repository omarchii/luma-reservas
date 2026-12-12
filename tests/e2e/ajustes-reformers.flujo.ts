import { expect, test, type Page } from '@playwright/test';
import { DUENA, visit } from './helpers';

// Proyecto "solicitudes" (playwright.config.ts): lo que saca y vuelve a poner reformers de verdad corre al final, después de
// computadora y teléfono, y en la CI con su propia base (la de tableta y solicitudes). Al sacar uno, las reservas que tenía
// pasan a otro o se cancelan por falta de lugar, y ya no regresan al volver a ponerlo: nada de lo que corre después las mira
// (solicitudes.flujo.ts solo ve el contenido de la página). Al final quedan los cinco en uso.
const RUTA = '/panel/ajustes/reformers';
const interruptor = (page: Page, n: number) => page.getByRole('switch', { name: `Reformer ${n} en uso` });

async function sacar(page: Page, n: number) {
  await interruptor(page, n).click();
  await page.getByRole('dialog', { name: `¿Sacar de uso el reformer ${n}?` }).getByRole('button', { name: /^Sí, sacarlo (de uso|y cancelar \d+)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(interruptor(page, n)).not.toBeChecked();
}

test.describe('los reformers · sacar y volver a poner', () => {
  test.use({ storageState: DUENA });

  test('sin internet regresa con su error; con doble toque vuelve y no pregunta; dos a la vez', async ({ page, context }) => {
    await visit(page, RUTA);
    // Si un intento anterior se quedó a la mitad, los que dejó fuera vuelven antes de empezar: que el reintento falle por lo mismo.
    for (let n = 1; n <= 5; n++) {
      if (await interruptor(page, n).isChecked()) continue;
      await interruptor(page, n).click();
      await expect(page.getByText(`Listo. El reformer ${n} ya se puede reservar.`)).toBeVisible();
    }
    await sacar(page, 4);
    await sacar(page, 5);
    await expect(page.getByRole('img', { name: 'El salón: 3 en uso · 2 guardados' })).toBeVisible();

    // Sin internet: el interruptor regresa solo y el error sale bajo su renglón.
    await context.setOffline(true);
    await interruptor(page, 4).click();
    const error = page.locator('[data-reformer="4"]').getByRole('alert');
    await expect(error).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await expect(interruptor(page, 4)).not.toBeChecked();
    await context.setOffline(false);

    // El servidor espera a que se hayan dado todos los toques.
    let soltar = () => {};
    const toques = new Promise<void>((ok) => (soltar = ok));
    await page.route(`**${RUTA}`, async (route) => {
      if (route.request().method() === 'POST') await toques;
      await route.continue();
    });
    await interruptor(page, 4).dblclick();
    await expect(error).toHaveCount(0);
    await expect(interruptor(page, 4)).toBeChecked();
    await interruptor(page, 5).click();
    await expect(interruptor(page, 5)).toBeChecked();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    soltar();

    await expect(page.getByText('Listo. El reformer 4 ya se puede reservar.')).toBeVisible();
    await expect(page.getByText('Listo. El reformer 5 ya se puede reservar.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'El salón: 5 en uso' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    for (let n = 1; n <= 5; n++) await expect(interruptor(page, n)).toBeChecked();
  });
});
