import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Locator, type Page, type Response, type Route, type TestInfo } from '@playwright/test';
import type { DatosEscenaCompra } from '../../scripts/e2e-datos-escena-compra';
import { esComputadora, ready, visit } from './alumna-helpers';
import { avisoSuelto, fotoFija } from './capturas-comun';

/*
 * Las fotos de la Red de la compra de la alumna (T9 del plan de las pantallas de la compra): una por estado aprobado, con la
 * escena del dibujo (scripts/e2e-datos-escena-compra.ts), para la Red y para compararlas con el dibujo (partes n, o, p, r y u).
 * Solo con CAPTURAS=1 y E2E_ESCENA_COMPRA=1 (la Red las pone; red-filas.cjs las corre solas). Quedan en
 * `fidelidad/alumna/<celular|computadora>/compra-<estado>-<ancho>.png` (no van a git).
 *
 * - **Cuentas.** Solo las de `foto` de la escena, con su contraseña (no gastan códigos). Ninguna foto deja una cuenta cambiada
 *   para otra: lo que mandaría algo al servidor («Continuar», «Pagar», «Comprar») se corta o se queda colgado antes de salir,
 *   menos «La clase se llenó.» y «Ya no se puede reservar.», que el servidor rechaza sin crear nada. Las únicas que dejan
 *   rastro, en cuentas que ninguna otra foto necesita igual: Elegir lugar «terminado» anota como visto el aviso de sin clases
 *   de `terminado-computadora` (ese aviso se fotografía con `terminado-telefono`, sin anotarlo), y
 *   «Se acabó el tiempo.» cierra el lugar. Los avisos se abren sin dejarlos vistos (`sinMarcarVistos`).
 * - **Lo que caduca va primero.** El lugar de `porPagarConLugar` dura 20 minutos desde la siembra y las compras abiertas, unos
 *   50, y el proyecto de computadora corre después del de teléfono. Por eso todo lo que depende de ese tiempo sale del proyecto
 *   de teléfono, en todos sus anchos (los de computadora, con una ventana de computadora), y al principio.
 * - **Los relojes** salen con el número del dibujo (R11): 8:47 y 1:48, y en el horario y Elegir lugar 6:12 y 1:48. Se fija la
 *   hora de la página (`page.clock`) donde al lugar le falta eso: es el reloj de la app, no un número escrito encima.
 * - **Las que faltan.** Las fotos cuya cuenta no trae todavía la escena se saltan con su nombre (`FALTA`).
 */
test.skip(!process.env.CAPTURAS || process.env.E2E_ESCENA_COMPRA !== '1', 'Solo con CAPTURAS=1 y E2E_ESCENA_COMPRA=1 (la Red las pone)');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(240_000);

/** `CONTRASENA_ESCENA_COMPRA` de la escena (aquí escrita: importarla cargaría la base y los servicios en la prueba). */
const CLAVE = 'Reformer2026';
const ALTOS: Record<number, number> = { 360: 800, 390: 844, 600: 1024, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
/** Los dos de siempre. */
const DOS = [390, 1280];
const TRES = [390, 768, 1280];
const CENTRADOS = [390, 768, 1024, 1280, 1440];

const escena = () => JSON.parse(readFileSync('tests/e2e/fixtures/escena-compra.json', 'utf8')) as DatosEscenaCompra;
const FALTA = (clave: string) => `La escena no trae la cuenta «${clave}».`;
const enTelefono = (info: TestInfo) => info.project.name === 'alumna-telefono';

/* ---------- La ventana y la sesión ---------- */

type Sesion = Awaited<ReturnType<ReturnType<Page['context']>['storageState']>>;
/** Se entra una vez por cuenta; las demás ventanas abren ya adentro. */
const sesiones = new Map<string, Sesion>();

/** Una ventana de celular y tableta (menos de 1024) o de computadora, sea cual sea el proyecto. */
async function ventana(browser: Browser, info: TestInfo, ancho: number, storageState?: Sesion): Promise<Page> {
  const compu = ancho >= 1024;
  const { userAgent, baseURL } = info.project.use;
  const page = await browser.newPage({
    viewport: { width: ancho, height: ALTOS[ancho] },
    // Una ventana de computadora en el proyecto de teléfono lleva el de siempre de Chromium.
    userAgent: compu === enTelefono(info) ? undefined : userAgent,
    baseURL,
    isMobile: !compu,
    hasTouch: !compu,
    deviceScaleFactor: 1,
    storageState,
    // Con el service worker, lo que él pide no pasa por `page.route` (la foto que deja una página sin contestar no se podría armar).
    serviceWorkers: 'block',
  });
  // Lo que no aparece falla pronto, no a los cuatro minutos de la prueba.
  page.setDefaultTimeout(30_000);
  // Las invitaciones de la primera reserva («Pon LÜMA en tu inicio» y el recordatorio) no son de la compra.
  await page.addInitScript(() => {
    localStorage.setItem('luma-alumna-recordatorio', '1');
    localStorage.setItem('luma-alumna-instalar', '1');
  });
  return page;
}

async function adentro(browser: Browser, info: TestInfo, ancho: number, email: string): Promise<Page> {
  let sesion = sesiones.get(email);
  if (!sesion) {
    const page = await ventana(browser, info, ancho);
    // Al entrar llega al Horario, que pregunta por su lugar apartado y cierra el que ya pasó de su hora: esa pregunta no llega
    // (entrar sí), para que la foto halle la cuenta como la dejó la siembra. Se corta por la dirección de la acción, no por la
    // de la página, y la ventana se cierra con la ruta puesta: si se quitaba antes, una pregunta que salía tarde (al hidratar
    // despacio, o al recargar tras no tener respuesta) sí llegaba y cerraba el lugar antes de la foto (H-RED: la de
    // «Se acabó el tiempo» de computadora en la Red 50932857049).
    await page.route('**/*', async (route) => {
      if (!esAccion(route) || new URL(route.request().url()).pathname.startsWith('/entrar')) return route.fallback();
      return route.abort();
    });
    await visit(page, '/entrar');
    await page.getByLabel('Tu correo').fill(email);
    await page.getByLabel('Tu contraseña', { exact: true }).fill(CLAVE);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/entrar'));
    await ready(page);
    sesion = await page.context().storageState();
    sesiones.set(email, sesion);
    await page.close();
  }
  return ventana(browser, info, ancho, sesion);
}

/* ---------- La foto ---------- */

/** Termina todo lo que se mueve, también lo del shadow root de NumberFlow. Lo que no acaba nunca lo detiene `fotoFija`. */
async function todoQuieto(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      const todas: Animation[] = [...document.getAnimations()];
      for (const e of document.querySelectorAll('*')) if (e.shadowRoot) todas.push(...e.shadowRoot.getAnimations());
      const pendientes = todas.filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity));
      if (!pendientes.length) break;
      await Promise.all(pendientes.map((a) => a.finished.catch(() => undefined)));
    }
  });
}

/**
 * `fotoFija` escribe fijo lo que cambia con la corrida (`sinReloj`): los relojes en «30:00» y «Hoy, 10:00 AM» en «12:00 PM».
 * En la compra eso es justo lo que se compara, y aquí ya no cambia: el reloj va con la hora de la página fija y la hora es la
 * de su clase. Para que no los toque, sin que nada cambie a la vista: el reloj deja de decir `role="timer"` y el texto de
 * «día, hora» se parte en dos pedazos (y «Hace 5 min», para que no pase a «Hace 1 min»). Lo único que sí cambia con la corrida es «Te lo guardamos hasta las …» (la oferta
 * se cuenta desde la siembra): va con la hora del dibujo, 9:20 AM.
 */
