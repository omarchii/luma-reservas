import { expect, test as setup } from '@playwright/test';
import { CORREOS_2C, CORREOS_AVISOS, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

// Las alumnas de las pruebas del 2c y del 2e-avisos entran una sola vez y se guarda su sesión (plan del 2c, lectura 21).
for (const [archivo, correo] of Object.entries({ ...CORREOS_2C, ...CORREOS_AVISOS })) {
  setup(`entra ${correo}`, async ({ page }) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    // «Escribe tu código.» también es un h1: primero se espera a que se vaya (ya entró) y luego al título de la página
    // a la que llega (el horario, que la tarea 10 deja con otro título en celular).
    await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
    // Con la máquina cargada, la primera página con algo nuevo (una oferta) se compila y pasa de los 5 s. A las que tienen un
    // lugar liberado les sube la ventana al entrar: es modal y deja la página fuera del árbol de accesibilidad, así que el
    // título se busca también ahí (`includeHidden`); se sigue pidiendo que se vea. Sin esto, pasaba solo si se miraba antes
    // de que subiera la ventana.
    await expect(page.getByRole('heading', { level: 1, includeHidden: true })).toBeVisible({ timeout: 60_000 });
    await page.context().storageState({ path: archivo });
  });
}
