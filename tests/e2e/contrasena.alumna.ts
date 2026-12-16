import { expect, test, type Page } from '@playwright/test';
import { CODIGO, PUERTO, correoDe, escribirCodigo, pedirCodigo, ready, visit } from './alumna-helpers';

/**
 * La contraseña de la alumna en el navegador (plan del acceso, 2026-12-15). Lo empezó la T12 con el pase vencido; la T14
 * suma los demás casos. Las cuentas las siembra scripts/e2e-prepare.ts (T13a).
 */

/** Lo que la pantalla no puede hacer, en la base de pruebas (solo existe con E2E=1, src/app/api/pruebas/contrasena). */
const PRUEBAS = `http://localhost:${PUERTO}/api/pruebas/contrasena`;

/** Borra el pase de la contraseña de esa alumna: como si hubieran pasado los 15 minutos. */
async function venceElPase(page: Page, correo: string) {
  const r = await page.request.delete(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`);
  expect(r.ok()).toBe(true);
  expect(((await r.json()) as { borrados: number }).borrados).toBe(1);
}

/** «Crea tu contraseña» sale una vez por cuenta: la deja sin ofrecer para que salga otra vez tras el código. */
async function porOfrecer(page: Page, correo: string) {
  expect((await page.request.put(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`)).ok()).toBe(true);
}

const VENCIDO = [
  { quien: 'no tenía', correo: 'acceso-sin@prueba.mx', titulo: 'Crea tu contraseña.', aviso: 'Pasó mucho tiempo. Créala desde Tu cuenta.' },
  { quien: 'ya tenía', correo: 'acceso-con@prueba.mx', titulo: 'Tu contraseña nueva.', aviso: 'Pasó mucho tiempo. Cámbiala desde Tu cuenta.' },
] as const;

test.describe('la contraseña', () => {
  for (const { quien, correo, titulo, aviso } of VENCIDO) {
    test(`el pase vence con «${titulo}» abierta (${quien}): la hoja se queda con el aviso, el botón apagado y la ✕ como salida`, async ({ page }) => {
      await porOfrecer(page, correo);
      await visit(page, '/entrar');
      await pedirCodigo(page, correo);
      await escribirCodigo(page);
      const hoja = page.getByRole('dialog');
      await expect(hoja.getByRole('heading', { name: titulo })).toBeVisible();
      await expect(hoja.getByText('Ya entraste', { exact: true })).toBeVisible();
      const nueva = hoja.getByLabel('Contraseña nueva', { exact: true });
      const otra = hoja.getByLabel('Escríbela otra vez', { exact: true });
      await nueva.fill('Reformer2026');
      await otra.fill('Reformer2026');

      await venceElPase(page, correo);
      const guardar = hoja.getByRole('button', { name: 'Guardar contraseña' });
      await guardar.click();

      // El aviso, solo, bajo el botón: la misma pieza y el mismo lugar que «No pudimos guardarla…».
      const falla = hoja.locator('#contrasena-falla');
      await expect(falla).toHaveText(aviso);
      await expect(hoja.getByText('No pudimos guardarla. Intenta de nuevo.')).toHaveCount(0);
      await expect(hoja.getByRole('alert')).toHaveCount(1);
      // El botón se queda y se apaga de verdad, sin el aro de falla ni giro.
      await expect(guardar).toBeDisabled();
      await expect(guardar).toHaveAttribute('aria-describedby', 'contrasena-falla');
      await expect(guardar).not.toHaveAttribute('data-failed');
      await expect(guardar).not.toHaveAttribute('aria-busy');
      expect(await falla.evaluate((f) => f.previousElementSibling?.textContent)).toBe('Guardar contraseña');
      // Los dos campos, quietos, con lo que escribió y ocultos; sin renglón de apoyo; la hoja sigue abierta y sin teclado.
      for (const campo of [nueva, otra]) {
        await expect(campo).toHaveAttribute('readonly', '');
        await expect(campo).toHaveValue('Reformer2026');
        await expect(campo).toHaveAttribute('type', 'password');
        await expect(campo).not.toBeFocused();
      }
      await expect(hoja.getByText('Se cerrará tu sesión en tus otros aparatos.')).toHaveCount(0);
      await expect(hoja.getByRole('heading', { name: titulo })).toBeVisible();
      // El foco va a la ✕, la salida (no se queda en la página con el botón apagado); con el toque, sin el aro a la vista.
      const cerrar = hoja.getByRole('button', { name: 'Cerrar' });
      await expect(cerrar).toBeFocused();
      expect(await cerrar.evaluate((x) => x.matches(':focus-visible'))).toBe(false);
      await nueva.press('Enter');
      await expect(falla).toHaveText(aviso);

      // La ✕ es la salida: a donde iba (el Horario), sin el aviso «Listo».
      await cerrar.click();
      await expect(page).toHaveURL(new RegExp(`^http://reservas\\.localhost:${PUERTO}/$`));
      await ready(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByText(/^Listo: /)).toHaveCount(0);
    });
  }
});

