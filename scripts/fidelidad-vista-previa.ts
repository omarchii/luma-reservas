// scripts/fidelidad-vista-previa.ts
// Uso (con `pnpm dev` corriendo aquí): pnpm fidelidad
// 1. Arma la web (../web) con SISTEMA_URL=http://localhost:3000 y la sirve (como `astro preview`: archivos tal cual).
// 2. Captura cada pieza en la web real y en /panel/vista-previa-prueba, a 1280 y 390 px.
// 3. Compara con pixelmatch; falla si alguna pieza difiere en más del 1 % de sus píxeles.
//
// Variables (opcionales salvo la contraseña):
// - PANEL_URL: dónde corre el panel (http://localhost:3000). Debe ser el BETTER_AUTH_URL de ese servidor.
// - WEB_DIR: la carpeta de la web (../web). WEB_PORT: puerto donde se sirve la web armada (4321).
// No se usa `astro preview` porque Astro 7 permite uno solo por proyecto: chocaría con el de quien esté
// trabajando en la web. Para una web estática es lo mismo: sirve los archivos de la carpeta armada.
// - FIDELIDAD_CORREO / FIDELIDAD_CONTRASENA: la dueña local (ximena@prueba.mx y la contraseña con que se creó).
// - FIDELIDAD_GUARDAR=1: guarda las capturas de todas las piezas, no solo las que fallan.
// La web se arma en fidelidad/.web-dist (no toca web/dist ni nada de la web). Si una pieza difiere, quedan
// fidelidad/<pieza>-<ancho>-{web,panel,diff}.png.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const PANEL_URL = (process.env.PANEL_URL || 'http://localhost:3000').replace(/\/$/, '');
const WEB_DIR = resolve(process.env.WEB_DIR || '../web');
const WEB_PORT = Number(process.env.WEB_PORT || 4321);
const WEB_URL = `http://localhost:${WEB_PORT}`;
const EMAIL = process.env.FIDELIDAD_CORREO || 'ximena@prueba.mx';
const PASSWORD = process.env.FIDELIDAD_CONTRASENA;
const OUT = resolve('fidelidad');
const DIST = resolve(OUT, '.web-dist');
const ASTRO = resolve(WEB_DIR, 'node_modules/astro/bin/astro.mjs');
/** Más de esta fracción de píxeles distintos = la pieza no es igual. No se sube: se corrige el componente. */
const MAX_DIFF = 0.01;
const SAVE_ALL = process.env.FIDELIDAD_GUARDAR === '1';
const ANCHOS = [1280, 390] as const;

type Rect = { x: number; y: number; width: number; height: number };
type Pieza = {
  nombre: 'equipo-0' | 'contacto' | 'horario' | 'galeria';
  /** Página de la web y cómo encontrar la pieza (rectángulo en coordenadas de la página). */
  web: { path: string; rect: (page: Page) => Promise<Rect> };
  /** Qué capturar dentro de [data-pieza]. */
  panel: (scope: Locator) => Locator;
};

/** Rectángulo de un elemento en coordenadas de la página (no de la ventana). */
async function rectOf(el: Locator): Promise<Rect> {
  return el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height };
  });
}

/** Como rectOf, pero el alto llega hasta el fondo del último hijo (no el de la caja, si la rejilla la estira). */
async function contentRectOf(el: Locator): Promise<Rect> {
  return el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const bottom = n.lastElementChild!.getBoundingClientRect().bottom;
    return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: bottom - r.top };
  });
}

const PIEZAS: Pieza[] = [
  {
    // ConoceAlEquipo.astro: la primera tarjeta del carrusel. La bio se ve solo al pasar el ratón o tocar,
    // así que se compara sin bio (la página de prueba con ?bio=oculta). En el carrusel las tarjetas se
    // estiran al alto de la más alta (otra puede tener la certificación en dos renglones): se mide hasta el
    // último renglón de la tarjeta.
    nombre: 'equipo-0',
    web: { path: '/nosotras/', rect: (page) => contentRectOf(page.locator('.team-carousel .group').first()) },
    panel: (scope) => scope.locator('.group').first(),
  },
  {
    // contacto.astro, "Contact Info Section": la franja de WhatsApp, correo, ubicación y horario.
    nombre: 'contacto',
    web: {
      path: '/contacto/',
      rect: (page) => rectOf(page.locator('main section.bg-luma-sand').filter({ has: page.getByText('WhatsApp', { exact: true }) })),
    },
    panel: (scope) => scope,
  },
  {
    // WebHours copia la columna "Horarios" del pie (Footer.astro), que sale en todas las páginas; se toma la de
    // /contacto/. La columna se estira al alto de la fila de la rejilla, así que se mide su contenido (del
    // título al último renglón) y se le suman los 24 px de margen que WebHours pone alrededor (p-6): en el pie
    // ese margen es el mismo fondo carbón.
    nombre: 'horario',
    web: {
      path: '/contacto/',
      rect: (page) =>
        page
          .locator('footer p', { hasText: /^\s*Horarios\s*$/ })
          .locator('xpath=..')
          .evaluate((col) => {
            const c = col.getBoundingClientRect();
            const last = col.lastElementChild!.getBoundingClientRect();
            const top = col.firstElementChild!.getBoundingClientRect().top;
            return { x: c.left + window.scrollX - 24, y: top + window.scrollY - 24, width: c.width + 48, height: last.bottom - top + 48 };
          }),
    },
    panel: (scope) => scope,
  },
  {
    // Gallery.astro (section#galeria), que Inicio carga diferido desde /home-deferred/.
    nombre: 'galeria',
    web: { path: '/', rect: (page) => rectOf(page.locator('section#galeria')) },
    panel: (scope) => scope,
  },
];

