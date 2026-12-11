import { test } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { cargarDiferidas, fotoFija } from './capturas-comun';
import { COACH_INICIO, DUENA, RECEPCION, datosDelInicio, inicioListo, visit } from './helpers';

// El Inicio de la red con sus datos (scripts/e2e-inicio.ts): Gerencia, Recepción y Coach. Va aparte de capturas-panel.spec.ts,
// en su propio grupo (scripts/red-filas.cjs), porque esos datos moverían otras fotos del panel; allá queda el Inicio casi
// vacío. Solo con CAPTURAS=1 y CAPTURAS_INICIO=1 a la vez. Los demás estados, junto al dibujo: capturas-inicio.spec.ts.
test.skip(!process.env.CAPTURAS || !process.env.CAPTURAS_INICIO, 'Solo con CAPTURAS=1 y CAPTURAS_INICIO=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);
// Sin sus datos sembrados, las fotos saldrían vacías: que lo diga aquí (`datosDelInicio` falla si no están).
test.beforeAll(() => void datosDelInicio());

const ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 } as const;

for (const [quien, sesion] of [
  ['gerencia', DUENA],
  ['recepcion', RECEPCION],
  ['coach', COACH_INICIO],
] as const) {
  test.describe(quien, () => {
    test.use({ storageState: sesion });
    test(`el Inicio con sus datos, ${quien}`, async ({ page }, info) => {
      // La campanita, quieta: se mece la primera vez de la sesión.
      await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
      for (const ancho of info.project.name === 'telefono' ? ([390] as const) : ([1024, 1280, 1440] as const)) {
        await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
        await visit(page, '/panel');
        await inicioListo(page);
        await cargarDiferidas(page);
        // La ventana tan alta como la página: lo que entra suave bajo la ventana saldría sin pintar.
        const alto = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({ width: ancho, height: Math.max(alto, ALTO[ancho]) });
        await fotoFija(page, `fidelidad/panel/${ancho}/inicio-${quien}.png`, { fullPage: true });
      }
    });
  });
}
