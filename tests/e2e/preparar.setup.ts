import { expect, test as setup } from '@playwright/test';
import { INICIO_DATOS } from './helpers';

// El límite de Better Auth es de 5 entradas por minuto y por IP (`x-real-ip`, src/lib/client-ip.ts): las cuentas que se
// suman después de las tres primeras entran cada una con su propia IP de mentira, para que todas quepan en el mismo minuto.
// Con la red (CAPTURAS) solo existen las cuentas de los datos que se pidieron (INICIO_DATOS, CLASES_DATOS y ALUMNAS_DATOS
// en scripts/e2e-prepare.ts): la del Inicio con CAPTURAS_INICIO, la de Clases con CAPTURAS_CLASES, Recepción con
// cualquiera de esas dos o con CAPTURAS_AJUSTES (la usan Políticas e Ícono) y la que solo mira (`solo-mira`) con
// CAPTURAS_ALUMNAS. «Horario» (horario.editar sin alumnas.ver) solo existe con los datos de «Sacar de uso»
// (CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1, scripts/e2e-datos-sacar.ts), también sin CAPTURAS.
const CLASES_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_CLASES;
const ALUMNAS_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_ALUMNAS;
const AJUSTES_DATOS = !!process.env.CAPTURAS_AJUSTES;
const SACAR_DATOS = AJUSTES_DATOS && !!process.env.CAPTURAS_SACAR;
for (const { who, email, ip, falta } of [
  { who: 'duena', email: 'ximena@prueba.mx' },
  { who: 'coach', email: 'coach@prueba.mx' },
  { who: 'cuenta', email: 'cuenta@prueba.mx' }, // solo para cuenta.spec.ts
  { who: 'coach-inicio', email: 'coach-inicio@prueba.mx', ip: '10.0.0.20', falta: !INICIO_DATOS },
  { who: 'recepcion', email: 'recepcion@prueba.mx', ip: '10.0.0.21', falta: !INICIO_DATOS && !CLASES_DATOS && !AJUSTES_DATOS },
  { who: 'coach-clases', email: 'coach-clases@prueba.mx', ip: '10.0.0.22', falta: !CLASES_DATOS },
  { who: 'solo-mira', email: 'mira@prueba.mx', ip: '10.0.0.23', falta: !ALUMNAS_DATOS },
  { who: 'horario', email: 'horario@prueba.mx', ip: '10.0.0.24', falta: !SACAR_DATOS },
] as { who: string; email: string; ip?: string; falta?: boolean }[]) {
  setup(`sesión de ${who}`, async ({ page }) => {
    setup.skip(!!falta, 'Sus datos no están (con CAPTURAS, o «Horario» sin CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1)');
    if (ip) await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: `tests/e2e/.auth/${who}.json` });
  });
}
