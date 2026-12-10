import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// La hija abierta dentro de una pantalla (A5 del plan de Hoy y Clases), para ponerla junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

test('la hija abierta: «dónde estás» en computadora, la ✕ sin campana en celular', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  await recorrerPiezas(page, info, [
    [
      'hija',
      async () => {
        await visit(page, '/panel/muestrario/hija?abierta=1');
        await expect(page.getByRole('heading', { level: 1, name: 'La hija abierta' })).toBeVisible();
        if (info.project.name === 'telefono') await expect(page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' })).toBeVisible();
        else await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toContainText('Pieza abierta');
      },
    ],
  ]);
});