// Lo que hay que cerrar si el script termina antes de tiempo (error, Ctrl+C).
let buildChild: ChildProcess | undefined;
let preview: Server | undefined;
let browser: Browser | undefined;

async function cleanup() {
  buildChild?.kill();
  buildChild = undefined;
  await browser?.close().catch(() => {});
  browser = undefined;
  preview?.close();
  preview = undefined;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void cleanup().finally(() => process.exit(130));
  });
}

function build() {
  const child = (buildChild = spawn(process.execPath, [ASTRO, 'build', '--outDir', DIST], {
    cwd: WEB_DIR,
    env: { ...process.env, SISTEMA_URL: PANEL_URL },
    stdio: 'inherit',
  }));
  return new Promise<void>((ok, fail) => {
    child.on('error', fail);
    child.on('exit', (code) => {
      buildChild = undefined;
      if (code === 0) ok();
      else fail(new Error(`astro build terminó con código ${code}`));
    });
  });
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain',
};

/** Sirve la web armada: /ruta/ → /ruta/index.html; lo que no existe (o una carpeta sin index.html), 404.html. */
function serve(): Promise<Server> {
  const server = createServer((req, res) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(req.url ?? '/', WEB_URL).pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Dirección no válida');
      return;
    }
    let file = resolve(DIST, `.${path}`);
    if (file !== DIST && !file.startsWith(DIST + sep)) file = DIST;
    if (existsSync(file) && statSync(file).isDirectory()) file = resolve(file, 'index.html');
    const found = existsSync(file) && statSync(file).isFile();
    if (!found) file = resolve(DIST, '404.html');
    res.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(WEB_PORT, () => ok(server));
  });
}

async function waitFor(url: string, ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`${url} no contestó en ${ms / 1000} s`);
}

