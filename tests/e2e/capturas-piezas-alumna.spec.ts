import { expect, test } from '@playwright/test';
import { anchosDe, recorrerPiezas } from './capturas-piezas-comun';
import { DUENA, visit } from './helpers';

// La alumna desde la clase (A7 del plan de Hoy y Clases), para ponerla junto al dibujo.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const RUTA = '/panel/muestrario/alumna';

test('la alumna desde la clase: la hoja, sus estados y con la letra «Más grande»', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  const hoja = page.getByRole('dialog');
  const abrir = async () => {
    await visit(page, `${RUTA}?abierta=1`);
    // Su paquete: ya llegó lo que manda el servidor.
    await expect(hoja.getByText(/^(Vence|Venció) el /)).toBeVisible();
    await expect(hoja.getByText(/^Lugar \d+$/)).toBeVisible();
  };
  const estados = async () => {
    await visit(page, RUTA);
    await expect(page.getByRole('link', { name: 'Su ficha' })).toBeVisible();
  };
  const masGrande = () => page.evaluate(() => void (document.documentElement.dataset.letra = 'mas-grande'));
  await recorrerPiezas(page, info, [
    ['alumna', abrir],
    [
      'alumna-mas-grande',
      async () => {
        await abrir();
        await masGrande();
      },
    ],
    ['alumna-estados', estados],
    [
      'alumna-estados-mas-grande',
      async () => {
        await estados();
        await masGrande();
      },
    ],
  ]);
});
