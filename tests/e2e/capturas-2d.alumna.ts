import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { ANCHOS, escribirCodigo, esComputadora, pedirCodigo, reservasDe, visit } from './alumna-helpers';
import { avisoQuieto, fotoFija } from './capturas-comun';

// Capturas de Mis clases, «Tu clase», «¿Quitamos la pausa?» (2d, tarea 12), cancelar (tarea 13) y cambiar a otra clase
// (tarea 14; las demás pantallas
// del 2d las suma la 17), para compararlas con su dibujo (`PdoU52…` v5, `_local-2d-pantallas.html`). Solo con
// CAPTURAS=1: así el servidor también prepara las alumnas `cap2d-*` (scripts/e2e-prepare.ts), una por estado del paquete. Quedan en
// fidelidad/alumna/ (no va a git). Computadora a 1280 px, como la página del dibujo.
//
// Se corre sola, con su propia base recién preparada:
// CAPTURAS=1 E2E_PORT=3101 pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2d
// Cancelar con Ilimitado y el ajuste «cancelar tarde gasta el día» apagado, en otra corrida (el panel todavía no lo cambia):
// CAPTURAS=1 CAPTURAS_SIN_GASTO=1 E2E_PORT=3101 pnpm exec playwright test … capturas-2d --grep=Ilimitado
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  // A que terminen las entradas (la hoja que sube, la ventana, la línea de Tu camino).
  await page.waitForTimeout(1800);
  const quieta = () => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  await quieta();
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  const entera = !(await page.getByRole('dialog').count());
  const vista = page.viewportSize();
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  // Computadora: la página entera se toma con la ventana ya de ese alto y quieta. Si no, al tomarla entera lo que estaba
  // abajo entra en ese momento con su animación (el segundo mes de Congelar salía movido y pálido).
  if (entera && esComputadora(page) && vista && alto > vista.height) {
    await page.setViewportSize({ width: vista.width, height: alto });
    await page.waitForTimeout(600);
    await quieta();
    await fotoFija(page, `fidelidad/alumna/${ancho}/2d-${nombre}.png`);
    await page.setViewportSize(vista);
    return;
  }
  await fotoFija(page, `fidelidad/alumna/${ancho}/2d-${nombre}.png`, { fullPage: entera });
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
  const ligas = esComputadora(page) ? page.getByRole('link', { name: /^Cambiar tu clase del? / }) : page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ });
  await (cual === 0 ? ligas.first() : ligas.last()).click();
  await expect(page.getByRole('dialog').getByText('Tu clase.')).toBeVisible();
}

/** Las reservas de la que es tarde (su próxima) y de la última a tiempo, de las ligas de Mis clases. */
async function reservas(page: Page) {
  await visit(page, '/mis-clases');
  const ligas = esComputadora(page) ? page.getByRole('link', { name: /^Cancelar tu clase del? / }) : page.getByRole('main').getByRole('link', { name: /^(Toca para cambiarla o cancelarla|.+ · \d+:\d\d [AP]M)/ });
  const id = async (l: ReturnType<Page['getByRole']>) => {
    const u = new URL((await l.getAttribute('href'))!, 'http://x').searchParams;
    return (u.get('cancelar') ?? u.get('clase'))!;
  };
  return { tarde: await id(ligas.first()), aTiempo: await id(ligas.last()) };
}

/** Abre la ventana de cancelar de esa reserva. */
async function cancelar(page: Page, bookingId: string) {
  await visit(page, `/mis-clases?cancelar=${bookingId}`);
  await expect(page.getByRole('dialog').getByRole('heading')).toBeVisible();
}

/**
 * Lo que mande el botón: con `de` y `a` va con otra reserva (el servidor contesta de verdad sin cancelar la de la ventana) y
 * `espera` lo detiene hasta que se suelte (para ver «Cancelando…»).
 */
async function alMandar(page: Page, o: { de?: string; a?: string; espera?: Promise<void> }) {
  await page.route('**/mis-clases*', async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    if (o.espera) await o.espera;
    await route.continue({ postData: o.de && o.a ? r.postData()!.replaceAll(o.de, o.a) : r.postData()! });
  });
}

const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

/** Cambiar a otra clase (tarea 14): lo que manda el botón va cambiado (`cambia`) y `espera` lo detiene (para «Cambiando…»). */
async function alCambiar(page: Page, o: { cambia?: (post: string) => string; espera?: Promise<void> }) {
  await page.route('**/mis-clases/cambiar/**', async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
    if (o.espera) await o.espera;
    await route.continue({ postData: o.cambia ? o.cambia(r.postData()!) : r.postData()! });
  });
}

