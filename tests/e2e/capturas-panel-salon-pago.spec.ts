import { expect, test, type TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { fotoFija } from './capturas-comun';
import { DUENA, visit } from './helpers';

// H8 (T6 del plan de las pantallas de la compra en el panel): «Apartado mientras paga» en la clase, con la escena del dibujo
// (`p16sal-cel` y `p16sal-pc`, DIBUJO-q.md §4.12): la de las 9:00 de José con Mariana Ortiz, Karla Sosa y Lucía Peraza (y
// Regina Canul si era el último) y Sofía Martínez apartada hasta las 9:02 AM. Del muestrario (/panel/muestrario/salon-pago,
// sin datos sembrados), en sus cuatro estados: con otro lugar libre, era el último, sin apartado y solo el apartado (sin
// reservas: su renglón y no «Nadie ha reservado esta clase.», decisión del usuario del 2026-12-20). A 390 y 768 en el teléfono y a
// 1280 en la computadora. Solo con CAPTURAS=1; quedan en fidelidad/panel/<ancho>/salon-pago-<estado>.png.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila la pantalla la primera vez que se abre.
test.setTimeout(240_000);
test.use({ storageState: DUENA });

const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/panel';
const ALTO = { 390: 844, 768: 1024, 1280: 800 } as const;
type Ancho = keyof typeof ALTO;
const ESTADOS = ['libre', 'ultimo', 'sin', 'solo'] as const;

function anchosDe(info: TestInfo): Ancho[] {
  if (info.project.name === 'telefono') return [390, 768];
  if (info.project.name === 'computadora') return [1280];
  return [];
}

test('el lugar apartado mientras paga, en la clase', async ({ page }, info) => {
  test.skip(!anchosDe(info).length, 'Solo teléfono y computadora');
  // La campanita, quieta: se mece la primera vez de la sesión.
  await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    for (const estado of ESTADOS) {
      await visit(page, `/panel/muestrario/salon-pago?est=${estado}`);
      const clase = page.locator('[data-vista="clase"][data-clase="c-09:00"]');
      await expect(clase).toBeVisible();
      await expect(clase.getByText('Apartado mientras paga')).toHaveCount(estado === 'sin' ? 0 : 1);
      await page.mouse.move(1, 1);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await fotoFija(page, `${SALIDA}/${ancho}/salon-pago-${estado}.png`, { fullPage: true });
    }
  }
});
