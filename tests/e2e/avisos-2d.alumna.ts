import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, auth2d, esComputadora, visit } from './alumna-helpers';

// Los casos 24 y 28 de Fable del 2f (research/revisiones/casos-2f-cuenta-2026-12-05.md), repetidos en Mis clases
// (2026-12-05): con un «listo» a la vista, abrir otra hoja lo quita (24), y un «listo» de antes no se queda junto a un
// error nuevo (28). Cubre quitar la pausa, retirar la solicitud, cambiar de lugar, cancelar y cambiar de clase. Cada
// ancho tiene su alumna (`avisos-cel`, `avisos-compu`; scripts/e2e-prepare.ts). El aviso se va solo a los 6 s
// (AVISO_DURA_MS): antes de cada paso se mira que siga a la vista, para que «ya no está» diga algo.

const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';
const aviso = (page: Page) => page.locator('[data-aviso]');
/** «Ya no está» enseguida: mucho antes de los 6 s en que se iría solo. */
const PRONTO = { timeout: 1500 };

/** Abre «Tu clase» de la primera clase que sale (`?clase=`). */
async function abrirTuClase(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cambiar tu clase del? / }).first().click();
  else await page.getByRole('main').locator('a[href^="/mis-clases?clase="]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/mis-clases\?clase=/);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText('Tu clase.')).toBeVisible();
  return hoja;
}

/** Abre «Cancelar» de la primera clase que sale (`?cancelar=`). */
async function abrirCancelar(page: Page) {
  if (esComputadora(page)) await page.getByRole('link', { name: /^Cancelar tu clase del? / }).first().click();
  else await (await abrirTuClase(page)).getByRole('link', { name: 'Cancelar la clase' }).click();
  await expect(page).toHaveURL(/\/mis-clases\?cancelar=/);
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByRole('heading', { name: '¿Cancelar tu clase?' })).toBeVisible();
  return ventana;
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Avisos de Mis clases (${ancho})`, () => {
    test.use({ storageState: auth2d(`avisos-${ancho}`) });

    test('casos 24 y 28 de Fable: abrir otra hoja quita el «listo», y no se queda junto a un error nuevo', async ({ page, context }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      test.skip(!!process.env.CAPTURAS, 'Con CAPTURAS no se crean sus clases (scripts/e2e-prepare.ts), para que no salgan en las capturas');
      await visit(page, '/mis-clases');

      // Quitar la pausa (el de 12): «Listo: quitaste la pausa…».
      await page.getByRole('link', { name: 'Quitar la pausa' }).filter({ visible: true }).first().click();
      const quitar = page.getByRole('dialog');
      await quitar.getByRole('button', { name: 'Quitar la pausa' }).click();
      await expect(aviso(page).filter({ hasText: /^Listo: quitaste la pausa\./ })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);

      // Caso 28 en la tarjeta: «Retirar solicitud» sin internet. El «listo» de antes se quita; solo queda el error.
      await expect(aviso(page)).toBeVisible();
      await context.setOffline(true);
      try {
        await page.getByRole('button', { name: 'Retirar solicitud' }).filter({ visible: true }).first().click();
        await expect(page.getByRole('alert').filter({ hasText: SIN_INTERNET }).filter({ visible: true })).toBeVisible();
        await expect(aviso(page)).toHaveCount(0, PRONTO);
      } finally {
        await context.setOffline(false);
      }
      await page.getByRole('button', { name: 'Retirar solicitud' }).filter({ visible: true }).first().click();
      await expect(aviso(page).filter({ hasText: 'Retiraste tu solicitud. Tu paquete sigue igual.' })).toBeVisible();

      // Caso 24: con el «listo» a la vista abre «Tu clase»: el aviso se quita y la hoja queda sola; cerrarla no lo trae.
      await expect(aviso(page)).toBeVisible();
      let hoja = await abrirTuClase(page);
      await expect(aviso(page)).toHaveCount(0, PRONTO);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(aviso(page)).toHaveCount(0);

      // Cambiar de lugar: «Listo: ahora tienes el lugar N.».
      hoja = await abrirTuClase(page);
      await hoja.getByRole('button', { name: /, libre$/ }).first().click();
      await hoja.getByRole('button', { name: /^Cambiar al lugar \d+$/ }).click();
      await expect(aviso(page).filter({ hasText: /^Listo: ahora tienes el lugar \d+\.$/ })).toBeVisible();

      // Casos 24 y 28 al cancelar: abrir la ventana quita el «listo»; sin internet, solo el error en la ventana.
      await expect(aviso(page)).toBeVisible();
      const ventana = await abrirCancelar(page);
      await expect(aviso(page)).toHaveCount(0, PRONTO);
      await context.setOffline(true);
      try {
        await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
        await expect(ventana.getByRole('alert').filter({ hasText: SIN_INTERNET })).toBeVisible();
        await expect(aviso(page)).toHaveCount(0, PRONTO);
      } finally {
        await context.setOffline(false);
      }
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(aviso(page).filter({ hasText: /^Cancelaste tu clase[ .]/ })).toBeVisible();

      // Cambiar de clase: termina en Mis clases con su «listo»; abrir «Tu clase» lo quita (caso 24).
      await (await abrirTuClase(page)).getByRole('link', { name: 'Cambiar a otra clase' }).click();
      await expect(page).toHaveURL(/\/mis-clases\/cambiar\/[0-9a-f-]{36}$/);
      await page.getByRole('main').locator('a[href^="/mis-clases/cambiar/"]').filter({ visible: true }).first().click();
      const boton = page.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ }).filter({ visible: true });
      await boton.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await expect(aviso(page).filter({ hasText: /^Listo: tu clase ahora es / })).toBeVisible();
      await abrirTuClase(page);
      await expect(aviso(page)).toHaveCount(0, PRONTO);
    });
  });
}