async function conSusHoras(page: Page) {
  await page.evaluate(() => {
    const partir = () => {
      const nodos: Text[] = [];
      const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = recorrido.nextNode(); n; n = recorrido.nextNode()) nodos.push(n as Text);
      for (const n of nodos) {
        const m = /(?:\b(?:[Hh]oy|[Aa]yer|(?:Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d{1,2} [a-z]{3}), |\b(?:[Hh]oy|[Aa]yer) a las? )(?=\d{1,2}:\d{2})/.exec(n.data);
        if (m) n.splitText(m.index + m[0].length);
        // «Hace 5 min» y «Hace 2 h» de los avisos: la hora de la página es la de la siembra, así que dicen lo que trae cada aviso.
        const h = /\b[Hh]ace (?=\d+ (?:min|h)\b)/.exec(n.data);
        if (h) n.splitText(h.index + h[0].length);
      }
    };
    for (const r of document.querySelectorAll('[role="timer"]')) r.removeAttribute('role');
    partir();
    // Si la app vuelve a pintar esos textos antes de la foto, los nodos llegan enteros y `sinReloj` los dejaba en «Hace 1 min»:
    // en Tus avisos (celular, con `next dev` y su doble montaje) el número de nuevos llega en una segunda respuesta y la bandeja
    // se monta otra vez (`key={vuelta}`, avisos-pagina.tsx). Se parten otra vez, antes que el vigilante de `sinReloj` (este se
    // pone primero). Las fotos de los avisos además esperan ese segundo montaje (`accionesQuietas`).
    const w = window as typeof window & { __susHoras?: MutationObserver };
    w.__susHoras = new MutationObserver(partir);
    w.__susHoras.observe(document.body, { subtree: true, childList: true, characterData: true });
    for (const e of document.querySelectorAll('span, p')) {
      if (!e.childElementCount && /^Te lo guardamos hasta las? \d/.test(e.textContent ?? '')) e.textContent = 'Te lo guardamos hasta las 9:20 AM';
    }
  });
}

type Opciones = {
  /** El cursor se queda donde está («al pasar el cursor»). */
  cursor?: boolean;
};

