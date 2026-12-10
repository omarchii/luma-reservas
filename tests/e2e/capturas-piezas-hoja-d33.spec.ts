import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// La hoja D-33, el «Listo» y cargando con forma (A1 del plan de Hoy y Clases), para ponerlas junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const RUTA = '/panel/muestrario/hoja-d33';

test('la hoja D-33, con error, y el «Listo» con «Deshacer»', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  const titulo = page.getByRole('heading', { level: 1, name: 'La hoja D-33' });
  const hoja = page.getByRole('dialog', { name: '¿Cancelar la clase de las 10:00 AM?' });
  await recorrerPiezas(page, info, [
    [
      'hoja-d33',
      async () => {
        await visit(page, RUTA);
        await expect(titulo).toBeVisible();
      },
    ],
    [
      'hoja-d33-hoja',
      async () => {
        await visit(page, `${RUTA}?abierta=hoja`);
        await expect(hoja).toBeVisible();
      },
    ],
    [
      'hoja-d33-error',
      async () => {
        await visit(page, `${RUTA}?abierta=hoja-error`);
        await expect(hoja.getByRole('alert')).toBeVisible();
      },
    ],
    [
      'hoja-d33-listo',
      async () => {
        await visit(page, RUTA);
        await page.getByRole('button', { name: '«Listo» con «Deshacer»' }).click();
        await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Se agregó la clase de las 7:00 PM.' })).toBeVisible();
      },
    ],
  ]);
});
