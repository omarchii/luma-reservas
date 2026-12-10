import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// El boleto de la clase (A2 del plan de Hoy y Clases), para ponerlo junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

test('el boleto de la clase, en sus estados y sus dos tamaños', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  await recorrerPiezas(page, info, [
    [
      'boleto',
      async () => {
        await visit(page, '/panel/muestrario/boleto');
        await expect(page.getByRole('heading', { level: 1, name: 'El boleto' })).toBeVisible();
        // Sin clase de muestra no hay coach: ni foto ni inicial, y la captura no sirve.
        await expect(page.locator('[data-boleto] img').first()).toBeVisible();
      },
    ],
  ]);
});
