import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { CLASES_E2E, COACH_CLASES, DUENA, datosAlumnas, datosClases, enAlumnas, enClases, visit } from './helpers';

// La sesión que se venció con el panel abierto (falla que halló la tarea 15 del Inicio y bloque 12, ELECCIONES-P12). Sin la
// cookie de sesión, la acción corre, no halla sesión y manda a Entrar con `volver` a la página donde estaba. Mientras tanto
// no sale ningún error («Revisa tu internet», «No se pudo…») ni un instante: lo que esperaba se queda esperando hasta que
// aparece Entrar, que dice «Tu sesión se cerró. Entra para seguir.». Solo en computadora: el ancho no cambia nada. La sesión
// se quita solo en este navegador: en el servidor sigue viva para las demás pruebas, y la acción no corre (nada cambia).
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'El ancho no importa: solo en computadora.'));

const COOKIE = 'better-auth.session_token';
const ERROR = /Revisa tu internet|Revisa tu conexión|No se pudo|No pude|Algo salió mal/;

/** Anota cualquier error que se asome en la página, aunque dure un instante (lo mira el navegador en cada cambio). */
async function vigilarErrores(page: Page) {
  const vistos: string[] = [];
  await page.exposeFunction('__vioError', (t: string) => vistos.push(t));
  await page.addInitScript((fuente) => {
    const re = new RegExp(fuente);
    const mirar = () => {
      const t = document.body?.innerText ?? '';
      const m = t.match(re);
      if (m) (window as unknown as { __vioError: (t: string) => void }).__vioError(m[0]);
    };
    new MutationObserver(mirar).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  }, ERROR.source);
  return vistos;
}

async function llegaAEntrar(page: Page, volver: string) {
  await page.waitForURL((url) => url.pathname === '/entrar' && url.searchParams.get('volver') === volver && url.searchParams.get('sesion') === 'cerrada');
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByText('Tu sesión se cerró. Entra para seguir.')).toBeVisible();
  await expect(page.getByText('Con tu correo y tu contraseña del equipo.')).toHaveCount(0);
}

const quitarSesion = (context: BrowserContext) => context.clearCookies({ name: COOKIE });

/** Frena la respuesta de las acciones (POST) un rato: así se alcanza a ver lo que se queda esperando. */
async function frenarAcciones(page: Page) {
  await page.route('**/panel/**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const r = await route.fetch();
    await new Promise((listo) => setTimeout(listo, 1_500));
    await route.fulfill({ response: r });
  });
}

test('una hoja: tocar el botón lleva a Entrar, sin error, y recuerda a dónde volver', async ({ page, context }) => {
  const vistos = await vigilarErrores(page);
  // La de las 7:00 PM del día `cambios`: ninguna prueba la cancela (clases-cancelar-clase cancela la de las 8:00 AM).
  const c = datosClases().cambios.coach;
  const aqui = enClases({ dia: c.dia, clase: c.id });
  await visit(page, aqui);
  await page.getByRole('button', { name: 'Más opciones de la clase' }).click();
  await page.getByRole('menuitem', { name: 'Cancelar la clase' }).click();
  const hoja = page.getByRole('dialog', { name: '¿Cancelar esta clase?' });
  await expect(hoja).toBeVisible();

  await quitarSesion(context);
  await frenarAcciones(page);
  await hoja.getByRole('button', { name: 'Sí, cancelar la clase' }).click();
  // Mientras tanto, la hoja sigue esperando con su botón («Cancelando…»).
  await expect(hoja.getByRole('button', { name: 'Cancelando…' })).toBeVisible();

  // Con el día y la clase: al volver a entrar regresa a la misma hoja de Clases.
  await llegaAEntrar(page, aqui);
  expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
});

