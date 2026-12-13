import { expect, test as setup } from '@playwright/test';
import { CORREOS_TEXTOS, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// D2: entran una vez; al entrar ya las manda a /textos (el título es el de esa pantalla).
for (const [archivo, correo] of Object.entries(CORREOS_TEXTOS)) {
  setup(`entra ${correo}`, async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
    await expect(page).toHaveURL(/\/textos/);
    await expect(page.getByRole('heading', { level: 1, name: /^Cambiamos/ })).toBeVisible();
    await page.context().storageState({ path: archivo });
  });
}
