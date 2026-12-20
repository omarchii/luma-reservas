import { test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

// Las capturas de los días en celular y de «Abrir ya», para ponerlas junto a `dias6-cel` (bloque 6). La tira solo existe
// en celular; la hoja va también a 1280 y a 1024, que no tienen dibujo. No entran en `pnpm red`.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 320: 700, 390: 844, 768: 1024, 1024: 768, 1280: 800 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : []);
const anchosHoja = (info: TestInfo) => (info.project.name === 'telefono' ? [390] : info.project.name === 'computadora' ? [1024, 1280] : []);

async function foto(page: Page, anchos: number[], ruta: string, nombre: string, letra: 'normal' | 'mas-grande' = 'normal') {
  for (const ancho of anchos) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    // La letra es de cada cuenta: aquí solo se cambia en la página.
    await page.evaluate((l) => document.documentElement.setAttribute('data-letra', l), letra);
    await sinReloj(page);
    await quieta(page);
    // Del alto de la pantalla, como el dibujo.
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`);
  }
}

test.describe('los días en celular', () => {
  test.use({ storageState: DUENA });

  test('estados', async ({ page }, info) => {
    const d = datosClases();
    const anchos = anchosDe(info);
    await foto(page, anchos, enClases({ dia: d.hoy }), 'dias-hoy');
    await foto(page, anchos, enClases({ dia: d.pasado.dia }), 'dias-pasado');
    await foto(page, anchos, enClases({ dia: d.sinAbrir.dia }), 'dias-sin-abrir');
    await foto(page, anchos, enClases({ dia: d.sinAbrir.dia }), 'dias-sin-abrir-mas-grande', 'mas-grande');
    // Lo más angosto: «Volver a hoy» baja de renglón antes que cortarse.
    if (info.project.name === 'telefono') await foto(page, [320], enClases({ dia: d.sinAbrir.dia }), 'dias-sin-abrir-mas-grande', 'mas-grande');
  });

  // Con el `sinAbrir` y sin confirmar (el error, cortando la petición): no gasta estado.
  test('la hoja «Abrir ya» y su error', async ({ page }, info) => {
    const d = datosClases();
    for (const ancho of anchosHoja(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, enClases({ dia: d.sinAbrir.dia }));
      await page.getByRole('button', { name: 'Abrir ya', exact: true }).click();
      const hoja = page.getByRole('dialog');
      await hoja.waitFor();
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/hoja-abrir-ya.png`);
      await page.route('**/panel/clases**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
      await hoja.getByRole('button', { name: `Abrir el ${d.sinAbrir.nombre}` }).click();
      await hoja.getByRole('alert').waitFor();
      await quieta(page);
      await ratonAfuera(page);
      await fotoFija(page, `${SALIDA}/${ancho}/hoja-abrir-ya-error.png`);
      await page.unroute('**/panel/clases**');
    }
  });
});