// Alumnas (5a, F3): sus hojas tomaban la redirección por falta de red y en las que venden quedaba el error de internet. Vender
// es la de dinero: se queda en «Un momento…» hasta Entrar y la venta sigue pendiente con su id, así que al volver la hoja
// manda la misma (el servidor nunca hace dos). La acción no corre sin sesión: la alumna no cambia.
test('Alumnas · Vender: se queda guardando hasta Entrar, sin error, y la venta sigue pendiente con su id', async ({ page, context }) => {
  const vistos = await vigilarErrores(page);
  const a = datosAlumnas().vender.capturas;
  await visit(page, enAlumnas({ alumna: a.id }));
  await page.getByRole('button', { name: 'Vender paquete' }).click();
  const hoja = page.getByRole('dialog');
  await hoja.getByRole('radio', { name: /^12 clases/ }).click();
  await hoja.getByRole('button', { name: 'Seguir: cómo paga' }).click();
  await hoja.getByRole('group', { name: 'Cómo paga' }).getByRole('button', { name: /^Efectivo/ }).click();
  const ventas: string[] = [];
  page.on('request', (r) => {
    const cuerpo = r.postData() ?? '';
    if (r.method() === 'POST' && r.headers()['next-action'] && cuerpo.includes('"ventaId"')) ventas.push(/"ventaId":"([0-9a-f-]{36})"/.exec(cuerpo)?.[1] ?? '');
  });
  const url = new URL(page.url());
  const aqui = url.pathname + url.search;

  await quitarSesion(context);
  await frenarAcciones(page);
  await hoja.getByRole('button', { name: /^Ya pagó / }).click();
  await expect(hoja.getByRole('button', { name: 'Un momento…' })).toBeVisible();

  await llegaAEntrar(page, aqui);
  expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
  expect(ventas).toHaveLength(1);
  // En la misma pestaña: al volver, «Vender paquete» abre con este mismo id.
  const pendiente = await page.evaluate((id) => sessionStorage.getItem(`luma:venta-pendiente:vender:${id}`), a.id);
  expect(JSON.parse(pendiente ?? '{}').ventaId).toBe(ventas[0]);
});

// La clase de la lista está en curso: solo su coach la marca (la dueña no ve ningún control de marca), así que esta prueba
// entra como la coach de Clases y toca el botón «Marcar a …: llegó».
test.describe('Coach de Clases', () => {
  test.use({ storageState: COACH_CLASES });

  test('un toque directo dentro de una transición (marcar la lista): llega a Entrar sin regresar la marca ni avisar un error', async ({ page, context }) => {
    const vistos = await vigilarErrores(page);
    const d = datosClases();
    const aqui = enClases({ dia: d.lista.dia, clase: d.lista.id });
    await visit(page, aqui);
    const [nombre, apellido = ''] = CLASES_E2E.alumnas.sinMarcar.split(' ');
    const corto = apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre;
    const boton = page.locator('[data-vista="clase"]').getByRole('button', { name: `Marcar a ${corto}: llegó` });
    await expect(boton).toBeVisible();
    // Otra prueba pudo marcarla antes (clases-clase): se espera que el toque la deje al revés de como está.
    const antes = await boton.getAttribute('aria-pressed');
    const despues = antes === 'true' ? 'false' : 'true';

    await quitarSesion(context);
    await frenarAcciones(page);
    await boton.click();
    // Mientras tanto, la marca se queda puesta (volteada), sin regresar.
    await expect(boton).toHaveAttribute('aria-pressed', despues);

    await llegaAEntrar(page, aqui);
    expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
  });
});

test('un formulario con cambios: lleva a Entrar sin que el navegador pregunte «¿Salir del sitio?»', async ({ page, context }) => {
  const vistos = await vigilarErrores(page);
  const preguntas: string[] = [];
  page.on('dialog', (d) => {
    preguntas.push(d.type());
    void d.accept();
  });
  await visit(page, '/panel/cuenta');
  await page.getByRole('button', { name: 'Cambiar tu nombre' }).click();
  const form = page.getByRole('form', { name: 'Cambiar tu nombre' });
  // No se guarda: la acción no corre sin sesión.
  await form.getByLabel('Nombre', { exact: true }).fill('Ximena Sesión');

  await quitarSesion(context);
  await form.getByRole('button', { name: 'Guardar nombre' }).click();

  await llegaAEntrar(page, '/panel/cuenta');
  expect(preguntas, 'el navegador preguntó antes de ir a Entrar').toEqual([]);
  expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
});

test('el panel abierto, con la cookie ya vencida, al navegar: Entrar dice que la sesión se cerró', async ({ page, context }) => {
  await visit(page, '/panel/cuenta');
  await quitarSesion(context);
  // Lo pide el router desde una página del panel ya abierta, así que sí hubo sesión.
  await page.locator('a[href="/panel"]:visible').first().click();
  await llegaAEntrar(page, '/panel');
});

test('abrir una página sin la cookie: Entrar como siempre, sin el renglón de la sesión cerrada (no se sabe si la hubo)', async ({ page, context }) => {
  await quitarSesion(context);
  await page.goto('/panel/clases');
  await page.waitForURL((url) => url.pathname === '/entrar');
  expect(new URL(page.url()).searchParams.get('sesion')).toBeNull();
  await expect(page.getByText('Con tu correo y tu contraseña del equipo.')).toBeVisible();
});
