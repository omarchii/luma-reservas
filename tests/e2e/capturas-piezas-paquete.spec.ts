import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// Elegir el paquete (tarea 3 del plan de Alumnas), para ponerlo junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
test.setTimeout(240_000);
test.use({ storageState: DUENA });

test('elegir el paquete', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  await recorrerPiezas(page, info, [
    [
      'paquete',
      async () => {
        await visit(page, '/panel/muestrario/paquete');
        await expect(page.getByRole('heading', { name: 'Elegir el paquete' })).toBeVisible();
      },
    ],
  ]);
});
