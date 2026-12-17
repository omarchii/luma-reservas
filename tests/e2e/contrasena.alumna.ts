import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { CODIGO, PUERTO, alumnaLista, correoDe, escribirCodigo, llenarDatos, pedirCodigo, ready, terminarConocete, visit } from './alumna-helpers';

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
});
