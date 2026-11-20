import { expect, test } from '@playwright/test';

const PASSWORD = 'prueba-e2e-123';

test.describe('con la dueña', () => {
  test.use({ storageState: 'tests/e2e/.auth/duena.json' });

  test('agrega a una coach, le quita un permiso y la desactiva', async ({ page }, info) => {
    // Un correo por repetición y reintento: la base no se limpia entre corridas del mismo servidor.
    const email = `gaby-${info.project.name}-${info.repeatEachIndex}-${info.retry}@prueba.mx`;
    await page.goto('/panel/usuarios/nueva');
    await page.getByLabel('Nombre').fill('Gaby');
    await page.getByLabel('Correo').fill(email);
    await page.getByText('Coach', { exact: true }).click();
    await page.getByRole('button', { name: 'Agregar y mandar invitación' }).click();

    await expect(page.getByRole('heading', { name: 'Gaby' })).toBeVisible();
    await expect(page.getByText('Todavía no elige su contraseña.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reenviar invitación' })).toBeVisible();

    const permiso = page.getByRole('switch', { name: /Proponer cambios a su propio perfil/ });
    await expect(permiso).toBeChecked();
    await permiso.click();
    // Exacto: sin `exact`, "Guardado" también encuentra la descripción de "Publicar en la página"
    // ("…los cambios guardados…"), la espera pasa antes de que el servidor conteste y el reload corta el guardado.
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await expect(permiso).not.toBeChecked();

    await page.reload();
    await expect(page.getByRole('switch', { name: /Proponer cambios a su propio perfil/ })).not.toBeChecked();

    await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
    await page.getByRole('button', { name: 'Sí, desactivar' }).click();
    await expect(page.getByText('Esta cuenta está desactivada.')).toBeVisible();

    await page.goto('/panel/usuarios');
    await expect(page.getByRole('listitem').filter({ hasText: email }).getByText('Desactivada').locator('visible=true').first()).toBeVisible();
  });
});

test.describe('con una coach', () => {
  test.use({ storageState: 'tests/e2e/.auth/coach.json' });

  test('no entra a Usuarios', async ({ page, isMobile }) => {
    await page.goto('/panel/usuarios');
    await expect(page.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeVisible();
    if (!isMobile) {
      // Sin permiso, Usuarios no aparece en el menú (antes salía con candado).
      const menu = page.getByRole('navigation', { name: 'Menú principal' });
      await expect(menu.getByRole('link', { name: 'Inicio' })).toBeVisible();
      await expect(menu.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
    }
  });
});

test.describe('sin sesión', () => {
  test('el panel manda a Entrar', async ({ page }) => {
    await page.goto('/panel/usuarios');
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fpanel%2Fusuarios/);
  });

  test('entrar por la pantalla: error con contraseña mala y luego acierto', async ({ page }, info) => {
    // Cuenta contra el límite de 5 por minuto: solo se corre en un proyecto.
    test.skip(info.project.name !== 'computadora', 'Solo en computadora, por el límite de intentos.');
    await page.goto('/entrar');
    await page.locator('#email').fill('ximena@prueba.mx');
    await page.locator('#password').fill('contrasena-equivocada');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('El correo o la contraseña no coinciden')).toBeVisible();

    await page.locator('#password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/panel/);
    await expect(page.getByRole('heading', { level: 1, name: /Buen(os días|as tardes|as noches), Ximena/ })).toBeVisible();
  });
});
