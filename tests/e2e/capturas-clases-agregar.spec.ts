import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { fotoFija, quieta, ratonAfuera, sinReloj } from './capturas-comun';
import { DUENA, datosClases, enClases, visit } from './helpers';

test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_CLASES, 'Solo con CAPTURAS=1 y CAPTURAS_CLASES=1 (datos de Clases).');
test.setTimeout(240_000);

const SALIDA = 'fidelidad/clases';
const ALTO: Record<number, number> = { 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
const anchosDe = (info: TestInfo) => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1024, 1280, 1440] : []);

/**
 * Cada ancho: la página, lo que abre la hoja (`pc`: computadora) y la foto. `aLaVista`: a 390, solo la pantalla (390 × 844, sin `fullPage`),
 * para medir el tope de 85 % de la hoja (D-64; bloque 8, vuelta 3).
 */
async function fotoCon(page: Page, info: TestInfo, ruta: string, nombre: string, abrir: (pc: boolean) => Promise<void>, { aLaVista = false } = {}) {
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    await visit(page, ruta);
    await abrir(ancho >= 1024);
    await sinReloj(page);
    await quieta(page);
    await ratonAfuera(page);
    await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: !(aLaVista && ancho === 390) });
  }
}

test.use({ storageState: DUENA });

test('agregar una clase', async ({ page }, info) => {
  const d = datosClases();
  const abrir = async () => {
    await page.locator('[data-vista="dia"]').getByRole('button', { name: 'Agregar una clase' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Agregar una clase' }).getByRole('status')).toHaveCount(0);
  };
  await fotoCon(page, info, enClases({ dia: d.agregar.dia }), 'agregar', abrir);
  // Sin «Otra hora» (bloque 8): la tira trae las 16 horas en la foto de arriba.
  await fotoCon(page, info, enClases({ dia: d.sinAbrir.dia }), 'agregar-sin-siempre', abrir, { aLaVista: true });
});
