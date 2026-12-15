import { expect, test, type Page } from '@playwright/test';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { COACH, CUENTA, DUENA, visit } from './helpers';

const PASSWORD = 'prueba-e2e-123';
const OTHER = 'otra-clave-e2e-456';

/** Abre «Cambiar contraseña», escribe los tres campos y guarda. `otraVez` es lo de la tercera (por omisión, igual a la nueva). */
async function changePassword(page: Page, current: string, next: string, otraVez = next) {
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  const form = page.getByRole('form', { name: 'Cambiar contraseña' });
  await form.getByLabel('La de hoy', { exact: true }).fill(current);
  await form.getByLabel('La nueva', { exact: true }).fill(next);
  await form.getByLabel('La nueva, otra vez', { exact: true }).fill(otraVez);
  await form.getByRole('button', { name: 'Guardar contraseña' }).click();
  return form;
}

test.describe('Cuenta: ver', () => {
  test.use({ storageState: DUENA });

  test('trae el nombre para editar, la contraseña y las sesiones', async ({ page }) => {
    await visit(page, '/panel/cuenta');
    await expect(page.getByRole('main').getByText('Ximena', { exact: true })).toBeVisible();
    await expect(page.getByText('Para cambiarlo, pídeselo a Soporte', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' })).toBeVisible();
    // Dos botones iguales, lado a lado (crítica 1, F7): el mismo ancho, en el mismo renglón.
    const [sesion, todos] = await Promise.all([
      page.getByRole('main').getByRole('button', { name: 'Cerrar sesión' }).boundingBox(),
      page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).boundingBox(),
    ]);
    expect(Math.round(sesion!.width)).toBe(Math.round(todos!.width));
    expect(Math.round(sesion!.y)).toBe(Math.round(todos!.y));

    // El nombre se cambia en su hoja: abre con el de hoy y, sin cambios, el botón está apagado.
    await page.getByRole('button', { name: 'Cambiar tu nombre' }).click();
    const nombre = page.getByRole('form', { name: 'Cambiar tu nombre' });
    await expect(nombre.getByLabel('Nombre', { exact: true })).toHaveValue('Ximena');
    await expect(nombre.getByRole('button', { name: 'Cambia algo primero' })).toBeDisabled();
    await expect(nombre.getByRole('button', { name: 'No, dejarlo así' })).toHaveCount(0);
    // La ✕ de la hoja, sin «No, dejarlo así» (D-69; crítica 1, 2026-12-15).
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(nombre).toHaveCount(0);

    // Abrir y cancelar no cambia nada.
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.getByLabel('La de hoy', { exact: true })).toBeFocused();
    await expect(page.getByLabel('La nueva', { exact: true })).toHaveAttribute('placeholder', 'Al menos 8 letras, números o signos');
    await expect(page.getByRole('button', { name: 'No, dejarla así' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕ (D-69; crítica 1, 2026-12-15)
    await expect(page.getByRole('button', { name: 'Cambiar contraseña' })).toBeFocused();
  });

  test('a 1024 con el menú abierto, los dos botones caben en su tarjeta (crítica 1, F7)', async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'computadora', 'Es el ancho de computadora más angosto.');
    // Así arranca el menú (menu-cookie.ts); Cuenta va en dos columnas y a «El panel» le quedan unos 298 por dentro.
    await page.context().addCookies([{ name: MENU_COOKIE, value: 'abierto', url: baseURL! }]);
    await page.setViewportSize({ width: 1024, height: 768 });
    await visit(page, '/panel/cuenta');
    const tarjeta = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'El panel' }) });
    const sesion = tarjeta.getByRole('button', { name: 'Cerrar sesión' });
    const todos = tarjeta.getByRole('button', { name: 'Cerrar en todos mis dispositivos' });
    await expect(todos).toBeVisible();
    await expect(todos.locator('svg')).toBeVisible();
    const [caja, a, b, icono, texto] = await Promise.all([
      tarjeta.boundingBox(),
      sesion.boundingBox(),
      todos.boundingBox(),
      todos.locator('svg').boundingBox(),
      todos.locator('span').first().boundingBox(),
    ]);
    // Iguales y en el mismo renglón; el segundo, dentro de la tarjeta (la tarjeta corta lo que se sale).
    expect(Math.round(a!.width)).toBe(Math.round(b!.width));
    expect(Math.round(a!.y)).toBe(Math.round(b!.y));
    expect(b!.x + b!.width).toBeLessThanOrEqual(caja!.x + caja!.width);
    // Con su ícono, como el dibujo a 1024, y el texto sin salirse del botón.
    expect(icono!.x).toBeGreaterThanOrEqual(b!.x);
    expect(texto!.x + texto!.width).toBeLessThanOrEqual(b!.x + b!.width);
  });
});

