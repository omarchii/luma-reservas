import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, reload, visit } from './helpers';

/** Un deslizamiento de izquierda a derecha desde la orilla, con eventos de toque (Playwright no trae «deslizar»). */
async function deslizarParaRegresar(page: Page) {
  await page.evaluate(async () => {
    const blanco = document.elementFromPoint(6, 300) ?? document.body;
    const toque = (x: number) => new Touch({ identifier: 1, target: blanco, clientX: x, clientY: 300 });
    const evento = (tipo: string, init: TouchEventInit) => blanco.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, ...init }));
    const inicio = toque(6);
    evento('touchstart', { touches: [inicio], targetTouches: [inicio], changedTouches: [inicio] });
    const fin = toque(140);
    evento('touchmove', { touches: [fin], targetTouches: [fin], changedTouches: [fin] });
    evento('touchend', { touches: [], targetTouches: [], changedTouches: [fin] });
    // El gesto espera 120 ms antes de regresar.
    await new Promise((r) => setTimeout(r, 400));
  });
}

test.describe('el armazón (paso 3)', () => {
  test.use({ storageState: DUENA });

  test('el menú cerrado se queda así al cambiar de pantalla y al recargar', async ({ page, context }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel');
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByRole('link', { name: 'Ajustes' })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar el menú' }).click();
    await menu.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
    await reload(page);
    await expect(page.getByRole('button', { name: 'Abrir el menú' })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
    await context.clearCookies({ name: 'luma_menu' });
  });

  test('dónde estás en una hija de Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/estudio');
    const donde = page.getByRole('navigation', { name: 'Dónde estás' });
    await expect(donde).toContainText('Ajustes');
    await donde.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });

  test('la ✕ regresa a donde venías y, si entraste directo, a la madre', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/ajustes');
    await page.getByRole('link', { name: /^Estudio/ }).click();
    await expect(page).toHaveURL(/\/panel\/estudio$/);
    // La campana es una liga (notification-bell.tsx): en las hijas no va, y «LÜMA» sí (D-45, spec §4).
    await expect(page.getByRole('banner').getByRole('link', { name: /^Avisos/ })).toHaveCount(0);
    await expect(page.getByRole('banner').getByText('LÜMA')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);

    await visit(page, '/panel');
    await page.evaluate(() => sessionStorage.clear());
    await visit(page, '/panel/estudio');
    await page.evaluate(() => sessionStorage.setItem('luma_pila', '["/panel/estudio"]'));
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    await expect(page).toHaveURL(/\/panel\/ajustes$/);
  });

  test('deslizar para regresar regresa, pero no con una confirmación abierta', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios\/[^/]+$/);
    const ficha = page.url();
    await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
    const confirm = page.getByRole('alertdialog', { name: /^¿Desactivar la cuenta de / });
    await expect(confirm).toBeVisible();

    await deslizarParaRegresar(page);
    await expect(page).toHaveURL(ficha);
    await expect(confirm).toBeVisible();

    // Control: ya sin la confirmación, el mismo gesto sí regresa (así la prueba no pasa en vacío).
    await confirm.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirm).toHaveCount(0);
    await deslizarParaRegresar(page);
    await expect(page).toHaveURL(/\/panel\/usuarios$/);
  });

  test('la barra se esconde al bajar y vuelve al subir', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/ajustes');
    await page.setViewportSize({ width: 390, height: 500 });
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    const y0 = (await barra.boundingBox())!.y;
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await barra.boundingBox())!.y).toBeGreaterThan(y0 + 40);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => (await barra.boundingBox())!.y).toBeLessThanOrEqual(y0 + 1);
  });
});

test.describe('sin renglones de Ajustes', () => {
  test.use({ storageState: COACH });

  test('la coach no ve Ajustes y por la dirección le sale sin acceso', async ({ page }) => {
    await visit(page, '/panel');
    await expect(page.getByRole('link', { name: 'Ajustes', exact: true })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    await expect(page.getByText('Esta parte no está en tu cuenta')).toBeVisible();
    // Tampoco dice dónde está ni regresa a una parte que no tiene: sin migas (computadora) ni ✕ (celular).
    await visit(page, '/panel/estudio');
    await expect(page.getByText('Esta parte no está en tu cuenta')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Dónde estás' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' })).toHaveCount(0);
  });
});

test.describe('Armazón (dueña)', () => {
  test.use({ storageState: DUENA });

  test('en computadora, el buscador va arriba y "Ver mi página" está en Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/avisos');
    // Un solo buscador, en la barra de arriba (ya no en el menú).
    await expect(page.getByRole('button', { name: /^Buscar/ })).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ })).toBeVisible();
    // «Ver mi página» ya no está en el menú: es un renglón de Ajustes.
    await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: /^Ver mi página/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    const web = page.getByRole('link', { name: /Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('href', /^https?:\/\/[^/]+/);
    await expect(web).toHaveAttribute('target', '_blank');
    // La barra de abajo del celular no se ve.
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toBeHidden();
  });

  test('en el teléfono, no hay «Más»: la barra es Inicio, Ajustes y Cuenta, y «Ver mi página» está en Ajustes', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel');
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    await expect(barra.getByRole('link')).toHaveText(['Inicio', 'Ajustes', 'Cuenta']);
    await expect(page.getByRole('button', { name: /^Más/ })).toHaveCount(0);
    await visit(page, '/panel/ajustes');
    const web = page.getByRole('link', { name: /Ver mi página/ });
    await expect(web).toBeVisible();
    await expect(web).toHaveAttribute('target', '_blank');
  });
});

test.describe('Armazón (coach)', () => {
  test.use({ storageState: COACH });

  test('en el teléfono, la barra lleva a Cuenta y no hay «Más»', async ({ page }, info) => {
    test.skip(info.project.name !== 'telefono', 'Solo teléfono');
    await visit(page, '/panel/avisos');
    await expect(page.getByRole('button', { name: /^Más/ })).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Cuenta' }).click();
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
  });

  test('en la computadora, el nombre de abajo lleva a Cuenta', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Solo computadora');
    await visit(page, '/panel/avisos');
    await page.getByRole('link', { name: /, tu cuenta$/ }).click();
    await expect(page).toHaveURL(/\/panel\/cuenta$/);
    await expect(page.getByRole('menu')).toHaveCount(0);
  });
});
