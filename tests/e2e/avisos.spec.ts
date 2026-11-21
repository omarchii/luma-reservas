import { expect, test, type Page } from '@playwright/test';
import { DUENA, reload, visit } from './helpers';

test('sin sesión, /api/avisos responde 401 y no se guarda en caché', async ({ request }) => {
  const res = await request.get('/api/avisos');
  expect(res.status()).toBe(401);
  expect(res.headers()['cache-control']).toContain('no-store');
});

test.describe('con la dueña', () => {
  test.use({ storageState: 'tests/e2e/.auth/duena.json' });

  test('una sola campanita consulta el número y la pantalla está vacía', async ({ page }) => {
    let calls = 0;
    // Solo las que terminan: en desarrollo React monta dos veces y la primera consulta se cancela.
    page.on('requestfinished', (r) => {
      if (new URL(r.url()).pathname === '/api/avisos') calls++;
    });
    await page.goto('/panel');
    const bell = page.getByRole('link', { name: 'Avisos, ninguno nuevo' }).locator('visible=true');
    await expect(bell).toHaveCount(1);
    expect((await bell.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await expect.poll(() => calls).toBe(1);
    await page.waitForTimeout(500);
    expect(calls).toBe(1);

    await bell.click();
    await expect(page.getByRole('heading', { name: 'Avisos' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Todo en calma.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeVisible();
  });
});

test.describe('con una coach', () => {
  test.use({ storageState: 'tests/e2e/.auth/coach.json' });

  test('abre un aviso y marca todo como leído', async ({ page }, info) => {
    // Los avisos de prueba se gastan una vez: basta con un tamaño de pantalla.
    test.skip(info.project.name !== 'computadora', 'Usa los avisos de la base de prueba una sola vez');
    await page.goto('/panel/avisos');
    const bell = (name: string) => page.getByRole('link', { name }).locator('visible=true');
    await expect(bell('Avisos, 2 sin leer')).toBeVisible();
    // La pastilla de "Sin leer" muestra el número; estos avisos no llevan botón y, sin autor, llevan el ícono.
    await expect(page.getByRole('link', { name: /Sin leer/ })).toContainText('2');
    await expect(page.getByRole('button', { name: 'Revisar', exact: true })).toHaveCount(0);

    // Este aviso lleva a la misma pantalla: el número igual se actualiza.
    await page.getByRole('button', { name: /Revisa tu horario de la semana/ }).click();
    await expect(bell('Avisos, 1 sin leer')).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/avisos$/);

    // Filtro "Sin leer": solo el que falta, la dirección lo recuerda y sobrevive a recargar.
    await page.getByRole('link', { name: /Sin leer/ }).click();
    await expect(page).toHaveURL(/\/panel\/avisos\?ver=sin-leer$/);
    await expect(page.getByRole('link', { name: /Sin leer/ })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: /Revisa tu horario de la semana/ })).toHaveCount(0);
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
    await reload(page);
    await expect(page).toHaveURL(/\?ver=sin-leer$/);
    await expect(page.getByRole('link', { name: /Sin leer/ })).toHaveAttribute('aria-current', 'page');

    await page.getByRole('button', { name: 'Marcar todo como leído' }).click();
    await expect(page.getByRole('heading', { name: 'No tienes avisos sin leer' })).toBeVisible();
    // Al marcar todo, el botón desaparece y el foco pasa al título.
    await expect(page.getByRole('heading', { name: 'Avisos', exact: true })).toBeFocused();
    await expect(page.getByText('Ya viste todo. Buen trabajo.', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Ver todos' }).click();
    await expect(page).toHaveURL(/\/panel\/avisos$/);
    await expect(bell('Avisos, ninguno nuevo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar todo como leído' })).toHaveCount(0);
  });
});

test.describe('Mi cuenta', () => {
  test.use({ storageState: DUENA });

  /** Toca un tamaño y espera a que el servidor lo guarde (la acción se manda a la misma página). */
  async function chooseSize(page: Page, name: string) {
    const button = page.getByRole('radiogroup', { name: 'Tamaño de la letra' }).getByRole('radio', { name, exact: true });
    if ((await button.getAttribute('aria-checked')) === 'true') return;
    const saved = page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/panel/cuenta');
    await button.click();
    await saved;
  }

  test('el tamaño de letra cambia al momento y se queda al recargar', async ({ page }, info) => {
    // La cuenta de prueba es compartida: basta con un tamaño de pantalla, y al final regresa a Normal.
    test.skip(info.project.name !== 'computadora', 'Cambia la letra de la cuenta compartida de la dueña');
    await visit(page, '/panel/cuenta');
    const html = page.locator('html');
    const sizes = page.getByRole('radiogroup', { name: 'Tamaño de la letra' });
    await expect(page.getByRole('heading', { name: 'Tus datos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible();
    try {
      await chooseSize(page, 'Grande');
      await expect(html).toHaveAttribute('data-letra', 'grande');
      await expect(sizes.getByRole('radio', { name: 'Grande', exact: true })).toBeChecked();

      await reload(page);
      await expect(html).toHaveAttribute('data-letra', 'grande');
      await expect(sizes.getByRole('radio', { name: 'Grande', exact: true })).toBeChecked();
    } finally {
      await chooseSize(page, 'Normal');
    }
    await expect(html).not.toHaveAttribute('data-letra', /.+/);
    await reload(page);
    await expect(html).not.toHaveAttribute('data-letra', /.+/);
  });
});
