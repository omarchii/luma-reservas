import { expect, test, type Page } from '@playwright/test';
import { DUENA, revisarAccesibilidad, visit } from './helpers';

/*
 * «¿Sacar de uso el reformer 4?» en lo que las cuentas de prueba no dan solas (plan del reformer, T8): la hoja de verdad en
 * el muestrario (`/panel/muestrario/sacar-reformer`), con lo que contestaría el servidor al confirmar. No cambia la base.
 * Lo que sí pasa de verdad (sacar, «Deshacer», h2 con dos páginas) está en ajustes-reformers.flujo.ts.
 */
test.use({ storageState: DUENA });
const MUESTRA = '/panel/muestrario/sacar-reformer';

async function abrir(page: Page, estado: string, contesta?: string) {
  await visit(page, `${MUESTRA}?estado=${estado}${contesta ? `&contesta=${contesta}` : ''}`);
  const hoja = page.getByRole('dialog', { name: /reformer 4/ });
  await expect(hoja).toBeVisible();
  return hoja;
}
const numero = (hoja: ReturnType<Page['getByRole']>, etiqueta: string) => hoja.locator('p', { has: hoja.page().getByText(etiqueta, { exact: true }) });

test.describe('«¿Sacar de uso…?» · lo que dice la hoja', () => {
  test('algunas no caben (b): los dos números, la lista con su nombre y el botón que lo repite', async ({ page }) => {
    const hoja = await abrir(page, 'b');
    await expect(numero(hoja, 'pasan a otro reformer')).toContainText('2');
    await expect(numero(hoja, 'se cancela')).toContainText('1');
    const lista = hoja.getByRole('list', { name: 'No cabe en su clase' });
    await expect(lista.getByRole('listitem')).toHaveText(['Hoy · 7:00 PMRenata M.']);
    await expect(hoja.getByText('Le avisamos y se le regresa la clase.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('con muchas, dos renglones y «y 3 más»; sin «Ver alumnas», sin nombre (bm y bs)', async ({ page }) => {
    let hoja = await abrir(page, 'bm');
    await expect(hoja.getByRole('list', { name: 'No cabe en su clase' }).getByRole('listitem')).toHaveCount(2);
    await expect(hoja.getByText('y 3 más')).toBeVisible();
    hoja = await abrir(page, 'bs');
    await expect(hoja.getByRole('list', { name: 'No cabe en su clase' }).getByRole('listitem')).toHaveText(['Hoy · 7:00 PM']);
  });

  test('Ilimitado: si todas lo tienen, solo se avisa', async ({ page }) => {
    await expect((await abrir(page, 'ili-una')).getByText('Le avisamos.', { exact: true })).toBeVisible();
    await expect((await abrir(page, 'ili-todas')).getByText('Les avisamos.', { exact: true })).toBeVisible();
    await expect((await abrir(page, 'ili-mezcla')).getByText('Les avisamos y se les regresa la clase.')).toBeVisible();
  });

  test('es el único en uso (d): su renglón y «Entendido», que cierra', async ({ page }) => {
    await visit(page, `${MUESTRA}?estado=d`);
    const hoja = page.getByRole('dialog', { name: 'El reformer 4 es el único en uso' });
    await expect(hoja.getByText('Pon otro en uso primero.')).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^(Sí, sacarlo|No, dejarlo)/ })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Entendido' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('«¿Sacar de uso…?» · al confirmar', () => {
  test('cambió mientras lo veía: la hoja pasa a los números, la lista y el botón de ahora, con qué cambió', async ({ page }) => {
    let hoja = await abrir(page, 'b', 'entraron');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Entraron 2 reservas. Ahora se cancelan 3.');
    await expect(numero(hoja, 'se cancelan')).toContainText('3');
    await expect(hoja.getByText('y 1 más')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 3' })).toBeVisible();
    // El aviso del cambio toma el lugar del renglón de apoyo.
    await expect(hoja.getByText(/Les avisamos/)).toHaveCount(0);

    // Si ya no se cancela ninguna, el botón vuelve a «Sí, sacarlo de uso».
    hoja = await abrir(page, 'b', 'caben');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Hay una reserva menos. Ahora todas caben en otro reformer.');
    await expect(hoja.getByRole('button', { name: 'Sí, sacarlo de uso' })).toBeVisible();

    // Mismos números, otras reservas.
    hoja = await abrir(page, 'b', 'otras');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(hoja.getByRole('list', { name: 'No cabe en su clase' })).toContainText('Paola S.');
  });

  test('otra persona ya lo sacó (h2): solo «Entendido»', async ({ page }) => {
    const hoja = await abrir(page, 'b', 'fuera');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien más ya lo sacó de uso.');
    await expect(hoja.getByRole('button', { name: 'Entendido' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^(Sí, sacarlo|No, dejarlo)/ })).toHaveCount(0);
  });

  test('guardando, solo «Guardando…»; sin internet, el error en la hoja (e y f)', async ({ page }) => {
    let hoja = await abrir(page, 'b', 'espera');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'No, dejarlo en uso' })).toHaveCount(0);
    hoja = await abrir(page, 'b', 'red');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('No se pudo guardar. Revisa tu internet y vuelve a intentar.');
    await expect(hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' })).toBeVisible();
  });

  test('el aviso de después: con algo movido, sin «Deshacer» (gb); sin reservas, con «Deshacer» (gc)', async ({ page }) => {
    let hoja = await abrir(page, 'b', 'gb');
    await hoja.getByRole('button', { name: 'Sí, sacarlo y cancelar 1' }).click();
    let aviso = page.locator('[data-sonner-toast]').filter({ hasText: 'Listo. 2 reservas pasaron a otro reformer y 1 se canceló.' });
    await expect(aviso).toBeVisible();
    await expect(aviso.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    hoja = await abrir(page, 'c', 'gc');
    await hoja.getByRole('button', { name: 'Sí, sacarlo de uso' }).click();
    aviso = page.locator('[data-sonner-toast]').filter({ hasText: 'Listo. El reformer 4 quedó guardado.' });
    await expect(aviso.getByRole('button', { name: 'Deshacer' })).toBeVisible();
  });
});
