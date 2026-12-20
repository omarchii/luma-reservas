import { expect, test, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { alumnaLista, escribirCodigo, pedirCodigo, visit } from './alumna-helpers';

/*
 * Casos para romper la contraseña de la alumna que necesitan navegador (T16 del plan 2026-12-15-alumna-contrasena; Fable).
 * Los que no lo necesitan (25, con Postgres real) están en tests/pg/casos-fable-contrasena.pg.test.ts.
 *
 * OJO: se escribieron SIN CORRERLOS (otro agente tenía el navegador de este worktree). La sesión los corre en su turno;
 * si un selector no es el de la pantalla, se ajusta el selector, no el caso.
 *
 * Un caso que pasa es un `test`. El que enseñe un error pasa a `rompe` (es `test.fixme`) con un comentario «ROMPE», el
 * archivo y el renglón: la app no se arregla aquí. Con CASOS_ROMPE=1 corren como pruebas normales.
 *
 * Cada caso crea su alumna (por ancho, con `alumnaLista`): ninguna cuenta se comparte con otra prueba ni con el otro
 * proyecto. Ninguna pide más de 4 códigos (el tope del servidor es 5 por correo cada 15 minutos).
 */

/** Un caso que hoy falla: no corre (`test.fixme`), salvo con CASOS_ROMPE=1. Hoy ninguno: se queda para los que salgan. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const rompe = process.env.CASOS_ROMPE ? test : test.fixme;

const NO_SE_GUARDO = 'No pudimos guardarla. Intenta de nuevo.';
const SESION = 'luma-alumna.session_token';

const renglon = (page: Page) => page.getByRole('button', { name: /^Contraseña/ });
const nueva = (hoja: Locator) => hoja.getByLabel('Contraseña nueva', { exact: true });
const otraVez = (hoja: Locator) => hoja.getByLabel('Escríbela otra vez', { exact: true });
const guardar = (hoja: Locator) => hoja.getByRole('button', { name: 'Guardar contraseña' });

/** Tu cuenta › Contraseña: toca el renglón, escribe el código y espera la hoja de la contraseña. */
async function abrirContrasena(page: Page) {
  await visit(page, '/cuenta');
  await renglon(page).click();
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible();
  await escribirCodigo(page);
  await expect(nueva(hoja)).toBeVisible();
  return hoja;
}

/** Crea o cambia la contraseña desde Tu cuenta y espera el aviso. */
async function ponerContrasena(page: Page, clave: string, aviso: string) {
  const hoja = await abrirContrasena(page);
  await nueva(hoja).fill(clave);
  await otraVez(hoja).fill(clave);
  await guardar(hoja).click();
  await expect(page.getByText(aviso, { exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Otro aparato (otro navegador, sin la sesión del primero), al ancho del proyecto, en Entrar. */
async function otroAparato(browser: Browser, info: TestInfo): Promise<Page> {
  const { viewport, baseURL, userAgent } = info.project.use;
  const otra = await browser.newPage({ viewport, baseURL, userAgent });
  await visit(otra, '/entrar');
  return otra;
}

/** Entrar con contraseña a mano (lo que hace `signIn.email`), desde la página: el estado de la respuesta. */
const entrarAMano = (page: Page, email: string, password: string) =>
  page.evaluate(
    async (body) => (await fetch('/api/alumna/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status,
    { email, password },
  );

test.describe('casos de Fable de la contraseña, en el navegador', () => {
  test('2. doble clic en «Guardar contraseña» (Tu cuenta): se guarda una vez, sale «Listo» y la hoja no regresa al código', async ({ page }) => {
    const correo = await alumnaLista(page, 'fable-doble');
    const hoja = await abrirContrasena(page);
    await nueva(hoja).fill('Reformer2026');
    await otraVez(hoja).fill('Reformer2026');
    // El segundo «Guardar» llegaría con el pase ya gastado: la acción contesta PASE y la hoja pediría otro código
    // (src/components/alumna/cuenta/contrasena.tsx:82-87). Con el botón apagado al primer toque, no debe pasar.
    await guardar(hoja).dblclick();
    await expect(page.getByText('Listo: ya tienes contraseña.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toHaveCount(0);
    await expect(renglon(page)).toContainText('Cambiarla');
    // Y lo mismo con Enter dos veces en el segundo campo, al cambiarla.
    const otra = await abrirContrasena(page);
    await nueva(otra).fill('Pilates2027');
    await otraVez(otra).fill('Pilates2027');
    await otraVez(otra).press('Enter');
    await otraVez(otra).press('Enter').catch(() => undefined);
    await expect(page.getByText('Listo: contraseña cambiada.', { exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await entrarAMano(page, correo, 'Reformer2026')).toBe(401);
    expect(await entrarAMano(page, correo, 'Pilates2027')).toBe(200);
  });

  test('5. dos aparatos: uno la cambia y cierra la sesión del otro, que tenía la hoja abierta: al guardar, «No pudimos guardarla…» y no se escribe nada', async ({ page, browser }, info) => {
    const correo = await alumnaLista(page, 'fable-aparatos');
    await ponerContrasena(page, 'Reformer2026', 'Listo: ya tienes contraseña.');

    // El otro aparato entra con código: como ya tiene contraseña, le sale «Tu contraseña nueva.» y la deja escrita.
    const otro = await otroAparato(browser, info);
    await pedirCodigo(otro, correo);
    await escribirCodigo(otro);
    const hojaOtro = otro.getByRole('dialog');
    await expect(hojaOtro.getByRole('heading', { name: 'Tu contraseña nueva.' })).toBeVisible({ timeout: 45_000 });
    await nueva(hojaOtro).fill('DelOtro2027x');
    await otraVez(hojaOtro).fill('DelOtro2027x');

    // El primero la cambia: se cierran las demás sesiones, también la del otro aparato.
    await ponerContrasena(page, 'Pilates2027', 'Listo: contraseña cambiada.');

    await guardar(hojaOtro).click();
    await expect(hojaOtro.locator('#contrasena-falla')).toHaveText(NO_SE_GUARDO);
    // Nada escrito: vale la del primero, no la del otro ni la de antes.
    expect(await entrarAMano(otro, correo, 'DelOtro2027x')).toBe(401);
    expect(await entrarAMano(otro, correo, 'Reformer2026')).toBe(401);
    expect(await entrarAMano(otro, correo, 'Pilates2027')).toBe(200);
    // El primero sigue adentro.
    await visit(page, '/cuenta');
    await expect(renglon(page)).toContainText('Cambiarla');
    await otro.close();
  });

  test('12. entrar con contraseña desde la pantalla deja la sesión de 90 días (la pantalla no manda rememberMe)', async ({ page, browser }, info) => {
    const correo = await alumnaLista(page, 'fable-noventa');
    await ponerContrasena(page, 'Reformer2026', 'Listo: ya tienes contraseña.');
    const otro = await otroAparato(browser, info);
    await otro.getByLabel('Tu correo').fill(correo);
    await otro.getByLabel('Tu contraseña', { exact: true }).fill('Reformer2026');
    await otro.getByRole('button', { name: 'Entrar', exact: true }).click();
    await otro.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    const cookies = await otro.context().cookies();
    const sesion = cookies.find((c) => c.name === SESION);
    expect(sesion, 'la cookie de la sesión').toBeDefined();
    const dias = (sesion!.expires - Date.now() / 1000) / 86_400;
    expect(dias).toBeGreaterThan(89);
    expect(dias).toBeLessThanOrEqual(90);
    expect(cookies.map((c) => c.name)).not.toContain('luma-alumna.dont_remember');
    await otro.close();
  });
});
