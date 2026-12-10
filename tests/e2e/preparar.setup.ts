import { expect, test as setup } from '@playwright/test';
import { INICIO_DATOS } from './helpers';

// Las cuentas nuevas entran cada una con su IP de mentira: el límite es de 5 entradas por minuto por IP, y las tres de
// siempre más la prueba que entra por la pantalla ya casi lo llenan.
for (const { who, email, ip, inicio } of [
  { who: 'duena', email: 'ximena@prueba.mx' },
  { who: 'coach', email: 'coach@prueba.mx' },
  { who: 'cuenta', email: 'cuenta@prueba.mx' }, // solo para cuenta.spec.ts
  { who: 'coach-inicio', email: 'coach-inicio@prueba.mx', ip: '10.0.0.20', inicio: true },
  { who: 'recepcion', email: 'recepcion@prueba.mx', ip: '10.0.0.21', inicio: true },
] as { who: string; email: string; ip?: string; inicio?: boolean }[]) {
  setup(`sesión de ${who}`, async ({ page }) => {
    setup.skip(!!inicio && !INICIO_DATOS, 'Con CAPTURAS solo, sus datos no están');
    if (ip) await page.setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
