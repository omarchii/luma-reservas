import { expect, test, type Page } from '@playwright/test';
import { COACH, CUENTA, DUENA, visit } from './helpers';

const PASSWORD = 'prueba-e2e-123';
const OTHER = 'otra-clave-e2e-456';

/** Abre "Cambiar contraseña", escribe las dos y guarda. */
async function changePassword(page: Page, current: string, next: string) {
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  const form = page.getByRole('form', { name: 'Cambiar contraseña' });
  await form.getByLabel('Contraseña de ahora', { exact: true }).fill(current);
  await form.getByLabel('Contraseña nueva', { exact: true }).fill(next);
  await form.getByRole('button', { name: 'Guardar contraseña' }).click();
  return form;
}

test.describe('Mi cuenta: ver', () => {
  test.use({ storageState: DUENA });

  test('trae el nombre para editar, la contraseña y las sesiones', async ({ page }) => {
    await visit(page, '/panel/cuenta');
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Ximena');
    await expect(page.getByRole('button', { name: 'Guardar nombre' })).toBeDisabled();
    await expect(page.getByText('Con este correo entras. Para cambiarlo, pídeselo a otra persona de gerencia.')).toBeVisible();
    await expect(page.getByText(/^Entraste (hoy|ayer|el) /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' })).toBeVisible();

    // Abrir y cancelar no cambia nada.
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.getByLabel('Contraseña de ahora', { exact: true })).toBeFocused();
    await expect(page.getByText('Al menos 8 letras, números o signos.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeFocused();
  });
});

test.describe('Mi cuenta: cambiar', () => {
  // Una cuenta solo para esta prueba (scripts/e2e-prepare.ts): al final queda sin sesión.
  test.use({ storageState: CUENTA });

  test('nombre, contraseña y cerrar en todos los dispositivos', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Cambia la cuenta de prueba y la deja sin sesión: basta con un tamaño de pantalla');
    await visit(page, '/panel/cuenta');
    const menuLink = (name: string) => page.getByRole('button', { name: `${name}, tu cuenta` });

    // Nombre: se ve en el menú y se devuelve.
    const name = page.getByLabel('Nombre', { exact: true });
    await name.fill('Cuenta Renombrada');
    await page.getByRole('button', { name: 'Guardar nombre' }).click();
    await expect(page.getByText('Listo, tu nombre quedó como Cuenta Renombrada.')).toBeVisible();
    await expect(menuLink('Cuenta Renombrada')).toBeVisible();
    await name.fill('Cuenta Prueba');
    await page.getByRole('button', { name: 'Guardar nombre' }).click();
    await expect(menuLink('Cuenta Prueba')).toBeVisible();

    // Contraseña: la de ahora mal.
    await expect(page.getByText('Aún no la has cambiado desde que entraste por primera vez.')).toBeVisible();
    const form = await changePassword(page, 'no-es-esta-123', OTHER);
    await expect(form.getByText('Esa no es tu contraseña de ahora.')).toBeVisible();
    await expect(form.getByLabel('Contraseña de ahora', { exact: true })).toBeFocused();
    await form.getByRole('button', { name: 'Cancelar' }).click();

    // Contraseña: la cambia y la regresa a la original. La sesión de aquí sigue abierta.
    await changePassword(page, PASSWORD, OTHER);
    await expect(page.getByText('Listo. Cambiaste tu contraseña y cerramos tu sesión en los demás dispositivos.')).toBeVisible();
    await expect(page.getByText(/^La cambiaste por última vez el /)).toBeVisible();
    await changePassword(page, OTHER, PASSWORD);
    // El formulario solo se cierra si se guardó: la de ahora vuelve a ser la original.
    await expect(page.getByRole('form', { name: 'Cambiar contraseña' })).toHaveCount(0);
    await expect(page.getByText('Esa no es tu contraseña de ahora.')).toHaveCount(0);
    await expect(page.getByText(/^La cambiaste por última vez el /)).toBeVisible();

    // Cerrar en todos: pide confirmar y lleva a Entrar.
    await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
    const confirm = page.getByRole('alertdialog', { name: '¿Cerrar tu sesión en todos lados?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Cerrar en todos' }).click();
    await expect(page).toHaveURL(/\/entrar/);
    await page.goto('/panel/cuenta');
    await expect(page).toHaveURL(/\/entrar/);
  });
});

test.describe('Mi cuenta: avisos por correo', () => {
  test.describe('la dueña', () => {
    test.use({ storageState: DUENA });

    test('ve el interruptor de las propuestas, encendido', async ({ page }) => {
      await visit(page, '/panel/cuenta');
      await expect(page.getByRole('heading', { name: 'Avisos por correo' })).toBeVisible();
      await expect(page.getByText('Para que no se quede esperando.', { exact: true })).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Cuando una coach propone un cambio' })).toBeChecked();
    });

    test('en "Ver como" no sale la tarjeta', async ({ page }, info) => {
      // La cookie de "Ver como" es de cada pestaña de prueba, pero basta con un tamaño de pantalla.
      test.skip(info.project.name !== 'computadora', 'Solo computadora');
      await visit(page, '/panel/usuarios');
      await page.getByRole('link', { name: /Coach Prueba/ }).click();
      await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();
      await expect(page).toHaveURL(/\/panel$/);
      const banner = page.getByRole('region', { name: 'Ver como' });
      try {
        await visit(page, '/panel/cuenta');
        await expect(page.getByRole('heading', { name: 'Cómo se ve el panel' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Avisos por correo' })).toHaveCount(0);
        await expect(page.getByRole('switch', { name: 'Cuando una coach propone un cambio' })).toHaveCount(0);
      } finally {
        await banner.getByRole('button', { name: 'Salir de esta vista' }).click();
        await expect(banner).toHaveCount(0);
      }
    });
  });

  test.describe('la coach', () => {
    test.use({ storageState: COACH });

    test('no ve los avisos por correo', async ({ page }) => {
      await visit(page, '/panel/cuenta');
      await expect(page.getByRole('heading', { name: 'Cómo se ve el panel' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Avisos por correo' })).toHaveCount(0);
      await expect(page.getByRole('switch', { name: 'Cuando una coach propone un cambio' })).toHaveCount(0);
    });
  });
});