async function foto(page: Page, nombre: string, { cursor }: Opciones = {}) {
  if (!cursor) {
    await page.mouse.move(0, 0);
    // Un toque pudo bajar la página: el dibujo la enseña desde arriba.
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await todoQuieto(page);
  await conSusHoras(page);
  const lado = esComputadora(page) ? 'computadora' : 'celular';
  await fotoFija(page, `fidelidad/alumna/${lado}/compra-${nombre}-${page.viewportSize()!.width}.png`);
  await page.evaluate(() => (window as typeof window & { __susHoras?: MutationObserver }).__susHoras?.disconnect());
}

type Pedido = {
  nombre: string;
  cuenta: string;
  /** Adónde va, o cómo se llega. */
  va: string | ((page: Page) => Promise<void>);
  /** Con el tiempo del lugar en este número de segundos. */
  reloj?: number;
  /** Después de llegar: lo que se toca o se espera. */
  hace?: (page: Page) => Promise<void>;
  /** Lo que tiene que verse en cada ancho: sin esto no hay foto. */
  ve: (page: Page) => Locator;
  /** `ve` tiene que seguir a la vista ya tomada la foto, sin esperar: lo que se volvió a montar no deja una foto vacía en verde. */
  sigue?: boolean;
  anchos: number[];
  /** Depende del tiempo de la siembra: todos sus anchos salen del proyecto de teléfono. */
  caduca?: boolean;
  /** Se arma otra vez en cada ancho (sin internet no llegarían las imágenes de otro tamaño). */
  cadaAncho?: boolean;
  opciones?: Opciones;
};

/** Los anchos de este proyecto, partidos por ventana: los de celular y tableta, y los de computadora. */
function tandas(info: TestInfo, p: Pick<Pedido, 'anchos' | 'caduca' | 'cadaAncho'>): number[][] {
  const cel = p.anchos.filter((w) => w < 1024);
  const compu = p.anchos.filter((w) => w >= 1024);
  const mios = p.caduca ? (enTelefono(info) ? [cel, compu] : []) : enTelefono(info) ? [cel] : [compu];
  return (p.cadaAncho ? mios.flat().map((w) => [w]) : mios).filter((t) => t.length > 0);
}

/** Abre, fija el reloj, toca, comprueba y toma cada ancho. */
async function toma(browser: Browser, info: TestInfo, p: Pedido) {
  const { email } = escena().cuentas[p.cuenta];
  for (const anchos of tandas(info, p)) {
    const page = await adentro(browser, info, anchos[0], email);
    const t0 = Date.now();
    // La hora de la página, quieta; sus temporizadores siguen corriendo.
    if (p.reloj !== undefined) await page.clock.setFixedTime(t0);
    if (typeof p.va === 'string') await visit(page, p.va);
    else await p.va(page);
    if (p.reloj !== undefined) await ponReloj(page, t0, p.reloj);
    await p.hace?.(page);
    for (const w of anchos) {
      await page.setViewportSize({ width: w, height: ALTOS[w] });
      await expect(p.ve(page).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
      await foto(page, p.nombre, p.opciones);
      if (p.sigue) expect(await p.ve(page).filter({ visible: true }).first().isVisible(), `${p.nombre}: se fue de la vista al tomar la foto`).toBe(true);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
}

/** Una prueba por foto. Se salta si no hay nada que tomar en este proyecto o si la escena no trae su cuenta. */
function fotos(titulo: string, cuenta: string, de: (e: DatosEscenaCompra) => Omit<Pedido, 'cuenta'>) {
  test(titulo, async ({ browser }, info) => {
    const e = escena();
    test.skip(!e.cuentas[cuenta], FALTA(cuenta));
    const p = { ...de(e), cuenta };
    test.skip(!tandas(info, p).length, 'Sus anchos salen del otro proyecto');
    await toma(browser, info, p);
  });
}

/* ---------- El reloj de su lugar ---------- */

const mmss = (seg: number) => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`;

/**
 * Lleva la hora de la página adonde al lugar le faltan `seg` segundos, y espera a que el reloj de la app lo diga. La cuenta
 * sale de lo que enseña, que es la del servidor (`useHoraServidor`). Cada reloj de la página toma esa hora por su cuenta, con
 * milésimas de diferencia: si caen a los lados de un segundo dicen uno 1:48 y otro 1:49, y medio segundo los junta.
 */
async function ponReloj(page: Page, t0: number, seg: number) {
  const relojes = page.getByRole('timer').filter({ visible: true });
  await expect(relojes.first()).toHaveText(/\d+:\d{2}/);
  const [, min, s] = /(\d+):(\d{2})/.exec((await relojes.first().textContent())!)!;
  const hora = t0 + (Number(min) * 60 + Number(s) - seg) * 1000;
  const ajustes = [0, 500, -500];
  let vuelta = 0;
  await expect(async () => {
    await page.clock.setFixedTime(hora + ajustes[vuelta++ % ajustes.length]);
    for (const r of await relojes.all()) await expect(r).toContainText(mmss(seg), { timeout: 3_000 });
  }).toPass({ timeout: 25_000 });
}

/* ---------- Lo que se corta antes de llegar al servidor ---------- */

const esAccion = (route: Route) => route.request().method() === 'POST' && !!route.request().headers()['next-action'];

/** Las acciones no llegan: `cortar`, como sin internet; `colgar`, no contestan (la pantalla se queda cargando). Manda la última. */
async function acciones(page: Page, modo: 'cortar' | 'colgar') {
  await page.route('**/*', async (route) => {
    if (!esAccion(route)) return route.fallback();
    // Colgada: ni sigue ni se corta hasta cerrar la ventana.
    if (modo === 'cortar') await route.abort('internetdisconnected');
  });
}

/**
 * Abrir los avisos los deja vistos, y un reintento de la CI ya no los hallaría en «Nuevos». La petición sale pidiendo la misma
 * lista sin marcarla (`marcar: false`): se ve igual y la cuenta queda como estaba.
 */
async function sinMarcarVistos(page: Page) {
  await page.route('**/*', async (route) => {
    const cuerpo = esAccion(route) ? route.request().postData() : null;
    if (!cuerpo?.includes('"marcar":true')) return route.fallback();
    await route.continue({ postData: cuerpo.replace('"marcar":true', '"marcar":false') });
  });
}

const compra = (e: DatosEscenaCompra, clave: string) => `/compra/${e.cuentas[clave].saleId}`;
/** El horario en el día de la clase de la escena (a las 10:00 con Mary Tere): no siempre es hoy. */
const suDia = (e: DatosEscenaCompra) => `/?dia=${new Date(Date.parse(e.clases.clase.startsAt) - 5 * 3_600_000).toISOString().slice(0, 10)}`;
const reformersLibres = (page: Page) => page.getByRole('group', { name: 'Elige tu reformer' }).filter({ visible: true }).getByRole('button', { name: /, libre$/ });
/**
 * Espera a que no quede ninguna acción del servidor en camino y a que pase un segundo sin que salga otra. En Tus avisos la
 * bandeja se pide, llega el número de nuevos y se vuelve a pedir: la foto va después de la última. Se llama antes de ir a la
 * página (empieza a contar ahí) y lo que devuelve se espera después.
 */
function accionesQuietas(page: Page): () => Promise<void> {
  let enCamino = 0;
  let contestadas = 0;
  let ultima = Date.now();
  const de = (r: ReturnType<Response['request']>) => r.method() === 'POST' && !!r.headers()['next-action'];
  page.on('request', (r) => {
    if (de(r)) enCamino++;
  });
  for (const fin of ['requestfinished', 'requestfailed'] as const)
    page.on(fin as 'requestfinished', (r) => {
      if (!de(r)) return;
      enCamino--;
      contestadas++;
      ultima = Date.now();
    });
  return async () => {
    await expect.poll(() => contestadas > 0 && enCamino === 0 && Date.now() - ultima > 1_000, { timeout: 30_000 }).toBe(true);
  };
}

/** Marca un reformer. Si a la clase solo le queda uno, la app ya lo trae marcado y no hay nada que tocar. */
async function marcaUno(page: Page) {
  const grupo = page.getByRole('group', { name: 'Elige tu reformer' }).filter({ visible: true });
  await expect(grupo.getByRole('button', { name: /, (libre|el tuyo)$/ }).first()).toBeVisible();
  if (!(await grupo.getByRole('button', { name: /, el tuyo$/ }).count())) await reformersLibres(page).first().click();
}
/** Un aviso que se va solo, en pausa como con el cursor encima (WCAG 2.2.1), con el evento y no con el ratón (como `avisoQuieto`). */
const enPausa = (aviso: Locator) => aviso.evaluate((a) => a.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })));

/* ============================== O1 a O3 · Pago; N5 · su lugar apartado ============================== */

const enPago = (estado: string) => (page: Page) => page.locator(`[data-pago="${estado}"]`);
const botonPago = (page: Page, texto: string | RegExp) => page.locator('[data-boton-pago]').filter({ visible: true, hasText: texto });

test.describe('Lo que caduca primero: su lugar apartado', () => {
  const LUGAR = 'porPagarConLugar';
  const conLugar = (titulo: string, de: (e: DatosEscenaCompra) => Omit<Pedido, 'cuenta' | 'caduca'>) => fotos(titulo, LUGAR, (e) => ({ ...de(e), caduca: true }));

  conLugar('Pago con su lugar, 8:47 (o-pago, o-tiempo)', (e) => ({ nombre: 'pago-lugar', va: compra(e, LUGAR), reloj: 527, ve: enPago('por_pagar_con_lugar'), anchos: [360, 390, 768, 1024, 1280, 1440] }));
  conLugar('Pago con poco tiempo, 1:48 (o-tiempo, dos)', (e) => ({ nombre: 'pago-poco', va: compra(e, LUGAR), reloj: 108, ve: enPago('por_pagar_con_lugar'), anchos: CENTRADOS }));
  conLugar('Pago: «Sin internet.» (o-pasa, sin)', (e) => ({
    nombre: 'pago-sin-internet',
    va: compra(e, LUGAR),
    reloj: 527,
    hace: async (page) => {
      // La ventana se queda sin red ya con sus imágenes.
      await page.evaluate(() => Promise.all([...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode().catch(() => undefined))));
      await page.context().setOffline(true);
    },
    ve: (page) => page.locator('[data-aviso-pago]').filter({ hasText: 'Lo que escribiste sigue aquí.' }),
    anchos: TRES,
    cadaAncho: true,
  }));
  // «¿Prefieres transferir?» (parte w, 1797936606-e792): la hoja sobre Pago, con su lugar y el reloj.
  const transferir = (page: Page) => page.getByRole('button', { name: '¿Prefieres transferir?' }).click();
  const hojaTransferir = (page: Page) => page.getByRole('dialog', { name: /^Para transferir/ });
  conLugar('Pago: la hoja para transferir (w-hoja)', (e) => ({ nombre: 'pago-transferir', va: compra(e, LUGAR), reloj: 527, hace: transferir, ve: hojaTransferir, anchos: [360, 390, 768, 1024, 1280, 1440] }));
  // Lo que falta en Datos del estudio se quita de la página que manda el servidor (el ajuste es de toda la escena). Solo para
  // compararlas con el dibujo: fuera de la Red, con FOTOS_TRANSFERIR=1.
  for (const [caso, sinWhatsapp, sinTelefono] of [['sinwa', true, false], ['sintel', false, true], ['nada', true, true]] as const)
    if (process.env.FOTOS_TRANSFERIR)
      conLugar(`Pago: la hoja para transferir, ${caso} (w-hoja)`, (e) => ({
        nombre: `pago-transferir-${caso}`,
        va: async (page) => {
          await page.route(`**${compra(e, LUGAR)}`, async (route) => {
            const r = await route.fetch();
            let html = await r.text();
            const antes = html;
            if (sinWhatsapp) html = html.replace(/\\"whatsapp\\":\{\\"conClase\\":.*?\}/g, '\\"whatsapp\\":null');
            if (sinTelefono) html = html.replace(/\\"telefono\\":\{\\"texto\\":.*?\}/g, '\\"telefono\\":null');
            expect(html, 'la página trae los datos para transferir').not.toBe(antes);
            await route.fulfill({ response: r, body: html });
          });
          await visit(page, compra(e, LUGAR));
        },
        reloj: 527,
        hace: transferir,
        ve: hojaTransferir,
        anchos: TRES,
      }));
  conLugar('Pago: «Pagando…», sin salidas (o-pasa, pagando)', (e) => ({
    nombre: 'pago-pagando',
    va: compra(e, LUGAR),
    reloj: 527,
    // El pago nunca sale de la ventana: la compra sigue por pagar.
    hace: async (page) => {
      await acciones(page, 'colgar');
      await botonPago(page, /^Pagar/).click();
    },
    ve: (page) => botonPago(page, 'Pagando…'),
    anchos: TRES,
  }));
  // Con la marca de «vuelve de pagar» y el cobro sin pagar: «Confirmando», con su clase como en el dibujo. No paga nada.
  conLugar('Pago: «Estamos confirmando tu pago.», con su clase (o-pasa, conf)', (e) => ({ nombre: 'pago-confirmando-clase', va: `${compra(e, LUGAR)}?volvio=1`, ve: enPago('confirmando'), anchos: DOS }));

  conLugar('Elige tu paquete, volvió de Pago (n-b-paq, volvio)', (e) => ({
    nombre: 'elige-volvio',
    va: async (page) => {
      await visit(page, compra(e, LUGAR));
      // La dirección de «Regresar»: trae su clase, su lugar y su paquete.
      const href = await page.getByRole('link', { name: /^Regresar/ }).filter({ visible: true }).getAttribute('href');
      expect(href).toMatch(/^\/comprar\?clase=.+&lugar=.+&paquete=/);
      await visit(page, href!);
    },
    reloj: 527,
    ve: (page) => page.getByText('8:47'),
    anchos: [360, 390, 768, 1024, 1280],
  }));

  // N5 · El horario.
  const flota = (page: Page) => page.locator('[data-aviso-oferta][data-apartado]:not([data-saliendo])');
  const suClase = (page: Page) => page.getByText('Tu lugar apartado', { exact: true });
  for (const [nombre, seg] of [['apartado-horario', 372], ['apartado-horario-poco', 108]] as const)
    conLugar(`Horario: su lugar apartado, ${mmss(seg)} (n-a-hor)`, (e) => ({
      nombre,
      va: async (page) => {
        await visit(page, suDia(e));
        // El aviso se va solo a los 8 s.
        await expect(flota(page)).toBeVisible({ timeout: 15_000 });
        await enPausa(flota(page));
        await expect(suClase(page).filter({ visible: true })).toBeVisible();
      },
      reloj: seg,
      ve: flota,
      anchos: DOS,
    }));
  conLugar('Horario: el aviso ya se fue, queda su clase (n-a-hor, fue)', (e) => ({
    nombre: 'apartado-horario-fue',
    va: suDia(e),
    reloj: 372,
    hace: async (page) => {
      await expect(flota(page)).toBeVisible({ timeout: 15_000 });
      // En las capturas la cuenta del aviso viene en pausa (`ruedaQuieta`): aquí se suelta, para que se vaya solo a los 8 s.
      await avisoSuelto(page);
      await expect(page.locator('[data-aviso-oferta]')).toHaveCount(0, { timeout: 20_000 });
    },
    ve: suClase,
    anchos: [390, 1024, 1280],
  }));

  // N5 · Elegir lugar de esa clase.
  for (const [nombre, seg, anchos] of [['apartado-lugar', 372, TRES], ['apartado-lugar-poco', 108, DOS]] as const)
    conLugar(`Elegir lugar: su lugar apartado, ${mmss(seg)} (n-a-apa)`, (e) => ({ nombre, va: `/clase/${e.clases.clase.id}`, reloj: seg, ve: (page) => page.getByRole('button', { name: 'Seguir con mi compra' }), anchos: [...anchos] }));
  conLugar('Elegir lugar: marcó otro reformer (n-a-apa, otro)', (e) => ({
    nombre: 'apartado-lugar-otro',
    va: `/clase/${e.clases.clase.id}`,
    reloj: 372,
    // El dibujo marca el 4 (con el 3 apartado y el 1 y el 5 ocupados quedan libres el 2 y el 4).
    hace: (page) => page.getByRole('group', { name: 'Elige tu reformer' }).filter({ visible: true }).getByRole('button', { name: 'Reformer 4, libre', exact: true }).click(),
    ve: (page) => page.getByRole('button', { name: /^Seguir con el lugar \d+$/ }),
    anchos: DOS,
  }));
});

test.describe('Pago', () => {
  // Las compras abiertas duran unos 50 minutos desde la siembra: también salen del proyecto de teléfono.
  const estado = (titulo: string, cuenta: string, nombre: string, e: string, anchos: number[], mas: Partial<Pedido> = {}) =>
    fotos(titulo, cuenta, (x) => ({ nombre, va: compra(x, cuenta), ve: enPago(e), anchos, caduca: true, ...mas }));

  // Primero las que traen su lugar vivo (20 minutos desde la siembra), con el reloj del dibujo como «con lugar».
  estado('Pago: no pasó, sin saldo (o-pasa)', 'noPasoFondos', 'pago-no-paso-fondos', 'no_paso', [360, 390, 768, 1024, 1280, 1440], { reloj: 527 });
  // Los demás motivos solo cambian su renglón.
  estado('Pago: no pasó, datos mal escritos (o-pasa, datos)', 'noPasoDatos', 'pago-no-paso-datos', 'no_paso', DOS, { reloj: 527 });
  estado('Pago: no pasó, tarjeta vencida (o-pasa, vencida)', 'noPasoVencida', 'pago-no-paso-vencida', 'no_paso', DOS, { reloj: 527 });
  estado('Pago: no pasó, verificación (o-pasa, verif)', 'noPasoVerificacion', 'pago-no-paso-verificacion', 'no_paso', DOS, { reloj: 527 });
  estado('Pago: no pasó, su banco (o-pasa, mbanco)', 'noPasoBanco', 'pago-no-paso-banco', 'no_paso', DOS, { reloj: 527 });
  estado('Pago: «No pudimos cobrar.» (o-pasa, tecnico)', 'noPasoTecnico', 'pago-no-paso-tecnico', 'no_paso', DOS, { reloj: 527 });
  estado('Pago: «No pudimos abrir el pago.» (o-pasa, abrir)', 'sinAbrir', 'pago-sin-abrir', 'sin_abrir', TRES, { reloj: 527 });
  estado('Pago: «Ir a pagar» (o-pago, fuera)', 'irAPagar', 'pago-ir-a-pagar', 'por_pagar_sin_lugar', DOS, { reloj: 527, ve: (page) => botonPago(page, /^Ir a pagar/) });
  estado('Pago: «Van varios intentos.» (o-pasa, muchos)', 'muchosIntentos', 'pago-muchos', 'muchos_intentos', TRES, { reloj: 527 });
  estado('Pago: su reformer cambió por otro (o-tiempo, otro)', 'porPagarOtroReformer', 'pago-otro-reformer', 'por_pagar_con_lugar', [360, 390, 1280], { reloj: 527, ve: (page) => page.getByText(/^Tu lugar cambió/) });
  // Las que ya no tienen lugar.
  estado('Pago sin lugar desde el principio (o-tiempo, sinlugar)', 'porPagarSinLugar', 'pago-sin-lugar', 'por_pagar_sin_lugar', TRES);
  estado('Pago sin clase: la hoja para transferir, sin el renglón del lugar (w-hoja, sin)', 'porPagarSinLugar', 'pago-transferir-sin-clase', 'por_pagar_sin_lugar', TRES, {
    hace: (page) => page.getByRole('button', { name: '¿Prefieres transferir?' }).click(),
    ve: (page) => page.getByRole('dialog', { name: /^Para transferir/ }),
  });
  estado('Pago: se acabó el tiempo de su lugar (o-tiempo, ptiempo)', 'porPagarPerdioTiempo', 'pago-perdio-tiempo', 'por_pagar_sin_lugar', TRES, { ve: (page) => page.getByText('Se acabó el tiempo de tu lugar.') });
  estado('Pago: «Estamos confirmando tu pago.» (r-pago, hoy-conf)', 'confirmando', 'pago-confirmando', 'confirmando', CENTRADOS);
  estado('Pago: «Esta compra se cerró.» (r-pago, hoy-cerrada)', 'cerrada', 'pago-cerrada', 'cerrada', CENTRADOS);
  estado('«Este pago sí se cobró.» (r-pago)', 'cobradaDeMas', 'pago-cobrada-de-mas', 'cobrada_de_mas', [360, 390, 600, 768, 1024, 1280, 1440]);
  // Su otra compra, pagada y sin entregar: la misma página con otro renglón de apoyo (arreglos de U4, DIBUJO-u).
  estado('«Este pago sí se cobró.», en revisión (u-pago)', 'enRevision', 'pago-en-revision', 'cobrada_de_mas', [360, 390, 600, 768, 1024, 1280, 1440], { ve: (page) => page.getByText(/^Lo estamos revisando junto con tu otra compra\./) });

  // «Está tardando» sale a los 2 minutos del reloj de la página: se adelanta entre dos consultas (con una en vuelo se
  // cumplirían también sus 25 s de tope y la página se cargaría de nuevo).
  estado('Pago: «Está tardando.» (o-pasa, tarda)', 'confirmando', 'pago-tarda', 'confirmando', TRES, {
    va: async (page) => {
      await page.clock.install({ time: Date.now() });
      await visit(page, compra(escena(), 'confirmando'));
      const r = await page.waitForResponse((x) => x.request().method() === 'POST' && !!x.request().headers()['next-action']);
      await r.finished();
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      await page.clock.fastForward(121_000);
    },
    ve: (page) => botonPago(page, 'Revisar otra vez'),
  });

  /* Las de aquí abajo piden una cuenta de foto que la escena puede no traer todavía: se saltan con su nombre (`FALTA`). */
  estado('Pago: ya tiene un paquete (o-pago, tiene)', 'porPagarEnFila', 'pago-en-fila', 'por_pagar_con_lugar', DOS, { reloj: 581, ve: (page) => page.getByText('Empieza cuando se acabe el que tienes.') });
  // Dura hasta la consulta que cierra el lugar: sin consultas, se queda y la cuenta no cambia.
  estado('Pago: «Revisando tu lugar…» (o-tiempo, cero)', 'porPagarLugarEnCero', 'pago-revisando-lugar', 'por_pagar_con_lugar', DOS, {
    va: async (page) => {
      await acciones(page, 'colgar');
      await visit(page, compra(escena(), 'porPagarLugarEnCero'));
    },
    ve: (page) => page.getByText('Revisando tu lugar…'),
  });
  estado('Pago: el estudio canceló su clase (o-tiempo, pcancelo)', 'porPagarClaseCancelada', 'pago-perdio-cancelada', 'por_pagar_sin_lugar', DOS);
  estado('Pago: el estudio cambió la hora (o-tiempo, pmovio)', 'porPagarClaseMovida', 'pago-perdio-movida', 'por_pagar_sin_lugar', DOS);
  estado('Pago: su lugar se cedió y la clase se llenó (o-tiempo, pfuera con «La clase se llenó…», R38)', 'porPagarReformerFuera', 'pago-perdio-reformer', 'por_pagar_sin_lugar', DOS);
  estado('Pago: con una oferta viva (o-tiempo, oferta)', 'porPagarConOferta', 'pago-con-oferta', 'por_pagar_sin_lugar', DOS, {
    // Como en el dibujo: con su oferta viva empieza la compra de esa clase. Desde el commit 465311a0, con la oferta viva la compra
    // de la siembra ya enseña la oferta; la vuelta por otro paquete (que la cancela) y de regreso al de 12 se deja como estaba.
    // Ninguna otra foto usa esta cuenta.
    va: async (page) => {
      const e = escena();
      // La hoja «Se liberó tu lugar.» sale sola encima, cuando quiere: se cierra para decidir después.
      const despues = page.getByRole('button', { name: 'Cerrar y decidir después' });
      await page.addLocatorHandler(despues, () => despues.click());
      const vista = page.locator(`[data-vista="${esComputadora(page) ? 'pc' : 'cel'}"]`);
      for (const paquete of [/^8 clases/, /^(Recomendado )?12 clases/]) {
        await visit(page, `/comprar?clase=${e.cuentas.porPagarConOferta.classId}`);
        await vista.getByRole('radio', { name: paquete }).click();
        await vista.locator('[data-continuar]').click();
        await page.waitForURL(/\/compra\/[0-9a-f-]+$/);
        await ready(page);
      }
    },
    ve: (page) => page.getByText(/^Te lo guardamos hasta las?/),
  });
});

/* ============================== N2 · Elige tu paquete ============================== */

/** «Elegir paquete» con el reformer que marcó en Elegir lugar: la dirección que lleva su clase y su lugar. */
async function conSuLugar(page: Page, classId: string): Promise<string> {
  await visit(page, `/clase/${classId}`);
  await marcaUno(page);
  const liga = page.getByRole('link', { name: 'Elegir paquete' }).filter({ visible: true });
  await expect(liga).toHaveAttribute('href', new RegExp(`^/comprar\\?clase=${classId}&lugar=`));
  return (await liga.getAttribute('href'))!;
}

test.describe('Elige tu paquete', () => {
  // La de la foto es `terminado-computadora`, como el dibujo (sin clases, no nueva): aquí solo se le abre /comprar. La
  // dirección con su clase y su lugar la da Elegir lugar de `nunca-telefono`, a la que no le sale el aviso de sin clases.
  const CUENTA = 'terminado-computadora';
  const NUEVA = 'nunca-telefono';
  const vista = (page: Page) => page.locator(`[data-vista="${esComputadora(page) ? 'pc' : 'cel'}"]`);
  const continuar = (page: Page) => vista(page).locator('[data-continuar]');

  type Caso = Pick<Pedido, 'nombre' | 'anchos' | 'hace'> & { sinClase?: boolean; marca?: RegExp; ve?: Pedido['ve'] };
  const caso = (titulo: string, c: Caso) =>
    test(titulo, async ({ browser }, info) => {
      const e = escena();
      const mias = tandas(info, c);
      test.skip(!mias.length, 'Sus anchos salen del otro proyecto');
      let va = '/comprar';
      if (!c.sinClase) {
        const page = await adentro(browser, info, mias[0][0], e.cuentas[NUEVA].email);
        va = await conSuLugar(page, e.clases.clase.id);
        await page.close();
      }
      await toma(browser, info, {
        nombre: c.nombre,
        cuenta: CUENTA,
        va,
        hace: async (page) => {
          await expect(page.getByRole('region', { name: 'Tu clase' }).filter({ visible: true })).toHaveCount(c.sinClase ? 0 : 1);
          if (c.marca) {
            const r = vista(page).getByRole('radio', { name: c.marca });
            await r.click();
            await expect(r).toHaveAttribute('aria-checked', 'true');
          }
          await c.hace?.(page);
        },
        ve: c.ve ?? continuar,
        anchos: c.anchos,
      });
    });

  // En celular abre sin ninguno marcado; en computadora, en el recomendado.
  caso('Elige tu paquete con su clase (n-b-paq)', { nombre: 'elige-clase', anchos: [360, 390, 768, 1024, 1280, 1440] });
  caso('Elige tu paquete sin clase (n-b-paq, sin)', { nombre: 'elige-sin-clase', sinClase: true, anchos: DOS });
  caso('Elige tu paquete con uno marcado (n-b-paq, marcado)', { nombre: 'elige-marcado', sinClase: true, marca: /16 clases/, anchos: DOS });
  caso('Elige tu paquete: tocó «Continuar» (n-b-paq, toco)', {
    nombre: 'elige-continuando',
    marca: /12 clases/,
    hace: async (page) => {
      await acciones(page, 'colgar');
      await continuar(page).click();
    },
    ve: (page) => vista(page).locator('[data-continuar][aria-busy="true"]'),
    anchos: DOS,
  });
  caso('Elige tu paquete: sin internet (n-b-paq, error)', {
    nombre: 'elige-sin-internet',
    marca: /12 clases/,
    hace: async (page) => {
      await acciones(page, 'cortar');
      await continuar(page).click();
    },
    ve: (page) => vista(page).getByText('Parece que no hay internet.'),
    anchos: TRES,
  });
  // Contesta el servidor: se pide la clase llena (o la que ya cerró) en lugar de la suya, como si hubiera pasado con la página
  // abierta. La rechaza sin crear nada, y detrás de la hoja sigue su clase, como en el dibujo.
  for (const [clave, titulo, anchos] of [['llena', 'La clase se llenó.', TRES], ['cerro', 'Ya no se puede reservar.', DOS]] as const)
    caso(`Elige tu paquete: «${titulo}» (n-b-paq, ${clave})`, {
      nombre: `elige-${clave}`,
      marca: /12 clases/,
      hace: async (page) => {
        const { clase, [clave]: otra } = escena().clases;
        expect(otra, `La escena no trae \`${clave}\` (ver \`sinSembrar\`)`).toBeTruthy();
        await page.route('**/comprar**', async (route) => {
          const cuerpo = route.request().postData();
          if (!esAccion(route) || !cuerpo?.includes(clase.id)) return route.fallback();
          await route.continue({ postData: cuerpo.replaceAll(clase.id, otra!.id).replaceAll(clase.startsAt, otra!.startsAt) });
        });
        await continuar(page).click();
      },
      ve: (page) => page.getByRole('dialog').getByRole('heading', { name: titulo }),
      anchos: [...anchos],
    });
  fotos('Elige tu paquete: «¿Es tu primera vez?» (n-b-nva)', NUEVA, (e) => ({
    nombre: 'elige-primera-vez',
    va: async (page) => visit(page, await conSuLugar(page, e.clases.clase.id)),
    ve: (page) => page.getByText('¿Es tu primera vez?'),
    anchos: DOS,
  }));
});

