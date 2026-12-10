import { expect, test, type Page } from '@playwright/test';

/** Salir de la pantalla como sale cada quien: en el celular, la ✕; en computadora, el buscador (no hay ✕ ni gesto). */
async function salir(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: 'Cerrar y regresar a la pantalla anterior' }).click();
    return;
  }
  await page.getByRole('region', { name: 'Barra de arriba' }).getByRole('button', { name: /^Buscar/ }).click();
  await page.getByRole('combobox', { name: 'Buscar' }).fill('galería');
  await page.keyboard.press('Enter');
}

const PASSWORD = 'prueba-e2e-123';

test.describe('con la dueña', () => {
  test.use({ storageState: 'tests/e2e/.auth/duena.json' });

  test('agrega a una coach, le quita un permiso y la desactiva', async ({ page, isMobile }, info) => {
    // Un correo por repetición y reintento: la base no se limpia entre corridas del mismo servidor.
    const email = `gaby-${info.project.name}-${info.repeatEachIndex}-${info.retry}@prueba.mx`;
    await page.goto('/panel/usuarios');
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    // En computadora se agrega en una hoja; en el celular, en su propia pantalla.
    await page.getByRole('link', { name: 'Agregar persona' }).click();
    if (isMobile) await expect(page).toHaveURL(/\/panel\/usuarios\/nueva$/);
    else await expect(page.getByRole('dialog', { name: 'Agregar persona' })).toBeVisible();
    await page.getByLabel('Nombre', { exact: true }).fill('Gaby');
    await page.getByLabel('Correo', { exact: true }).fill(email);
    await page.getByRole('radio', { name: 'Coach', exact: true }).check();
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page.getByText(`Invitación enviada a ${email}.`, { exact: false })).toBeVisible();

    if (!isMobile) {
      // La hoja se cierra y la persona nueva aparece en la tabla, con su invitación pendiente.
      await expect(page.getByRole('dialog', { name: 'Agregar persona' })).toHaveCount(0);
      const row = page.getByRole('row').filter({ hasText: email });
      await expect(row.getByText('Invitación enviada')).toBeVisible();
      await expect(row.getByText('Todavía no entra')).toBeVisible();
      await row.getByRole('link').click();
    }

    await expect(page.getByRole('heading', { name: 'La cuenta de Gaby', level: 1 })).toBeVisible();
    await expect(page.getByText('Todavía no elige su contraseña.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reenviar invitación' })).toBeVisible();
    await expect(
      page.getByText('Gaby puede proponer cambios a su perfil, ver sus clases, pasar lista en sus clases, ver lo de salud en sus clases y escribir la nota de las clases que da. Nada más.'),
    ).toBeVisible();

    const permiso = page.getByRole('switch', { name: 'Proponer cambios a su perfil' });
    await expect(permiso).toBeChecked();
    await permiso.click();
    // La frase cambia al momento; lo guardado se sabe cuando aparece Deshacer y el interruptor ya no está ocupado.
    await expect(page.getByText('Gaby puede ver sus clases, pasar lista en sus clases, ver lo de salud en sus clases y escribir la nota de las clases que da. Nada más.')).toBeVisible();
    await expect(page.getByText('Listo. Gaby ya no puede proponer cambios a su perfil.')).toBeVisible();
    await expect(permiso).not.toHaveAttribute('aria-busy', 'true');
    await expect(permiso).not.toBeChecked();

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Proponer cambios a su perfil' })).not.toBeChecked();

    await page.getByRole('button', { name: 'Desactivar cuenta' }).click();
    const confirm = page.getByRole('alertdialog', { name: '¿Desactivar la cuenta de Gaby?' });
    await expect(confirm).toContainText('Gaby ya no podrá entrar. Puedes reactivarla cuando quieras.');
    await confirm.getByRole('button', { name: 'Sí, desactivar' }).click();
    await expect(page.getByText('Esta cuenta está desactivada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Volver a activar' })).toBeVisible();

    await page.goto('/panel/usuarios');
    await expect(page.getByRole('row').filter({ hasText: email }).getByText('Desactivada')).toBeVisible();
  });

  test('la ficha se ofrece a cualquier puesto; «podrá proponer cambios» solo si empieza con «Proponer cambios a su perfil» (decisión 12)', async ({ page }) => {
    // No guarda nada: corre en los dos tamaños.
    await page.goto('/panel/usuarios/nueva');
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    const ficha = page.getByLabel('¿Cuál es su ficha en el equipo?');
    await expect(ficha).toBeVisible();
    await expect(page.getByText('podrá proponer cambios a su presentación y su foto.')).toBeVisible();
    for (const puesto of ['Gerencia', 'Recepción']) {
      await page.getByRole('radio', { name: puesto, exact: true }).check();
      await expect(ficha).toBeVisible();
      await expect(page.getByText('Así su foto sale sola en el panel.', { exact: true })).toBeVisible();
    }
  });

  test('con algo escrito sin guardar, agregar y la ficha de una cuenta preguntan al salir', async ({ page, isMobile }) => {
    // No guarda nada: corre en los dos tamaños.
    const pregunta = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    const cancelar = async () => {
      await pregunta.getByRole('button', { name: 'Cancelar' }).click();
      await expect(pregunta).toBeHidden();
    };

    // Agregar persona, en su propia página.
    await page.goto('/panel/usuarios/nueva');
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    const nombre = page.getByLabel('Nombre', { exact: true });
    await nombre.fill('Renata');
    await salir(page, isMobile);
    await expect(pregunta).toBeVisible();
    await cancelar();
    await expect(page).toHaveURL(/\/panel\/usuarios\/nueva$/);
    await expect(nombre).toHaveValue('Renata');
    await salir(page, isMobile);
    await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(isMobile ? /\/panel\/usuarios$/ : /\/panel\/galeria$/);

    // La ficha de una cuenta: el correo a medias, y luego el nombre. Una sola pregunta para los dos.
    await page.goto('/panel/usuarios');
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    await page.getByRole('row').filter({ hasText: 'coach@prueba.mx' }).getByRole('link').click();
    await expect(page.getByRole('heading', { name: /^La cuenta de /, level: 1 })).toBeVisible();
    const cuenta = page.url();
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const correo = page.getByLabel('Correo nuevo');
    await correo.fill('otra@prueba.mx');
    await salir(page, isMobile);
    await expect(pregunta).toBeVisible();
    await cancelar();
    await expect(page).toHaveURL(cuenta);
    await expect(correo).toHaveValue('otra@prueba.mx');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(correo).toHaveCount(0);

    await page.getByRole('button', { name: /^Cambiar nombre/ }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Otro nombre');
    await salir(page, isMobile);
    await expect(pregunta).toBeVisible();
    await pregunta.getByRole('button', { name: 'Salir sin guardar' }).click();
    await expect(page).toHaveURL(isMobile ? /\/panel\/usuarios$/ : /\/panel\/galeria$/);
  });

  test('al quitar un permiso, Deshacer lo regresa', async ({ page }, info) => {
    const email = `deshacer-${info.project.name}-${info.repeatEachIndex}-${info.retry}@prueba.mx`;
    await page.goto('/panel/usuarios/nueva');
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    await page.getByLabel('Nombre', { exact: true }).fill('Mariana');
    await page.getByLabel('Correo', { exact: true }).fill(email);
    await page.getByRole('radio', { name: 'Coach', exact: true }).check();
    await page.getByRole('button', { name: 'Mandar invitación' }).click();
    await expect(page.getByRole('heading', { name: 'La cuenta de Mariana', level: 1 })).toBeVisible();
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });

    const permiso = page.getByRole('switch', { name: 'Proponer cambios a su perfil' });
    await expect(permiso).toBeChecked();
    await permiso.click();
    const toast = page.getByText('Listo. Mariana ya no puede proponer cambios a su perfil.');
    await expect(toast).toBeVisible();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByText('Listo, quedó como estaba.')).toBeVisible();
    await expect(permiso).toBeChecked();
    await expect(permiso).not.toHaveAttribute('aria-busy', 'true');

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Proponer cambios a su perfil' })).toBeChecked();
  });
});