type DatosCambia = { cel: { ganar: string; ocupado: string }; compu: { ganar: string; ocupado: string }; casiLlena: string; fuera: { reserva: string; clase: string } };
const datosCambia = (): DatosCambia => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).cambia;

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
    test('Cancelar: a tiempo, tarde, «mientras lo pensabas», cancelando, falla y hecho', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const page = await como(browser, info, `misclases-${ancho}@prueba.mx`);
      const { tarde, aTiempo } = await reservas(page);
      const ventana = page.getByRole('dialog');

      await cancelar(page, aTiempo);
      await foto(page, 'cancelar-a-tiempo');
      await alMandar(page, { de: aTiempo, a: NO_EXISTE });
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByRole('alert')).toBeVisible();
      await foto(page, 'cancelar-falla');
      await page.unrouteAll();

      await cancelar(page, aTiempo);
      await alMandar(page, { de: aTiempo, a: tarde });
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByText(/^Mientras lo pensabas/)).toBeVisible();
      await foto(page, 'cancelar-ya-tarde');
      await page.unrouteAll();

      await cancelar(page, tarde);
      await foto(page, 'cancelar-tarde');
      let soltar = () => {};
      await alMandar(page, { de: tarde, a: NO_EXISTE, espera: new Promise<void>((r) => (soltar = r)) });
      await ventana.getByRole('button', { name: 'Sí, cancelarla' }).click();
      await expect(ventana.getByRole('button', { name: 'Cancelando…' })).toBeVisible();
      await foto(page, 'cancelar-tarde-cancelando');
      soltar();
      await expect(ventana.getByRole('alert')).toBeVisible();
      await foto(page, 'cancelar-tarde-falla');
      await page.unrouteAll();

      // Al final cancela de verdad la de a tiempo: «Cancelando…» y el aviso de arriba.
      await cancelar(page, aTiempo);
      await alMandar(page, { espera: new Promise<void>((r) => (soltar = r)) });
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByRole('button', { name: 'Cancelando…' })).toBeVisible();
      await foto(page, 'cancelar-cancelando');
      soltar();
      await avisoQuieto(page);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await foto(page, 'cancelar-hecho');
      await page.unrouteAll();
      await page.close();
    });

    test('Cancelar con Ilimitado: a tiempo, tarde con el ajuste y sin él, y «mientras lo pensabas»', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const page = await como(browser, info, 'cap2d-cancelaili@prueba.mx');
      const { tarde, aTiempo } = await reservas(page);
      const ventana = page.getByRole('dialog');
      // Con el ajuste apagado (CAPTURAS_SIN_GASTO=1, el servidor prepara la base así): solo la de tarde.
      if (process.env.CAPTURAS_SIN_GASTO) {
        await cancelar(page, tarde);
        await expect(ventana.getByText(/^Puedes reservar otra clase para/)).toBeVisible();
        await foto(page, 'cancelar-ili-tarde-apagado');
        return page.close();
      }
      await cancelar(page, aTiempo);
      await foto(page, 'cancelar-ili-a-tiempo');
      await cancelar(page, tarde);
      await foto(page, 'cancelar-ili-tarde');
      await cancelar(page, aTiempo);
      await alMandar(page, { de: aTiempo, a: tarde });
      await ventana.getByRole('button', { name: 'Sí, cancelar' }).click();
      await expect(ventana.getByRole('heading', { name: '¿Segura que quieres cancelarla?' })).toBeVisible();
      await foto(page, 'cancelar-ili-ya-tarde');
      await page.unrouteAll();
      await page.close();
    });
    test('Cambiar a otra clase: el horario, el lugar, cambiando, falla, llena, fuera, lugar ganado y listo', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const d = datosCambia();
      const page = await como(browser, info, `cambia-${ancho}@prueba.mx`);
      await visit(page, '/mis-clases');
      await abrirTuClase(page, -1);
      await page.getByRole('dialog').getByRole('link', { name: 'Cambiar a otra clase' }).click();
      await expect(page).toHaveURL(/\/mis-clases\/cambiar\/[0-9a-f-]{36}$/);
      const paso1 = new URL(page.url()).pathname;
      const reserva = paso1.split('/').pop()!;
      await foto(page, 'cambiar-horario');
      if (!esComputadora(page)) await fotoFija(page, 'fidelidad/alumna/celular/2d-cambiar-horario-vista.png');
      const panel = esComputadora(page) ? page.getByRole('complementary', { name: 'Tu nueva clase' }) : page.getByRole('dialog');
      const boton = panel.getByRole('button', { name: /^Cambiar a esta clase · lugar \d+$/ });

      await visit(page, `${paso1}/${d[ancho].ganar}`);
      await expect(boton).toBeEnabled();
      await foto(page, 'cambiar-lugar');
      let soltar = () => {};
      await alCambiar(page, { cambia: (p) => p.replaceAll(reserva, NO_EXISTE), espera: new Promise<void>((r) => (soltar = r)) });
      await boton.click();
      await expect(panel.getByRole('button', { name: 'Cambiando…' })).toBeVisible();
      await foto(page, 'cambiar-cambiando');
      soltar();
      await expect(panel.getByRole('alert')).toBeVisible();
      await foto(page, 'cambiar-falla');
      await page.unrouteAll();

      // Otra alumna toma el último lugar de la clase que ve: se llena.
      await visit(page, `${paso1}/${d.casiLlena}`);
      await expect(boton).toBeEnabled();
      const otra = await como(browser, info, `ocupa-${ancho}@prueba.mx`);
      let antes: Set<string> | null = null;
      try {
        antes = await reservasDe(otra);
        await visit(otra, `/clase/${d.casiLlena}`);
        await (esComputadora(otra) ? otra.getByRole('complementary', { name: 'Tu reserva' }) : otra.getByRole('dialog')).getByRole('button', { name: /^Reservar el lugar \d+$/ }).click();
        // La primera vez que esta máquina abre «hecha», el servidor la compila (en la CI, este ancho corre solo).
        await expect(otra).toHaveURL(/\/hecha$/, { timeout: 45_000 });
        await boton.click();
        await expect(panel.getByRole('link', { name: 'Elegir otra clase' })).toBeVisible();
        await foto(page, 'cambiar-llena');
      } finally {
        // La otra suelta solo el lugar que tomó, para el otro ancho; la ventana se cierra pase lo que pase.
        try {
          if (antes) {
            const ya = antes;
            for (const id of [...(await reservasDe(otra))].filter((x) => !ya.has(x))) {
              await cancelar(otra, id);
              await otra.getByRole('dialog').getByRole('button', { name: 'Sí, cancelar' }).click();
              await expect(otra.getByRole('dialog')).toHaveCount(0);
            }
          }
        } finally {
          await otra.close();
        }
      }
      await page.unrouteAll();

      // Al final se cambia de verdad: le «ganan» el lugar, pasa al sugerido y se queda con él.
      await visit(page, `${paso1}/${d[ancho].ganar}`);
      await alCambiar(page, { cambia: (p) => p.replace(/"reformerId":"[0-9a-f-]{36}"/, `"reformerId":"${d[ancho].ocupado}"`) });
      await boton.click();
      const quedo = panel.getByRole('button', { name: /^Me quedo con el \d+$/ });
      await expect(quedo).toBeVisible();
      await page.waitForLoadState('networkidle');
      await foto(page, 'cambiar-ganado');
      await page.unrouteAll();
      await panel.getByRole('button', { name: /, libre$/ }).first().click();
      await foto(page, 'cambiar-ganado-otro');
      await panel.getByRole('button', { name: /, el que tienes$/ }).click();
      await quedo.click();
      await expect(page).toHaveURL(/\/mis-clases$/);
      await avisoQuieto(page);
      await foto(page, 'cambiar-listo');
      await page.close();

      const fuera = await como(browser, info, 'cambiafuera@prueba.mx');
      await visit(fuera, `/mis-clases/cambiar/${d.fuera.reserva}/${d.fuera.clase}`);
      await expect(fuera.getByText('Esa clase queda fuera de tu paquete: vence antes de ese día.').filter({ visible: true })).toBeVisible();
      await foto(fuera, 'cambiar-fuera');
      await fuera.close();
    });

    // Tarea 16: Congelar. El formulario vacío, con el primer día, con el aviso del tope, listo, con «Otro», enviando, la
    // falla y «Solicitud enviada.» (y la retira, para el otro ancho); los estados de después con las alumnas `cap2d-*`.
    test('Congelar: el formulario y los estados de después', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const c: { desde: string; hasta: string; tope: string } = JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).congelar;
      const page = await como(browser, info, `congela-${ancho}@prueba.mx`);
      const dia = (nombre: string) => page.getByRole('button', { name: new RegExp(`^${nombre}(,|$)`) }).filter({ visible: true });
      // En celular el resumen y el botón van fijos abajo (2026-12-05): además de la página entera, lo que se ve sin bajar
      // (`-vista`) y al final de la página (`-abajo`).
      const abajo = async (nombre: string) => {
        if (esComputadora(page)) return;
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(400);
        await fotoFija(page, `fidelidad/alumna/celular/2d-${nombre}-abajo.png`);
      };
      const vista = async (nombre: string) => {
        if (esComputadora(page)) return;
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(400);
        await fotoFija(page, `fidelidad/alumna/celular/2d-${nombre}-vista.png`);
      };
      await visit(page, '/congelar');
      await foto(page, 'congelar');
      await vista('congelar');
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await dia(c.desde).click();
      await foto(page, 'congelar-primero');
      await dia(c.tope).click({ force: true });
      await page.waitForTimeout(600);
      await foto(page, 'congelar-tope');
      await abajo('congelar-tope');
      await dia(c.hasta).click();
      await foto(page, 'congelar-listo');
      await abajo('congelar-listo');
      await vista('congelar-listo');
      let soltar = () => {};
      const espera = new Promise<void>((r) => (soltar = r));
      await page.route('**/congelar*', async (route) => {
        const r = route.request();
        if (r.method() !== 'POST' || !r.headers()['next-action']) return route.fallback();
        await espera;
        await route.continue({ postData: r.postData()!.replace(/"packageId":"[0-9a-f-]{36}"/, `"packageId":"${NO_EXISTE}"`) });
      });
      await page.getByRole('button', { name: 'Enviar solicitud' }).click();
      await expect(page.getByRole('button', { name: 'Enviando…' })).toBeVisible();
      await foto(page, 'congelar-enviando');
      soltar();
      await expect(page.getByRole('alert')).toBeVisible();
      await foto(page, 'congelar-falla');
      await abajo('congelar-falla');
      await page.unrouteAll();
      await page.getByRole('radio', { name: 'Otro' }).check({ force: true });
      await page.getByLabel('Cuéntanos en pocas palabras').fill('Tengo un viaje de trabajo y no sé cuándo regreso.');
      await foto(page, 'congelar-otro');
      await abajo('congelar-otro');
      await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
      await page.getByRole('button', { name: 'Enviar solicitud' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Solicitud enviada.' })).toBeVisible();
      await foto(page, 'congelar-enviada');
      await page.getByRole('button', { name: 'Retirar solicitud' }).click();
      await avisoQuieto(page);
      await foto(page, 'congelar-retirada');
      await vista('congelar-retirada');
      // Al tocar un día el aviso se cierra y el resumen queda a la vista (revisión del 2026-12-05, I1).
      await dia(c.desde).click();
      await expect(page.locator('[data-aviso]')).toHaveCount(0);
      await vista('congelar-retirada-toca');
      await page.close();

      const fila = JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).filaPaquete as string;
      for (const [correo, nombre, ruta] of [
        ['cap2d-revision@prueba.mx', 'revision', '/congelar'],
        ['cap2d-otro@prueba.mx', 'revision-otro', '/congelar'],
        ['cap2d-enpausa@prueba.mx', 'enpausa', '/congelar'],
        ['cap2d-aceptada@prueba.mx', 'aceptada', '/congelar'],
        ['cap2d-nosepudo@prueba.mx', 'nosepudo', '/congelar'],
        ['cap2d-terminada@prueba.mx', 'usada', '/congelar'],
        ['cap2d-usada@prueba.mx', 'usada-quitada', '/congelar'],
        ['cap2d-fila@prueba.mx', 'fila', `/congelar?paquete=${fila}`],
        ['cap2d-ilimitado@prueba.mx', 'ilimitado', '/congelar'],
        ['nunca@prueba.mx', 'sinpaq', '/congelar'],
      ]) {
        const p = await como(browser, info, correo);
        await visit(p, ruta);
        await foto(p, `congelar-${nombre}`);
        if (nombre === 'nosepudo') {
          await p.getByRole('button', { name: 'Pedir otras fechas' }).click();
          await foto(p, 'congelar-nosepudo-otra');
        }
        await p.close();
      }
    });

    // Decisiones del usuario del 2026-12-05: el boleto de Paquetes (y Mis clases) con dos a la vez y otro en fila, con los
    // dos en pausa hoy y por vencer con otro en fila; Mis clases en pausa y sin clases («Puedes reservar desde…»).
    test('Decisiones del 2026-12-05: el boleto con varios, en pausa y por vencer con fila; Mis clases en pausa sin clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      for (const [correo, nombre] of [
        ['cap2d-dosfila@prueba.mx', 'dosfila'],
        ['cap2d-dospausa@prueba.mx', 'dospausa'],
        [`cambiasigue-${ancho}@prueba.mx`, 'vence-fila'],
      ]) {
        const page = await como(browser, info, correo);
        await visit(page, '/paquetes');
        await foto(page, `paquetes-${nombre}`);
        await visit(page, '/mis-clases');
        await foto(page, `mis-clases-${nombre}`);
        await page.close();
      }
      const page = await como(browser, info, 'congela-pausa@prueba.mx');
      await visit(page, '/mis-clases');
      await expect(page.getByText(/^No tienes clases reservadas\. Puedes reservar desde /).filter({ visible: true })).toBeVisible();
      await foto(page, 'mis-clases-pausa-sin-clases');
      await page.close();
      // Más allá de los días abiertos: sin «Ver el horario» ni «Reservar otra clase» (I2, opción a, 2026-12-05).
      const lejos = await como(browser, info, 'congela-lejos@prueba.mx');
      await visit(lejos, '/mis-clases');
      await expect(lejos.getByText(/^No tienes clases reservadas\. Puedes reservar desde /).filter({ visible: true })).toBeVisible();
      await foto(lejos, 'mis-clases-pausa-lejos');
      await lejos.close();
    });

    // Tarea 15: Tu camino con 27 clases (`camino`), con una, sin ninguna y con 112; Todas mis clases antes y después de
    // «Ver meses anteriores»; la línea de Mis clases; la meta de 1 y la de 100 (sin cerrarlas: las comparten los anchos).
    test('Tu camino, Todas mis clases y la meta lograda', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      for (const [correo, nombre] of [
        ['camino@prueba.mx', 'camino'],
        ['cap2d-camino-una@prueba.mx', 'camino-una'],
        ['cap2d-camino-cero@prueba.mx', 'camino-cero'],
        ['cap2d-camino-todas@prueba.mx', 'camino-todas'],
      ]) {
        const page = await como(browser, info, correo);
        await visit(page, '/mis-clases/camino');
        await foto(page, nombre);
        if (nombre === 'camino') {
          await visit(page, '/mis-clases');
          await foto(page, 'camino-linea');
          await visit(page, '/mis-clases/camino/lista');
          await foto(page, 'lista');
          await page.getByRole('button', { name: 'Ver meses anteriores' }).click();
          // La foto de página entera saca la barra fija donde esté el desplazamiento: en la Red 49426192166 salió unos 95 px
          // más arriba o abajo, y aquí, desde arriba o desde el final, 9976 px distintos en la barra. Qué lo movía en la CI no
          // se midió (tras el clic, scrollY dio 848 en las cuatro corridas locales): se fija arriba, explícito, y sale igual.
          await page.evaluate(() => window.scrollTo(0, 0));
          await foto(page, 'lista-mas');
        }
        if (nombre === 'camino-cero') {
          await visit(page, '/mis-clases/camino/lista');
          await foto(page, 'lista-cero');
        }
        await page.close();
      }
      for (const [correo, nombre] of [
        ['cap2d-meta-primera@prueba.mx', 'meta-primera'],
        ['cap2d-meta-cien@prueba.mx', 'meta-cien'],
      ]) {
        const page = await como(browser, info, correo);
        await visit(page, '/mis-clases');
        await expect(page.getByRole('dialog')).toBeVisible();
        await foto(page, nombre);
        await page.close();
      }
    });

    // Repaso de fidelidad (C8): el boleto «Tu paquete» de Paquetes con su único paquete en pausa (`cap2d-pausada`); y con
    // dos a la vez y solo uno en pausa (`cap2d-unapausa`), que lo dice en su renglón (B2, D-63), en Paquetes y en Mis clases. Solo miran.
    test('Tu paquete en pausa, y con dos paquetes y uno solo en pausa', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const enPausa = /^En pausa · sigue el /;
      const una = await como(browser, info, 'cap2d-pausada@prueba.mx');
      await visit(una, '/paquetes');
      await expect(una.getByText(enPausa).filter({ visible: true }).first()).toBeVisible();
      await foto(una, 'paquetes-enpausa');
      await una.close();
      const dos = await como(browser, info, 'cap2d-unapausa@prueba.mx');
      await visit(dos, '/paquetes');
      await expect(dos.getByText(/^sigue el /).filter({ visible: true }).first()).toBeVisible();
      await foto(dos, 'paquetes-unapausa');
      await visit(dos, '/mis-clases');
      await expect(dos.getByText(/^En pausa/).filter({ visible: true }).first()).toBeVisible();
      await foto(dos, 'mis-clases-unapausa');
      await dos.close();
    });
  });
}