/* ============================== N1 · Elegir lugar sin un paquete que le sirva ============================== */

test.describe('Elegir lugar con «Elegir paquete»', () => {
  const ELEGIR = (page: Page) => page.getByRole('link', { name: 'Elegir paquete' });
  for (const [nombre, cuenta, clase, renglon] of [
    ['terminado', 'terminado-computadora', 'claseVence', 'Ya no te quedan clases.'],
    ['nunca', 'nunca-telefono', 'claseVence', 'Todavía no tienes paquete.'],
    ['vence', 'vence-telefono', 'claseVence', /^Tu paquete vence/],
  ] as const)
    fotos(`Elegir lugar, ${nombre} (n-a-lug)`, cuenta, (e) => ({
      nombre: `lugar-${nombre}`,
      va: async (page) => {
        const url = `/clase/${e.clases[clase].id}`;
        await visit(page, url);
        // A quien se le acabaron le sale primero el aviso de sin clases, una vez: al anotarse como visto, ya es Elegir lugar.
        const aviso = page.getByRole('dialog').getByRole('link', { name: 'Ver paquetes' });
        const elegir = ELEGIR(page).filter({ visible: true });
        await expect(elegir.or(aviso).first()).toBeVisible();
        if (await aviso.isVisible())
          await expect(async () => {
            await visit(page, url);
            await expect(elegir).toBeVisible({ timeout: 3_000 });
          }).toPass({ timeout: 30_000 });
        await expect(page.getByText(renglon).filter({ visible: true }).first()).toBeVisible();
      },
      ve: ELEGIR,
      anchos: TRES,
    }));
});

