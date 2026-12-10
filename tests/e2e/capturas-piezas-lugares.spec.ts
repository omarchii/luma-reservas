import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// La figura de lugares (A3 del plan de Hoy y Clases): chica, con su leyenda, y la grande para elegir.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

test('la figura de lugares, uno elegido y con la letra «Más grande»', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  const abrir = async () => {
    await visit(page, '/panel/muestrario/lugares');
    await expect(page.getByRole('heading', { level: 1, name: 'La figura de lugares' })).toBeVisible();
  };
  const elegir = async () => {
    const cinco = page.getByRole('group', { name: 'Los cinco lugares', exact: true });
    // Al tocarlo cambia de nombre («Lugar 4, libre» pasa a «Lugar 4, para Ivonne»): por eso se busca otra vez.
    await cinco.getByRole('radio', { name: /, libre$/ }).first().click();
    await expect(cinco.getByRole('radio', { name: /, para Ivonne$/ })).toBeChecked();
  };
  await recorrerPiezas(page, info, [
    ['lugares', abrir],
    [
      'lugares-elegido',
      async () => {
        await abrir();
        await elegir();
      },
    ],
    [
      'lugares-mas-grande',
      async () => {
        await abrir();
        await elegir();
        await page.evaluate(() => document.documentElement.setAttribute('data-letra', 'mas-grande'));
      },
    ],
  ]);
});
