import { expect, test as setup } from '@playwright/test';

// El límite de Better Auth es de 5 entradas por minuto y por IP (`x-real-ip`, src/lib/client-ip.ts): las cuentas que se
// suman después de las tres primeras entran cada una con su propia IP de mentira, para que todas quepan en el mismo minuto.
for (const [who, email, ip] of [
  ['duena', 'ximena@prueba.mx', null],
  ['coach', 'coach@prueba.mx', null],
  ['cuenta', 'cuenta@prueba.mx', null], // solo para cuenta.spec.ts
  ['recepcion', 'recepcion@prueba.mx', '10.0.0.21'],
  ['coach-clases', 'coach-clases@prueba.mx', '10.0.0.22'],
] as const) {
  setup(`sesión de ${who}`, async ({ page }) => {
    if (ip) await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
