import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, casos, ESPERA_CEL, ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, OFERTA_SIN, OFERTA_VENCE, escribirCodigo, esComputadora, pedirCodigo, visit } from './alumna-helpers';
import { avisoSuelto, fotoFija, fotoFijaDe } from './capturas-comun';

// Capturas de las pantallas del 2e-espera, para compararlas con el dibujo (Ph2sLS… v4, `node herramientas\ver.cjs e1`).
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git). En computadora, a 1280 de ancho, como el dibujo.
//
// Se corre sola (`... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2e`).
// Casi solo mira: no toma lugares. Elena se anota en la clase llena y sale enseguida (queda como estaba); las demás
// acciones se cortan antes de llegar (`detenerAcciones`): Olga no toma ni suelta sus lugares (la ✕ solo se recuerda en
// la sesión del navegador de la prueba). Solo Yara (`cap2e-yatomado-<ancho>`, de e2e-prepare.ts con CAPTURAS) toma su
// lugar, en una clase que nadie más ve. Al pasar a la semana se guarda la vista de la alumna
// (`saveScheduleViewAction`): cada prueba regresa a «Ver el día» al final, para que Elena y Olga abran por día en las
// pruebas de la tarea 13. Así puede ir antes o después de las demás.
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(120_000);

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${ancho}/2e-${nombre}.png`);
  // Y bajada hasta el final, como «-abajo» en el dibujo: la barra de abajo es fija y en una sola captura larga tapa.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  await fotoFija(page, `fidelidad/alumna/${ancho}/2e-${nombre}-abajo.png`);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Abre por día el día de esa clase: recorre la tira de días hasta que la clase está en la lista. */
async function irAlDiaDe(page: Page, classId: string) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
  // Sin el «Verlo» del aviso que flota en el horario, que lleva a la misma clase en cualquier día.
  const clase = page.getByRole('main').locator(`a[href^="/clase/${classId}"]`).filter({ visible: true, hasNotText: /^Verlo$/ });
  for (let i = 0, n = await dias.count(); i < n; i++) {
    await dias.nth(i).click();
    // Hasta que la tira marca el día: antes, la lista todavía es la del día anterior.
    await expect(dias.nth(i)).toHaveAttribute('aria-pressed', 'true');
    if (await clase.count()) return;
  }
  throw new Error(`La clase ${classId} no está en la tira de días.`);
}

/** Regresa a «Ver el día» y espera a que la vista se guarde (la acción va sin esperar respuesta en la pantalla). */
async function volverAlDia(page: Page) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
    page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click(),
  ]);
}

/**
 * Solo computadora: la celda de su lista con el cursor encima (`.ln.pc.fxt button.pcw-c:hover`).
 * La semana es más alta que la ventana: para sacarla entera, Playwright mueve la página (o agranda la ventana) ya con el
 * cursor puesto, y el cursor, que no se mueve, quedaba sobre otra celda o sobre ninguna. Por eso la ventana se agranda
 * antes de poner el cursor, hasta que cabe toda la página, y se comprueba que sigue sobre la celda antes y después.
 */
async function fotoAlPasar(page: Page, nombre: RegExp, archivo: string) {
  if (!esComputadora(page)) return;
  const semana = page.getByRole('region', { name: 'Las clases de la semana' });
  const celda = semana.getByRole('link', { name: nombre }).filter({ visible: true }).first();
  const encima = () => celda.evaluate((e) => e.matches(':hover'));
  const vista = page.viewportSize()!;
  await page.setViewportSize({ width: vista.width, height: Math.max(vista.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await expect(semana).toBeInViewport({ ratio: 1 });
  await celda.hover();
  // La celda en carbón, con su transición ya terminada.
  await expect(celda).toHaveCSS('background-color', 'rgb(44, 44, 44)');
  await fotoFijaDe(semana, `fidelidad/alumna/computadora/2e-${archivo}.png`);
  expect(await encima(), 'el cursor sigue sobre la celda después de la foto').toBe(true);
  await page.mouse.move(0, 0);
  await page.setViewportSize(vista);
}

/**
 * La clase de la lista (tarea 10): en celular, la hoja; si no cabe, también bajada hasta el final dentro de la hoja.
 * En computadora, la columna derecha (con `foto`, que baja la página).
 */
async function fotoClase(page: Page, nombre: string) {
  if (esComputadora(page)) return foto(page, nombre);
  const hoja = page.getByRole('dialog');
  await expect(hoja).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  await fotoFija(page, `fidelidad/alumna/celular/2e-${nombre}.png`);
  if (await hoja.evaluate((e) => e.scrollHeight > e.clientHeight + 2)) {
    await hoja.evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await page.waitForTimeout(400);
    await fotoFija(page, `fidelidad/alumna/celular/2e-${nombre}-abajo.png`);
    await hoja.evaluate((e) => e.scrollTo(0, 0));
  }
}

/** La ventana «Se liberó tu lugar» (tarea 11), en los dos anchos; si no cabe, también bajada hasta el final dentro. */
async function fotoVentana(page: Page, nombre: string) {
  const ventana = page.getByRole('dialog');
  await expect(ventana).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${ancho}/2e-${nombre}.png`);
  if (await ventana.evaluate((e) => e.scrollHeight > e.clientHeight + 2)) {
    await ventana.evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await page.waitForTimeout(400);
    await fotoFija(page, `fidelidad/alumna/${ancho}/2e-${nombre}-abajo.png`);
    await ventana.evaluate((e) => e.scrollTo(0, 0));
  }
}

