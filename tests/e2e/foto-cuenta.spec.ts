import { expect, test } from '@playwright/test';
import { COACH, HORIZONTAL, PHOTO_SRC, uploadPhoto, visit } from './helpers';

test.describe('Mi cuenta: tu foto', () => {
  // La coach tiene ficha con foto: mientras no suba una, se ve la de la ficha.
  test.use({ storageState: COACH });

  test('sube su foto, se ve en Mi cuenta y la quita', async ({ page }) => {
    await visit(page, '/panel/cuenta');
    const section = page.getByRole('group', { name: 'Tu foto' });
    await expect(page.getByText('Solo la ve tu equipo en el panel. Si no subes una, se usa la de tu ficha del equipo.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quitar foto' })).toHaveCount(0);

    // La de la ficha, antes de subir.
    const header = page.locator('header').filter({ hasText: 'Mi cuenta' }).locator('img');
    const teamSrc = await header.getAttribute('src');
    expect(teamSrc).toMatch(PHOTO_SRC);

    await uploadPhoto(section, HORIZONTAL);
    await expect(page.getByText('Listo, la foto se subió.')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();
    await expect(header).not.toHaveAttribute('src', teamSrc!);
    await expect(header).toHaveAttribute('src', PHOTO_SRC);

    // Quitarla vuelve a la de la ficha (y deja a la coach como estaba para las demás pruebas).
    await page.getByRole('button', { name: 'Quitar foto' }).click();
    await expect(page.getByText('Listo, quitaste tu foto.')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Subir foto' })).toBeVisible();
    await expect(header).toHaveAttribute('src', teamSrc!);
  });
});
