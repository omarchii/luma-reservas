import { expect, test, type Page } from '@playwright/test';
import { PUERTO, escribirCodigo, pedirCodigo, ready, visit } from './alumna-helpers';

/**
 * La contraseña de la alumna en el navegador (plan del acceso, 2026-12-15). Lo empezó la T12 con el pase vencido; la T14
 * suma los demás casos. Las cuentas las siembra scripts/e2e-prepare.ts (T13a).
 */

/** Lo que la pantalla no puede hacer, en la base de pruebas (solo existe con E2E=1, src/app/api/pruebas/contrasena). */
const PRUEBAS = `http://localhost:${PUERTO}/api/pruebas/contrasena`;

/** Borra el pase de la contraseña de esa alumna: como si hubieran pasado los 15 minutos. */
async function venceElPase(page: Page, correo: string) {
  const r = await page.request.delete(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`);
  expect(r.ok()).toBe(true);
  expect(((await r.json()) as { borrados: number }).borrados).toBe(1);
}

/** «Crea tu contraseña» sale una vez por cuenta: la deja sin ofrecer para que salga otra vez tras el código. */
async function porOfrecer(page: Page, correo: string) {
  expect((await page.request.put(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`)).ok()).toBe(true);
}

const VENCIDO = [
  { quien: 'no tenía', correo: 'acceso-sin@prueba.mx', titulo: 'Crea tu contraseña.', aviso: 'Pasó mucho tiempo. Créala desde Tu cuenta.' },
  { quien: 'ya tenía', correo: 'acceso-con@prueba.mx', titulo: 'Tu contraseña nueva.', aviso: 'Pasó mucho tiempo. Cámbiala desde Tu cuenta.' },
] as const;

test.describe('la contraseña', () => {
  for (const { quien, correo, titulo, aviso } of VENCIDO) {
    test(`el pase vence con «${titulo}» abierta (${quien}): la hoja se queda con el aviso, el botón apagado y la ✕ como salida`, async ({ page }) => {
      await porOfrecer(page, correo);
      await visit(page, '/entrar');
      await pedirCodigo(page, correo);
      await escribirCodigo(page);
      const hoja = page.getByRole('dialog');
      await expect(hoja.getByRole('heading', { name: titulo })).toBeVisible();
      await expect(hoja.getByText('Ya entraste', { exact: true })).toBeVisible();
      const nueva = hoja.getByLabel('Contraseña nueva', { exact: true });
      const otra = hoja.getByLabel('Escríbela otra vez', { exact: true });
      await nueva.fill('Reformer2026');
      await otra.fill('Reformer2026');

      await venceElPase(page, correo);
      const guardar = hoja.getByRole('button', { name: 'Guardar contraseña' });
      await guardar.click();

      // El aviso, solo, bajo el botón: la misma pieza y el mismo lugar que «No pudimos guardarla…».
      const falla = hoja.locator('#contrasena-falla');
      await expect(falla).toHaveText(aviso);
      await expect(hoja.getByText('No pudimos guardarla. Intenta de nuevo.')).toHaveCount(0);
      await expect(hoja.getByRole('alert')).toHaveCount(1);
      // El botón se queda y se apaga de verdad, sin el aro de falla ni giro.
      await expect(guardar).toBeDisabled();
      await expect(guardar).toHaveAttribute('aria-describedby', 'contrasena-falla');
      await expect(guardar).not.toHaveAttribute('data-failed');
      await expect(guardar).not.toHaveAttribute('aria-busy');
      expect(await falla.evaluate((f) => f.previousElementSibling?.textContent)).toBe('Guardar contraseña');
      // Los dos campos, quietos, con lo que escribió y ocultos; sin renglón de apoyo; la hoja sigue abierta y sin teclado.
      for (const campo of [nueva, otra]) {
        await expect(campo).toHaveAttribute('readonly', '');
        await expect(campo).toHaveValue('Reformer2026');
        await expect(campo).toHaveAttribute('type', 'password');
        await expect(campo).not.toBeFocused();
      }
      await expect(hoja.getByText('Se cerrará tu sesión en tus otros aparatos.')).toHaveCount(0);
      await expect(hoja.getByRole('heading', { name: titulo })).toBeVisible();
      await nueva.press('Enter');
      await expect(falla).toHaveText(aviso);

      // La ✕ es la salida: a donde iba (el Horario), sin el aviso «Listo».
      await hoja.getByRole('button', { name: 'Cerrar' }).click();
      await expect(page).toHaveURL(new RegExp(`^http://reservas\\.localhost:${PUERTO}/$`));
      await ready(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText(/^Listo: /)).toHaveCount(0);
    });
  }
});
