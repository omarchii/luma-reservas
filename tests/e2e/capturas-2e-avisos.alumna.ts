import { expect, test, type Browser, type BrowserContextOptions, type Page, type TestInfo } from '@playwright/test';
import { ANCHOS, escribirCodigo, esComputadora, pedirCodigo, visit } from './alumna-helpers';
import { fotoFija } from './capturas-comun';

// Capturas de la campana en las cuatro pestañas y de la bandeja de computadora (2e-avisos, tarea 17), para compararlas
// con su dibujo (`_local-r4-compartidas.html`, pantallas 3, 4 y 7, y `_local-2f-pantallas.html`, `camp-pc`), y de Tus
// avisos (tarea 18: `avisos-cel` y `avpc-a` de `_local-2f-pantallas.html`), y de la campana en las hijas de Mis clases
// (`camino-*`, `lista-*` y `cong-*` de `_local-2d-pantallas.html`, con la campana «en fila»; quedan como `hija-*.png`). Solo con
// CAPTURAS=1: así el servidor también prepara las alumnas `cap2e-*` (scripts/e2e-prepare.ts), con los avisos del dibujo.
// Quedan en fidelidad/alumna/ (no va a git). Computadora a 1280 × 800, como la página del dibujo. CAP_PREFIJO antepone
// algo al nombre (p. ej. «antes-» para comparar con lo de antes de un cambio).
//
// Elegir qué me avisan (tarea 19: `elegir-cel` y `avpc-a` de `_local-2f-pantallas.html`, con los estados de `F_APP`)
// quedan como `2e-avisos-elegir-*.png`; en computadora, también a 1024 y 1440 (DESIGN_RULES §6).
//
// Se corre sola, con su propia base recién preparada (abrir la bandeja deja vistos los avisos de su alumna):
// CAPTURAS=1 E2E_PORT=3104 pnpm exec playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2e-avisos
// Cada captura sale con fotoFija (capturas-comun.ts), como la red de la base compartida (pnpm red alumna): sin animaciones
// y sin reloj. Las horas, las fechas, «hace N min», las cuentas regresivas (también su aro) y el saludo se escriben fijos en
// la imagen («12:00», «7 de diciembre», «1 h 30 min»):
// al compararla con el dibujo, esas letras no son las de la app.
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
  await fotoFija(page, `fidelidad/alumna/${ancho}/${antes}${PREFIJO}${nombre}.png`);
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
      // Como el dibujo: con clases tomadas («Ver todas mis clases» junto a la ✕, que va donde iba la campana: D-32) y con la pausa aceptada.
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

/**
 * Lo que dice este navegador de los avisos, para pintar cada estado de «En la app» (`F_APP` del dibujo). Va en
 * `addInitScript`: corre antes que la página.
 */
