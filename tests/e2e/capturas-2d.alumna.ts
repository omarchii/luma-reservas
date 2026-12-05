import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { ANCHOS, escribirCodigo, esComputadora, pedirCodigo, visit } from './alumna-helpers';

// Capturas de Mis clases, «Tu clase» y «¿Quitamos la pausa?» (2d, tarea 12; las demás pantallas del 2d las suma la 17),
// para compararlas con su dibujo (`PdoU52…` v5, `_local-2d-pantallas.html`). Solo con CAPTURAS=1: así el servidor
// también prepara las alumnas `cap2d-*` (scripts/e2e-prepare.ts), una por estado del paquete. Quedan en
// fidelidad/alumna/ (no va a git). Computadora a 1280 px, como la página del dibujo.
//
// Se corre sola, con su propia base recién preparada:
// CAPTURAS=1 E2E_PORT=3101 pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2d
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana, la línea de Tu camino).
  await page.waitForTimeout(1800);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/2d-${nombre}.png`, fullPage: !(await page.getByRole('dialog').count()) });
}

/** Una página nueva con la alumna adentro (entra con su código), al ancho del proyecto (1280 en computadora). */
async function como(browser: Browser, info: TestInfo, correo: string) {
  const compu = info.project.name === 'alumna-computadora';
  const page = await browser.newPage({
    viewport: compu ? { width: 1280, height: 900 } : info.project.use.viewport,
    userAgent: info.project.use.userAgent,
    baseURL: info.project.use.baseURL,
    isMobile: info.project.use.isMobile,
    hasTouch: info.project.use.hasTouch,
    deviceScaleFactor: 1,
  });
  await visit(page, '/entrar');
  await pedirCodigo(page, correo);
  await escribirCodigo(page);
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeHidden({ timeout: 45_000 });
  await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
  return page;
}

/** «Tu clase» de la clase `cual` (0: la próxima, que es tarde; -1: la última, a tiempo). */
async function abrirTuClase(page: Page, cual: 0 | -1) {
  const ligas = esComputadora(page) ? page.getByRole('link', { name: /^Cambiar tu clase de / }) : page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ });
  await (cual === 0 ? ligas.first() : ligas.last()).click();
  await expect(page.getByRole('dialog').getByText('Tu clase.')).toBeVisible();
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`capturas del 2d (${ancho})`, () => {
    test('Mis clases y «Tu clase»', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const page = await como(browser, info, `misclases-${ancho}@prueba.mx`);
      await visit(page, '/mis-clases');
      await foto(page, 'mis-clases');
      await abrirTuClase(page, -1);
      await foto(page, 'tu-clase');
      await page.getByRole('dialog').getByRole('button', { name: /, libre$/ }).last().click();
      await foto(page, 'tu-clase-nuevo');
      // Sin internet: el botón marcado y su aviso abajo (H15). No cambia nada.
      await page.context().setOffline(true);
      await page.getByRole('dialog').getByRole('button', { name: /^Cambiar al lugar/ }).click();
      await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
      await foto(page, 'tu-clase-sin-internet');
      await page.context().setOffline(false);
      await visit(page, '/mis-clases');
      await abrirTuClase(page, 0);
      await foto(page, 'tu-clase-tarde');
      await page.close();
    });

    for (const estado of ['varias', 'revision', 'aceptada', 'enpausa', 'nosepudo', 'usada', 'fila', 'ilimitado', 'vence']) {
      test(`Mis clases: ${estado}`, async ({ browser }, info) => {
        test.skip(info.project.name !== proyecto, 'Otro ancho');
        const page = await como(browser, info, `cap2d-${estado}@prueba.mx`);
        await visit(page, '/mis-clases');
        await foto(page, `mis-clases-${estado}`);
        if (estado === 'enpausa' || estado === 'aceptada') {
          await visit(page, '/mis-clases?quitar=pausa');
          await expect(page.getByRole('dialog')).toBeVisible();
          await foto(page, `quitar-pausa-${estado}`);
        }
        await page.close();
      });
    }

    test('Mis clases sin clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      for (const [correo, nombre] of [
        [`primera-${ancho}@prueba.mx`, 'sin-clases'],
        ['nunca@prueba.mx', 'sin-paquete'],
      ]) {
        const page = await como(browser, info, correo);
        await visit(page, '/mis-clases');
        await foto(page, `mis-clases-${nombre}`);
        await page.close();
      }
    });
  });
}
