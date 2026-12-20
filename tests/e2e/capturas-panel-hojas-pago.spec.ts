import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

// T7 del plan de las pantallas de la compra en el panel: el lugar apartado mientras paga entre lo afectado, con la forma del
// renglón del salón (`p16sal-cel` y `p16sal-pc`, DIBUJO-q.md §4.12; respuesta 3 del usuario en ELECCIONES-COMPRA.md). Con la
// escena del dibujo: Sofía Martínez apartada hasta las 9:02 AM en la clase de las 9:00 de José.
// - Cancelar y mover la clase: del muestrario del salón (/panel/muestrario/salon-pago?hoja=…), con el lugar en pago (`libre`)
//   y sin él (`sin`).
// - Sacar el reformer 4: del muestrario de sacar (`pago`, `pago-mas`, `pago-caben` y, sin «Ver alumnas», `pago-sin-nombre`).
// A 390 × 844 y 768 en el teléfono y a 1280 en la computadora; la hoja, sin pasar del 85 % a 390 × 844. Solo con CAPTURAS=1;
// quedan en fidelidad/panel/<ancho>/hoja-pago-<nombre>.png.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(300_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO = { 390: 844, 768: 1024, 1280: 800 } as const;
type Ancho = keyof typeof ALTO;

/** [nombre de la foto, ruta, si trae el renglón] */
const HOJAS: [string, string, boolean][] = [
  ['cancelar', '/panel/muestrario/salon-pago?est=libre&hoja=cancelar', true],
  ['cancelar-sin', '/panel/muestrario/salon-pago?est=sin&hoja=cancelar', false],
  ['mover', '/panel/muestrario/salon-pago?est=libre&hoja=mover', true],
  ['mover-sin', '/panel/muestrario/salon-pago?est=sin&hoja=mover', false],
  ['sacar', '/panel/muestrario/sacar-reformer?estado=pago', true],
  ['sacar-mas', '/panel/muestrario/sacar-reformer?estado=pago-mas', true],
  ['sacar-caben', '/panel/muestrario/sacar-reformer?estado=pago-caben', true],
  ['sacar-sin-nombre', '/panel/muestrario/sacar-reformer?estado=pago-sin-nombre', true],
];

function anchosDe(info: TestInfo): Ancho[] {
  if (info.project.name === 'telefono') return [390, 768];
  if (info.project.name === 'computadora') return [1280];
  return [];
}

/** La hoja abierta y quieta, con el renglón si lo trae; en celular, sin pasar del 85 % del alto. */
async function hojaLista(page: Page, ancho: Ancho, conRenglon: boolean) {
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  await expect(hoja.locator('li[data-lugar="pago"]')).toHaveCount(conRenglon ? 1 : 0);
  if (conRenglon) await expect(hoja.getByText('Apartado mientras paga')).toBeVisible();
  // Solo las que terminan: una animación sin fin (la rueda, un pulso) nunca resuelve `finished` y colgaba la prueba.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  if (ancho === 390) {
    const caja = await hoja.boundingBox();
    expect(caja!.height).toBeLessThanOrEqual(ALTO[390] * 0.85 + 1);
  }
}

// Una prueba por hoja: cada una con su tiempo, para que una hoja lenta no se coma el de todas.
for (const [nombre, ruta, conRenglon] of HOJAS) {
  test(`el lugar apartado mientras paga, hoja ${nombre}`, async ({ page }, info) => {
    test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
    // La campanita, quieta: se mece la primera vez de la sesión.
    await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
    for (const ancho of anchosDe(info)) {
      await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
      await visit(page, ruta);
      await hojaLista(page, ancho, conRenglon);
      await page.mouse.move(1, 1);
      await fotoFija(page, `${SALIDA}/${ancho}/hoja-pago-${nombre}.png`);
    }
  });
}