// Lo que la comparación de Fable dejó (aprobado por texto el 2026-12-15, ELECCIONES-ACCESO, «Tras la comparación única»).
test.describe('Entrar y «Crea tu cuenta», tras la comparación', () => {
  test('el servidor falla al entrar con la contraseña: el aviso va bajo el renglón de «Entrar», en tierra, y no arriba del correo', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await page.route('**/sign-in/email', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await hoja.getByLabel('Tu correo').fill('sofia@prueba.mx');
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    const entrar = hoja.getByRole('button', { name: 'Entrar', exact: true });
    await entrar.click();
    const falla = hoja.locator('#entrar-falla');
    await expect(falla).toHaveText('Algo falló de nuestro lado. Intenta de nuevo en un momento.');
    await expect(hoja.getByRole('alert')).toHaveCount(1);
    await expect(entrar).toHaveAttribute('aria-describedby', 'entrar-falla');
    await expect(entrar).toHaveAttribute('data-failed');
    // Bajo el renglón (el aviso empieza abajo de «Entrar») y en tierra, como el de sin internet.
    const [boton, aviso] = await Promise.all([entrar.boundingBox(), falla.boundingBox()]);
    expect(aviso!.y).toBeGreaterThan(boton!.y + boton!.height);
    const correo = await hoja.getByLabel('Tu correo').boundingBox();
    expect(aviso!.y).toBeGreaterThan(correo!.y);
    expect(await falla.evaluate((f) => getComputedStyle(f).color)).not.toBe(await hoja.getByText('¿Sin contraseña?').evaluate((f) => getComputedStyle(f).color));
  });

  test('la cuenta se pausó antes de «Crear mi cuenta»: regresa al paso 1 con la nota de pausa y «Escribir por WhatsApp»', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    const correo = correoDe(page, 'pausa-paso2');
    await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
    await hoja.getByLabel('Tu correo').fill(correo);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    await page.route('**/email-otp/send-verification-otp', (r) =>
      r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'CUENTA_DESACTIVADA', message: 'Cuenta desactivada' }) }),
    );
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill('Reformer2026');
    await hoja.getByRole('button', { name: 'Crear mi cuenta' }).click();

    await expect(hoja.getByRole('heading', { name: 'Crea tu cuenta.' })).toBeVisible();
    // Llega con la hoja ya cambiada: la nota se anuncia como el aviso que antes iba bajo el botón.
    await expect(hoja.getByRole('alert')).toContainText('Tu cuenta está en pausa. Escríbenos y lo vemos.');
    await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toBeVisible();
    await expect(hoja.getByLabel('Tu correo')).toHaveValue(correo);
    await expect(hoja.getByLabel('Tu correo')).not.toBeFocused();
    // La contraseña se olvidó: ni sus campos ni el aviso bajo el botón.
    await expect(hoja.getByLabel('Escríbela otra vez', { exact: true })).toHaveCount(0);
    await expect(hoja.locator('#crear-falla')).toHaveCount(0);
    await expect(hoja.getByRole('button', { name: 'Continuar' })).toBeEnabled();
  });

  test('mientras dice «Entrando…», el paso del código va sin ✕ y no se mueve nada', async ({ page }, info) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await pedirCodigo(page, correoDe(page, 'entrando-sin-x'));
    const titulo = hoja.getByRole('heading', { name: 'Escribe tu código.' });
    // Dónde queda la letra del título, contada desde la orilla de arriba de la hoja (la hoja sí crece: abajo sale «Entrando…»),
    // dónde empieza el renglón de abajo del título y cuánto miden de ancho los dos: sin la ✕ queda un hueco de su tamaño, así
    // que ni el título ni el correo vuelven a medir.
    const lugar = () =>
      titulo.evaluate((h) => {
        const r = document.createRange();
        r.selectNodeContents(h);
        const t = r.getBoundingClientRect();
        const arriba = h.closest('[role="dialog"]')!.getBoundingClientRect().y;
        const apoyo = h.closest('[data-cabeza]')!.querySelector('p')!.getBoundingClientRect();
        return { x: t.x, y: t.y - arriba, alto: t.height, ancho: h.getBoundingClientRect().width, apoyo: apoyo.y - arriba, anchoApoyo: apoyo.width };
      });
    const antes = await lugar();
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    let soltar = () => {};
    const suelto = new Promise<void>((listo) => (soltar = listo));
    await page.route('**/sign-in/email-otp', async (r) => {
      await suelto;
      await r.continue();
    });
    await escribirCodigo(page);
    await expect(hoja.getByText('Entrando…')).toBeVisible();
    await expect(hoja.getByRole('button', { name: 'Cerrar' })).toHaveCount(0);
    expect(await lugar()).toEqual(antes);
    // Nada la cierra ni la regresa a Entrar: ni Esc, ni tocar fuera, ni deslizarla (en celular, de la manija).
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    await page.waitForTimeout(700); // lo que tarda en bajar una hoja que sí se cierra
    await expect(titulo).toBeVisible();
    await expect(hoja.getByText('Entrando…')).toBeVisible();
    if (info.project.name === 'alumna-telefono') {
      const manija = hoja.locator('div[aria-hidden].cursor-grab').first();
      const c = (await manija.boundingBox())!;
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
      await page.mouse.down();
      await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2 + 200, { steps: 5 });
      await page.mouse.up();
      await expect(hoja).toHaveCSS('translate', 'none');
      await expect(hoja).toBeInViewport();
    }
    await expect(titulo).toBeVisible();
    expect(await lugar()).toEqual(antes);
    soltar();
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  });
});

