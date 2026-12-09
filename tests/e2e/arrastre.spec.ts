import { expect, test, type Locator, type Page } from '@playwright/test';
import { DUENA, visit } from './helpers';

/**
 * Baja la manija de la hoja `dy` px con el ratón (en 5 pasos) y la suelta. Antes de soltar, la hoja va pegada al dedo:
 * sin transición y movida esos mismos píxeles.
 */
async function arrastrar(page: Page, hoja: Locator, dy: number) {
  // La hoja todavía entra (520 ms desde abajo): se toma la manija cuando ya llegó a su lugar.
  await expect(hoja).toHaveCSS('translate', 'none');
  const manija = hoja.locator('div[aria-hidden].cursor-grab').first();
  const caja = (await manija.boundingBox())!;
  const x = caja.x + caja.width / 2;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 5 });
  await expect(hoja).toHaveAttribute('data-dragging', '');
  await expect(hoja).toHaveCSS('translate', `0px ${dy}px`);
  await page.mouse.up();
}

// El arrastre de la hoja del panel (src/components/kit/sheet.tsx). La manija solo sale en el celular.
test.describe('Arrastrar la hoja del panel', () => {
  test.use({ storageState: DUENA });

  test('«Ver cómo se ve» (Estudio): bajarla poco la regresa; bajarla más de 120 px la cierra', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono: en la computadora no hay manija');
    await visit(page, '/panel/estudio');
    const abrir = () => page.getByRole('button', { name: 'Ver cómo se ve' }).click();
    const hoja = page.getByRole('dialog', { name: 'Así se ve en tu página' });

    await abrir();
    await expect(hoja).toBeVisible();
    await arrastrar(page, hoja, 60);
    await expect(hoja).toBeVisible();
    await expect(hoja).not.toHaveAttribute('data-dragging');
    await expect(hoja).toHaveCSS('translate', 'none');

    await arrastrar(page, hoja, 200);
    await expect(hoja).toBeHidden();

    // Se vuelve a abrir en su lugar, sin lo que quedó del arrastre.
    await abrir();
    await expect(hoja).toBeVisible();
    await expect(hoja).toHaveCSS('translate', 'none');
  });
});
