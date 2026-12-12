import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { CLASES_E2E, DUENA, datosClases, enClases, visit } from './helpers';

// La sesión que se venció con el panel abierto (falla que halló la tarea 15 del Inicio y bloque 12, ELECCIONES-P12). Sin la
// cookie de sesión, la acción corre, no halla sesión y manda a Entrar con `volver` a la página donde estaba. Mientras tanto
// no sale ningún error («Revisa tu internet», «No se pudo…») ni un instante: lo que esperaba se queda esperando hasta que
// aparece Entrar, que dice «Tu sesión se cerró. Entra para seguir.». Solo en computadora: el ancho no cambia nada. La sesión
// se quita solo en este navegador: en el servidor sigue viva para las demás pruebas, y la acción no corre (nada cambia).
test.use({ storageState: DUENA });
test.beforeEach(({}, info) => test.skip(info.project.name !== 'computadora', 'El ancho no importa: solo en computadora.'));

const COOKIE = 'better-auth.session_token';
const ERROR = /Revisa tu internet|No se pudo|Algo salió mal/;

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
    new MutationObserver(mirar).observe(document, { subtree: true, childList: true, characterData: true });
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
  await hoja.getByRole('button', { name: 'Sí, cancelar la clase' }).click();

  // Con el día y la clase: al volver a entrar regresa a la misma hoja de Clases.
  await llegaAEntrar(page, aqui);
  expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
});

test('un toque directo dentro de una transición (marcar la lista): llega a Entrar sin regresar la marca ni avisar un error', async ({ page, context }) => {
  const vistos = await vigilarErrores(page);
  const d = datosClases();
  const aqui = enClases({ dia: d.lista.dia, clase: d.lista.id });
  await visit(page, aqui);
  const [nombre, apellido = ''] = CLASES_E2E.alumnas.sinMarcar.split(' ');
  const corto = apellido ? `${nombre} ${apellido.charAt(0)}.` : nombre;
  const llego = page.locator('[data-vista="clase"]').getByRole('radiogroup', { name: `Marca de ${corto}` }).getByRole('radio', { name: 'Llegó' });
  await expect(llego).not.toBeChecked();

  await quitarSesion(context);
  await llego.click();

  await llegaAEntrar(page, aqui);
  expect(vistos, 'un error se asomó antes de Entrar').toEqual([]);
});

test('abrir una página sin la cookie: Entrar como siempre, sin el renglón de la sesión cerrada (no se sabe si la hubo)', async ({ page, context }) => {
  await quitarSesion(context);
  await page.goto('/panel/clases');
  await page.waitForURL((url) => url.pathname === '/entrar');
  expect(new URL(page.url()).searchParams.get('sesion')).toBeNull();
  await expect(page.getByText('Con tu correo y tu contraseña del equipo.')).toBeVisible();
});