const APARATO = {
  // Con permiso y suscrito: `activo`.
  activo: () => {
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    navigator.serviceWorker.getRegistration = async () => ({ pushManager: { getSubscription: async () => ({ endpoint: 'https://push.ejemplo/x' }) } }) as unknown as ServiceWorkerRegistration;
  },
  // Nunca se le preguntó; si se le pregunta, dice que no: `preguntar`.
  preguntar: () => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    Notification.requestPermission = async () => 'denied';
  },
  bloqueado: () => {
    Object.defineProperty(Notification, 'permission', { get: () => 'denied' });
  },
  // Un iPhone sin LÜMA en su inicio: sin push.
  instalar: () => {
    delete (window as { PushManager?: unknown }).PushManager;
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' });
  },
  nodisp: () => {
    delete (window as { PushManager?: unknown }).PushManager;
  },
} as const;

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`capturas de Elegir qué me avisan (${ancho})`, () => {
    test('los estados de «En la app», los dos apagados y lo que no se guardó', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Otro ancho');
      // Computadora: con los avisos del dibujo en la bandeja (las hijas de Mis clases no la abren en computadora).
      const entrada = await como(browser, info, ancho === 'compu' ? 'cap2e-hijas-compu@prueba.mx' : 'cap2e-ninguno-cel@prueba.mx');
      const sesion = await entrada.context().storageState();
      await entrada.close();
      const compu = ancho === 'compu';
      const opciones: BrowserContextOptions = {
        storageState: sesion,
        viewport: compu ? { width: 1280, height: 800 } : info.project.use.viewport,
        userAgent: info.project.use.userAgent,
        baseURL: info.project.use.baseURL,
        isMobile: info.project.use.isMobile,
        hasTouch: info.project.use.hasTouch,
        deviceScaleFactor: 1,
      };
      const ruta = '/cuenta/avisos';
      const con = async (aparato: keyof typeof APARATO) => {
        const ctx = await browser.newContext(opciones);
        await ctx.addInitScript(APARATO[aparato]);
        const page = await ctx.newPage();
        await visit(page, ruta);
        await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
        return page;
      };
      const nombreApp = compu ? 'En esta computadora' : 'En la app';
      const toma = async (page: Page, nombre: string) => {
        await quieta(page);
        await fotoFija(page, `fidelidad/alumna/${compu ? 'computadora' : 'celular'}/2e-avisos-elegir-${PREFIJO}${nombre}.png`, { fullPage: !compu });
      };

      // Prendido en la cuenta, este aparato sin permiso: «todavía no · Activar aquí».
      const page = await con('preguntar');
      await expect(page.getByRole('button', { name: 'Activar aquí' })).toBeVisible();
      await toma(page, 'otroap');
      if (compu) {
        for (const w of [1024, 1440]) {
          await page.setViewportSize({ width: w, height: 900 });
          await toma(page, `otroap-${w}`);
        }
        await page.setViewportSize({ width: 1280, height: 800 });
        await visit(page, '/avisos');
        await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
        await toma(page, 'en-avisos');
      }
      // Guardando: las acciones se quedan esperando (en computadora también la de la bandeja); al soltarlas, se guarda apagado.
      // Next manda las acciones de una en una: después de soltarlas ya no se detiene ninguna (la de guardar puede ir detrás).
      const detenidas: (() => void)[] = [];
      let sueltas = false;
      const detener = () =>
        page.route('**/*', async (r) => {
          if (!sueltas && r.request().method() === 'POST' && r.request().headers()['next-action']) {
            await new Promise<void>((ok) => detenidas.push(ok));
            await r.continue();
          } else await r.fallback();
        });
      await detener();
      if (compu) {
        // Se detienen antes de abrir la página: así la bandeja siempre se queda cargando en la captura. Si se detenían
        // después, a veces la bandeja alcanzaba a cargar y la captura salía con la lista (pnpm red alumna).
        await visit(page, ruta);
        await expect(page.getByRole('switch', { name: 'Correo' })).toBeVisible();
      }
      const app = page.getByRole('switch', { name: nombreApp });
      await app.click();
      await expect(app).toHaveAttribute('aria-busy', 'true');
      await toma(page, 'guardando');
      sueltas = true;
      for (const ok of detenidas.splice(0)) ok();
      await expect(app).toBeEnabled();
      await page.unroute('**/*');
      // Apagado y sin permiso: al prenderlo se pide.
      await visit(page, ruta);
      await expect(page.getByText('Al prenderlo, tu navegador te pide permiso')).toBeVisible();
      await toma(page, 'preguntar');
      // Dijo que no.
      await app.click();
      await expect(page.getByText(/^No se prendieron porque dijiste que no/)).toBeVisible();
      await toma(page, 'dijono');
      // No se guardó (sin internet). En computadora, la bandeja de la izquierda carga sola (una acción): se espera a que llegue
      // antes de cortar el internet; si no, unas veces sale cargando y otras con «No pudimos cargar tus avisos».
      const bandeja = compu ? page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined) : null;
      await visit(page, ruta);
      await bandeja;
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      await page.context().setOffline(true);
      await page.getByRole('switch', { name: 'Correo' }).click();
      await expect(page.getByText('No pudimos guardar el cambio. Inténtalo de nuevo.')).toBeVisible();
      await toma(page, 'nosave');
      await page.context().setOffline(false);
      // Los dos apagados.
      await visit(page, ruta);
      await page.getByRole('switch', { name: 'Correo' }).click();
      await expect(page.getByText('Con los dos apagados, tus avisos solo quedan en la campana.')).toBeVisible();
      await toma(page, 'cero');
      await page.getByRole('switch', { name: 'Correo' }).click();
      await expect(page.getByRole('switch', { name: 'Correo' })).toHaveAttribute('aria-checked', 'true');
      // Que se guarde antes de cerrar (el interruptor cambia antes de que conteste el servidor).
      await expect(page.getByRole('switch', { name: 'Correo' })).toBeEnabled();
      await page.context().close();

      // Con permiso: prenderlo solo guarda la cuenta. Luego, prendido.
      const activo = await con('activo');
      const appActivo = activo.getByRole('switch', { name: nombreApp });
      await appActivo.click();
      await expect(appActivo).toHaveAttribute('aria-checked', 'true');
      await expect(appActivo).toBeEnabled();
      await visit(activo, ruta);
      await expect(appActivo).toHaveAttribute('aria-checked', 'true');
      await toma(activo, 'activo');
      if (compu) {
        await visit(activo, '/avisos');
        await expect(activo.getByRole('switch', { name: 'Correo' })).toBeVisible();
        await toma(activo, 'activo-en-avisos');
      }
      await activo.context().close();

      for (const aparato of compu ? (['bloqueado', 'nodisp'] as const) : (['bloqueado', 'instalar', 'nodisp'] as const)) {
        const p = await con(aparato);
        await toma(p, aparato);
        await p.context().close();
      }
    });
  });
}