/* ============================== N3 · Ya no tiene clases ============================== */

test.describe('El aviso de sin clases', () => {
  const CUATRO = [360, 390, 768, 1280];
  const hoja = (page: Page) => page.getByRole('dialog');
  // Sin acciones tampoco se anota como visto: la cuenta queda como estaba y el aviso vuelve a salir en cada foto. `toca`:
  // «Comprar otro igual», sin internet (`cortar`) o esperando (`colgar`).
  const aviso = (titulo: string, cuenta: string, nombre: string, ve: Pedido['ve'], anchos: number[], toca?: 'cortar' | 'colgar') =>
    fotos(titulo, cuenta, (e) => ({
      nombre,
      va: async (page) => {
        await acciones(page, 'cortar');
        await visit(page, `/clase/${e.clases.clase.id}`);
        await expect(hoja(page).getByRole('heading')).toBeVisible();
        if (!toca) return;
        if (toca === 'colgar') await acciones(page, 'colgar');
        await hoja(page).getByRole('button', { name: /^Comprar otro igual/ }).click();
      },
      ve,
      anchos,
    }));
  const dice = (texto: string | RegExp) => (page: Page) => hoja(page).getByText(texto);
  const SE_ACABARON = (page: Page) => hoja(page).getByRole('heading', { name: esComputadora(page) ? '¿Vamos por otra ronda?' : 'Uy, se acabaron tus clases.' });

  aviso('Se acabaron sus clases (n-c-fin)', 'terminado-telefono', 'sin-clases', SE_ACABARON, CUATRO);
  aviso('Se acabaron sus clases: sin internet (n-c-fin, fallo)', 'terminado-telefono', 'sin-clases-sin-internet', dice('Parece que no hay internet.'), CUATRO, 'cortar');
  aviso('Se acabaron sus clases: tocó «Comprar otro igual» (n-c-fin, toco)', 'terminado-telefono', 'sin-clases-cargando', (page) => hoja(page).locator('button[aria-busy="true"]'), TRES, 'colgar');

  /* Estas cuentas de foto la escena puede no traerlas todavía. */
  aviso('Su paquete venció (n-c-fin, vencio)', 'sinClasesVencido', 'sin-clases-vencio', dice(/^Tu paquete de 8 clases venció el/), CUATRO);
  aviso('Ese paquete ya no se vende (n-c-fin, nosevende)', 'sinClasesNoSeVende', 'sin-clases-no-se-vende', SE_ACABARON, TRES);
  aviso('Su plan ilimitado venció (R32)', 'sinClasesIlimitado', 'sin-clases-ilimitado', dice(/^Tu plan ilimitado venció el/), DOS);
  aviso('Su clase venció (R32)', 'sinClasesSuelta', 'sin-clases-suelta', dice(/^Tu clase venció el/), DOS);
  aviso('Ya tomó su única clase, sin renglón (R32)', 'sinClasesSueltaTomada', 'sin-clases-suelta-tomada', SE_ACABARON, DOS);
});