/** Donde se ve la clase: la hoja en celular, la columna derecha en computadora. */
const panelDe = (page: Page) => (esComputadora(page) ? page.getByRole('complementary', { name: 'Lista de espera' }) : page.getByRole('dialog'));

/**
 * Detiene las acciones (POST con `next-action`) hasta que se suelten: para ver «Anotándote…» y «Saliendo de la lista…».
 * `soltar('seguir')` las deja llegar; `soltar('cortar')` las corta como sin internet (la base no cambia).
 */
async function detenerAcciones(page: Page) {
  let abrir: (v: 'seguir' | 'cortar') => void = () => undefined;
  const puerta = new Promise<'seguir' | 'cortar'>((r) => (abrir = r));
  const ruta = '**/*';
  await page.route(ruta, async (route) => {
    const r = route.request();
    if (r.method() !== 'POST' || r.headers()['next-action'] === undefined) return route.fallback();
    if ((await puerta) === 'cortar') return route.abort('internetdisconnected');
    return route.fallback();
  });
  return async (v: 'seguir' | 'cortar') => {
    abrir(v);
    await page.waitForTimeout(300);
    await page.unroute(ruta);
  };
}

/** Solo computadora: la misma pantalla a 1024 y a 1440 (`2e-<nombre>-1024.png`), y de vuelta a 1280. */
async function fotoEnAnchos(page: Page, nombre: string) {
  if (!esComputadora(page)) return;
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await foto(page, `${nombre}-${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** Por semana, en la página donde está esa clase. */
async function irALaSemanaDe(page: Page, classId: string) {
  await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
  await expect(page.getByRole('main').locator(`a[href^="/clase/${classId}"]`).filter({ visible: true, hasNotText: /^Verlo$/ })).toBeVisible();
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`el horario con la lista de espera (${ancho})`, () => {
    test('Elena: una clase llena donde está anotada y otras llenas', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const c = casos(ancho);
      await visit(page, '/');
      await irAlDiaDe(page, c.anotada);
      await expect(page.getByRole('link', { name: /estás en la lista de espera$/ }).filter({ visible: true })).toBeVisible();
      await foto(page, 'horario-dia-espera');
      await irALaSemanaDe(page, c.anotada);
      await foto(page, 'horario-semana-espera');
      await fotoAlPasar(page, /estás en la lista de espera$/, 'semana-en-lista-al-pasar');
      await volverAlDia(page);
      await page.close();
    });

    test('Elena: la clase llena, estás en la lista y se acabó el tiempo', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const c = casos(ancho);
      const panel = panelDe(page);

      // Esta clase está llena: como abre, sin internet al anotarse y anotándote.
      await visit(page, `/clase/${c.llena}`);
      await expect(panel.getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await fotoClase(page, 'clase-llena');
      let soltar = await detenerAcciones(page);
      await panel.getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
      await expect(panel.getByRole('button', { name: 'Anotándote…' })).toBeVisible();
      await fotoClase(page, 'clase-llena-anotando');
      await soltar('cortar');
      await expect(panel.getByRole('alert')).toHaveText('No pudimos anotarte. Revisa tu internet e inténtalo otra vez.');
      await fotoClase(page, 'clase-llena-error');

      // Se anota de verdad: «Ya estás en la lista.»; después, sin internet al salir, saliendo, y sale (Elena queda como estaba).
      await panel.getByRole('button', { name: 'Anotarme en la lista de espera' }).click();
      await expect(panel.getByRole('heading', { name: 'Ya estás en la lista.' })).toBeVisible();
      await expect(page).toHaveURL(/\?anotada=1$/);
      await fotoClase(page, 'clase-lista-recien');
      soltar = await detenerAcciones(page);
      await panel.getByRole('button', { name: 'Salir de la lista' }).click();
      await expect(panel.getByRole('button', { name: 'Saliendo de la lista…' })).toBeVisible();
      await fotoClase(page, 'clase-lista-saliendo');
      await soltar('cortar');
      await expect(panel.getByRole('alert')).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await fotoClase(page, 'clase-lista-error');
      await panel.getByRole('button', { name: 'Salir de la lista' }).click();
      await expect(panel.getByRole('heading', { name: 'Esta clase está llena.' })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/clase/${c.llena}$`));

      // Estás en la lista, al volver y al llegar tarde al aviso para todas.
      await visit(page, `/clase/${c.anotada}`);
      await expect(panel.getByRole('heading', { name: 'Sigues en la lista.' })).toBeVisible();
      await fotoClase(page, 'clase-lista-sigues');
      await visit(page, `/clase/${c.anotada}?aviso=lugar`);
      await expect(panel.getByRole('heading', { name: 'Ese lugar ya lo tomaron.' })).toBeVisible();
      await fotoClase(page, 'clase-lista-tomaron');

      // Se acabó el tiempo, y anotándote otra vez (se corta: la tarea 13 usa esta clase como está).
      await visit(page, `/clase/${c.tiempo}`);
      await expect(panel.getByRole('heading', { name: 'Se acabó el tiempo.' })).toBeVisible();
      await fotoClase(page, 'clase-tiempo');
      soltar = await detenerAcciones(page);
      await panel.getByRole('button', { name: 'Anotarme otra vez' }).click();
      await expect(panel.getByRole('button', { name: 'Anotándote…' })).toBeVisible();
      await fotoClase(page, 'clase-tiempo-anotando');
      await soltar('cortar');
      await page.close();
    });

    test('Olga: su lugar liberado', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const c = casos(ancho);
      const ventana = page.getByRole('dialog');

      // Al abrir la app, la ventana (tarea 11): tiene dos a la vez. Tomando y sin internet: se corta, Olga no toma nada.
      await visit(page, '/');
      await expect(ventana.getByRole('heading', { name: 'Se liberó tu lugar.' })).toBeVisible();
      await expect(ventana.getByText('Lista de espera · 1 de 2')).toBeVisible();
      await fotoVentana(page, 'oferta-aviso-dos');
      let soltar = await detenerAcciones(page);
      await ventana.getByRole('button', { name: 'Tomar mi lugar' }).click();
      await expect(ventana.getByRole('button', { name: 'Tomando tu lugar…' })).toBeVisible();
      // La rueda de «…ando» quieta en la foto (Red de la tanda 3, inesperada 2): no gira, ni antes de la foto.
      expect(await ventana.locator('.animate-spin').evaluate((r) => [getComputedStyle(r).animationName, r.getAnimations().length])).toEqual(['none', 0]);
      await fotoVentana(page, 'oferta-tomando');
      await soltar('cortar');
      await expect(ventana.getByRole('alert')).toHaveText('No pudimos tomar tu lugar. Revisa tu internet e inténtalo otra vez.');
      await fotoVentana(page, 'oferta-sin-internet');

      // La ✕ no suelta nada: sale la segunda y, al cerrarla, sale el aviso que flota (D-63).
      await ventana.getByRole('button', { name: 'Cerrar' }).click();
      await expect(ventana.getByText('Lista de espera', { exact: true })).toBeVisible();
      await fotoVentana(page, 'oferta-aviso-segunda');
      await ventana.getByRole('button', { name: 'Cerrar' }).click();
      await expect(ventana).toHaveCount(0);
      const aviso = page.locator('[data-aviso-oferta]');
      await expect(aviso).toContainText('Te esperan 2 lugares');
      // Se queda mientras el cursor está encima: se avisa sin mover el de verdad, para que el botón no salga «al pasar».
      await aviso.dispatchEvent('pointerover');
      await foto(page, 'oferta-flota-dos');
      // Se va antes de las fotos que siguen, que son del horario: se suelta su cuenta (y el puntero de arriba).
      await avisoSuelto(page);
      await expect(aviso).toHaveCount(0, { timeout: 15_000 });

      await irAlDiaDe(page, c.oferta);
      await expect(page.getByRole('link', { name: /tu lugar te espera$/ }).filter({ visible: true }).first()).toBeVisible();
      await foto(page, 'horario-dia-oferta');
      await irALaSemanaDe(page, c.oferta);
      await foto(page, 'horario-semana-oferta');
      // DESIGN_RULES §6: también a 1024 y 1440, donde el ícono de «Te espera» entra o sale según el ancho de la celda.
      await fotoEnAnchos(page, 'horario-semana-oferta');
      await fotoAlPasar(page, /tu lugar te espera$/, 'semana-te-espera-al-pasar');
      await volverAlDia(page);

      // En la clase: la ventana encima y, arriba del horario, el renglón de la otra. «No lo quiero» se corta.
      await visit(page, `/clase/${c.oferta}`);
      await expect(ventana.getByRole('heading', { name: 'Se liberó tu lugar.' })).toBeVisible();
      await fotoVentana(page, 'oferta-clase');
      soltar = await detenerAcciones(page);
      await ventana.getByRole('button', { name: 'No lo quiero' }).click();
      await expect(ventana.getByRole('button', { name: 'Saliendo de la lista…' })).toBeVisible();
      await fotoVentana(page, 'oferta-soltando');
      await soltar('cortar');
      await expect(ventana.getByRole('alert')).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await fotoVentana(page, 'oferta-soltar-error');
      await page.close();
    });

    test('Elena: la lista en Mis clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });

      // En su propio bloque, debajo de sus reservas (tarea 12). Está en la lista de dos clases.
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: 'Lista de espera' }).filter({ visible: true })).toBeVisible();
      await foto(page, 'mis-clases-lista');

      // «Salir» cargando y sin internet: se corta, Elena sigue en las dos listas (las usa la tarea 13).
      const salir = page.getByRole('button', { name: /^Salir de la lista de espera/ }).filter({ visible: true }).first();
      const soltar = await detenerAcciones(page);
      await salir.click();
      await expect(page.getByText('Saliendo…').filter({ visible: true })).toBeVisible();
      await foto(page, 'mis-clases-saliendo');
      await soltar('cortar');
      await expect(page.getByRole('main').getByRole('alert').filter({ visible: true })).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await foto(page, 'mis-clases-salir-error');
      await page.close();
    });

    test('Olga: su lugar liberado en Mis clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });

      // Arriba de todo, una tarjeta por lugar (G14); el aviso al abrir la app no sale aquí (lectura 26).
      await visit(page, '/mis-clases');
      await expect(page.getByRole('heading', { name: /^Se liberó tu lugar/ }).filter({ visible: true })).toHaveCount(2);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await foto(page, 'mis-clases-oferta');

      // «Tomar mi lugar» y «No lo quiero», cargando y sin internet: se cortan, Olga no toma ni suelta nada.
      let soltar = await detenerAcciones(page);
      await page.getByRole('button', { name: /^Tomar mi lugar/ }).filter({ visible: true }).first().click();
      await expect(page.getByRole('button', { name: 'Tomando…' }).filter({ visible: true })).toBeVisible();
      await foto(page, 'mis-clases-tomando');
      await soltar('cortar');
      await expect(page.getByRole('main').getByRole('alert').filter({ visible: true })).toHaveText('No pudimos tomar tu lugar. Revisa tu internet e inténtalo otra vez.');
      await foto(page, 'mis-clases-tomar-error');
      soltar = await detenerAcciones(page);
      await page.getByRole('button', { name: /^No lo quiero/ }).filter({ visible: true }).first().click();
      await expect(page.getByText('Saliendo…').filter({ visible: true })).toBeVisible();
      await foto(page, 'mis-clases-soltando');
      await soltar('cortar');
      await page.close();
    });

    // G23 con la salida B (2026-12-05): Inés, con su lugar liberado y sin clases para ese día. Solo mira.
    test('Inés: su lugar liberado sin clases en Mis clases', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Una vez por ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: OFERTA_SIN, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      await visit(page, '/mis-clases');
      await expect(page.getByText('Ya no te quedan clases.').filter({ visible: true })).toBeVisible();
      await foto(page, 't12-ines-sinclase');
      await fotoEnAnchos(page, 't12-ines-sinclase');
      await page.close();
    });

    // Irene: la frase en dos renglones y, con «No lo quiero» sin internet (se corta: no suelta nada), el aviso de fallo.
    test('Irene: sin clases en dos renglones y el aviso de fallo', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto || ancho !== 'compu', 'Solo el boleto de computadora');
      const page = await browser.newPage({ storageState: OFERTA_VENCE, viewport: { width: 1280, height: 900 }, baseURL: info.project.use.baseURL });
      await visit(page, '/mis-clases');
      await expect(page.getByText('Tu paquete vence antes de esta clase.').filter({ visible: true })).toBeVisible();
      await foto(page, 't12-irene-vence');
      await fotoEnAnchos(page, 't12-irene-vence');
      const soltar = await detenerAcciones(page);
      await page.getByRole('button', { name: /^No lo quiero/ }).filter({ visible: true }).click();
      await soltar('cortar');
      await expect(page.getByRole('main').getByRole('alert').filter({ visible: true })).toHaveText('No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.');
      await foto(page, 't12-irene-vence-fallo');
      await fotoEnAnchos(page, 't12-irene-vence-fallo');
      await page.close();
    });

    // D-56: Yara toma su lugar en otra pestaña y aquí dice «No lo quiero»: la ventana se queda con «Ya tomaste este
    // lugar», sin reloj y con un solo botón. Tiene su propia alumna por ancho (toma el lugar de verdad).
    test('Yara: «Ya tomaste este lugar»', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const context = await browser.newContext({ viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const page = await context.newPage();
      await visit(page, '/entrar');
      await pedirCodigo(page, `cap2e-yatomado-${ancho}@prueba.mx`);
      await escribirCodigo(page);
      const ventana = page.getByRole('dialog', { name: /Se liberó tu/ });
      await expect(ventana).toBeVisible({ timeout: 45_000 });

      const otra = await context.newPage();
      await visit(otra, '/');
      await otra.getByRole('dialog').getByRole('button', { name: 'Tomar mi lugar' }).click();
      // La primera vez que esta máquina abre «hecha», el servidor la compila.
      await expect(otra).toHaveURL(/\/hecha$/, { timeout: 45_000 });
      await otra.close();

      await ventana.getByRole('button', { name: 'No lo quiero' }).click();
      await expect(ventana.getByRole('status').filter({ hasText: 'Ya tomaste este lugar.' })).toBeVisible();
      await expect(ventana.getByRole('link', { name: 'Ver en Mis clases' })).toBeVisible();
      await fotoVentana(page, 'oferta-ya-tomado');
      await context.close();
    });
  });
}
