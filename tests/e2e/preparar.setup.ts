import { expect, test as setup } from '@playwright/test';

// El límite de Better Auth es de 5 entradas por minuto y por IP (`x-real-ip`, src/lib/client-ip.ts): las cuentas que se
// suman después de las tres primeras entran cada una con su propia IP de mentira, para que todas quepan en el mismo minuto.
const SIN_CLASES = !!process.env.CAPTURAS && !process.env.CAPTURAS_CLASES;
const SIN_ALUMNAS = !!process.env.CAPTURAS && !process.env.CAPTURAS_ALUMNAS;
for (const [who, email, ip] of [
  ['duena', 'ximena@prueba.mx', null],
  ['coach', 'coach@prueba.mx', null],
  ['cuenta', 'cuenta@prueba.mx', null], // solo para cuenta.spec.ts
  ['recepcion', 'recepcion@prueba.mx', '10.0.0.21'],
  ['coach-clases', 'coach-clases@prueba.mx', '10.0.0.22'],
  ['solo-mira', 'mira@prueba.mx', '10.0.0.23'],
] as const) {
  setup(`sesión de ${who}`, async ({ page }) => {
    // Con la red no existen las cuentas de Clases (CLASES_DATOS en scripts/e2e-prepare.ts).
    setup.skip(SIN_CLASES && (who === 'recepcion' || who === 'coach-clases'), 'Solo con los datos de Clases');
    // Con la red tampoco existe la de Alumnas (ALUMNAS_DATOS).
    setup.skip(SIN_ALUMNAS && who === 'solo-mira', 'Solo con los datos de Alumnas');
    if (ip) await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