/* ============================== N5 · Se acabó el tiempo ============================== */

test.describe('Se acabó el tiempo', () => {
  // La página lo dice solo cuando el servidor contesta que lo perdió por tiempo, y al preguntarle lo cierra: una cuenta por
  // foto y por proyecto, con su lugar en `clase` ya pasado de hora y sin cerrar. La escena puede no traerlas todavía.
  for (const [lado, anchos] of [['telefono', [390]], ['computadora', [1280]]] as const) {
    fotos(`Horario: «Se acabó el tiempo.», ${lado} (n-a-hor, acabo)`, `acaboHorario-${lado}`, (e) => ({
      nombre: 'acabo-horario',
      va: suDia(e),
      hace: async (page) => {
        const aviso = page.locator('[data-aviso]:not([data-saliendo])');
        await expect(aviso).toContainText('Se acabó el tiempo.', { timeout: 30_000 });
        await enPausa(aviso);
      },
      ve: (page) => page.locator('[data-aviso]').filter({ hasText: 'Tu lugar quedó libre.' }),
      anchos: [...anchos],
    }));
    fotos(`Elegir lugar: «Se acabó el tiempo.», ${lado} (n-a-apa, acabo)`, `acaboClase-${lado}`, (e) => ({
      nombre: 'acabo-lugar',
      va: `/clase/${e.cuentas[`acaboClase-${lado}`].classId}`,
      ve: (page) => page.getByRole('dialog').getByRole('heading', { name: 'Se acabó el tiempo.' }),
      anchos: [...anchos],
    }));
  }
});

