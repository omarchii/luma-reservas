import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { CODIGO, PUERTO, alumnaLista, conTeclado, correoDe, esComputadora, escribirCodigo, llenarDatos, pedirCodigo, ready, terminarConocete, visit } from './alumna-helpers';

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
  expect(((await r.json()) as { borrados: number }).borrados).toBeGreaterThanOrEqual(1);
}

/** «Crea tu contraseña» sale una vez por cuenta: la deja sin ofrecer para que salga otra vez tras el código. */
async function porOfrecer(page: Page, correo: string) {
  expect((await page.request.put(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`)).ok()).toBe(true);
}

/** El Horario, ya con su sesión (sin `/entrar`). */
const HORARIO = new RegExp(`^http://reservas\\.localhost:${PUERTO}/$`);

/**
 * Detrás de la hoja, la página con su sesión (el armazón con su menú), no la de Entrar con la invitación a entrar. La hoja
 * es modal: lo de atrás no cuenta para los roles, así que se busca por su liga.
 */
async function conSesionDetras(page: Page) {
  await expect(page).not.toHaveURL(/\/entrar/);
  await expect(page.locator('a[href="/mis-clases"]').first()).toBeAttached();
  await expect(page.locator('a[href="/entrar"]')).toHaveCount(0);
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
      // El fondo (plan del fondo, opción A): tras el código ya está en donde iba (el Horario), con su sesión, y ahí sube la hoja.
      await page.waitForURL(HORARIO);
      const hoja = page.getByRole('dialog');
      await expect(hoja.getByRole('heading', { name: titulo })).toBeVisible();
      await expect(hoja.getByText('Ya entraste', { exact: true })).toBeVisible();
      await conSesionDetras(page);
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

      // La ✕ es la salida y solo cierra: ya está donde iba (el Horario), sin recargar y sin el aviso «Listo».
      await page.evaluate(() => ((window as { sinRecargar?: boolean }).sinRecargar = true));
      await cerrar.click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(HORARIO);
      expect(await page.evaluate(() => (window as { sinRecargar?: boolean }).sinRecargar)).toBe(true);
      await ready(page);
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

// El fondo de «Ya entraste» (plan acceso-fondo-ya-entraste, opción A; ELECCIONES-ACCESO, «Fondo de "Ya entraste" · cómo se
// programa», aprobado el 2026-12-16): tras el código, Entrar va a la página a la que iba, ya con su sesión, y ahí sube la
// hoja. Cuentas por caso y por proyecto (las crea la prueba o scripts/e2e-prepare.ts), con 2 códigos como mucho cada una.
test.describe('el fondo de «Ya entraste»', () => {
  const proyecto = (info: TestInfo) => info.project.name.replace('alumna-', '');
  const sinRecargar = (page: Page) => page.evaluate(() => ((window as { sinRecargar?: boolean }).sinRecargar = true));
  const recargo = (page: Page) => page.evaluate(() => !(window as { sinRecargar?: boolean }).sinRecargar);

  /** Una cuenta que ya terminó el alta (1 código), fuera de su sesión y otra vez en Entrar con `ruta`. */
  async function entraOtraVez(page: Page, nombre: string, ruta = '/entrar') {
    const correo = await alumnaLista(page, nombre);
    await page.context().clearCookies();
    await visit(page, ruta);
    return correo;
  }

  test('iba a Paquetes: la hoja sube sobre Paquetes; recargar o «atrás» la enseñan otra vez; la ✕ se queda ahí y ya no sale', async ({ page }) => {
    const correo = await entraOtraVez(page, 'fondo-volver', '/entrar?volver=/paquetes');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL((u) => u.pathname === '/paquetes');
    const hoja = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
    await expect(hoja).toBeVisible();
    await conSesionDetras(page);
    await expect(page.locator('main h1', { hasText: 'Paquetes' }).first()).toBeAttached();

    // Recargar a media hoja: sale otra vez, vacía (el pase sigue vivo).
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill('Reformer2026');
    await page.reload();
    await expect(hoja).toBeVisible();
    await expect(hoja.getByLabel('Contraseña nueva', { exact: true })).toHaveValue('');
    // «Atrás» la lleva a Entrar, que la manda de nuevo a Paquetes: otra vez la hoja.
    await page.goBack();
    await page.waitForURL((u) => u.pathname === '/paquetes');
    await expect(hoja).toBeVisible();

    // La ✕ solo cierra: misma página, sin recargar, sin «Listo», y el foco al título de la página.
    await sinRecargar(page);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/paquetes$/);
    expect(await recargo(page)).toBe(false);
    await expect(page.getByText(/^Listo: /)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.activeElement?.matches('main h1, main h2') ?? false)).toBe(true);
    // Y ya no sale, aunque recargue.
    await page.reload();
    await ready(page);
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('guardar: la hoja baja y «Listo: ya tienes contraseña.» sale en la misma página, sin recargar', async ({ page }) => {
    const correo = await entraOtraVez(page, 'fondo-guarda');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    const hoja = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
    await expect(hoja).toBeVisible();
    await sinRecargar(page);
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill('Reformer2026');
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill('Reformer2026');
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Listo: ya tienes contraseña.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(HORARIO);
    expect(await recargo(page)).toBe(false);
    // Es el aviso «que llega» de la contraseña (`data-aviso-llegar`): con él se apagan la pastilla de coach en celular y las
    // caritas en computadora (alumna.css). Con los datos de prueba el filtro de coach sale solo si hay más de una en el día:
    // si está, se revisa; las fotos con la escena del dibujo lo enseñan siempre.
    await expect(page.locator('[data-aviso-llegar="contrasena"] [data-aviso]')).toHaveCount(1);
    const coach = page.locator('[data-apaga-con-aviso~="llegar"]').filter({ has: page.getByRole('button', { name: /coach/i }) });
    const caritas = page.getByRole('group', { name: 'Elegir coach' });
    const filtro = page.viewportSize()!.width < 1024 ? coach : caritas;
    if (await filtro.count()) await expect(filtro).toBeHidden();
    // Ya tiene contraseña: entra con ella.
    await page.context().clearCookies();
    await visit(page, '/entrar');
    await page.getByLabel('Tu correo').fill(correo);
    await page.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL(HORARIO);
    await ready(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('ya tenía: la ✕ de «Tu contraseña nueva» y recargar no la enseñan; el código de Tu cuenta tampoco hace salir «Ya entraste»', async ({ page }, info) => {
    const correo = `acceso-fondo-cambia-${proyecto(info)}@prueba.mx`;
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
    await expect(hoja.getByText('Ya entraste', { exact: true })).toBeVisible();
    await conSesionDetras(page);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // El pase sigue vivo (15 minutos), pero la ✕ ya quitó la marca.
    await page.reload();
    await ready(page);
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Tu cuenta › Contraseña con su código deja otro pase en esta sesión: al recargar no sale «Ya entraste».
    await visit(page, '/cuenta');
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const cuenta = page.getByRole('dialog');
    await expect(cuenta.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(cuenta.getByRole('heading', { name: 'Tu contraseña nueva.' })).toBeVisible();
    await expect(cuenta.getByText('Tu cuenta', { exact: true })).toBeVisible();
    await cuenta.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await visit(page, '/');
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Crea tu cuenta: si la contraseña no se guardó, su hoja sigue en Entrar; al terminar el alta, el Horario sin hoja ni «Listo»', async ({ page }, info) => {
    const correo = `fondo-alta-${proyecto(info)}@prueba.mx`;
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
    await hoja.getByLabel('Tu correo').fill(correo);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill('Reformer2026');
    await hoja.getByRole('button', { name: 'Crear mi cuenta' }).click();
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    // Las acciones de Entrar (guardar, y su reintento) no llegan: la hoja del alta (Decidido 5), con «sin internet».
    await page.route('**/entrar**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await escribirCodigo(page);
    const alta = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
    await expect(alta.locator('#contrasena-falla')).toBeVisible({ timeout: 20_000 });
    await expect(alta.getByText('Ya entraste', { exact: true })).toBeVisible();
    // Sigue en Entrar, sobre el horario sin sesión.
    await expect(page).toHaveURL(/\/entrar/);
    await page.unroute('**/entrar**');
    // La ✕ sigue al alta, sin aviso.
    await alta.getByRole('button', { name: 'Cerrar' }).click();
    const paso = page.getByRole('dialog');
    await expect(paso.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await llenarDatos(paso);
    await terminarConocete(paso);
    await page.waitForURL(HORARIO);
    await ready(page);
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(/^Listo: /)).toHaveCount(0);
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

  // La pestaña que se abrió con la sesión de código cree que no hace falta; mientras, en otra se entró con contraseña (la
  // cookie ya es de esa sesión). Al pedir el correo nuevo, el servidor dice que falta (`falta_codigo`) y la hoja va a
  // «Primero, tu código.», no a «Algo salió mal…». Dos códigos: el de entrar y el de hoy.
  test('la pestaña de antes: al pedir el correo nuevo, la hoja va a «Primero, tu código.»', async ({ page, context }, info) => {
    const correo = `acceso-c15b-${info.project.name.replace('alumna-', '')}@prueba.mx`;
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    // Ya tiene contraseña y entró con código: sale «Tu contraseña nueva.». Se cierra con su ✕; si no, vuelve a salir en Mis
    // datos mientras dure el pase y tapa «Cambiar correo».
    const ofrece = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
    await ofrece.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await visit(page, '/cuenta/datos');

    await context.clearCookies();
    const otra = await context.newPage();
    await visit(otra, '/entrar');
    await otra.getByLabel('Tu correo').fill(correo);
    await otra.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await otra.getByRole('button', { name: 'Entrar', exact: true }).click();
    await otra.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await otra.close();

    // Esta pestaña abre «Tu correo nuevo» de una vez, como la sesión de código.
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await nuevo.getByLabel('Tu correo nuevo').fill(`acceso-c15b-nuevo-${info.project.name}@prueba.mx`);
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    const hoja = page.getByRole('dialog', { name: 'Primero, tu código.' });
    await expect(hoja).toBeVisible();
    await expect(hoja).toContainText(correo);
    await expect(hoja.getByText('Reenviar en 0:', { exact: false })).toBeVisible();
    await expect(page.getByText('Algo salió mal', { exact: false })).toHaveCount(0);
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(hoja).toBeHidden();
  });

  // `k-s4b` en Mis datos: al pedir el código de hoy y al escribir el del correo nuevo, ya sin sesión. Un código al correo de
  // hoy y uno al nuevo.
  test('la sesión se cerró: al pedir el código de hoy y al escribir el del correo nuevo, «Tu sesión se cerró.» con «Entrar», que regresa a Mis datos', async ({ page }, info) => {
    const correo = `acceso-sesion15-${proyecto(info)}@prueba.mx`;
    await entraConClave(page, correo);
    await visit(page, '/cuenta/datos');
    await page.context().clearCookies();
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const { entrar } = await sesionCerrada(page, 'Mis datos', '/cuenta/datos');
    await entrar.click();
    await entrarYRegresar(page, correo, '/cuenta/datos');

    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Primero, tu código.' })).toBeVisible();
    await escribirCodigo(page);
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await nuevo.getByLabel('Tu correo nuevo').fill(`acceso-sesion15-nuevo-${proyecto(info)}@prueba.mx`);
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await page.context().clearCookies();
    await escribirCodigo(page);
    await sesionCerrada(page, 'Mis datos', '/cuenta/datos');
  });

  test('la sesión se cerró al mandar «Tu correo nuevo»: «Tu sesión se cerró.» con «Entrar»', async ({ page }, info) => {
    await entraConClave(page, `acceso-sesion15b-${proyecto(info)}@prueba.mx`);
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Primero, tu código.' })).toBeVisible();
    await escribirCodigo(page);
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await nuevo.getByLabel('Tu correo nuevo').fill(`acceso-sesion15b-nuevo-${proyecto(info)}@prueba.mx`);
    await page.context().clearCookies();
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    await sesionCerrada(page, 'Mis datos', '/cuenta/datos');
  });

  test('la sesión se cerró al escribir el código de hoy (caso 15): «Tu sesión se cerró.» con «Entrar»', async ({ page }, info) => {
    await entraConClave(page, `acceso-sesion15c-${proyecto(info)}@prueba.mx`);
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    await expect(page.getByRole('dialog', { name: 'Primero, tu código.' })).toBeVisible();
    await page.context().clearCookies();
    await escribirCodigo(page);
    await sesionCerrada(page, 'Mis datos', '/cuenta/datos');
  });
});

// ─── T14 (sesión 4): los flujos de la contraseña de la alumna, uno por caso ──────────────────────────────────────────
// Cuentas por caso y por proyecto (`acceso-<caso>-<telefono|computadora>@prueba.mx`, scripts/e2e-prepare.ts): el tope es de
// 5 códigos por correo cada 15 minutos y ninguna usa más de 2 por corrida, contando el reintento de la CI. Donde no se
// prueba el código, se entra con contraseña.

const CLAVE = 'Reformer2026';
const proyecto = (info: TestInfo) => info.project.name.replace('alumna-', '');
const NO_COINCIDEN = 'Mmm, no coinciden. ¿Revisas tu correo y tu contraseña?';

/** Entrar con la contraseña, hasta el Horario con su sesión. */
async function entraConClave(page: Page, correo: string, clave = CLAVE) {
  await visit(page, '/entrar');
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByLabel('Tu contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  await ready(page);
}

/**
 * «Tu sesión se cerró» (`k-s4b`, sesión 4 de la página 2, aprobada el 2026-12-16): la hoja del código de Tu cuenta o de Mis
 * datos se vuelve un aviso corto con el rótulo de su hoja, la ✕ y un solo botón, «Entrar», que va a Entrar con `volver`.
 * Sin casillas, sin ligas y sin renglón de apoyo; el foco no queda en un campo (el teclado baja).
 */
async function sesionCerrada(page: Page, rotulo: 'Tu cuenta' | 'Mis datos', volver: string) {
  const hoja = page.getByRole('dialog', { name: 'Tu sesión se cerró.' });
  await expect(hoja.getByRole('heading', { name: 'Tu sesión se cerró.' })).toBeVisible();
  // El foco, en el título: también cuando el aviso llega con la hoja ya abierta (lo que lo tenía se fue).
  await expect(hoja.getByRole('heading', { name: 'Tu sesión se cerró.' })).toBeFocused();
  await expect(hoja.getByText(rotulo, { exact: true })).toBeVisible();
  await expect(hoja.getByRole('button', { name: 'Cerrar' })).toBeVisible();
  const entrar = hoja.getByRole('link', { name: 'Entrar', exact: true });
  await expect(entrar).toHaveAttribute('href', `/entrar?volver=${encodeURIComponent(volver)}`);
  await expect(hoja.locator('input')).toHaveCount(0);
  await expect(hoja.getByRole('button')).toHaveCount(1);
  await expect(hoja.getByRole('link')).toHaveCount(1);
  await expect(hoja.locator('p')).toHaveText([rotulo]);
  await expect(hoja.getByText(/Reenviar en|Enviarme otro código|Escribir otro correo|Ya no uso ese correo|Entra de nuevo/)).toHaveCount(0);
  return { hoja, entrar };
}

/** Desde Entrar (con `volver`), con su contraseña: de regreso a `ruta`, ya con sesión. */
async function entrarYRegresar(page: Page, correo: string, ruta: string) {
  await expect(page).toHaveURL(new RegExp(`/entrar\\?volver=${encodeURIComponent(ruta)}$`));
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL((u) => u.pathname === ruta);
  await ready(page);
}

/**
 * Sobre el teclado: todo lo que se ve de la hoja (ella, sus botones, ligas y campos) cabe entre la orilla de arriba y donde
 * empieza el teclado de `px`.
 */
async function sobreElTeclado(page: Page, hoja: Locator, px: number) {
  // Lo que tarda la hoja en subir al teclado (su transición) antes de medirla.
  await page.waitForTimeout(700);
  const alto = await page.evaluate(() => window.innerHeight);
  const tope = alto - px;
  const cajas = [{ cual: 'la hoja', l: hoja }];
  for (const l of await hoja.locator('button, a, input, textarea').all()) {
    if (await l.isVisible()) cajas.push({ cual: (await l.getAttribute('aria-label')) ?? (await l.innerText().catch(() => '')) ?? 'pieza', l });
  }
  for (const { cual, l } of cajas) {
    const b = await l.boundingBox();
    if (!b || b.width === 0) continue;
    expect(b.y + b.height, `«${cual}» termina antes de donde empieza el teclado (${tope})`).toBeLessThanOrEqual(tope + 0.5);
    expect(b.y, `«${cual}» no sale por arriba`).toBeGreaterThanOrEqual(-0.5);
  }
}

test.describe('Entrar con contraseña', () => {
  test('bien: va al Horario con su sesión', async ({ page }, info) => {
    await entraConClave(page, `acceso-entra-${proyecto(info)}@prueba.mx`);
    await expect(page).toHaveURL(HORARIO);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await conSesionDetras(page);
  });

  test('mal, sin contraseña y la liga sin correo: cada uno con su texto, y lo escrito se queda', async ({ page }, info) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    const correo = hoja.getByLabel('Tu correo');
    const clave = hoja.getByLabel('Tu contraseña', { exact: true });
    // La liga con el correo vacío.
    await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
    await expect(hoja.getByText('Escribe tu correo y te mandamos el código.')).toBeVisible();
    // Sin contraseña.
    await correo.fill(`acceso-entra-${proyecto(info)}@prueba.mx`);
    await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(hoja.getByText('Escribe tu contraseña o entra con un código.')).toBeVisible();
    // Mal: «no coinciden», con la contraseña todavía escrita.
    await clave.fill('Equivocada123');
    await hoja.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(hoja.getByText(NO_COINCIDEN)).toBeVisible();
    await expect(clave).toHaveValue('Equivocada123');
    await expect(correo).toHaveValue(`acceso-entra-${proyecto(info)}@prueba.mx`);
    await expect(page).toHaveURL(/\/entrar/);
  });

  test('cinco fallos y el sexto con la buena: la nota con reloj, «Entrar» apagado, la liga viva y el código entra', async ({ page }, info) => {
    const email = `acceso-muchos-${proyecto(info)}@prueba.mx`;
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    const entrar = hoja.getByRole('button', { name: 'Entrar', exact: true });
    await hoja.getByLabel('Tu correo').fill(email);
    for (let i = 0; i < 5; i++) {
      await hoja.getByLabel('Tu contraseña', { exact: true }).fill(`Mala-${i}-clave`);
      await entrar.click();
      await expect(hoja.getByText(NO_COINCIDEN)).toBeVisible();
    }
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
    await entrar.click();
    const nota = hoja.getByText('Van varios intentos. Espera 15 minutos o entra con un código.');
    await expect(nota).toBeVisible();
    await expect(entrar).toBeDisabled();
    // La liga sigue viva y el código entra (aun con el límite de contraseñas).
    await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  });
});

test.describe('Crea tu cuenta', () => {
  test('desde Entrar: un correo con cuenta lleva a Entrar; uno libre, al paso 2 con sus errores, «Cambiar» y el alta completa', async ({ page }, info) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
    await expect(hoja.getByRole('heading', { name: 'Crea tu cuenta.' })).toBeVisible();
    const correo = hoja.getByLabel('Tu correo');

    // Un correo con cuenta: el texto y «Entrar», que lleva a Entrar con el correo.
    await correo.fill(`acceso-entra-${proyecto(info)}@prueba.mx`);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    const ya = hoja.locator('#correo-error');
    await expect(ya).toContainText('Ese correo ya tiene cuenta.');
    await ya.getByRole('button', { name: 'Entrar' }).click();
    await expect(hoja.getByRole('heading', { name: 'Qué gusto verte.' })).toBeVisible();
    await expect(hoja.getByLabel('Tu correo')).toHaveValue(`acceso-entra-${proyecto(info)}@prueba.mx`);

    // Uno libre: el paso 2.
    const libre = correoDe(page, 'acceso-crea');
    await hoja.getByRole('button', { name: /Crea tu cuenta$/ }).click();
    await hoja.getByLabel('Tu correo').fill(libre);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    const p1 = hoja.getByLabel('Tu contraseña', { exact: true });
    const p2 = hoja.getByLabel('Escríbela otra vez', { exact: true });
    const crear = hoja.getByRole('button', { name: 'Crear mi cuenta' });
    // Corta, distintas y muy conocida: cada una con su texto.
    await p1.fill('corta');
    await p2.fill('corta');
    await crear.click();
    await expect(hoja.getByText('Muy corta: pon 8 caracteres o más.')).toBeVisible();
    await p1.fill('Reformer2026');
    await p2.fill('Reformer2027');
    await crear.click();
    await expect(hoja.getByText('No son iguales. Revísalas.')).toBeVisible();
    await p1.fill('pilates123');
    await p2.fill('pilates123');
    await crear.click();
    await expect(hoja.getByText('Esa es muy conocida y fácil de adivinar. Elige otra.')).toBeVisible();

    // «Cambiar» regresa al paso 1 con el correo; al volver, las contraseñas están vacías.
    await hoja.getByRole('button', { name: /Cambiar$/ }).click();
    await expect(hoja.getByRole('heading', { name: 'Crea tu cuenta.' })).toBeVisible();
    await expect(hoja.getByLabel('Tu correo')).toHaveValue(libre);
    await hoja.getByRole('button', { name: 'Continuar' }).click();
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    await expect(hoja.getByLabel('Tu contraseña', { exact: true })).toHaveValue('');
    await expect(hoja.getByLabel('Escríbela otra vez', { exact: true })).toHaveValue('');

    // El alta: código, «¿Cómo te llamas?» y al Horario, sin el aviso «Listo» (la contraseña ya la escribió aquí).
    await hoja.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
    await hoja.getByRole('button', { name: 'Crear mi cuenta' }).click();
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
    await llenarDatos(hoja);
    await terminarConocete(hoja);
    await page.waitForURL(HORARIO);
    await ready(page);
    await page.waitForTimeout(700);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(/^Listo: /)).toHaveCount(0);

    // Salir y entrar con esa contraseña funciona.
    await page.context().clearCookies();
    await entraConClave(page, libre);
    await expect(page).toHaveURL(HORARIO);
  });
});

test.describe('tras el código', () => {
  test('sin contraseña: «Crea tu contraseña.» con «Ya entraste»; guardar deja «Listo»; con código otra vez ya no ofrece crearla', async ({ page }, info) => {
    const correo = `acceso-tras-sin-${proyecto(info)}@prueba.mx`;
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    const hoja = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
    await expect(hoja).toBeVisible();
    await expect(hoja.getByText('Ya entraste', { exact: true })).toBeVisible();
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Listo: ya tienes contraseña.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Salir y entrar con código: «Crea tu contraseña.» ya no sale (ahora tiene una: ofrece «Tu contraseña nueva.», como en el caso de abajo).
    await page.context().clearCookies();
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    await expect(page.getByRole('dialog', { name: 'Tu contraseña nueva.' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Crea tu contraseña.' })).toHaveCount(0);
  });

  test('con contraseña: «Tu contraseña nueva.» con su aviso; la ✕ cierra y sigue a donde iba; con código otra vez, sale otra vez', async ({ page }, info) => {
    const correo = `acceso-tras-con-${proyecto(info)}@prueba.mx`;
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    const hoja = page.getByRole('dialog', { name: 'Tu contraseña nueva.' });
    await expect(hoja).toBeVisible();
    await expect(hoja.getByText('Se cerrará tu sesión en tus otros aparatos.')).toBeVisible();
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(HORARIO);

    await page.context().clearCookies();
    await visit(page, '/entrar');
    await pedirCodigo(page, correo);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    await expect(page.getByRole('dialog', { name: 'Tu contraseña nueva.' })).toBeVisible();
  });
});

test.describe('Tu cuenta › Contraseña', () => {
  test('con dos aparatos: cambiarla con su código cierra el otro, la vieja ya no entra y la nueva sí', async ({ page, browser }, info) => {
    const correo = `acceso-cambia-${proyecto(info)}@prueba.mx`;
    const { viewport, baseURL, userAgent } = info.project.use;
    await entraConClave(page, correo);
    const otro = await (await browser.newContext({ viewport, baseURL, userAgent })).newPage();
    await entraConClave(otro, correo);
    await visit(otro, '/cuenta');
    await expect(otro).toHaveURL(/\/cuenta$/);

    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    await expect(renglon).toContainText('Cambiarla');
    // Mientras sale el código, el renglón dice «Enviando tu código…» (se detiene la petición para verlo).
    let soltar = () => {};
    const suelto = new Promise<void>((listo) => (soltar = listo));
    let paso = () => {};
    const pasado = new Promise<void>((listo) => (paso = listo));
    await page.route('**/cuenta', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      await suelto;
      await r.continue();
      paso();
    });
    await renglon.click();
    await expect(page.getByRole('status').filter({ hasText: 'Enviando tu código…' })).toBeVisible();
    soltar();
    await pasado;
    await page.unroute('**/cuenta');

    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: 'Tu contraseña nueva.' })).toBeVisible();
    await expect(hoja.getByText('Se cerrará tu sesión en tus otros aparatos.')).toBeVisible();
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill('Reformer2027');
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill('Reformer2027');
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Listo: contraseña cambiada.', { exact: true })).toBeVisible();

    // El otro aparato, al recargar, ya no tiene sesión.
    await otro.reload();
    await ready(otro);
    await expect(otro).toHaveURL(/\/entrar/);
    await otro.context().clearCookies();
    // Con la vieja, «no coinciden»; con la nueva, entra.
    await visit(otro, '/entrar');
    await otro.getByLabel('Tu correo').fill(correo);
    await otro.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
    await otro.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(otro.getByText(NO_COINCIDEN)).toBeVisible();
    await otro.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2027');
    await otro.getByRole('button', { name: 'Entrar', exact: true }).click();
    await otro.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await otro.context().close();
  });

  test('sin contraseña el detalle dice «Crear una»; tras crearla, «Cambiarla»', async ({ page }) => {
    await alumnaLista(page, 'acceso-cuenta-sin');
    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    await expect(renglon).toContainText('Crear una');
    await renglon.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE);
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill(CLAVE);
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByText('Listo: ya tienes contraseña.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Contraseña/ })).toContainText('Cambiarla');
  });
  // `j-pas` (C3 de la sesión 4): en Tu cuenta, el pase vence con la hoja abierta; al guardar sale otro código y la hoja
  // regresa al paso del código con «Te mandamos otro. Búscalo en Spam.» y la primera casilla enfocada. Tres códigos: el
  // alta, el de Tu cuenta y el que sale al vencer.
  test('Tu cuenta: el pase vence con «Crea tu contraseña» abierta; al guardar, el código otra vez con la primera casilla enfocada', async ({ page }) => {
    const correo = await alumnaLista(page, 'cuenta-pase');
    await visit(page, '/cuenta');
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    await expect(hoja.getByRole('heading', { name: 'Crea tu contraseña.' })).toBeVisible();
    await hoja.getByLabel('Contraseña nueva', { exact: true }).fill('Reformer2026');
    await hoja.getByLabel('Escríbela otra vez', { exact: true }).fill('Reformer2026');
    // Como si hubieran pasado los 15 minutos (el alta pudo dejar otro pase: se borran todos los de la alumna).
    const r = await page.request.delete(`${PRUEBAS}?correo=${encodeURIComponent(correo)}`);
    expect(((await r.json()) as { borrados: number }).borrados).toBeGreaterThanOrEqual(1);
    await hoja.getByRole('button', { name: 'Guardar contraseña' }).click();

    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await expect(hoja.getByText('Te mandamos otro. Búscalo en Spam.')).toBeVisible();
    await expect(hoja.getByLabel('Tu código de 6 números')).toBeFocused();
    // Y no se va: lo sigue teniendo un momento después (la hoja no lo reclama).
    await page.waitForTimeout(400);
    await expect(hoja.getByLabel('Tu código de 6 números')).toBeFocused();
  });

  // `k-s4b`: la sesión se cerró (en otro aparato) y pide el código o lo escribe. Un código (el de «al escribirlo»).
  test('la sesión se cerró: al pedir el código y al escribirlo, «Tu sesión se cerró.» con «Entrar», que regresa a Tu cuenta', async ({ page }, info) => {
    const correo = `acceso-sesion-${proyecto(info)}@prueba.mx`;
    await entraConClave(page, correo);
    await visit(page, '/cuenta');
    const renglon = page.getByRole('button', { name: /^Contraseña/ });
    // «Enviarme otro código» sin sesión: el código no salió (sin internet, `j-cod`) y la liga ya está; al tocarla, ya sin
    // sesión, el aviso (no sale ningún código).
    await page.route('**/cuenta', (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()));
    await renglon.click();
    await expect(page.getByRole('dialog').getByText('Parece que no hay internet.')).toBeVisible();
    await page.unroute('**/cuenta');
    await page.context().clearCookies();
    await page.getByRole('dialog').getByRole('button', { name: 'Enviarme otro código' }).click();
    await sesionCerrada(page, 'Tu cuenta', '/cuenta');
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Al pedirlo: ya sin sesión, la hoja abre en el aviso (no sale ningún código).
    await renglon.click();
    const { entrar } = await sesionCerrada(page, 'Tu cuenta', '/cuenta');
    await entrar.click();
    await entrarYRegresar(page, correo, '/cuenta');

    // Al escribirlo: la hoja del código se vuelve el aviso, y la ✕ la cierra.
    await renglon.click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await page.context().clearCookies();
    await escribirCodigo(page);
    await sesionCerrada(page, 'Tu cuenta', '/cuenta');
    await hoja.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

// El teclado del celular (Decidido en el plan 14): `conTeclado` lo finge a 390 × 844 (336) y a 360 × 740 (291).
test.describe('con el teclado', () => {
  test.beforeEach(({ page }, info) => test.skip(esComputadora(page) || info.project.name !== 'alumna-telefono', 'El teclado es del celular'));

  const TECLADOS = [
    { ancho: 390, alto: 844, px: 336 },
    { ancho: 360, alto: 740, px: 291 },
  ] as const;

  test('Entrar: «Entrar» y el renglón se ven enteros sobre el teclado y la liga de «Crea tu cuenta» se esconde', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    for (const { ancho, alto, px } of TECLADOS) {
      await page.setViewportSize({ width: ancho, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      await expect(hoja).toHaveAttribute('data-teclado', '');
      await sobreElTeclado(page, hoja, px);
      const entrar = (await hoja.getByRole('button', { name: 'Entrar', exact: true }).boundingBox())!;
      expect(entrar.y + entrar.height).toBeLessThanOrEqual(alto - px + 0.5);
      await expect(hoja.getByRole('button', { name: /Crea tu cuenta$/ })).toBeHidden();
    }
  });

  test('«Crea tu contraseña» (Ya entraste): el botón se ve entero sobre el teclado y el rótulo se esconde', async ({ page }, info) => {
    await visit(page, '/entrar');
    await pedirCodigo(page, `acceso-tec-sin-${proyecto(info)}@prueba.mx`);
    await escribirCodigo(page);
    await page.waitForURL(HORARIO);
    const hoja = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
    await expect(hoja).toBeVisible();
    for (const { ancho, alto, px } of TECLADOS) {
      await page.setViewportSize({ width: ancho, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      await expect(hoja).toHaveAttribute('data-teclado', '');
      await sobreElTeclado(page, hoja, px);
      const guardar = (await hoja.getByRole('button', { name: 'Guardar contraseña' }).boundingBox())!;
      expect(guardar.y + guardar.height).toBeLessThanOrEqual(alto - px + 0.5);
      await expect(hoja.getByText('Ya entraste', { exact: true })).toBeHidden();
    }
  });

  // `k-s4a` (sesión 4 de la página 2, aprobada el 2026-12-16): con el teclado y un error bajo un campo, si la hoja no cabe se
  // van de la vista las dos etiquetas (siguen para el lector de pantalla); quedan enteros los dos campos, el aviso y el
  // botón, a 12 del teclado. A 360 × 740 no cabe con ninguno de los tres errores (296.6, y 316.2 con el aviso de dos
  // renglones); a 390 × 844 sí cabe (360.6) y no cambia nada. Es la misma pieza en Tu cuenta y en «Ya entraste». Un código.
  test('la contraseña con un error y el teclado: a 360 se van las dos etiquetas y los campos y el botón se ven enteros; a 390 se quedan', async ({ page }, info) => {
    await entraConClave(page, `acceso-error-${proyecto(info)}@prueba.mx`);
    await visit(page, '/cuenta');
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    await escribirCodigo(page);
    const titulo = hoja.getByRole('heading', { name: 'Tu contraseña nueva.' });
    await expect(titulo).toBeVisible();
    const p1 = hoja.getByLabel('Contraseña nueva', { exact: true });
    const p2 = hoja.getByLabel('Escríbela otra vez', { exact: true });
    const guardar = hoja.getByRole('button', { name: 'Guardar contraseña' });
    const etiquetas = hoja.locator('label');
    const ERRORES = [
      { cual: 'corta', v1: 'luma1', v2: 'luma1', campo: p1, texto: 'Muy corta: pon 8 caracteres o más.', alto: 296.6 },
      { cual: 'distinta', v1: 'Reformer2026', v2: 'Reformer2062', campo: p2, texto: 'No son iguales. Revísalas.', alto: 296.6 },
      { cual: 'filtrada', v1: 'pilates123', v2: 'pilates123', campo: p1, texto: 'Esa es muy conocida y fácil de adivinar. Elige otra.', alto: 316.2 },
    ] as const;
    const [a390, a360] = TECLADOS;

    // El título va en un renglón con la letra de Windows y de Android; con la de Linux (CI y la Red), a 360 se parte en dos y
    // la cabeza crece lo que pasa de la ✕ (44): un renglón más, 8.8. Fuera de Linux tiene que dar 0 (el título partido ahí
    // sería una falla de verdad), y en Linux, como mucho ese renglón.
    const sobraTitulo = async () => {
      const sobra = Math.max((await titulo.boundingBox())!.height - 44, 0);
      if (process.platform === 'linux') expect(sobra, 'el título, en dos renglones como mucho').toBeLessThanOrEqual(9);
      else expect(sobra, 'el título, en un renglón').toBe(0);
      return sobra;
    };

    /** Lo que se ve de la hoja: los dos campos (su caja), el aviso y el botón, enteros bajo el título y sobre el teclado. */
    async function enteros(px: number, alto: number, campo: Locator, texto: string) {
      const tope = alto - px;
      const bajoTitulo = (await titulo.boundingBox())!;
      for (const c of [p1, p2]) {
        const caja = (await c.locator('xpath=..').boundingBox())!;
        expect(caja.y, 'el campo no queda bajo el título').toBeGreaterThanOrEqual(bajoTitulo.y + bajoTitulo.height);
        expect(caja.y + caja.height).toBeLessThanOrEqual(tope + 0.5);
      }
      await expect(campo).toBeFocused();
      const aviso = (await hoja.getByText(texto).boundingBox())!;
      const boton = (await guardar.boundingBox())!;
      expect(aviso.y + aviso.height).toBeLessThanOrEqual(boton.y);
      expect(Math.abs(boton.y + boton.height - (tope - 12)), 'el botón, a 12 del teclado').toBeLessThanOrEqual(1);
    }

    for (const e of ERRORES) {
      await page.setViewportSize({ width: a360.ancho, height: a360.alto });
      await conTeclado(page, 0);
      await conTeclado(page, a360.px);
      await p1.fill(e.v1);
      await p2.fill(e.v2);
      await e.campo.press('Enter');
      await expect(hoja.getByText(e.texto)).toBeVisible();
      await e.campo.focus();
      await sobreElTeclado(page, hoja, a360.px);
      expect(Math.abs((await hoja.boundingBox())!.height - e.alto - (await sobraTitulo())), `la hoja con «${e.cual}» a 360`).toBeLessThanOrEqual(1);
      // Fuera de la vista y todavía para el lector de pantalla: el campo se sigue llamando igual.
      for (const l of await etiquetas.all()) expect((await l.boundingBox())!.height).toBeLessThanOrEqual(1);
      await expect(e.campo).toHaveAccessibleName(e.campo === p1 ? 'Contraseña nueva' : 'Escríbela otra vez');
      await enteros(a360.px, a360.alto, e.campo, e.texto);

      // A 390 cabe: vuelven las etiquetas y la hoja mide 360.6 (C7: letra chica a 390; las dos etiquetas pasan de 17 a 16 y
      // de 25.5 a 24 de alto, 3 menos que los 363.6 de la letra de antes; en la CI, 360.6).
      await page.setViewportSize({ width: a390.ancho, height: a390.alto });
      await conTeclado(page, 0);
      await conTeclado(page, a390.px);
      await sobreElTeclado(page, hoja, a390.px);
      expect(Math.abs((await hoja.boundingBox())!.height - 360.6), `la hoja con «${e.cual}» a 390`).toBeLessThanOrEqual(1);
      for (const l of await etiquetas.all()) expect((await l.boundingBox())!.height).toBeGreaterThan(20);
      await enteros(a390.px, a390.alto, e.campo, e.texto);
    }

    // Otro error sin cambiar de ancho ni de teclado: vuelve a medir (316.2 con el de dos renglones, 296.6 con uno).
    await page.setViewportSize({ width: a360.ancho, height: a360.alto });
    await conTeclado(page, 0);
    await conTeclado(page, a360.px);
    for (const e of [ERRORES[0], ERRORES[2], ERRORES[1], ERRORES[2]]) {
      await p1.fill(e.v1);
      await p2.fill(e.v2);
      await e.campo.press('Enter');
      await expect(hoja.getByText(e.texto)).toBeVisible();
      await expect.poll(async () => Math.abs((await hoja.boundingBox())!.height - e.alto - (await sobraTitulo())) <= 1, `la hoja con «${e.cual}», sin cambiar de ancho`).toBe(true);
      for (const l of await etiquetas.all()) expect((await l.boundingBox())!.height).toBeLessThanOrEqual(1);
      await sobreElTeclado(page, hoja, a360.px);
      await enteros(a360.px, a360.alto, e.campo, e.texto);
    }

    // Al corregir, el error del campo se va y vuelven las etiquetas, con el teclado arriba. Sin guardar de verdad: la acción no
    // llega y su aviso va bajo el botón (`ASinInternet`), que no es de un campo.
    await page.route('**/cuenta', (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()));
    await p1.fill(CLAVE);
    await p2.fill(CLAVE);
    await p2.press('Enter');
    await expect(hoja.locator('#contrasena-falla')).toBeVisible();
    await expect(hoja).toHaveAttribute('data-teclado', '');
    await expect(hoja.getByText(ERRORES[2].texto)).toHaveCount(0);
    for (const l of await etiquetas.all()) await expect.poll(async () => (await l.boundingBox())!.height).toBeGreaterThan(20);
    await page.unroute('**/cuenta');

    // Sin teclado, las etiquetas siempre se ven.
    await page.setViewportSize({ width: a360.ancho, height: a360.alto });
    await conTeclado(page, 0);
    await expect(hoja).not.toHaveAttribute('data-teclado', '');
    for (const l of await etiquetas.all()) expect((await l.boundingBox())!.height).toBeGreaterThan(20);
  });

  test('Tu cuenta › Contraseña: la hoja del código se ve entera sobre el teclado', async ({ page }, info) => {
    await entraConClave(page, `acceso-teclado-${proyecto(info)}@prueba.mx`);
    await visit(page, '/cuenta');
    await page.getByRole('button', { name: /^Contraseña/ }).click();
    const hoja = page.getByRole('dialog');
    await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
    for (const { ancho, alto, px } of TECLADOS) {
      await page.setViewportSize({ width: ancho, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      await sobreElTeclado(page, hoja, px);
    }
  });

  test('Mis datos › Cambiar correo (caso 15): «Primero, tu código.» y el código del correo nuevo se ven enteros sobre el teclado', async ({ page }, info) => {
    await entraConClave(page, `acceso-teclado-${proyecto(info)}@prueba.mx`);
    await visit(page, '/cuenta/datos');
    await page.getByRole('button', { name: 'Cambiar correo' }).click();
    const primero = page.getByRole('dialog', { name: 'Primero, tu código.' });
    await expect(primero).toBeVisible();
    for (const { ancho, alto, px } of TECLADOS) {
      await page.setViewportSize({ width: ancho, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      await sobreElTeclado(page, primero, px);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await conTeclado(page, 0);
    await escribirCodigo(page);
    const nuevo = page.getByRole('dialog', { name: 'Tu correo nuevo' });
    await nuevo.getByLabel('Tu correo nuevo').fill(`acceso-teclado-nuevo-${proyecto(info)}@prueba.mx`);
    await nuevo.getByRole('button', { name: 'Enviarme un código' }).click();
    const codigo = page.getByRole('dialog').filter({ hasText: 'Escribe tu código' });
    await expect(codigo.getByLabel('Tu código de 6 números')).toBeVisible();
    for (const { ancho, alto, px } of TECLADOS) {
      await page.setViewportSize({ width: ancho, height: alto });
      await conTeclado(page, 0);
      await conTeclado(page, px);
      await sobreElTeclado(page, codigo, px);
    }
  });
});

// Medidas aprobadas que conviene fijar (ELECCIONES-ACCESO; LEEME-PAGINA-1 y 2).
test.describe('medidas', () => {
  test('Entrar a 390: la hoja mide 416 y el renglón mide 350: Google, su texto más 66, y «Entrar» lo que sobra', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-telefono', 'Es del celular');
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await page.waitForTimeout(800);
    const caja = (await hoja.boundingBox())!;
    // C7: letra chica a 390: «Tu contraseña» pasa de 17 a 16 (25.5 a 24 de alto); era 418 con la letra de antes. 416 en la CI.
    expect(Math.round(caja.height)).toBe(416);
    const entrar = (await hoja.getByRole('button', { name: 'Entrar', exact: true }).boundingBox())!;
    const google = (await hoja.getByRole('button', { name: 'Entrar con Google' }).boundingBox())!;
    // La pastilla de Google mide su contenido (`shrink-0`) y «Entrar» toma lo que sobra: la letra de Linux hace más ancho
    // «Google», así que se fija lo que no depende de la letra: 66 de borde, relleno, logo y espacio, y 350 el renglón.
    const textoGoogle = (await hoja.getByRole('button', { name: 'Entrar con Google' }).locator('span', { hasText: 'Google' }).boundingBox())!;
    expect(Math.round(google.width - textoGoogle.width)).toBe(66);
    expect(Math.round(entrar.width + 12 + google.width)).toBe(350);
    // Y Google sigue siendo «Google»: 111 con la letra de Windows, 115 con la de Linux.
    expect(Math.abs(google.width - 111), 'el ancho de Google').toBeLessThanOrEqual(6);
    expect(Math.round(entrar.height)).toBe(49);
    expect(Math.round(google.height)).toBe(49);
    expect(Math.round(google.x - (entrar.x + entrar.width))).toBe(12);
  });

  test('Tu cuenta en computadora: la tarjeta «Contraseña» del mosaico mide 208 × 121 a 1024, 233 × 102 a 1280 y 273 × 95 a 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'alumna-computadora', 'Es de computadora');
    await entraConClave(page, 'acceso-medidas-computadora@prueba.mx');
    for (const [ancho, w, h] of [[1024, 208, 121], [1280, 233, 102], [1440, 273, 95]] as const) {
      await page.setViewportSize({ width: ancho, height: 900 });
      await visit(page, '/cuenta');
      const caja = (await page.getByRole('main').getByRole('button', { name: /^Contraseña/ }).boundingBox())!;
      expect([Math.round(caja.width), Math.round(caja.height)], `la tarjeta a ${ancho}`).toEqual([w, h]);
    }
  });
});

// La liga «Entra con un código» cuando el código no sale (`j-lcod`).
test.describe('la liga del código cuando no sale', () => {
  test('sin internet: el error va pegado a la liga, entre ella y el renglón de «Entrar», descrito por ella, con «Entrar» y Google vivos', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await page.route('**/email-otp/send-verification-otp', (r) => r.abort('failed'));
    await hoja.getByLabel('Tu correo').fill('sofia@prueba.mx');
    const liga = hoja.getByRole('button', { name: /Entra con un código$/ });
    await liga.click();
    const error = hoja.locator('#liga-falla');
    await expect(error).toContainText('Parece que no hay internet.');
    await expect(liga).toHaveAttribute('aria-describedby', 'liga-falla');
    const entrar = hoja.getByRole('button', { name: 'Entrar', exact: true });
    await expect(entrar).toBeEnabled();
    await expect(hoja.getByRole('button', { name: 'Entrar con Google' })).toBeEnabled();
    const [l, e, b] = await Promise.all([liga.boundingBox(), error.boundingBox(), entrar.boundingBox()]);
    expect(e!.y).toBeGreaterThanOrEqual(l!.y + l!.height - 1);
    expect(e!.y + e!.height).toBeLessThanOrEqual(b!.y + 0.5);
    // Cambiar el correo lo quita.
    await hoja.getByLabel('Tu correo').fill('sofia2@prueba.mx');
    await expect(error).toHaveCount(0);
  });

  test('con la cuenta en pausa: la nota arriba del correo con su texto y «Escribir por WhatsApp»', async ({ page }) => {
    await visit(page, '/entrar');
    const hoja = page.getByRole('dialog');
    await page.route('**/email-otp/send-verification-otp', (r) =>
      r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'CUENTA_DESACTIVADA', message: 'Cuenta desactivada' }) }),
    );
    await hoja.getByLabel('Tu correo').fill('sofia@prueba.mx');
    await hoja.getByRole('button', { name: /Entra con un código$/ }).click();
    const nota = hoja.getByText('Tu cuenta está en pausa. Escríbenos y lo vemos.');
    await expect(nota).toBeVisible();
    await expect(hoja.getByRole('link', { name: /^Escribir por WhatsApp/ })).toBeVisible();
    const [n, c] = await Promise.all([nota.boundingBox(), hoja.getByLabel('Tu correo').boundingBox()]);
    expect(n!.y + n!.height).toBeLessThanOrEqual(c!.y + 0.5);
  });
});
