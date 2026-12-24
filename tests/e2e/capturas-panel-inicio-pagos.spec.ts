import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

// El aviso «Hay N pagos por revisar» en «Te esperan» (T5 del plan de las pantallas de la compra en el panel), para ponerlo
// junto al dibujo `p16ini-cel` y `p16ini-pc` (DIBUJO-q §4.1). El muestrario arma la escena del dibujo (`estado=pagos`,
// con `n=1` una sola; src/app/panel/muestrario/inicio/page.tsx), así que no pide datos sembrados: solo con CAPTURAS=1.
// Quedan en fidelidad/panel/<ancho>/inicio-pagos-<5|1>.png (no va a git; CAP_SALIDA cambia la carpeta).
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO = { 390: 844, 768: 1024, 1280: 800 } as const;
type Ancho = keyof typeof ALTO;
/** El teléfono, 390 y la tableta de pie (768: el dibujo no la trae, se mira que se acomode); la computadora, 1280. */
const anchosDe = (info: TestInfo): Ancho[] => (info.project.name === 'telefono' ? [390, 768] : info.project.name === 'computadora' ? [1280] : []);

/** La página entera, con la ventana tan alta como ella (lo que entra suave bajo la ventana saldría sin pintar). */
async function foto(page: Page, ancho: Ancho, nombre: string) {
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: ancho, height: Math.max(alto, ALTO[ancho]) });
  await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
}

for (const [n, dice] of [
  [5, 'Hay 5 pagos por revisar'],
  [1, 'Hay 1 pago por revisar'],
] as const) {
  test(`«${dice}», el primero de «Te esperan»`, async ({ page }, info) => {
    // La campanita, quieta: se mece la primera vez de la sesión.
    await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, `/panel/muestrario/inicio?estado=pagos&n=${n}`);
      const primera = page.locator('[data-tarjeta]').first();
      await expect(primera).toContainText(dice);
      await expect(primera.getByRole('link', { name: /^Revisar:/ })).toHaveAttribute('href', '/panel/por-revisar');
      await foto(page, ancho, `inicio-pagos-${n}`);
    }
  });
}
