import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { ANCHOS, escribirCodigo, esComputadora, pedirCodigo, visit } from './alumna-helpers';

// Capturas de la campana en las cuatro pestañas y de la bandeja de computadora (2e-avisos, tarea 17), para compararlas
// con su dibujo (`_local-r4-compartidas.html`, pantallas 3, 4 y 7, y `_local-2f-pantallas.html`, `camp-pc`), y de Tus
// avisos (tarea 18: `avisos-cel` y `avpc-a` de `_local-2f-pantallas.html`), y de la campana en las hijas de Mis clases
// (`camino-*`, `lista-*` y `cong-*` de `_local-2d-pantallas.html`, con la campana «en fila»; quedan como `hija-*.png`). Solo con
// CAPTURAS=1: así el servidor también prepara las alumnas `cap2e-*` (scripts/e2e-prepare.ts), con los avisos del dibujo.
// Quedan en fidelidad/alumna/ (no va a git). Computadora a 1280 × 800, como la página del dibujo. CAP_PREFIJO antepone
// algo al nombre (p. ej. «antes-» para comparar con lo de antes de un cambio).
//
// Se corre sola, con su propia base recién preparada (abrir la bandeja deja vistos los avisos de su alumna):
// CAPTURAS=1 E2E_PORT=3104 pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2e-avisos
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

const PREFIJO = process.env.CAP_PREFIJO ?? '';

async function quieta(page: Page) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
}