/** Fuentes cargadas, fotos de la pieza descargadas y nada fijo encima (el encabezado de la web, la barra del panel). */
async function settle(page: Page, rect: Rect) {
  await page.evaluate(async ({ x, y, width, height }) => {
    await document.fonts.ready;
    // Las fotos diferidas (loading=lazy) se piden al acercarse: se pasa por la pieza y se espera cada una.
    window.scrollTo(0, Math.max(0, y - 100));
    const imgs = [...document.images].filter((img) => {
      const r = img.getBoundingClientRect();
      const top = r.top + window.scrollY;
      const left = r.left + window.scrollX;
      return top < y + height && top + r.height > y && left < x + width && left + r.width > x;
    });
    for (const img of imgs) {
      img.loading = 'eager';
      await img.decode().catch(() => {});
      if (!img.complete || img.naturalWidth === 0) throw new Error(`no cargó la foto ${img.currentSrc || img.src}`);
    }
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed' || pos === 'sticky') el.style.visibility = 'hidden';
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, rect);
}

/**
 * Mide la pieza con las fuentes ya cargadas, espera sus fotos y vuelve a medir: así nada se movió al capturar.
 * `before` corre justo antes de la última medida (en el panel, alinear la pieza con la de la web).
 */
async function capture(page: Page, measure: () => Promise<Rect>, before?: (rect: Rect) => Promise<void>) {
  await page.evaluate(() => document.fonts.ready);
  let rect = await measure();
  await settle(page, rect);
  if (before) await before(rect);
  rect = await measure();
  const clip = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  return { rect, png: PNG.sync.read(await page.screenshot({ clip, fullPage: true, animations: 'disabled', caret: 'hide' })) };
}

const frac = (n: number) => n - Math.floor(n);

/**
 * Corre la pieza del panel (position: relative, menos de 1 px) para que empiece en la misma fracción de
 * píxel que la de la web: si no, las orillas de las fotos se dibujan medio píxel corridas y cuentan como
 * diferencia aunque la pieza sea idéntica.
 */
async function alignTo(scope: Locator, web: Rect, panel: Rect) {
  const dx = frac(web.x) - frac(panel.x);
  const dy = frac(web.y) - frac(panel.y);
  await scope.evaluate(
    (el: HTMLElement, { dx, dy }) => {
      el.style.position = 'relative';
      el.style.left = `${dx}px`;
      el.style.top = `${dy}px`;
    },
    { dx, dy },
  );
}

async function newContext(browser: Browser, width: number) {
  return browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
}

async function signIn(context: BrowserContext) {
  const page = await context.newPage();
  // La primera compilación de `next dev` puede tardar; sin esperar a que React tome la página, lo escrito se pierde.
  await page.goto(`${PANEL_URL}/entrar`, { waitUntil: 'networkidle', timeout: 120_000 });
  await page.locator('#email').fill(EMAIL);
  await page.locator('#password').fill(PASSWORD!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/panel/, { timeout: 15_000 }).catch(() => {
    throw new Error(`No se pudo entrar al panel como ${EMAIL}: contraseña incorrecta o el correo no existe (revisa FIDELIDAD_CORREO y FIDELIDAD_CONTRASENA).`);
  });
  await page.close();
}

async function main() {
  if (!existsSync(ASTRO)) throw new Error(`No encuentro la web en ${WEB_DIR} (falta node_modules/astro): pon WEB_DIR o corre pnpm install allá.`);
  if (!PASSWORD) throw new Error(`Falta FIDELIDAD_CONTRASENA: la contraseña local de ${EMAIL} (la de pnpm crear-duena --contrasena).`);
  await waitFor(`${PANEL_URL}/api/public/site`).catch(() => {
    throw new Error(`El panel no contesta en ${PANEL_URL}/api/public/site: corre pnpm dev (y publica una vez) antes.`);
  });
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  console.log(`Armando la web (${WEB_DIR}) con SISTEMA_URL=${PANEL_URL}…`);
  let failed = 0;
  try {
    await build();
    preview = await serve();
    browser = await chromium.launch();
    // El panel es un solo contexto con sesión y una ventana ancha: la pieza de 1280 px cabe junto al menú.
    const panelContext = await newContext(browser, 2200);
    await signIn(panelContext);
    const panel = await panelContext.newPage();
    await panel.goto(`${PANEL_URL}/panel/vista-previa-prueba?bio=oculta`);
    await panel.locator('html[data-hydrated]').waitFor({ state: 'attached', timeout: 60_000 });

    for (const ancho of ANCHOS) {
      const webContext = await newContext(browser, ancho);
      const web = await webContext.newPage();
      for (const pieza of PIEZAS) {
        await web.goto(`${WEB_URL}${pieza.web.path}`);
        if (pieza.nombre === 'galeria') await web.locator('section#galeria').waitFor({ state: 'attached', timeout: 15_000 });
        const { rect: webRect, png: a } = await capture(web, () => pieza.web.rect(web));
        const scope = panel.locator(`[data-pieza="${pieza.nombre}"][data-ancho="${ancho}"]`);
        const { png: b } = await capture(panel, () => rectOf(pieza.panel(scope)), (rect) => alignTo(scope, webRect, rect));
        const name = `${pieza.nombre}-${ancho}`;
        let line: string;
        let bad = false;
        if (a.width !== b.width || a.height !== b.height) {
          bad = true;
          line = `distinto tamaño: web ${a.width}×${a.height}, panel ${b.width}×${b.height}`;
        } else {
          const diff = new PNG({ width: a.width, height: a.height });
          const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
          const pct = n / (a.width * a.height);
          bad = pct > MAX_DIFF;
          line = `${(pct * 100).toFixed(2)} % distinto (${n} de ${a.width * a.height} píxeles)`;
          if (bad || SAVE_ALL) writeFileSync(resolve(OUT, `${name}-diff.png`), PNG.sync.write(diff));
        }
        if (bad) failed++;
        if (bad || SAVE_ALL) {
          writeFileSync(resolve(OUT, `${name}-web.png`), PNG.sync.write(a));
          writeFileSync(resolve(OUT, `${name}-panel.png`), PNG.sync.write(b));
        }
        console.log(`${bad ? 'FALLA' : 'igual'}  ${name.padEnd(16)} ${line}`);
      }
      await webContext.close();
    }
  } finally {
    await cleanup();
  }
  if (failed) {
    console.error(`\n${failed} pieza(s) no se ven igual que la web. Capturas en ${OUT}. Se corrige el componente (src/components/web-preview), no el umbral.`);
    process.exit(1);
  }
  console.log('\nLa vista previa se ve igual que la web en todas las piezas.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
