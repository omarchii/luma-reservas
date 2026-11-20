import { expect, test as setup } from '@playwright/test';

for (const [who, email] of [
  ['duena', 'ximena@prueba.mx'],
  ['coach', 'coach@prueba.mx'],
  ['cuenta', 'cuenta@prueba.mx'], // solo para cuenta.spec.ts
] as const) {
  setup(`sesión de ${who}`, async ({ page }) => {
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
