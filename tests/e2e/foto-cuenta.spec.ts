import { expect, test } from '@playwright/test';
import { COACH, HORIZONTAL, PHOTO_SRC, uploadPhoto, visit } from './helpers';

test.describe('Cuenta: tu foto', () => {
  // La coach tiene ficha con foto: mientras no suba una, se ve la de la ficha.
  test.use({ storageState: COACH });

  test('sube su foto, se ve en Cuenta y la quita', async ({ page }) => {
    await visit(page, '/panel/cuenta');
    const section = page.getByRole('group', { name: 'Tu foto' });
    await expect(page.getByText('Solo la ve tu equipo en el panel', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quitar tu foto' })).toHaveCount(0);

    // La de la ficha, antes de subir (el círculo del renglón «Tu foto»).
    const avatar = page.getByRole('main').locator('img').first();
    const teamSrc = await avatar.getAttribute('src');
    expect(teamSrc).toMatch(PHOTO_SRC);

    await uploadPhoto(section, HORIZONTAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Cambiar tu foto' })).toBeVisible();
    await expect(avatar).not.toHaveAttribute('src', teamSrc!);
    await expect(avatar).toHaveAttribute('src', PHOTO_SRC);

    // Quitarla vuelve a la de la ficha (y deja a la coach como estaba para las demás pruebas).
    await page.getByRole('button', { name: 'Quitar tu foto' }).click();
    await expect(page.getByText('Listo, quitaste tu foto.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quitar tu foto' })).toHaveCount(0);
    await expect(avatar).toHaveAttribute('src', teamSrc!);
  });
});
