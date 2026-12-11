import { expect, test } from '@playwright/test';
import { NOMBRE_CORTO } from '../../src/lib/panel/ajustes/icono';
import { COACH, DUENA, RECEPCION, revisarAccesibilidad, visit } from './helpers';

// Ajustes › Ícono de la app (plan de Ajustes, C7). Cambiarlo va solo en computadora y lo deja en el de inicio (D-59).
const RUTA = '/panel/ajustes/icono';
/** La app de las alumnas, por su dirección (playwright.config.ts:9); Chromium resuelve *.localhost. */
const ALUMNA = `http://reservas.localhost:${process.env.E2E_PORT ?? '3100'}`;

test.describe('Gerencia', () => {
  test.use({ storageState: DUENA });

  test('todas las opciones, con el PNG de verdad y su vista previa en el celular de muestra', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'Ícono de la app' })).toBeVisible();
    const grupo = page.getByRole('radiogroup', { name: 'Elige uno' });
    await expect(grupo.getByRole('radio')).toHaveCount(Object.keys(NOMBRE_CORTO).length); // las de ICONOS_APP, sin fijar cuántas
    await expect(grupo.getByRole('radio', { name: 'Marfil · hoy' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Elige otro para cambiarlo' })).toBeDisabled();
    await expect(page.getByText('Quien ya la tiene lo ve al volver a instalarla.')).toBeVisible();
    for (const img of await page.getByRole('main').locator('img').all()) {
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    }
    await grupo.getByText('Carbón', { exact: true }).click();
    await expect(grupo.getByRole('radio', { name: 'Carbón' })).toBeChecked();
    await expect(page.getByRole('region', { name: 'Así queda en el celular' }).locator('img')).toHaveAttribute('src', '/reservas/icono-192-carbon.png');
    await expect(page.getByRole('button', { name: 'Usar el ícono carbón' })).toBeEnabled();
    await grupo.getByText('La L', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Usar la L' })).toBeEnabled();
    await revisarAccesibilidad(page);
  });

  test('teclado: las flechas cambian de opción', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('radio', { name: 'Marfil · hoy' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'Marfil y tierra' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Marfil y tierra' })).toBeFocused();
  });

  test('guardar cambia el manifiesto de la app de la alumna; y de regreso al de inicio', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Cambia el ícono: solo en computadora.');
    const grupo = page.getByRole('radiogroup', { name: 'Elige uno' });
    const iconoDeLaApp = async () => {
      const alumna = await context.newPage();
      const r = await alumna.goto(`${ALUMNA}/manifest.webmanifest?v=${Date.now()}`);
      const src = ((await r!.json()) as { icons: { src: string }[] }).icons[0].src;
      await alumna.close();
      return src;
    };
    await visit(page, RUTA);
    await grupo.getByText('Carbón', { exact: true }).click();
    await page.getByRole('button', { name: 'Usar el ícono carbón' }).click();
    await expect(page.getByText('Listo. La app ya lleva este ícono.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Es el ícono de hoy' })).toBeDisabled();
    await expect(grupo.getByRole('radio', { name: 'Carbón · hoy' })).toBeChecked();
    expect(await iconoDeLaApp()).toBe('/reservas/icono-192-carbon.png');
    await grupo.getByText('Marfil', { exact: true }).click();
    await page.getByRole('button', { name: 'Usar el ícono marfil' }).click();
    await expect(grupo.getByRole('radio', { name: 'Marfil · hoy' })).toBeChecked();
    expect(await iconoDeLaApp()).toBe('/reservas/icono-192-marfil-carbon.png');
  });

  test('si no se pudo cargar: «No se pudo cargar» con «Intentar de nuevo»', async ({ page }) => {
    await visit(page, `${RUTA}?fallar=icono`);
    await expect(page.getByRole('heading', { name: 'No se pudo cargar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
  });
});

for (const [quien, estado] of [['Recepción', RECEPCION], ['La coach', COACH]] as const) {
  test.describe(quien, () => {
    test.use({ storageState: estado });

    test('no entra: el ícono es de quien cambia los textos', async ({ page }) => {
      await visit(page, RUTA);
      await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
    });
  });
}