test.describe('Cuenta: cambiar', () => {
  // Una cuenta solo para esta prueba (scripts/e2e-prepare.ts): al final queda sin sesión.
  test.use({ storageState: CUENTA });

  test('nombre, contraseña y cerrar en todos los dispositivos', async ({ page }, info) => {
    test.skip(info.project.name !== 'computadora', 'Cambia la cuenta de prueba y la deja sin sesión: basta con un tamaño de pantalla');
    await visit(page, '/panel/cuenta');
    const menuLink = (name: string) => page.getByRole('link', { name: `${name}, tu cuenta` });

    // Nombre: se ve en el menú y se devuelve. La hoja se cierra sola al guardar.
    async function cambiarNombre(nuevo: string) {
      await page.getByRole('button', { name: 'Cambiar tu nombre' }).click();
      const form = page.getByRole('form', { name: 'Cambiar tu nombre' });
      await form.getByLabel('Nombre', { exact: true }).fill(nuevo);
      await form.getByRole('button', { name: 'Guardar nombre' }).click();
      await expect(form).toHaveCount(0);
    }
    await cambiarNombre('Cuenta Renombrada');
    await expect(page.getByText('Listo, tu nombre quedó como Cuenta Renombrada.')).toBeVisible();
    await expect(menuLink('Cuenta Renombrada')).toBeVisible();
    await cambiarNombre('Cuenta Prueba');
    await expect(menuLink('Cuenta Prueba')).toBeVisible();

    // Contraseña: la de ahora mal.
    await expect(page.getByText('Aún no la has cambiado', { exact: true })).toBeVisible();
    const form = await changePassword(page, 'no-es-esta-123', OTHER);
    await expect(form.getByText('La contraseña de hoy no es esa. Revísala y vuelve a intentar.')).toBeVisible();
    await expect(form.getByLabel('La de hoy', { exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕, sin «No, dejarla así» (D-69; crítica 1, 2026-12-15)

    // Contraseña: la nueva y su repetición no coinciden. No se llega a cambiar nada.
    const noCoincide = await changePassword(page, PASSWORD, OTHER, 'otra-clave-e2e-457');
    await expect(noCoincide.getByText('No es igual a la nueva. Revísala.')).toBeVisible();
    await expect(noCoincide.getByLabel('La nueva, otra vez', { exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click(); // la ✕ (D-69; crítica 1, 2026-12-15)
    await expect(page.getByText('Aún no la has cambiado', { exact: true })).toBeVisible();

    // Contraseña: la cambia y la regresa a la original. La sesión de aquí sigue abierta.
    await changePassword(page, PASSWORD, OTHER);
    await expect(page.getByText('Listo. Cambiaste tu contraseña y cerramos tu sesión en los demás dispositivos.')).toBeVisible();
    await expect(page.getByText(/^La cambiaste el /)).toBeVisible();
    await changePassword(page, OTHER, PASSWORD);
    // La hoja solo se cierra si se guardó: la de ahora vuelve a ser la original.
    await expect(page.getByRole('form', { name: 'Cambiar contraseña' })).toHaveCount(0);
    await expect(page.getByText('La contraseña de hoy no es esa. Revísala y vuelve a intentar.')).toHaveCount(0);
    await expect(page.getByText(/^La cambiaste el /)).toBeVisible();

    // Cerrar en todos: pide confirmar y lleva a Entrar.
    await page.getByRole('button', { name: 'Cerrar en todos mis dispositivos' }).click();
    const confirm = page.getByRole('alertdialog', { name: '¿Cerrar en todos tus dispositivos?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Sí, cerrar en todos' }).click();
    await expect(page).toHaveURL(/\/entrar/);
    await page.goto('/panel/cuenta');
    await expect(page).toHaveURL(/\/entrar/);
  });
});

test.describe('Cuenta: avisos por correo', () => {
  test.describe('la dueña', () => {
    test.use({ storageState: DUENA });

    test('ve el interruptor de las propuestas, encendido', async ({ page }) => {
      await visit(page, '/panel/cuenta');
      await expect(page.getByRole('heading', { name: 'El panel' })).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Avisarme por correo cuando una coach propone un cambio' })).toBeChecked();
    });

    test('en "Ver como" no sale el interruptor', async ({ page }, info) => {
      // La cookie de "Ver como" es de cada pestaña de prueba, pero basta con un tamaño de pantalla.
      test.skip(info.project.name !== 'computadora', 'Solo computadora');
      await visit(page, '/panel/usuarios');
      await page.getByRole('link', { name: /Coach Prueba/ }).click();
      await page.getByRole('button', { name: 'Ver el panel como Coach Prueba' }).click();
      await expect(page).toHaveURL(/\/panel$/);
      const banner = page.getByRole('region', { name: 'Ver como' });
      try {
        await visit(page, '/panel/cuenta');
        await expect(page.getByRole('heading', { name: 'El panel' })).toBeVisible();
        await expect(page.getByRole('switch', { name: 'Avisarme por correo cuando una coach propone un cambio' })).toHaveCount(0);
      } finally {
        await banner.getByRole('button', { name: 'Volver a mi panel' }).click();
        await expect(banner).toHaveCount(0);
      }
    });
  });

  test.describe('la coach', () => {
    test.use({ storageState: COACH });

    test('no ve el interruptor de avisos por correo', async ({ page }) => {
      await visit(page, '/panel/cuenta');
      await expect(page.getByRole('heading', { name: 'El panel' })).toBeVisible();
      await expect(page.getByRole('switch', { name: 'Avisarme por correo cuando una coach propone un cambio' })).toHaveCount(0);
    });
  });
});