test.describe('con una coach', () => {
  test.use({ storageState: 'tests/e2e/.auth/coach.json' });

  test('no entra a Usuarios', async ({ page, isMobile }) => {
    await page.goto('/panel/usuarios');
    await expect(page.getByRole('heading', { name: 'Esta parte no está en tu cuenta' })).toBeVisible();
    if (!isMobile) {
      // Sin permiso, Ajustes no aparece en el menú (antes salía con candado).
      const menu = page.getByRole('navigation', { name: 'Menú principal' });
      await expect(menu.getByRole('link', { name: 'Inicio' })).toBeVisible();
      await expect(menu.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);
    }
  });
});

test.describe('sin sesión', () => {
  test('el panel manda a Entrar', async ({ page }) => {
    await page.goto('/panel/usuarios');
    await expect(page).toHaveURL(/\/entrar\?volver=%2Fpanel%2Fusuarios/);
  });

  test('entrar con campos vacíos dice qué falta, no que no coinciden', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Escribe tu correo')).toBeVisible();
    await expect(page.getByText('Escribe tu contraseña')).toBeVisible();
    await expect(page.getByText('no coinciden')).toHaveCount(0);
    // Al escribir el correo, su aviso se va; el de la contraseña sigue.
    await page.getByLabel('Correo').fill('ximena@prueba.mx');
    await expect(page.getByText('Escribe tu correo')).toHaveCount(0);
    await expect(page.getByText('Escribe tu contraseña')).toBeVisible();
  });

  test('un enlace para elegir contraseña vencido lo dice y ofrece pedir otro', async ({ page }) => {
    await page.goto('/poner-contrasena?token=enlaceQueNoExiste1234567');
    await expect(page.getByRole('heading', { level: 1, name: 'Este enlace ya no sirve' })).toBeVisible();
    await expect(page.getByLabel('Contraseña nueva')).toHaveCount(0);
    await page.getByRole('link', { name: 'Pedir otro enlace' }).click();
    await expect(page).toHaveURL(/\/olvide-mi-contrasena$/);
    await expect(page.getByRole('heading', { level: 1, name: '¿Olvidaste tu contraseña?' })).toBeVisible();
  });

  test('olvidé mi contraseña: confirma el envío sin decir si el correo existe', async ({ page }) => {
    await page.goto('/olvide-mi-contrasena');
    await page.getByRole('button', { name: 'Mandar el enlace' }).click();
    await expect(page.getByText('Escribe tu correo.', { exact: true })).toBeVisible();
    await page.getByLabel('Correo').fill('nadie@prueba.mx');
    await page.getByRole('button', { name: 'Mandar el enlace' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Te lo mandamos' })).toBeFocused();
    await expect(page.getByText('Si ese correo tiene cuenta en el panel')).toBeVisible();
    await expect(page.getByText('nadie@prueba.mx')).toHaveCount(0);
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