async function foto(page: Page, nombre: string, esperar = true, antes = '2e-avisos-') {
  if (esperar) await quieta(page);
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/${antes}${PREFIJO}${nombre}.png` });
}

/** Lo de hasta abajo (la captura completa deja la barra fija a media página): para ver que no quede hueco. */
async function fotoAbajo(page: Page, nombre: string) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await foto(page, nombre, false);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Una página nueva con la alumna adentro (entra con su código), al ancho del proyecto (1280 × 800 en computadora). */
async function como(browser: Browser, info: TestInfo, correo: string) {
  const compu = info.project.name === 'alumna-computadora';
  const page = await browser.newPage({
    viewport: compu ? { width: 1280, height: 800 } : info.project.use.viewport,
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

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`capturas del 2e-avisos (${ancho})`, () => {
    test('la campana en las cuatro pestañas y la bandeja', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      const page = await como(browser, info, `cap2e-${ancho}@prueba.mx`);
      for (const [ruta, nombre] of [
        ['/', 'reservar'],
        ['/mis-clases', 'mis-clases'],
        ['/paquetes', 'paquetes'],
        ['/cuenta', 'cuenta'],
      ]) {
        await visit(page, ruta);
        await foto(page, nombre);
      }
      if (ancho === 'cel' || PREFIJO) return;

      // Cargando: la acción de la bandeja se queda esperando (el esqueleto sale después del primer segundo); luego se
      // corta, y sale el error.
      await visit(page, '/');
      let soltar: (() => void) | null = null;
      // Solo la primera acción (la de la bandeja); las demás siguen su camino.
      let retenida = false;
      await page.route('**/*', async (route) => {
        const r = route.request();
        if (!retenida && r.method() === 'POST' && r.headers()['next-action']) {
          retenida = true;
          await new Promise<void>((ok) => (soltar = ok));
          await route.abort();
        } else await route.fallback();
      });
      await page.getByRole('button', { name: /^Tus avisos/ }).click();
      await expect(page.getByText('Cargando tus avisos…')).toBeAttached();
      await page.waitForTimeout(400);
      await foto(page, 'bandeja-cargando', false);
      (soltar as (() => void) | null)?.();
      await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus avisos.' })).toBeVisible();
      await foto(page, 'bandeja-error');
      await page.unroute('**/*');

      // Con dos nuevos (la primera vez que se abre de verdad: después ya quedan vistos).
      await page.keyboard.press('Escape');
      await visit(page, '/');
      await page.getByRole('button', { name: /^Tus avisos/ }).click();
      await expect(page.getByRole('dialog', { name: 'Tus avisos' }).getByRole('region', { name: 'Nuevos' })).toBeVisible();
      await foto(page, 'bandeja-nuevos');
      // Al pasar el cursor por la campana cerrada (arena) y la campana abierta (carbón) ya salen en las de arriba.
      await page.close();
    });
  });
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`capturas de Tus avisos (${ancho})`, () => {
    test('con dos nuevos, todo visto, ninguno, cargando y con error', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      // Su propia alumna: la de la campana ya dejó vistos los suyos en computadora.
      const page = await como(browser, info, `cap2e-pagina-${ancho}@prueba.mx`);

      if (ancho === 'cel') {
        // Cargando: las acciones se quedan esperando (el esqueleto sale después del primer segundo); al cortarlas, el
        // error. Cortarlas antes de llegar al servidor no marca nada: después sigue con sus dos nuevos.
        const detenidas: (() => void)[] = [];
        await page.route('**/*', async (route) => {
          const r = route.request();
          if (r.method() === 'POST' && r.headers()['next-action']) {
            await new Promise<void>((ok) => detenidas.push(ok));
            await route.abort();
          } else await route.fallback();
        });
        await visit(page, '/avisos');
        await expect(page.getByText('Cargando tus avisos…')).toBeAttached();
        await foto(page, 'pagina-cargando');
        for (const soltar of detenidas.splice(0)) soltar();
        await expect(page.getByRole('alert').filter({ hasText: 'No pudimos cargar tus avisos.' })).toBeVisible();
        await foto(page, 'pagina-error');
        await page.unroute('**/*');
      }

      // Con dos nuevos (la primera vez que se abre de verdad: después ya quedan vistos). «-abajo»: sin hueco abajo.
      await visit(page, '/avisos');
      await expect(page.getByRole('main').getByRole('region', { name: 'Nuevos' })).toBeVisible();
      await foto(page, 'pagina-nuevos');
      await fotoAbajo(page, 'pagina-nuevos-abajo');
      if (ancho === 'compu') {
        // La campana del título conserva su punto mientras la página dice «2 nuevos», y su panel enseña lo mismo.
        await page.getByRole('button', { name: /^Tus avisos/ }).click();
        await expect(page.getByRole('dialog', { name: 'Tus avisos' }).getByRole('region', { name: 'Nuevos' })).toBeVisible();
        await foto(page, 'pagina-nuevos-campana-abierta');
        await page.keyboard.press('Escape');
      }
      await visit(page, '/avisos');
      await expect(page.getByRole('main').getByRole('region', { name: 'Ya los viste' })).toBeVisible();
      await foto(page, 'pagina-vistos');
      await fotoAbajo(page, 'pagina-vistos-abajo');
      await page.close();

      if (ancho === 'cel') {
        const otra = await como(browser, info, 'cap2e-ninguno-cel@prueba.mx');
        await visit(otra, '/avisos');
        await expect(otra.getByText('Aquí llegan tus avisos.')).toBeVisible();
        await foto(otra, 'pagina-ninguno');
        await otra.close();
      }
    });
  });
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`capturas de la campana en las hijas de Mis clases (${ancho})`, () => {
    test('Tu camino, Todas mis clases y Congelar', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      // Con avisos nuevos (el punto), sin clases tomadas y con su paquete para pedir la pausa. Su propia alumna: la de
      // la campana deja vistos sus avisos al abrir la bandeja en computadora.
      const page = await como(browser, info, `cap2e-hijas-${ancho}@prueba.mx`);
      for (const [ruta, nombre] of [
        ['/mis-clases/camino', 'camino-cero'],
        ['/mis-clases/camino/lista', 'lista-cero'],
        ['/congelar', 'congelar'],
      ]) {
        await visit(page, ruta);
        await foto(page, nombre, true, 'hija-');
      }
      if (ancho === 'cel') {
        // D1: con el motivo y los días elegidos, toca la campana y regresa con la ✕; lo elegido sigue ahí.
        await page.getByRole('radio', { name: 'Viaje' }).check({ force: true });
        const dias = page.locator('button[aria-pressed]:not([disabled]):not([aria-disabled])').filter({ visible: true });
        await dias.nth(2).click();
        await dias.nth(6).click();
        await page.getByRole('link', { name: /^Tus avisos/ }).click();
        await expect(page).toHaveURL(/\/avisos$/);
        await page.getByRole('button', { name: 'Cerrar tus avisos' }).click();
        await expect(page).toHaveURL(/\/congelar$/);
        await expect(page.getByRole('radio', { name: 'Viaje' })).toBeChecked();
        await foto(page, 'congelar-tras-avisos', true, 'hija-');
      }
      await page.close();
      // Como el dibujo: con clases tomadas («Ver todas mis clases» junto a la campana) y con la pausa aceptada.
      const todas = await como(browser, info, 'cap2d-camino-todas@prueba.mx');
      await visit(todas, '/mis-clases/camino');
      await foto(todas, 'camino', true, 'hija-');
      await visit(todas, '/mis-clases/camino/lista');
      await foto(todas, 'lista', true, 'hija-');
      await todas.close();
      const pausa = await como(browser, info, 'cap2d-aceptada@prueba.mx');
      await visit(pausa, '/congelar');
      await foto(pausa, 'congelar-pausa', true, 'hija-');
      await pausa.close();
    });
  });
}
