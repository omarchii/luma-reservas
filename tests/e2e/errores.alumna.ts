import { expect, test, type Locator } from '@playwright/test';
import { ALUMNA, abrirUnaClase, aireDelError, correoDe, esComputadora, visit } from './alumna-helpers';

/*
 * H15 (nota general del usuario, dos veces): el aviso de un botón que falló va a 16 px del botón, arriba y abajo,
 * en todo lo ya construido. Se provoca sin internet, que es lo que da el mismo aviso en todas partes.
 */
const SIN_INTERNET = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';

async function esperaAire(error: Locator) {
  await expect(error).toBeVisible();
  const { arriba, abajo } = await aireDelError(error);
  expect(arriba, 'el aviso tiene un botón arriba').not.toBeNull();
  expect(arriba).toBe(16);
  if (abajo !== null) expect(abajo).toBe(16);
}

test.describe('Los errores con aire, sin sesión', () => {
  test('Entrar: «Enviarme un código» sin internet', async ({ page, context }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByLabel('Tu correo').fill(correoDe(page, 'aire'));
    await context.setOffline(true);
    try {
      await hoja.getByRole('button', { name: 'Enviarme un código' }).click();
      await esperaAire(hoja.getByRole('alert').filter({ hasText: SIN_INTERNET }));
    } finally {
      await context.setOffline(false);
    }
  });
});

test.describe('Los errores con aire, con sesión', () => {
  test.use({ storageState: ALUMNA });

  test('Elegir lugar: «Reservar el lugar N» sin internet', async ({ page, context }) => {
    await visit(page, '/');
    await abrirUnaClase(page, 2);
    const panel = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu reserva' }) : page.getByRole('dialog');
    await expect(panel.getByRole('button', { name: /^Reservar el lugar/ })).toBeEnabled();
    await context.setOffline(true);
    try {
      await panel.getByRole('button', { name: /^Reservar el lugar/ }).click();
      await esperaAire(panel.getByRole('alert').filter({ hasText: SIN_INTERNET }));
      // 4c (f-lug): el error va solo, sin el renglón bajo el botón ni la nota de llegar y cancelar (tampoco en la columna).
      await expect(panel.getByText(/^Usa (1 de tus \d+ clases|tu última clase)$|^Va con tu Ilimitado$/)).toHaveCount(0);
      await expect(panel.getByText(/minutos? antes\.|Llega puntual\./)).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
  });

  test('Tu cuenta: «Cerrar sesión» sin internet', async ({ page, context }) => {
    await visit(page, '/cuenta');
    const main = page.getByRole('main');
    await context.setOffline(true);
    try {
      await main.getByRole('button', { name: 'Cerrar sesión' }).click();
      await esperaAire(main.getByRole('alert').filter({ hasText: SIN_INTERNET }));
    } finally {
      await context.setOffline(false);
    }
  });
});
