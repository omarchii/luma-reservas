import { expect, test } from '@playwright/test';
import { DUENA, visit } from './helpers';

// Fallas que el usuario vio en Safari (Mac) en la primera crítica del panel (2026-12-15, ELECCIONES-CRITICA-1 §4). Corren
// solo con WebKit (proyecto `safari`, a 1280 × 720). La 1 (la pista «Día | Semana» se encoge) no salió con WebKit en ningún
// ancho de 1024 a 1728 y no tiene prueba aquí (research\revisiones\critica-fallas-estado.md, en luma-docs).
test.use({ storageState: DUENA });

// Falla 2: en Ajustes, al pasar el ratón por un renglón, parpadeaba la tarjeta de Paquetes. Las tarjetas van en columnas de
// CSS y entraban con `luma-entra` en `both`: al acabar se quedaban con su `transform` (una capa aparte cada una), y Safari
// vuelve a pintar mal las capas que van dentro de columnas cuando algo cambia al pasar el ratón. Con `backwards` la entrada
// se ve igual y, al acabar, la tarjeta ya no lleva nada encima. El parpadeo en sí no sale en WebKit de Playwright (Windows).
test('Ajustes: al acabar de entrar, ninguna tarjeta se queda con su capa aparte (falla 2)', async ({ page }) => {
  await visit(page, '/panel/ajustes');
  const tarjetas = page.locator('section[aria-labelledby^="grupo-"]');
  await expect(tarjetas.first()).toBeVisible();
  const n = await tarjetas.count();
  await expect.poll(() => tarjetas.evaluateAll((ts) => ts.map((t) => getComputedStyle(t).transform))).toEqual(Array.from({ length: n }, () => 'none'));
});
