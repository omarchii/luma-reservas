import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, NUNCA, aireDelError, auth2d, esComputadora, revisarAccesibilidad, visit } from './alumna-helpers';

// Congela tu paquete (2d, tarea 16). `congela-cel` y `congela-compu` (scripts/e2e-prepare.ts): paquete de 8 y una clase el
// día `desde`. Piden la pausa, la mandan y la retiran: al terminar quedan como empezaron. `congela-pausa` (los dos anchos,
// solo mira) está en pausa desde hoy. Las fechas en palabras salen de tests/e2e/fixtures/datos-2d.json.

type Datos = { desde: string; hasta: string; tope: string };
const datos = (): Datos => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).congelar;

/** Un día del calendario que se ve (el de celular o el de computadora), por cómo empieza su nombre: «miércoles 2 de diciembre». */
const dia = (page: Page, nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}(,|$)`) }).filter({ visible: true });
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar solicitud' });

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`Congelar (${ancho})`, () => {
    test.use({ storageState: auth2d(`congela-${ancho}`) });
    const suAncho = (nombre: string) => test.skip(nombre !== proyecto, 'Su cuenta es del otro ancho');

    test('el botón dice qué falta, el tope sacude y sale el aviso', async ({ page }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await expect(page.getByText(/^Te quedan 7 clases · vence el /).filter({ visible: true })).toBeVisible();
      await expect(enviar(page)).toBeDisabled();
      await expect(page.getByText('Elige un motivo', { exact: true })).toBeVisible();
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await expect(page.getByText('Elige las fechas', { exact: true })).toBeVisible();

      await dia(page, d.desde).click();
      await expect(dia(page, d.desde)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByText('Elige el último día', { exact: true })).toBeVisible();
      await expect(page.getByText(`Desde el ${d.desde}. Ahora toca el último día.`).filter({ visible: true })).toBeVisible();
      // Un día después del tope: se ve apagado, no cambia nada y sale el aviso.
      await expect(dia(page, d.tope)).toHaveAccessibleName(/, no se puede$/);
      // `aria-disabled`: Playwright no lo toca sin `force` (la alumna sí puede: sacude y sale el aviso).
      await dia(page, d.tope).click({ force: true });
      const aviso = page.getByRole('alert').filter({ hasText: /^Una pausa dura 15 días como máximo\. Puedes elegir hasta el / });
      await expect(aviso).toBeVisible();
      await expect(dia(page, d.tope)).toHaveAttribute('aria-pressed', 'false');

      await dia(page, d.hasta).click();
      await expect(aviso).toHaveCount(0);
      await expect(enviar(page)).toBeEnabled();
      await expect(page.getByText('días', { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(page.getByText(/regresa a tu paquete\.$/).filter({ visible: true })).toBeVisible();
      await expect(page.getByText('El equipo la revisa y te avisamos')).toBeVisible();

      // «Otro» pide el motivo en palabras.
      await page.getByRole('radio', { name: 'Otro' }).check({ force: true });
      await expect(enviar(page)).toBeDisabled();
      await expect(page.getByText('Cuéntanos el motivo', { exact: true })).toBeVisible();
      await page.getByLabel('Cuéntanos en pocas palabras').fill('Un viaje de trabajo.');
      await expect(page.getByText('20 / 140')).toBeVisible();
      await expect(enviar(page)).toBeEnabled();
      await revisarAccesibilidad(page);

      await page.getByRole('button', { name: 'Borrar' }).click();
      await expect(page.getByText('Elige las fechas', { exact: true })).toBeVisible();
    });

    test('sin internet: el aviso a 16 px del botón (H15)', async ({ page, context }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await context.setOffline(true);
      try {
        await enviar(page).click();
        const error = page.getByRole('alert').filter({ hasText: 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.' });
        await expect(error).toBeVisible();
        expect((await aireDelError(error)).arriba).toBe(16);
      } finally {
        await context.setOffline(false);
      }
    });

    test('mandarla: «Solicitud enviada.» con sus datos; retirarla: el aviso y el formulario otra vez', async ({ page }, info) => {
      suAncho(info.project.name);
      const d = datos();
      await visit(page, '/congelar');
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(page, d.desde).click();
      await dia(page, d.hasta).click();
      await enviar(page).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      await expect(page.getByText('Viaje', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Del /)).toBeVisible();
      await expect(page.getByText(/^Tu paquete vencería el /)).toBeVisible();
      await expect(page.getByText('Regresaría a tu paquete')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Volver a Mis clases' })).toHaveAttribute('href', '/mis-clases');
      await revisarAccesibilidad(page);

      // Al volver a abrirla dice «en revisión».
      await visit(page, '/congelar');
      await expect(page.getByRole('heading', { level: 1, name: 'Tu solicitud está en revisión.' })).toBeVisible();
      await page.getByRole('button', { name: 'Retirar solicitud' }).click();
      const listo = page.locator('[data-aviso]').filter({ hasText: 'Retiraste tu solicitud. Tu paquete sigue igual.' });
      await expect(listo).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Congela tu paquete' })).toBeVisible();
      await listo.getByRole('button', { name: 'Cerrar el aviso' }).click();
      await expect(listo).toHaveCount(0);
    });
  });
}

test.describe('Congelar: en pausa', () => {
  test.use({ storageState: auth2d('congela-pausa') });

  test('«Sigue el…», sus datos y «Quitar la pausa» lleva a su ventana en Mis clases', async ({ page }) => {
    await visit(page, '/congelar');
    await expect(page.getByRole('heading', { level: 1, name: 'Tu paquete está en pausa.' })).toBeVisible();
    await expect(page.getByText(/^Sigue el .+\. Mientras, tus días no corren y no puedes reservar\.$/)).toBeVisible();
    await expect(page.getByText('Si la quitas hoy')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Quitar la pausa' })).toHaveAttribute('href', '/mis-clases?quitar=pausa');
    if (esComputadora(page)) await expect(page.getByRole('link', { name: 'Mis clases' }).filter({ visible: true }).first()).toBeVisible();
    else await expect(page.getByRole('link', { name: 'Regresar a Mis clases' })).toBeVisible();
    await revisarAccesibilidad(page);
  });
});

test.describe('Congelar: sin paquete', () => {
  test.use({ storageState: NUNCA });

  test('«No tienes un paquete que congelar.» con «Ver paquetes»', async ({ page }) => {
    await visit(page, '/congelar');
    await expect(page.getByRole('heading', { level: 1, name: 'No tienes un paquete que congelar.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver paquetes' })).toHaveAttribute('href', '/paquetes');
  });
});
