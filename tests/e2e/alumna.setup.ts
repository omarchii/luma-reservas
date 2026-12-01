import { expect, test as setup } from '@playwright/test';
import { ALUMNA, SOFIA, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Sofía ya terminó la primera vez (scripts/e2e-prepare.ts): entra una vez y las demás pruebas usan su sesión.
setup('sesión de la alumna', async ({ page }) => {
  await visit(page, '/entrar');
  await pedirCodigo(page, SOFIA);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Horario' })).toBeVisible({ timeout: 60_000 });
  await page.context().storageState({ path: ALUMNA });
});