/* ============================== N4 · Paquetes y la tarjeta del horario ============================== */

test.describe('Comprar desde Paquetes y desde el horario', () => {
  // En celular se toca la tarjeta; en computadora, «Comprar» del paquete marcado (abre en el recomendado).
  const doce = (page: Page) => (esComputadora(page) ? page.getByRole('button', { name: 'Comprar', exact: true }) : page.getByRole('button', { name: /^(Recomendado )?12 clases/ })).filter({ visible: true });
  fotos('Paquetes con un paquete vigente (n-c-paq)', 'vigente-telefono', () => ({ nombre: 'paquetes', va: '/paquetes', ve: doce, anchos: DOS }));
  fotos('Paquetes, sin clases (n-c-paq, sin)', 'sinPaquete', () => ({ nombre: 'paquetes-sin', va: '/paquetes', ve: doce, anchos: DOS }));
  fotos('Paquetes, nunca ha venido (n-c-paq, nueva)', 'nunca-telefono', () => ({ nombre: 'paquetes-nueva', va: '/paquetes', ve: (page) => page.getByText('Se paga en el estudio'), anchos: DOS }));
  fotos('Paquetes: carga Pago (n-c-paq, carga)', 'vigente-telefono', () => ({
    nombre: 'paquetes-cargando',
    va: '/paquetes',
    hace: async (page) => {
      await acciones(page, 'colgar');
      await doce(page).click();
    },
    ve: (page) => page.locator('main button[aria-busy="true"]'),
    anchos: DOS,
  }));
  fotos('Paquetes: el cursor en «Comprar» (n-c-paq, toca)', 'vigente-telefono', () => ({ nombre: 'paquetes-encima', va: '/paquetes', hace: (page) => doce(page).hover(), ve: doce, anchos: [1280], opciones: { cursor: true } }));

  // Solo en computadora: la columna derecha sale desde 1024. En el día de `clase`: el de hoy trae las clases que la siembra pone
  // unas horas después de empezar para otras pruebas, que el dibujo no trae y cuya hora cambia con la corrida.
  const tarjeta = (page: Page) => page.getByRole('link', { name: /^Comprar paquete/ }).filter({ visible: true });
  fotos('Horario: «Comprar paquete» (n-c-hor)', 'vigente-computadora', (e) => ({ nombre: 'tarjeta', va: suDia(e), ve: tarjeta, anchos: [1024, 1280, 1440] }));
  fotos('Horario: «Comprar paquete», sin clases (n-c-hor, sin)', 'terminado-computadora', (e) => ({ nombre: 'tarjeta-sin', va: suDia(e), ve: tarjeta, anchos: [1280] }));
  fotos('Horario: el cursor en «Comprar paquete» (n-c-hor, toca)', 'vigente-computadora', (e) => ({ nombre: 'tarjeta-encima', va: suDia(e), hace: (page) => tarjeta(page).hover(), ve: tarjeta, anchos: [1280], opciones: { cursor: true } }));
  fotos('Horario: «Comprar paquete» cargando (n-c-hor, carga)', 'vigente-computadora', (e) => ({
    nombre: 'tarjeta-cargando',
    va: async (page) => {
      // La liga abre la página completa. Contesta «sin contenido» y el navegador se queda en el horario, con el aro; si solo se
      // dejara sin contestar, con una página a medio abrir Playwright ya no puede leer la de atrás y la prueba se traba.
      await page.route(
        (u) => u.pathname === '/comprar',
        (route) => route.fulfill({ status: 204 }),
      );
      await visit(page, suDia(e));
    },
    hace: async (page) => {
      await tarjeta(page).click({ noWaitAfter: true });
    },
    ve: (page) => page.locator('a[href="/comprar"][aria-busy="true"]'),
    anchos: [1280],
  }));
});

/* ============================== O4 · El resultado ============================== */

