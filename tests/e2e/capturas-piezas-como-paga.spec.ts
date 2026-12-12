import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// «¿Cómo paga?» (tarea 3 del plan de Alumnas): una captura por estado y una escribiendo, para ponerlas junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const ESTADOS = ['elige', 'una', 'dos', 'cuadra', 'falta', 'sobra', 'tres', 'cort', 'guardando', 'error', 'error-dos'];

test('¿Cómo paga?', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  await recorrerPiezas(page, info, [
    ...ESTADOS.map((e): [string, () => Promise<void>] => [
      `como-paga-${e}`,
      async () => {
        await visit(page, `/panel/muestrario/como-paga?estado=${e}`);
        await expect(page.getByRole('heading', { name: '¿Cómo paga?' })).toBeVisible();
      },
    ]),
    [
      'como-paga-escribiendo',
      async () => {
        await visit(page, '/panel/muestrario/como-paga?estado=dos');
        await page.getByRole('textbox', { name: 'Cuánto paga en efectivo' }).pressSequentially('1250');
        await expect(page.getByRole('textbox', { name: 'Cuánto paga con tarjeta' })).toHaveValue('850');
      },
    ],
  ]);
});
