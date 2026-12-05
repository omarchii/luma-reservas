import { expect, test as setup } from '@playwright/test';
import { CORREOS_2D, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Las alumnas del 2d entran una sola vez y se guarda su sesión. No se espera un título: a las de la meta (tarea 17) les
// sale la ventana de la meta encima (y no se toca, para que sus pruebas la vean).
for (const [archivo, correo] of Object.entries(CORREOS_2D)) {
  setup(`entra ${correo}`, async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await page.context().storageState({ path: archivo });
  });
}
