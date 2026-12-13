import { expect, test as setup } from '@playwright/test';
import { BLANCO, INICIO_PUESTO_DATOS, PERFIL_PUESTO, REDES } from './helpers';

// E1: entran con otra IP, así no gastan las 5 entradas por minuto de preparar.setup.ts (playwright.config.ts).
setup.use({ extraHTTPHeaders: { 'x-real-ip': '10.60.0.1' } });

for (const [quien, email, archivo] of [
  ['redes', 'redes@prueba.mx', REDES],
  ['blanco', 'blanco@prueba.mx', BLANCO],
  ['lola', 'perfil@prueba.mx', PERFIL_PUESTO],
] as const) {
  setup(`sesión de ${quien}`, async ({ page }) => {
    setup.skip(!INICIO_PUESTO_DATOS, 'Sus cuentas no están (la red sola, CAPTURAS_PERMISOS o CAPTURAS_AJUSTES)');
    setup.skip(quien === 'lola' && !process.env.CAPTURAS_INICIO_PUESTO, 'Lola solo está con CAPTURAS_INICIO_PUESTO=1');
    await page.goto('/entrar');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('prueba-e2e-123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 60_000 });
    await page.context().storageState({ path: archivo });
  });
}