// Caso 15 (ELECCIONES-ACCESO, «Caso 15 · código al correo de hoy», aprobado el 2026-12-16): la sesión que entró con contraseña
// pide un código al correo de hoy antes de cambiar el correo. Un código por cuenta y corrida; cuenta propia por proyecto
// (scripts/e2e-prepare.ts). No llega a cambiar el correo: así un reintento entra otra vez con el mismo (el cambio lo cubre
// tests/pg/casos-fable-contrasena.pg.test.ts, 15c).
test.describe('caso 15: cambiar el correo tras entrar con contraseña', () => {
  test('«Cambiar» manda un código al correo de hoy; con él bien, «Tu correo nuevo», y el código vale toda la sesión', async ({ page }, info) => {
    const correo = `acceso-c15-${info.project.name.replace('alumna-', '')}@prueba.mx`;
    await visit(page, '/entrar');
    await page.getByLabel('Tu correo').fill(correo);
    await page.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await visit(page, '/cuenta/datos');

    // Mientras sale el código: el renglón dice «Enviando tu código…», no se toca y no se abre nada todavía.
    // Se quita la ruta solo cuando su manejo terminó: `unroute` con el pedido aún detenido lo deja seguir solo y el
    // `continue` de aquí después falla con «Route is already handled!».
    let soltar = () => {};
    const suelto = new Promise<void>((listo) => (soltar = listo));
    let paso = () => {};
    const pasado = new Promise<void>((listo) => (paso = listo));
    await page.route('**/cuenta/datos', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await suelto;
      await r.continue();
      paso();
    });
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const fila = page.locator('[aria-busy="true"]');
    await expect(fila.getByRole('status')).toHaveText('Enviando tu código…');
    await expect(fila.getByText(correo)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cambiar correo' })).toBeHidden();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    soltar();
    await pasado;
    await page.unroute('**/cuenta/datos');

    // La hoja del código, con su título y la liga a WhatsApp en el lugar de «Escribir otro correo».
    const hoja = page.getByRole('dialog', { name: 'Primero, tu código.' });
    await expect(hoja).toBeVisible();
    // Al correo de hoy («Lo mandamos a…»; con un correo largo como este, `CorreoMandado` deja solo el correo).
    await expect(hoja).toContainText(correo);
    await expect(hoja.getByText('Reenviar en 0:', { exact: false })).toBeVisible();
    await expect(hoja.getByRole('link', { name: 'Ya no uso ese correo (se abre en WhatsApp)' })).toHaveAttribute('href', /wa\.me\/.*ya%20no%20uso%20el%20de%20antes/);
    await expect(hoja.getByRole('button', { name: 'Escribir otro correo' })).toHaveCount(0);
    expect(await page.locator('[aria-busy="true"]').count()).toBe(0);

    // Un código equivocado lo dice como siempre; el bueno pasa sola, en la misma hoja, a «Tu correo nuevo».
    const casillas = hoja.getByLabel('Tu código de 6 números');
    await casillas.fill('111111');
    await expect(hoja.getByText('Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?')).toBeVisible();
    await casillas.fill(CODIGO);
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await expect(nuevo.getByLabel('Tu correo nuevo')).toBeVisible();

    // La ✕ cierra sin cambiar nada; al volver (también tras leer otra vez la página), ya no pide el código.
    await nuevo.getByRole('button', { name: 'Cerrar' }).click();
    await expect(nuevo).toBeHidden();
    await expect(page.getByText(correo)).toBeVisible();
    await page.reload();
    await ready(page);
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Tu correo nuevo' }).getByLabel('Tu correo nuevo')).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  });
});
