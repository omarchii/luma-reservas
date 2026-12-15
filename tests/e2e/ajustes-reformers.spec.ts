import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, revisarAccesibilidad, visit } from './helpers';

const RUTA = '/panel/ajustes/reformers';
const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';
const fila = (page: Page, n: number) => page.locator(`[data-reformer="${n}"]`);

async function nombrar(page: Page, n: number, lugar: string) {
  await page.getByRole('button', { name: `Cambiar dónde está el reformer ${n}` }).click();
  const hoja = page.getByRole('dialog', { name: `¿Dónde está el reformer ${n}?` });
  await hoja.getByLabel('Así se le dice a la alumna').fill(lugar);
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  return hoja;
}

test.describe('los reformers · Gerencia', () => {
  test.use({ storageState: DUENA });

  test('el salón y la lista: cada uno, dónde está y si está en uso', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { level: 1, name: 'Los reformers' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'El salón: 5 en uso' })).toBeVisible();
    for (let n = 1; n <= 5; n++) {
      await expect(fila(page, n)).toContainText(`Reformer ${n}`);
      await expect(page.getByRole('switch', { name: `Reformer ${n} en uso` })).toBeChecked();
    }
    await expect(fila(page, 3)).toContainText('Al centro del salón');
    await expect(page.getByRole('button', { name: 'Agregar un reformer' })).toBeVisible();
    await revisarAccesibilidad(page);
  });

  test('cambiar dónde está: vacío no se guarda', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 5' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Dónde está el reformer 5?' });
    const campo = hoja.getByLabel('Así se le dice a la alumna');
    await expect(campo).toHaveValue('junto al ventanal');
    await expect(campo).toBeFocused();
    await expect(hoja.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await campo.fill('   ');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Escribe dónde está.');
    await expect(campo).toHaveAttribute('aria-invalid', 'true');
    await expect(campo).toHaveAccessibleDescription('Escribe dónde está.');
    await expect(campo).toBeFocused();
    await revisarAccesibilidad(page);
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('cambiar dónde está y dejarlo como estaba', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: una sola vez por corrida');
    await visit(page, RUTA);
    await nombrar(page, 5, 'junto al ventanal grande');
    await expect(page.getByText('Listo. Ya se ve así al elegir lugar.')).toBeVisible();
    await expect(fila(page, 5)).toContainText('Junto al ventanal grande');
    // Y otra vez como estaba, ahora con Enter.
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 5' }).click();
    const campo = page.getByLabel('Así se le dice a la alumna');
    await campo.fill('junto al ventanal');
    await campo.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(fila(page, 5)).not.toContainText('grande');
  });

  test('si alguien lo cambió mientras: «Alguien cambió esto mientras lo veías.» con lo nuevo detrás', async ({ page, browser }, info) => {
    test.skip(info.project.name !== 'computadora', 'Guarda: una sola vez por corrida');
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 5' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Dónde está el reformer 5?' });
    const otra = await browser.newContext({ storageState: DUENA });
    const p2 = await otra.newPage();
    await visit(p2, RUTA);
    await nombrar(p2, 5, 'junto a la ventana');
    await expect(fila(p2, 5)).toContainText('Junto a la ventana');
    await hoja.getByLabel('Así se le dice a la alumna').fill('junto al ventanal grande');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(hoja.getByRole('alert')).toHaveText('Alguien cambió esto mientras lo veías.');
    await expect(fila(page, 5)).toContainText('Junto a la ventana');
    // Como estaba, ya con la marca nueva.
    await hoja.getByLabel('Así se le dice a la alumna').fill('junto al ventanal');
    await hoja.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(fila(page, 5)).toContainText('Junto al ventanal');
    await otra.close();
  });

  test('sacar de uso primero pregunta; «No, dejarlo en uso» lo deja', async ({ page }, info) => {
    await visit(page, RUTA);
    await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Sacar de uso el reformer 4?' });
    // Dónde está, solo en computadora (vuelta 2: en celular sale).
    if (info.project.name === 'computadora') await expect(hoja.getByText('Cerca del ventanal.')).toBeVisible();
    else await expect(hoja.getByText('Cerca del ventanal.')).toHaveCount(0);
    // Con todas que caben (a o c): las reservas por venir y los lugares; con alguna que no cabe (b), cuántas pasan y cuántas se cancelan.
    await expect(hoja.getByText(/reservas? por venir|pasan? a otro reformer/)).toBeVisible();
    await expect(hoja.getByRole('button', { name: /^Sí, sacarlo (de uso|y cancelar \d+)$/ })).toBeEnabled();
    await revisarAccesibilidad(page);
    await hoja.getByRole('button', { name: 'No, dejarlo en uso' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Reformer 4 en uso' })).toBeChecked();
  });

  test('mientras llegan los números: el interruptor espera y las otras hojas no se abren; sin internet, el error bajo su renglón', async ({ page, context }) => {
    await visit(page, RUTA);
    const cuatro = page.getByRole('switch', { name: 'Reformer 4 en uso' });
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route(`**${RUTA}`, async (route) => {
      if (route.request().method() === 'POST') await espera;
      await route.continue();
    });
    await cuatro.click();
    await expect(cuatro).toHaveAttribute('aria-busy', 'true');
    await expect(cuatro).toBeChecked();
    await page.getByRole('button', { name: 'Cambiar dónde está el reformer 1' }).click();
    await page.getByRole('button', { name: 'Agregar un reformer' }).click();
    soltar();
    // Una sola hoja, la de sacar: los dos toques de mientras no abrieron la suya.
    await expect(page.getByRole('dialog', { name: '¿Sacar de uso el reformer 4?' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.getByRole('button', { name: 'No, dejarlo en uso' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await context.setOffline(true);
    await cuatro.click();
    await expect(fila(page, 4).getByRole('alert')).toHaveText('No se pudo cargar. Revisa tu internet y vuelve a intentar.');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(cuatro).toBeChecked();
    await context.setOffline(false);
  });

  test('al confirmar: «Guardando…» solo y, si no llega, el error en la hoja (e y f)', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('switch', { name: 'Reformer 4 en uso' }).click();
    const hoja = page.getByRole('dialog', { name: '¿Sacar de uso el reformer 4?' });
    const si = hoja.getByRole('button', { name: /^Sí, sacarlo (de uso|y cancelar \d+)$/ });
    await expect(si).toBeVisible();
    // La acción espera y luego se corta sin llegar al servidor (nada se saca): primero «Guardando…» (e), luego el error (f).
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    await page.route(`**${RUTA}`, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await espera;
      await route.abort();
    });
    await si.click();
    await expect(hoja.getByRole('button', { name: 'Guardando…' })).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'No, dejarlo en uso' })).toHaveCount(0);
    soltar();
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    await expect(si).toBeVisible();
    await page.unrouteAll({ behavior: 'wait' });
    await hoja.getByRole('button', { name: 'No, dejarlo en uso' }).click();
    await expect(page.getByRole('switch', { name: 'Reformer 4 en uso' })).toBeChecked();
  });

  test('agregar uno: el número que sigue y cuántos lugares', async ({ page }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Agregar un reformer' }).click();
    const hoja = page.getByRole('dialog', { name: 'Reformer 6' });
    await expect(hoja.getByText('Cada clase pasa de 5 a 6 lugares.')).toBeVisible();
    await expect(hoja.getByLabel('Dónde está (así se le dice a la alumna)')).toHaveAttribute('placeholder', 'junto al espejo');
    await expect(hoja.getByRole('button', { name: 'Agregar el reformer 6' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('sin internet: el error va solo y lo escrito se queda', async ({ page, context }) => {
    await visit(page, RUTA);
    await page.getByRole('button', { name: 'Agregar un reformer' }).click();
    const hoja = page.getByRole('dialog', { name: 'Reformer 6' });
    const campo = hoja.getByLabel('Dónde está (así se le dice a la alumna)');
    await expect(campo).toBeFocused();
    await campo.fill('junto al espejo');
    await expect(hoja.getByText('Cada clase pasa de 5 a 6 lugares.')).toBeVisible();
    await context.setOffline(true);
    await hoja.getByRole('button', { name: 'Agregar el reformer 6' }).click();
    await expect(hoja.getByRole('alert')).toHaveText(NO_SE_GUARDO);
    // El error toma el lugar del renglón de apoyo (D-54).
    await expect(hoja.getByText('Cada clase pasa de 5 a 6 lugares.')).toHaveCount(0);
    await expect(campo).toHaveValue('junto al espejo');
    await context.setOffline(false);
    // Sin «No, dejarlo así»: la ✕ arriba es la salida (D-69; crítica 1, 2026-12-15).
    await expect(hoja.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('los reformers · sin permiso', () => {
  test.use({ storageState: COACH });
  test('la coach no entra: «sin acceso»', async ({ page }) => {
    await visit(page, RUTA);
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
  });
});
