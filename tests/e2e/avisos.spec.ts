import { expect, test } from '@playwright/test';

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
    await expect(page.getByText('No tienes avisos.')).toBeVisible();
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

    // Este aviso lleva a la misma pantalla: el número igual se actualiza.
    await page.getByRole('button', { name: /Revisa tu horario de la semana/ }).click();
    await expect(bell('Avisos, 1 sin leer')).toBeVisible();
    await expect(page).toHaveURL(/\/panel\/avisos$/);

    await page.getByRole('button', { name: 'Marcar todo como leído' }).click();
    await expect(bell('Avisos, ninguno nuevo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Marcar todo como leído' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Avisos' })).toBeFocused();
  });
});
