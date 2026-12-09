import { expect, test as setup } from '@playwright/test';
import { ALUMNA, SOFIA, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Sofía ya terminó la primera vez (scripts/e2e-prepare.ts): entra una vez y las demás pruebas usan su sesión.
// Es la primera alumna de la corrida: pedir el código compila esa acción en `next dev`. Como la sesión de la dueña en
// preparar.setup.ts, la primera espera tiene 60 s (con 5 s falló en 4 de 10 máquinas de la CI, corrida 48254249643).
setup('sesión de la alumna', async ({ page }) => {
  await visit(page, '/entrar');
  await pedirCodigo(page, SOFIA, 60_000);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible({ timeout: 60_000 });
  await page.context().storageState({ path: ALUMNA });
});
