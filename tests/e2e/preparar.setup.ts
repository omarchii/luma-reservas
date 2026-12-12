import { expect, test as setup } from '@playwright/test';

// El límite de Better Auth es de 5 entradas por minuto y por IP (`x-real-ip`, src/lib/client-ip.ts): las cuentas que se
// suman después de las tres primeras entran cada una con su propia IP de mentira, para que todas quepan en el mismo minuto.
// Con la red (CAPTURAS sin CAPTURAS_CLASES) no existen las cuentas de Clases (CLASES_DATOS en scripts/e2e-prepare.ts);
// Recepción sí existe también con CAPTURAS_AJUSTES (la usan Políticas e Ícono).
const SIN_CLASES = !!process.env.CAPTURAS && !process.env.CAPTURAS_CLASES;
const SIN_RECEPCION = SIN_CLASES && !process.env.CAPTURAS_AJUSTES;
// «Horario» (horario.editar sin alumnas.ver) solo existe con los datos de «Sacar de uso» (scripts/e2e-datos-sacar.ts).
const CON_HORARIO = !!process.env.CAPTURAS_AJUSTES && !!process.env.CAPTURAS_SACAR;
for (const [who, email, ip] of [
  ['duena', 'ximena@prueba.mx', null],
  ['coach', 'coach@prueba.mx', null],
  ['cuenta', 'cuenta@prueba.mx', null], // solo para cuenta.spec.ts
  ['recepcion', 'recepcion@prueba.mx', '10.0.0.21'],
  ['coach-clases', 'coach-clases@prueba.mx', '10.0.0.22'],
  ['horario', 'horario@prueba.mx', '10.0.0.23'],
] as const) {
  setup(`sesión de ${who}`, async ({ page }) => {
    setup.skip(SIN_RECEPCION && who === 'recepcion', 'Solo con los datos de Clases o de Ajustes');
    setup.skip(SIN_CLASES && who === 'coach-clases', 'Solo con los datos de Clases');
    setup.skip(!CON_HORARIO && who === 'horario', 'Solo con CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1');
    if (ip) await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
