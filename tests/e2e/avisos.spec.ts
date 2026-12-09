import { expect, test, type Page } from '@playwright/test';
import { DUENA, reload, visit } from './helpers';

test('sin sesión, /api/avisos responde 401 y no se guarda en caché', async ({ request }) => {
  const res = await request.get('/api/avisos');
  expect(res.status()).toBe(401);
  expect(res.headers()['cache-control']).toContain('no-store');
});

test.describe('con la dueña', () => {
  test.use({ storageState: 'tests/e2e/.auth/duena.json' });

  test('una sola campanita consulta el número; en computadora se despliega y está vacía', async ({ page, isMobile }) => {
    let calls = 0;
    // Solo las que terminan: en desarrollo React monta dos veces y la primera consulta se cancela.
    page.on('requestfinished', (r) => {
      if (new URL(r.url()).pathname === '/api/avisos') calls++;
    });
    await page.goto('/panel');
    const bell = page.getByLabel('Avisos, ninguno nuevo', { exact: true }).locator('visible=true');
    await expect(bell).toHaveCount(1);
    expect((await bell.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.poll(() => calls).toBe(1);
    await page.waitForTimeout(500);
    expect(calls).toBe(1);

    await bell.click();
    if (isMobile) {
      // En el celular la campana lleva a la pantalla de Avisos.
      await expect(page).toHaveURL(/\/panel\/avisos$/);
      await expect(page.getByRole('heading', { name: 'Avisos', level: 1 })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Todo en calma' })).toBeVisible();
      return;
    }
    // En computadora se despliega bajo la campana, sin cambiar de pantalla; Esc la cierra y el foco regresa a ella.
    const avisos = page.getByRole('dialog', { name: 'Avisos' });
    await expect(avisos).toBeVisible();
    await expect(avisos.getByRole('heading', { name: 'Todo en calma' })).toBeVisible();
    await expect(page).toHaveURL(/\/panel$/);
    await page.keyboard.press('Escape');
    await expect(avisos).toBeHidden();
    await expect(bell).toBeFocused();
  });
});

test.describe('con una coach', () => {
  test.use({ storageState: 'tests/e2e/.auth/coach.json' });

  test('la campanita se mece al entrar y queda quieta al recargar', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Basta con un tamaño; va antes de gastar los avisos');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const icono = page.locator('[data-campana-icono]').locator('visible=true');
    const quieta = (t: string) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
    async function seMueve() {
      // Espera 0,7 s y dura 0,7 s: se mira un rato más que eso.
      const fin = Date.now() + 1800;
      while (Date.now() < fin) {
        if (!quieta(await icono.evaluate((el) => getComputedStyle(el).transform))) return true;
        await page.waitForTimeout(50);
      }
      return false;
    }
    await visit(page, '/panel');
    expect(await seMueve()).toBe(true);
    await reload(page);
    expect(await seMueve()).toBe(false);
  });

  test('abre un aviso y marca todos como leídos', async ({ page }, info) => {
    // Los avisos de prueba se gastan una vez: basta con un tamaño de pantalla.
    test.skip(info.project.name !== 'computadora', 'Usa los avisos de la base de prueba una sola vez');
    await page.goto('/panel/avisos');
    const bell = (name: string) => page.getByLabel(name, { exact: true }).locator('visible=true');
    const sinLeer = page.getByRole('main').getByRole('button', { name: /^Sin leer: / });
    await expect(bell('Avisos, 2 sin leer')).toBeVisible();
    await expect(sinLeer).toHaveCount(2);
    // Lista junta, sin títulos de día: cada aviso dice cuándo llegó. `e2e-prepare.ts` los siembra al arrancar la
    // corrida, así que dicen «Hace N min» o «Hace N h» («Ayer» solo si la corrida cruzó la medianoche).
    await expect(page.getByRole('main').getByRole('heading', { name: 'Hoy', exact: true })).toHaveCount(0);
    await expect(sinLeer.first()).toContainText(/(Hace \d+ (min|h)|Ayer)$/);

    // Este aviso lleva a la misma pantalla: el número igual se actualiza.
    await page.getByRole('button', { name: /Revisa tu horario de la semana/ }).click();
    await expect(bell('Avisos, 1 sin leer')).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/avisos$/);
    await expect(sinLeer).toHaveCount(1);

    await page.getByRole('button', { name: 'Marcar todos como leídos' }).click();
    // Al marcar todo, la liga desaparece y el foco pasa al título.
    await expect(page.getByRole('heading', { name: 'Avisos', exact: true })).toBeFocused();
    await expect(sinLeer).toHaveCount(0);
    await expect(bell('Avisos, ninguno nuevo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar todos como leídos' })).toHaveCount(0);
  });
});

test.describe('Cuenta: la letra', () => {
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