test.describe('El resultado', () => {
  const DOCE = 'Ya tienes tus 12 clases.';
  const PASO = 'Tu pago sí pasó.';
  /** `ademas`: lo propio de ese estado (su botón o su renglón). */
  const listo = (titulo: string, cuenta: string, nombre: string, estado: string, h1: string, anchos: number[], ademas?: string | RegExp) =>
    fotos(titulo, cuenta, (e) => ({
      nombre,
      va: compra(e, cuenta),
      hace: async (page) => {
        const r = page.locator(`[data-resultado-compra="${estado}"]`);
        await expect(r).toBeVisible();
        if (ademas) await expect(r.getByText(ademas).filter({ visible: true }).first()).toBeVisible();
      },
      ve: (page) => page.getByRole('heading', { level: 1, name: h1 }),
      anchos,
    }));

  listo('Pago listo, 12 clases (o-listo)', 'pagadaSinClase', 'listo', 'pagada_sin_clase', DOCE, CENTRADOS, 'Elegir mi clase');
  listo('Pago listo, Ilimitado (R24)', 'pagadaIlimitado', 'listo-ilimitado', 'pagada_sin_clase', 'Ya tienes tu plan ilimitado.', DOS);
  listo('Pago listo, una clase (R24)', 'pagadaSuelta', 'listo-una', 'pagada_sin_clase', 'Ya tienes tu clase.', DOS);
  listo('Pagó y perdió el lugar (o-listo, perdio)', 'pagadaPerdioLugar', 'listo-perdio', 'pagada_perdio_lugar', PASO, DOS, 'Tu lugar ya no estaba.');
  listo('Clase pendiente: reservar (o-listo, pend)', 'pagadaReservar', 'listo-reservar', 'pagada_clase_pendiente', DOCE, [360, 390, 768, 1280], /^Reservar la de las/);
  listo('Clase pendiente: tomar su lugar (o-listo, oferta)', 'pagadaTomarMiLugar', 'listo-tomar', 'pagada_clase_pendiente', DOCE, DOS, 'Tomar mi lugar');
  listo('Clase pendiente: elegir otra (caso 20)', 'pagadaElegirOtra', 'listo-elegir-otra', 'pagada_clase_pendiente', DOCE, DOS, 'Elegir otra clase');
  listo('«El estudio canceló esa clase.» (R26)', 'pagadaCancelada', 'listo-cancelada', 'pagada_clase_pendiente', DOCE, DOS, 'El estudio canceló esa clase.');
  listo('«Esa clase cambió de hora.» (R26)', 'pagadaMovida', 'listo-movida', 'pagada_clase_pendiente', DOCE, DOS, 'Esa clase cambió de hora.');
  listo('Pagó y falta entregar (o-listo, entrega)', 'sinEntregar', 'sin-entregar', 'pagada_sin_entregar', PASO, DOS, 'Falta un detalle con tu paquete');
  fotos('Reserva hecha, con su recibo (o-hecha)', 'pagadaConReserva', (e) => ({
    nombre: 'reserva-hecha',
    va: compra(e, 'pagadaConReserva'),
    ve: (page) => page.getByText(/van? en camino a tu correo/),
    anchos: [360, 390, 768, 1280],
  }));
});

/* ============================== P1 a P3 · Pagos y recibos ============================== */

test.describe('Pagos y recibos', () => {
  const ENTERA = [360, 390, 600, 768, 1024, 1280, 1440];
  /** Una página hija de Tu cuenta: su título y lo propio de ese caso. */
  const hija = (titulo: string, cuenta: string, nombre: string, va: (e: DatosEscenaCompra) => string, h1: string, texto: string | RegExp, anchos: number[]) =>
    fotos(titulo, cuenta, (e) => ({
      nombre,
      va: va(e),
      hace: (page) => expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible(),
      ve: (page) => page.getByRole('main').getByText(texto),
      anchos,
    }));
  const lista = (titulo: string, cuenta: string, nombre: string, texto: string | RegExp, anchos: number[]) => hija(titulo, cuenta, nombre, () => '/cuenta/pagos', 'Pagos y recibos', texto, anchos);
  const recibo = (titulo: string, cuenta: string, nombre: string, venta: (e: DatosEscenaCompra) => string | null | undefined, texto: string | RegExp, anchos: number[]) =>
    hija(titulo, cuenta, nombre, (e) => `/cuenta/pagos/${venta(e)}`, 'Tu recibo', texto, anchos);

  fotos('Tu cuenta con «Pagos y recibos» (p-cta)', 'recibos', () => ({ nombre: 'cuenta', va: '/cuenta', ve: (page) => page.getByRole('link', { name: /Pagos y recibos/ }), anchos: DOS }));
  lista('La lista, varias compras (p-pag)', 'recibos', 'recibos', 'En espera', [360, 390, 768, 1024, 1280, 1440]);
  lista('La lista, una sola (p-pag, una)', 'pagadaSinClase', 'recibos-una', 'Te quedan 12', DOS);
  lista('La lista, vacía (p-pag, vacia)', 'nunca-telefono', 'recibos-vacia', /Aquí van a salir tus/, TRES);
  lista('La lista, un pago confirmándose (p-pag, conf)', 'recibosConf', 'recibos-confirmando', 'Confirmando tu pago', [360, 390, 768, 1280]);
  lista('La lista, pagó y falta entregar (p-pag, sinent)', 'recibosSinEnt', 'recibos-sin-entregar', /Falta un detalle\./, [360, 390, 1280]);
  lista('La lista, una de recepción (p-pag, recep)', 'reciboRecepcion', 'recibos-recepcion', 'Te quedan 6', DOS);
  lista('La lista, cobrado de más (r-pag)', 'cobradaDeMas', 'recibos-cobrado-de-mas', 'Cobrado de más', ENTERA);
  lista('La lista, en revisión (u-pag)', 'enRevision', 'recibos-en-revision', 'En revisión', ENTERA);

  recibo('Un recibo como cualquiera (p-rec)', 'recibos', 'recibo', (e) => e.cuentas.recibos.pagadaId, 'Pagaste con', TRES);
  recibo('Un recibo con devolución (p-rec, dev)', 'recibos', 'recibo-devolucion', (e) => e.cuentas.recibos.saleId, 'Te devolvimos', TRES);
  recibo('Un recibo sustituido (p-rec, sust)', 'recibosCambios', 'recibo-sustituido', (e) => e.cuentas.recibosCambios.saleId, /Reemplaza al recibo/, DOS);
  fotos('Un recibo cancelado (p-rec, canc)', 'recibosCambios', () => ({
    nombre: 'recibo-cancelado',
    // La cancelada no trae su id en la escena: se abre por su renglón en la lista.
    va: async (page) => {
      await visit(page, '/cuenta/pagos');
      const href = await page.getByRole('link', { name: /^Clase suelta, .*Ver recibo$/ }).filter({ visible: true }).getAttribute('href');
      await visit(page, href!);
    },
    ve: (page) => page.getByText('Este recibo se canceló.'),
    anchos: DOS,
  }));
});

/* ============================== P5 · Los avisos de la compra ============================== */

test.describe('Los avisos de la compra', () => {
  // Abrirlos los deja vistos: aquí se abren sin marcarlos (`sinMarcarVistos`), para que un reintento los halle igual. En celular, Tus avisos; en computadora, la
  // bandeja de la campana. La hora de la página es la de la siembra, así que cada aviso dice su «Hace N».
  for (const [clave, nombre, texto] of [
    ['avisosLista', 'aviso-listo', 'Tu pago quedó'],
    ['avisosSinLugar', 'aviso-sin-lugar', /^Tu lugar ya no estaba/],
    ['avisosSinEnt', 'aviso-sin-entregar', /^Falta un detalle con tu paquete/],
  ] as const)
    for (const [lado, ancho] of [['telefono', 390], ['computadora', 1280]] as const)
      fotos(`${nombre}, ${lado} (p-avi)`, `${clave}-${lado}`, (e) => ({
        nombre,
        va: async (page) => {
          await sinMarcarVistos(page);
          const quietas = accionesQuietas(page);
          // La hora de la página, en la de la siembra: «Hace 5 min», «Hace 2 h» y «Hace 1 min» salen como los trae cada aviso.
          await page.clock.setFixedTime(new Date(e.ahora).getTime());
          await visit(page, lado === 'telefono' ? '/avisos' : suDia(e));
          if (lado === 'telefono') await quietas();
        },
        hace: async (page) => {
          if (lado === 'computadora') await page.getByRole('button', { name: /^Tus avisos/ }).click();
        },
        sigue: true,
        ve: (page) => (lado === 'telefono' ? page.getByRole('main') : page.getByRole('dialog', { name: 'Tus avisos' })).getByRole('region', { name: 'Nuevos' }).getByText(texto),
        anchos: [ancho],
      }));
});
