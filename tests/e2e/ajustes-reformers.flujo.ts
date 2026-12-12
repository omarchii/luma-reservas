import { expect, test, type Page } from '@playwright/test';
import { DUENA, visit } from './helpers';

// Proyecto "solicitudes" (playwright.config.ts): lo que saca y vuelve a poner reformers de verdad corre al final, después de
// computadora y teléfono, y en la CI con su propia base (la de tableta y solicitudes). Al sacar uno, las reservas que tenía
// pasan a otro o se cancelan por falta de lugar, y ya no regresan al volver a ponerlo: nada de lo que corre después las mira
// (solicitudes.flujo.ts solo ve el contenido de la página). Al final quedan los cinco en uso.
const RUTA = '/panel/ajustes/reformers';
const interruptor = (page: Page, n: number) => page.getByRole('switch', { name: `Reformer ${n} en uso` });

/**
 * Lo saca y revisa el aviso de después con lo que decía la hoja: sin reservas, «quedó guardado» con «Deshacer» (gc); con
 * alguna que se cancela, «…se canceló» o «…se cancelaron» sin «Deshacer» (gb y los singulares); si todas pasan a otro, «…a
 * otro reformer» sin «Deshacer» (ga).
 */
async function sacar(page: Page, n: number) {
  await interruptor(page, n).click();
  const hoja = page.getByRole('dialog', { name: `¿Sacar de uso el reformer ${n}?` });
  const boton = hoja.getByRole('button', { name: /^Sí, sacarlo (de uso|y cancelar \d+)$/ });
  const cancela = /cancelar/.test((await boton.textContent()) ?? '');
  const ninguna = await hoja.getByText('Lo vuelves a poner cuando quieras.').isVisible();
  await boton.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(interruptor(page, n)).not.toBeChecked();
  const aviso = page
    .locator('[data-sonner-toast]')
    .filter({ hasText: ninguna ? `Listo. El reformer ${n} quedó guardado.` : cancela ? /^Listo\..*se cancel/ : /^Listo\..*a otro reformer\.$/ })
    .last();
  await expect(aviso).toBeVisible();
  await expect(aviso.getByRole('button', { name: 'Deshacer' })).toHaveCount(ninguna ? 1 : 0);
}

/** Si un intento anterior se quedó a la mitad, los que dejó fuera vuelven antes de empezar: que el reintento falle por lo mismo. */
async function todosEnUso(page: Page) {
  for (let n = 1; n <= 5; n++) {
    if (await interruptor(page, n).isChecked()) continue;
    await interruptor(page, n).click();
    await expect(page.getByText(`Listo. El reformer ${n} ya se puede reservar.`)).toBeVisible();
  }
}

test.describe('los reformers · sacar y volver a poner', () => {
  test.use({ storageState: DUENA });

  test('sin internet regresa con su error; con doble toque vuelve y no pregunta; dos a la vez', async ({ page, context }) => {
    await visit(page, RUTA);
    await todosEnUso(page);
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

  test('sin reservas, «Deshacer» lo regresa; si otra persona ya lo sacó, la hoja lo dice (h2)', async ({ page, context }) => {
    await visit(page, RUTA);
    await todosEnUso(page);
    const hoja = page.getByRole('dialog', { name: '¿Sacar de uso el reformer 4?' });
    // c → gc pide un reformer sin reservas por venir. Si el 4 aún tiene (la prueba corre sola), se saca y se vuelve a poner:
    // las suyas pasan a otro o se cancelan, y no regresan.
    await interruptor(page, 4).click();
    await expect(hoja.getByRole('button', { name: /^Sí, sacarlo/ })).toBeVisible();
    if (!(await hoja.getByText('Lo vuelves a poner cuando quieras.').isVisible())) {
      await hoja.getByRole('button', { name: 'No, dejarlo en uso' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await sacar(page, 4);
      await interruptor(page, 4).click();
      await expect(page.getByText('Listo. El reformer 4 ya se puede reservar.')).toBeVisible();
      await interruptor(page, 4).click();
    }
    await expect(hoja.getByText('Lo vuelves a poner cuando quieras.')).toBeVisible();
    await expect(hoja.locator('p', { hasText: 'reservas por venir' })).toContainText('0');
    await hoja.getByRole('button', { name: 'Sí, sacarlo de uso' }).click();
    const aviso = page.locator('[data-sonner-toast]').filter({ hasText: 'Listo. El reformer 4 quedó guardado.' });
    await aviso.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(interruptor(page, 4)).toBeChecked();

    // Las dos páginas abren la hoja; la otra lo saca primero: esta pasa a «Alguien más ya lo sacó de uso.» con la lista de ahora.
    const otra = await context.newPage();
    await visit(otra, RUTA);
    await page.reload();
    await interruptor(page, 4).click();
    await expect(hoja.getByRole('button', { name: 'Sí, sacarlo de uso' })).toBeVisible();
    await sacar(otra, 4);
    await hoja.getByRole('button', { name: 'Sí, sacarlo de uso' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien más ya lo sacó de uso.');
    await expect(hoja.getByRole('button', { name: /^Sí, sacarlo/ })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Entendido' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Detrás ya estaba la lista de ahora (el choque la trae): el 4, fuera de uso.
    await expect(interruptor(page, 4)).not.toBeChecked();
    await otra.close();

    // Quedan los cinco en uso.
    await interruptor(page, 4).click();
    await expect(page.getByText('Listo. El reformer 4 ya se puede reservar.')).toBeVisible();
  });
});
