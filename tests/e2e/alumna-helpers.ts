import { readFileSync } from 'node:fs';
import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';

import { visit, type SinContraste } from './helpers';

export { ready, revisarAccesibilidad, visit } from './helpers';

/** La sesión de Sofía, que guarda alumna.setup.ts. */
export const ALUMNA = 'tests/e2e/.auth/alumna.json';
/** El puerto del servidor de pruebas: 3100, o el que dé E2E_PORT (cada sesión con navegador usa el suyo; ver README). */
export const PUERTO = process.env.E2E_PORT ?? '3100';
/** El panel, por su dirección (el baseURL de estos proyectos es la de la alumna). */
export const PANEL_URL = `http://localhost:${PUERTO}`;
/** El código fijo del servidor de pruebas (ALUMNA_CODIGO_FIJO en playwright.config.ts). */
export const CODIGO = '482917';
export const SOFIA = 'sofia@prueba.mx';
export const CARLA = 'carla@prueba.mx';

/** ¿Esta prueba corre al ancho de computadora (1024 px o más)? */
export const esComputadora = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/**
 * Para `revisarAccesibilidad(page, undefined, vecinasDelCarrusel(page))`: en celular (menos de 600) las tarjetas de los
 * lados del carrusel de paquetes van atenuadas a propósito (`a-plan-centro`, alumna.css; usuario, 2026-12-16). Devuelve
 * la función que `revisarAccesibilidad` llama en cada intento, con las entradas ya terminadas: marca con `data-e2e-atenuada`
 * las `.a-plan` de opacidad menor que 0.95. Si hay tarjetas pero ninguna al centro (opacidad de 0.95 o más), falla en vez de excluirlas todas.
 * Desde 600 no se atenúan y no se excluye nada.
 */
export const vecinasDelCarrusel = (page: Page): SinContraste =>
  (page.viewportSize()?.width ?? 0) >= 600
    ? []
    : async (pg) => {
        const { total, atenuadas } = await pg.evaluate(() => {
          const tarjetas = [...document.querySelectorAll<HTMLElement>('.a-plan')];
          let n = 0;
          for (const el of tarjetas) {
            // Umbral 0.95 y no 1: la del centro llega a 1 solo si queda centrada exacta (el carrusel centra con un scrollLeft fraccional); las vecinas asentadas quedan cerca de 0.78.
            if (Number(getComputedStyle(el).opacity) < 0.95) {
              el.setAttribute('data-e2e-atenuada', '');
              n++;
            } else el.removeAttribute('data-e2e-atenuada');
          }
          return { total: tarjetas.length, atenuadas: n };
        });
        if (total > 0 && atenuadas === total) throw new Error('Carrusel de paquetes: ninguna tarjeta al centro (todas con opacidad menor que 0.95); no se excluyen todas del contraste');
        return ['[data-e2e-atenuada]'];
      };

/** Un correo distinto por proyecto: las dos corridas (celular y computadora) comparten la base. */
export const correoDe = (page: Page, nombre: string) => `${nombre}-${esComputadora(page) ? 'compu' : 'cel'}@prueba.mx`;

/**
 * En Entrar: escribe el correo y pide el código con la liga «¿Sin contraseña? Entra con un código». `timeout` es para la primera vez de la corrida (alumna.setup.ts):
 * `next dev` compila ahí la acción de mandar el código, y en una máquina de la CI de 2 núcleos tarda más de 5 s.
 */
export async function pedirCodigo(page: Page, correo: string, timeout?: number) {
  await page.getByLabel('Tu correo').fill(correo);
  await page.getByRole('button', { name: /Entra con un código$/ }).click();
  await expect(page.getByRole('heading', { name: 'Escribe tu código.' })).toBeVisible({ timeout });
}

/**
 * Simula el teclado del celular: achica `visualViewport` y avisa con `resize`, que es lo que escucha `useTeclado`
 * (Decidido en el plan 14). 336 a 390 × 844 y 291 a 360 × 740, como los dibujos. `pxDelTeclado` solo lee `innerHeight`,
 * `height` y `scale` (que se queda en 1).
 */
export async function conTeclado(page: Page, px: number) {
  await page.evaluate((alto) => {
    const v = window.visualViewport;
    if (!v) throw new Error('Sin visualViewport');
    const h = window.innerHeight - alto;
    Object.defineProperty(v, 'height', { configurable: true, get: () => h });
    v.dispatchEvent(new Event('resize'));
  }, px);
}

/** En «Escribe tu código»: al sexto número, entra sola. */
export async function escribirCodigo(page: Page, codigo = CODIGO) {
  await page.getByLabel('Tu código de 6 números').fill(codigo);
}

/**
 * Una cuenta creada en la corrida que vuelve a entrar con código: la primera vez sale «Crea tu contraseña.» (spec §14).
 * Espera la hoja (nunca «si sale») y la cierra con la ✕; después va a donde iba.
 */
export async function cerrarCreaTuContrasena(page: Page) {
  const hoja = page.getByRole('dialog', { name: 'Crea tu contraseña.' });
  await expect(hoja).toBeVisible({ timeout: 45_000 });
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(hoja).toBeHidden();
}

/**
 * Cierra «Ya entraste» con su ✕ y espera a que la página se ponga al día, que pasa solo cuando el servidor ya contestó que quitó
 * la marca (`cerrar` de hoja-ya-entraste.tsx). Navegar antes corta esa acción y la hoja vuelve a salir en la página siguiente.
 */
export async function cerrarYaEntraste(page: Page, hoja: Locator) {
  const alDia = page.waitForRequest(
    (r) => {
      const h = r.headers();
      return r.method() === 'GET' && h.rsc === '1' && !h['next-router-prefetch'] && !h['next-router-segment-prefetch'] && new URL(r.url()).pathname === new URL(page.url()).pathname;
    },
    { timeout: 45_000 },
  );
  await hoja.getByRole('button', { name: 'Cerrar' }).first().click();
  await expect(hoja).toBeHidden();
  await (await alDia).response();
}

/** Pide algo con el fetch del navegador (Node no resuelve reservas.localhost en Windows). Antes hay que estar en una página. */
export async function pedir(page: Page, path: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, type: response.headers.get('content-type') ?? '', cache: response.headers.get('cache-control'), text: await response.text() };
  }, path);
}

/** El código de respuesta al abrir una dirección. */
export async function codigoDe(page: Page, url: string) {
  const response = await page.goto(url);
  return response?.status();
}

/** Las sesiones de las alumnas del 2c. Las guarda reservar.alumna.setup.ts. */
export const NUEVA_CEL = 'tests/e2e/.auth/nueva-cel.json';
export const NUEVA_COMPU = 'tests/e2e/.auth/nueva-compu.json';
export const SIN_CLASES_CEL = 'tests/e2e/.auth/sinclases-cel.json';
export const SIN_CLASES_COMPU = 'tests/e2e/.auth/sinclases-compu.json';
export const NUNCA = 'tests/e2e/.auth/nunca.json';
/** Solo computadora: su paquete venció con clases sin usar. */
export const VENCIDA_COMPU = 'tests/e2e/.auth/vencida-compu.json';
/** Las del 2e-espera: Elena, en la lista de espera; Olga, con sus lugares liberados. Una por ancho. */
export const ESPERA_CEL = 'tests/e2e/.auth/espera-cel.json';
export const ESPERA_COMPU = 'tests/e2e/.auth/espera-compu.json';
export const OFERTA_CEL = 'tests/e2e/.auth/oferta-cel.json';
export const OFERTA_COMPU = 'tests/e2e/.auth/oferta-compu.json';
/**
 * Yara (G24): toma su lugar liberado en otra pestaña antes de decir «No lo quiero». Una por prueba y por ancho, para que
 * ninguna dependa de lo que gastó otra: `aviso` y `yendo` con dos lugares, `clase`, `reloj` y `pestanas` con uno.
 */
export const YA_USOS = ['aviso', 'clase', 'reloj', 'yendo', 'pestanas'] as const;
export const sesionYa = (uso: (typeof YA_USOS)[number], ancho: 'cel' | 'compu') => `tests/e2e/.auth/yatomado-${uso}-${ancho}.json`;
const CORREOS_YA: Record<string, string> = Object.fromEntries(
  YA_USOS.flatMap((uso) => (['cel', 'compu'] as const).map((ancho) => [sesionYa(uso, ancho), `yatomado-${uso}-${ancho}@prueba.mx`])),
);
/** Inés: un lugar liberado y sin clases para ese día (G23). Sus pruebas solo miran: la comparten los dos anchos. */
export const OFERTA_SIN = 'tests/e2e/.auth/ofertasin.json';
/** Irene: lo mismo con una frase que parte en dos renglones («Tu paquete vence antes de esta clase.»). Solo computadora. */
export const OFERTA_VENCE = 'tests/e2e/.auth/ofertavence.json';
export const CORREOS_2C: Record<string, string> = {
  [NUEVA_CEL]: 'primera-cel@prueba.mx',
  [NUEVA_COMPU]: 'primera-compu@prueba.mx',
  [SIN_CLASES_CEL]: 'sinclases-cel@prueba.mx',
  [SIN_CLASES_COMPU]: 'sinclases-compu@prueba.mx',
  [NUNCA]: 'nunca@prueba.mx',
  [VENCIDA_COMPU]: 'vencida-compu@prueba.mx',
  [ESPERA_CEL]: 'espera-cel@prueba.mx',
  [ESPERA_COMPU]: 'espera-compu@prueba.mx',
  [OFERTA_CEL]: 'oferta-cel@prueba.mx',
  [OFERTA_COMPU]: 'oferta-compu@prueba.mx',
  ...CORREOS_YA,
  [OFERTA_SIN]: 'ofertasin@prueba.mx',
  [OFERTA_VENCE]: 'ofertavence@prueba.mx',
};

/** D2 (`/textos`): entran una vez y se guarda su sesión. `dos`, `uno` y `acepta`, una por ancho (aceptar gasta el caso). */
export const CORREOS_TEXTOS: Record<string, string> = Object.fromEntries(
  ['dos', 'uno', 'acepta'].flatMap((caso) => (['cel', 'compu'] as const).map((w) => [`tests/e2e/.auth/textos-${caso}-${w}.json`, `textos-${caso}-${w}@prueba.mx`])),
);
export const textosDe = (caso: 'dos' | 'uno' | 'acepta', ancho: 'cel' | 'compu') => `tests/e2e/.auth/textos-${caso}-${ancho}.json`;

/** El 2e-avisos: una sesión por prueba que gasta avisos nuevos (o cambia interruptores) y por ancho. */
export const AVISOS_USOS = ['campana', 'pagina', 'elegir'] as const;
export const sesionAvisos = (uso: (typeof AVISOS_USOS)[number], ancho: 'cel' | 'compu') => `tests/e2e/.auth/avisos-${uso}-${ancho}.json`;
export const CORREOS_AVISOS: Record<string, string> = Object.fromEntries(
  AVISOS_USOS.flatMap((uso) => (['cel', 'compu'] as const).map((ancho) => [sesionAvisos(uso, ancho), `avisos-${uso}-${ancho}@prueba.mx`])),
);

/** Los dos proyectos de la alumna, con la sesión que le toca a cada ancho. */
export const ANCHOS = [
  ['alumna-telefono', 'cel'],
  ['alumna-computadora', 'compu'],
] as const;

/**
 * Toca el día `dia` de la tira (0 es el primero) contando solo los días con algo que reservar: la clase del domingo que
 * scripts/e2e-prepare.ts llena a propósito puede ser la única de ese día (`diasSinLugar` de horario.json), y según el día
 * de la semana cae en otro lugar de la tira (en lunes es el séptimo). Espera a que quede elegido: antes de eso la lista
 * todavía es la del día anterior, y una prueba que busca ahí su clase toca la de otro día o la ve despegarse del DOM.
 *
 * La tira solo llega a hoy + abreDias (7, la regla de siempre): horario.json trae también los días de después, que el
 * reloj ya armó pero las alumnas no ven. Y hoy sale solo si todavía tiene clase: de noche, pasada la última del día, la
 * tira trae un día con lugar menos (seis, con el domingo lleno). El botón se busca por su nombre, no por su lugar.
 */
export async function elegirDia(page: Page, dia: number) {
  const fecha = diaConLugar(dia);
  const boton = page.getByRole('group', { name: 'Días' }).getByRole('button', { name: nombreDelDia(fecha, hoyEnCancun()) });
  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'true');
}

/**
 * La fecha del día `dia` de la tira (0 es el primero) contando solo los días con algo que reservar (ver `elegirDia`). Para
 * abrir el horario ya en ese día (`?dia=`): de noche, si hoy trae una clase de las pruebas del panel (la que ya empezó,
 * scripts/e2e-prepare.ts), el horario abre en hoy con «Las clases de la tarde ya pasaron.» y nada que reservar.
 */
export function diaConLugar(dia: number): string {
  const { diasConClase, diasSinLugar } = horarioDePrueba();
  const hoy = hoyEnCancun();
  const hasta = masDias(hoy, ABRE_DIAS);
  const conLugar = diasConClase.filter((d) => d >= hoy && d <= hasta && !diasSinLugar.includes(d));
  const fecha = conLugar[dia];
  if (!fecha) throw new Error(`La tira de ${hoy} a ${hasta} trae ${conLugar.length} días con lugar (${conLugar.join(', ')}): no hay día ${dia}.`);
  return fecha;
}

/**
 * En el horario con cuenta: pasa a «Ver el día», elige el día `dia` de la tira (0 es el primero; ver `elegirDia`) y abre
 * la primera clase que se puede reservar. Devuelve la dirección de Elegir lugar.
 */
export async function abrirUnaClase(page: Page, dia = 1) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  await elegirDia(page, dia);
  // En computadora el menú también tiene un «Reservar»: solo las clases de la página.
  await page.getByRole('main').getByRole('link', { name: /Reservar$/ }).filter({ visible: true }).first().click();
  // La primera vez esta página se compila: con la máquina cargada (la Red corre dos a la vez) pasa de los 5 s.
  await expect(page).toHaveURL(/\/clase\/[0-9a-f-]{36}/, { timeout: 60_000 });
  return page.url();
}

/**
 * Las migas de computadora de una página hija («Mis clases · Tu camino», «Cuenta · Escríbenos»), como el dibujo (`.et`
 * con `.lnk`; `e-x-cam-1280`, `e-x-esc-1280` de la 4c y `b-con-1280` de la 3e): la liga en 14 sobre 21 y 500, en una caja
 * de 44 que asienta en la misma línea que el resto, así que el «·» y la etiqueta (12 px en mayúsculas) quedan 2 px abajo
 * del borde de arriba del texto de la liga, el «·» a 4.7 de su final y la etiqueta a 13.6–13.9. Se mide la letra (un
 * `Range`), no las cajas.
 */
export async function migasComoElDibujo(page: Page, liga: string) {
  const l = page.getByRole('main').getByRole('link', { name: liga, exact: true }).filter({ visible: true });
  await expect(l).toHaveCount(1);
  await expect(l).toHaveCSS('font-size', '14px');
  await expect(l).toHaveCSS('font-weight', '500');
  await expect(l).toHaveCSS('line-height', '21px');
  const m = await l.evaluate((a) => {
    const p = a.closest('p')!;
    const r = document.createRange();
    r.selectNodeContents(document.createTreeWalker(a, NodeFilter.SHOW_TEXT).nextNode()!);
    const texto = r.getBoundingClientRect();
    // Lo que sigue a la liga en el renglón: el «·» y la primera palabra de la etiqueta.
    const sigue: DOMRect[] = [];
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode() as Text | null; n && sigue.length < 2; n = w.nextNode() as Text | null) {
      if (a.contains(n) || !n.parentElement?.checkVisibility()) continue;
      for (const x of n.data.matchAll(/\S+/g)) {
        const q = document.createRange();
        q.setStart(n, x.index);
        q.setEnd(n, x.index + x[0].length);
        sigue.push(q.getBoundingClientRect());
        if (sigue.length === 2) break;
      }
    }
    const [punto, etiqueta] = sigue;
    return {
      alto: Math.round(p.getBoundingClientRect().height),
      bajaPunto: punto.top - texto.top,
      bajaEtiqueta: etiqueta.top - texto.top,
      aPunto: punto.left - texto.right,
      aEtiqueta: etiqueta.left - texto.right,
    };
  });
  expect(m.alto, `${liga}: alto del renglón`).toBe(44);
  expect(Math.abs(m.bajaPunto - 2), `${liga}: el «·» ${m.bajaPunto} abajo del texto de la liga (dibujo: 2)`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(m.bajaEtiqueta - 2), `${liga}: la etiqueta ${m.bajaEtiqueta} abajo (dibujo: 2)`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(m.aPunto - 4.7), `${liga}: el «·» a ${m.aPunto} de la liga (dibujo: 4.7)`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(m.aEtiqueta - 13.75), `${liga}: la etiqueta a ${m.aEtiqueta} de la liga (dibujo: 13.6 a 13.9)`).toBeLessThanOrEqual(0.5);
}

/**
 * Dónde quedó el aviso de «Listo» (4c, `e-av-*`). `top` es su borde de arriba ya quieto; `centro` y `columna`, el centro del
 * aviso y el de la columna de la página (sin el menú ni la columna derecha, si la hay), que mide `anchoColumna`; `tapa`, lo
 * de la cabecera que queda debajo de él sin apagarse: «LÜMA», la ✕, la flecha o la campana y, en computadora, también las
 * migas, el título y la etiqueta de arriba del título; `aire`, lo que lo separa de la ✕, la flecha y la campana a su altura
 * (Infinity si no hay ninguna); `renglones` y `frases`, del texto que se ve; `palomita`, si se ve.
 */
export async function lugarDelAviso(page: Page): Promise<{
  top: number;
  ancho: number;
  alto: number;
  centro: number;
  columna: number;
  anchoColumna: number;
  tapa: string[];
  aire: number;
  renglones: number;
  frases: number;
  palomita: boolean;
  fijo: boolean;
}> {
  const aviso = page.locator('[data-aviso]');
  await expect(aviso).toBeVisible();
  // Se mide quieto: la animación lo mueve 8 px al entrar, y lo que se apaga tarda 150 ms (las que no acaban, no cuentan).
  await aviso.evaluate(() => Promise.all(document.getAnimations().filter((x) => x.effect?.getComputedTiming().iterations !== Infinity).map((x) => x.finished.catch(() => null))));
  return aviso.evaluate((a) => {
    // La página puede estar bajada (la clase que se canceló estaba abajo): la cabecera se mira en su lugar.
    window.scrollTo(0, 0);
    const c = a.getBoundingClientRect();
    const main = document.querySelector('main')!;
    const pagina = main.querySelector('[data-pagina] > div')!.getBoundingClientRect();
    const derecha = [...main.querySelectorAll('aside')].find((x) => x.getBoundingClientRect().width > 0);
    const fin = derecha ? derecha.getBoundingClientRect().left : pagina.right;
    const visible = (x: Element) => x.getBoundingClientRect().width > 1 && x.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const botones = [...main.querySelectorAll('[aria-label^="Tus avisos"], [aria-label^="Regresar a"]')].filter(visible);
    const cabecera = [...main.querySelectorAll('span.font-heading, h1, h1 ~ p a, p:has(~ h1), p:has(~ h1) a')].filter(
      (x) => visible(x) && (window.innerWidth >= 1024 || !x.matches('h1, p')) && (!x.matches('span') || x.textContent === 'LÜMA'),
    );
    const encima = (r: DOMRect) => r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom;
    // De los botones cuenta su círculo; de los textos, la letra: un renglón ocupa todo el ancho aunque su texto sea corto, y
    // de su alto solo cuenta la mayúscula (0.7 de la letra en Outfit; lo demás es el aire del renglón, como en casos-2f).
    const letra = (x: Element) => {
      const r = document.createRange();
      r.selectNodeContents(x);
      const aire = (q: DOMRect) => Math.max(0, (q.height - parseFloat(getComputedStyle(x).fontSize) * 0.7) / 2);
      return [...r.getClientRects()].map((q) => new DOMRect(q.left, q.top + aire(q), q.width, q.height - 2 * aire(q)));
    };
    const tapa = [...botones.filter((x) => encima(x.getBoundingClientRect())), ...cabecera.filter((x) => letra(x).some(encima))];
    const aire = Math.min(
      Infinity,
      ...botones
        .map((x) => x.getBoundingClientRect())
        .filter((r) => r.top < c.bottom && c.top < r.bottom)
        .map((r) => Math.max(r.left - c.right, c.left - r.right)),
    );
    // Se queda arriba aunque la página baje: va `fixed` contra la pantalla, no contra la columna.
    window.scrollTo(0, 300);
    const fijo = Math.abs(a.getBoundingClientRect().top - c.top) < 0.5;
    window.scrollTo(0, 0);
    const texto = [...a.querySelectorAll(':scope > span i')].filter((i) => i.checkVisibility());
    const renglones = new Set(
      texto.flatMap((i) => {
        const r = document.createRange();
        r.selectNodeContents(i);
        return [...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top));
      }),
    ).size;
    return {
      top: Math.round(c.top),
      ancho: Math.round(c.width),
      alto: Math.round(c.height),
      centro: Math.round(c.left + c.width / 2),
      columna: Math.round((pagina.left + fin) / 2),
      anchoColumna: Math.round(fin - pagina.left),
      tapa: tapa.map((x) => x.getAttribute('aria-label') ?? x.textContent ?? ''),
      aire: Math.round(aire * 10) / 10,
      renglones,
      frases: texto.length,
      palomita: a.querySelector('svg')?.checkVisibility() ?? false,
      fijo,
    };
  });
}

/** La letra más grande del aparato o del navegador: el tamaño base al 150 %. */
export const letraGrande = (page: Page) => page.addStyleTag({ content: 'html{font-size:150%!important}' });

/** Las palabras de esa pieza que quedaron partidas en dos renglones (no cuentan las que solo lee el lector de pantalla). */
export const palabrasPartidas = (pieza: Locator) =>
  pieza.evaluate((caja) => {
    const textos = document.createTreeWalker(caja, NodeFilter.SHOW_TEXT);
    const partidas: string[] = [];
    while (textos.nextNode()) {
      const n = textos.currentNode as Text;
      if (n.parentElement!.getBoundingClientRect().width <= 1) continue;
      for (const m of n.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) partidas.push(m[0]);
      }
    }
    return partidas;
  });

/**
 * Aire del error de la liga del código (`j-lcod-*`): del borde de abajo de la liga «Entra con un código» al error, y del
 * error al borde de arriba de «Entrar». El error empieza donde acaba el área de toque de la liga (0) y deja 12 hasta «Entrar».
 */
export async function aireDelErrorDeLaLiga(hoja: Locator, error: Locator): Promise<{ liga: number; entrar: number }> {
  const e = await error.boundingBox();
  const l = await hoja.getByRole('button', { name: /Entra con un código$/ }).boundingBox();
  const en = await hoja.getByRole('button', { name: 'Entrar', exact: true }).boundingBox();
  return { liga: Math.round(e!.y - (l!.y + l!.height)), entrar: Math.round(en!.y - (e!.y + e!.height)) };
}

/**
 * H15: el aire entre el aviso de un botón que falló y los botones de junto (como `mide-errores.cjs` del diseño).
 * `arriba`: del botón de antes al aviso; `abajo`: del aviso al botón de después. null si junto no hay botón.
 */
export async function aireDelError(error: Locator): Promise<{ arriba: number | null; abajo: number | null }> {
  return error.evaluate((e) => {
    const caja = (x: Element) => x.getBoundingClientRect();
    const esBoton = (x: Element | null): x is Element => !!x && x.matches('button, a') && caja(x).height > 0;
    const c = caja(e);
    const antes = e.previousElementSibling;
    const despues = e.nextElementSibling;
    return {
      arriba: esBoton(antes) ? Math.round(c.top - caja(antes).bottom) : null,
      abajo: esBoton(despues) ? Math.round(caja(despues).top - c.bottom) : null,
    };
  });
}

/**
 * C4 de la comparación del 2f (`.campo-m` de mas.css): dónde va el ícono de un error. `arriba`, del borde de arriba
 * del error al del ícono (2: junto al primer renglón, también con dos); `hueco`, del ícono al texto (6); `renglones`.
 */
export async function iconoDelError(error: Locator): Promise<{ arriba: number; hueco: number; renglones: number }> {
  return error.evaluate((p) => {
    const svg = p.querySelector('svg')!;
    const icono = svg.getBoundingClientRect();
    const caja = p.getBoundingClientRect();
    const texto = document.createRange();
    texto.setStartAfter(svg);
    texto.setEnd(p, p.childNodes.length);
    const renglones = new Set([...texto.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
    return { arriba: Math.round(icono.top - caja.top), hueco: Math.round(texto.getBoundingClientRect().left - icono.right), renglones };
  });
}

/**
 * Si `l` puede tomar el foco (lo que no puede, tampoco está en el orden del tabulador ni responde al teclado). Lo que se
 * apaga mientras está un aviso y se toca (los botones de vista, las caritas, las migas) no debe poder. Deja el foco donde
 * estaba.
 */
export async function tomaElFoco(l: Locator): Promise<boolean> {
  return l.evaluate((el) => {
    const antes = document.activeElement;
    (el as HTMLElement).focus({ preventScroll: true });
    const si = document.activeElement === el;
    if (si && antes instanceof HTMLElement && antes !== document.body) antes.focus({ preventScroll: true });
    else if (si) (el as HTMLElement).blur();
    return si;
  });
}

/**
 * I15: el aire, en px, del borde de abajo de `arriba` al borde de arriba de `abajo`. Para lo que no es un botón junto
 * al error: el renglón de la casilla del permiso, o del error al botón que queda fuera de su grupo.
 */
export async function aireEntre(arriba: Locator, abajo: Locator): Promise<number> {
  const a = await arriba.boundingBox();
  const b = await abajo.boundingBox();
  if (!a || !b) throw new Error('aireEntre: uno de los dos no se ve');
  return Math.round(b.y - (a.y + a.height));
}

/** Entra con un correo nuevo y llega a Tus datos. */
export async function cuentaNueva(page: Page, nombre: string, entrar = '/entrar'): Promise<Locator> {
  await visit(page, entrar);
  await pedirCodigo(page, correoDe(page, nombre));
  await escribirCodigo(page);
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByRole('heading', { name: '¿Cómo te llamas?' })).toBeVisible();
  return hoja;
}

/** La casilla «Acepto los Términos y el Aviso de privacidad.» de Tus datos (D-62). */
export const casillaTerminos = (hoja: Locator) => hoja.getByRole('checkbox', { name: 'Acepto los Términos y el Aviso de privacidad.' });

/** Toca el cuadro de la casilla de Términos (la del navegador está escondida debajo) y queda marcada. */
export async function marcarTerminos(hoja: Locator) {
  await hoja.locator('label[for="terminos"]').first().click();
  await expect(casillaTerminos(hoja)).toBeChecked();
}

/** Llena Tus datos, acepta los Términos y sigue. */
export async function llenarDatos(hoja: Locator) {
  await hoja.getByLabel('Nombre', { exact: true }).fill('Renata');
  await hoja.getByLabel('Apellido').fill('Solís');
  await hoja.getByLabel('Celular', { exact: true }).fill('9981115530');
  await hoja.getByLabel('Día').fill('14');
  await hoja.getByLabel('Mes', { exact: true }).fill('3');
  await hoja.getByLabel('Año').fill('1995');
  await marcarTerminos(hoja);
  await hoja.getByRole('button', { name: 'Continuar' }).click();
  await expect(hoja.getByRole('heading', { name: 'Cuéntale a tu coach cómo llegas.' })).toBeVisible();
}

/**
 * Termina Conócete con lo mínimo: «No», «No», la casilla y «Guardar» (lo de salud no se salta; el contacto vive en Mis datos).
 */
export async function terminarConocete(hoja: Locator) {
  await hoja.getByRole('group', { name: '¿Tienes alguna lesión o molestia?' }).getByRole('button', { name: 'No' }).click();
  await hoja.getByRole('group', { name: '¿Estás embarazada?' }).getByRole('button', { name: 'No' }).click();
  await hoja.getByText(/Acepto que LÜMA guarde estos datos para cuidarme/).click({ position: { x: 4, y: 4 } });
  await hoja.getByRole('button', { name: /^Guardar/ }).click();
  await expect(hoja.page().getByRole('dialog')).toHaveCount(0);
}

/**
 * Una alumna nueva con sus datos y Conócete («No», «No» y su permiso), ya en la app: en Mis datos, Tu salud
 * dice «Actualizar». Para las pruebas que cambian sus datos (no tocan a Sofía).
 */
export async function alumnaLista(page: Page, nombre: string): Promise<string> {
  const hoja = await cuentaNueva(page, nombre);
  await llenarDatos(hoja);
  await terminarConocete(hoja);
  return correoDe(page, nombre);
}

/**
 * La regla única del aviso de «Listo» (4c, `e-av-*`, aprobada el 2026-12-11): arriba y al centro, con palomita, sin tapar
 * nada de la cabecera (lo que queda debajo se apaga) y a 8 px o más de la ✕, la flecha y la campana. Celular: a 16 de
 * arriba, hasta la pantalla menos 152, en dos renglones como máximo y, con dos frases, una por renglón. Tableta: a 28, hasta
 * 408. Computadora: a 20, de 40 de alto o más, hasta 560 o la columna menos 80; si no cabe en un renglón, una frase por renglón.
 */
export async function avisoArriba(page: Page) {
  const l = await lugarDelAviso(page);
  const w = page.viewportSize()!.width;
  expect(l.tapa, 'lo que el aviso tapa sin apagarse').toEqual([]);
  expect(l.aire, 'aire con la ✕, la flecha y la campana').toBeGreaterThanOrEqual(8);
  expect(Math.abs(l.centro - l.columna), 'al centro de la columna').toBeLessThanOrEqual(1);
  expect(l.palomita, 'con palomita').toBe(true);
  expect(l.fijo, 'se queda arriba al bajar la página').toBe(true);
  // Desde la 4c (`h-av-*`) todos los avisos de celular y tableta traen su texto corto: dos renglones como máximo.
  expect(l.renglones, 'renglones').toBeLessThanOrEqual(2);
  if (w >= 1024) {
    const tope = Math.min(560, l.anchoColumna - 80);
    expect(l.top).toBe(20);
    expect(l.alto).toBeGreaterThanOrEqual(40);
    expect(l.ancho).toBeLessThanOrEqual(tope);
    // Si no cabe en uno, parte entre frases, nunca a media frase.
    if (l.renglones > 1) expect(l.renglones, 'una frase por renglón').toBeLessThanOrEqual(l.frases);
  } else if (w >= 600) {
    expect(l.top).toBe(28);
    expect(l.ancho).toBeLessThanOrEqual(408);
  } else {
    expect(l.top).toBe(16);
    expect(l.ancho).toBeLessThanOrEqual(w - 152);
    if (l.frases > 1) expect(l.renglones, 'una frase por renglón').toBeGreaterThanOrEqual(2);
  }
}

/** Las alumnas del 2d (scripts/e2e-prepare.ts, tareas 12 y 17). Su sesión la guarda mis-clases.alumna.setup.ts. */
export const auth2d = (nombre: string) => `tests/e2e/.auth/2d-${nombre}.json`;
/** Una por ancho (`<nombre>-cel` y `<nombre>-compu`). */
const POR_ANCHO_2D = ['misclases', 'cambia', 'ocupa', 'cambiasigue', 'meta-seguir', 'meta-cerrar', 'meta-escape', 'meta-camino', 'congela', 'avisos'];
/** Una sola, para los dos anchos. */
const UNA_2D: string[] = [
  'cambiafuera',
  'llego',
  'camino',
  'meta-afuera-compu',
  'congela-pausa',
  'congela-lejos',
  'congela-revision',
  'congela-aceptada',
  'congela-nosepudo',
  'congela-usada',
  'congela-fila',
  'congela-vence',
  'congela-dos',
  'quita-dos',
];
export const CORREOS_2D: Record<string, string> = Object.fromEntries([
  ...POR_ANCHO_2D.flatMap((n) => ['cel', 'compu'].map((a) => [auth2d(`${n}-${a}`), `${n}-${a}@prueba.mx`])),
  ...UNA_2D.map((n) => [auth2d(n), `${n}@prueba.mx`]),
]);

/** Las reservas de sus próximas clases, por las ligas de Mis clases (`?clase=` o `?cancelar=`). */
export async function reservasDe(page: Page) {
  await page.goto('/mis-clases');
  const hrefs = await page.locator('a[href*="clase="], a[href*="cancelar="]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
  const ids = hrefs.map((h) => {
    const q = new URL(h, 'http://x').searchParams;
    return q.get('cancelar') ?? q.get('clase');
  });
  return new Set(ids.filter((id): id is string => !!id));
}

/** Lo que dejó scripts/e2e-prepare.ts para las pruebas de la tarea 17 (`datos2d.tarea17` de tests/e2e/fixtures/datos-2d.json). */
export type Datos17 = {
  /** Por ancho: su reserva (del paquete que vence en 2 días) y una clase de cuando ya corre el de la fila. */
  sigue: Record<'cel' | 'compu', { reserva: string; clase: string }>;
  /** Por ancho: el reformer que otra alumna ocupa en la última clase a tiempo de `misclases-<ancho>`. */
  tuClase: Record<'cel' | 'compu', { ocupado: string }>;
  /** El paquete en fila de `congela-fila`. */
  fila: string;
  /** Un paquete de otra alumna. */
  ajeno: string;
  /** `congela-vence`: el día después de su vencimiento, en palabras, y el aviso al tocarlo. */
  vence: { despues: string; aviso: string };
};
/** Se lee al correr (lo escribe el servidor al arrancar), no al cargar el archivo. */
export const datos17 = (): Datos17 => JSON.parse(readFileSync('tests/e2e/fixtures/datos-2d.json', 'utf8')).tarea17;
/** Los días del horario de prueba (tests/e2e/fixtures/horario.json, que escribe scripts/e2e-prepare.ts). */
const horarioDePrueba = (): { diasConClase: string[]; diasSinLugar: string[] } => {
  const h = JSON.parse(readFileSync('tests/e2e/fixtures/horario.json', 'utf8')) as { diasConClase: string[]; diasSinLugar?: string[] };
  return { diasConClase: h.diasConClase, diasSinLugar: h.diasSinLugar ?? [] };
};
/** La clase que Sofía ya tiene reservada desde la preparación (la última hasta hoy + 6; de horario.json). */
export const claseDeSofia = (): string => (JSON.parse(readFileSync('tests/e2e/fixtures/horario.json', 'utf8')) as { claseDeSofia: string }).claseDeSofia;

/** Cuántos días adelante ven las alumnas (`abreDias`): las pruebas de la alumna corren con la regla de siempre. */
const ABRE_DIAS = 7;
/** «2026-12-08» más `n` días, en el calendario (sin horas). */
const masDias = (fecha: string, n: number) => {
  const [y, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const partesDelDia = (fecha: string) => {
  const [y, m, d] = fecha.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { d, dia: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][w], corto: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][w] };
};
/**
 * El nombre del botón de ese día en la tira: empieza con lo que se ve («HOY 5» → «Hoy 5, sábado 5»; «DOM 6» → «Dom 6,
 * domingo 6»: WCAG 2.5.3) y puede seguir con «, tienes clase».
 */
const nombreDelDia = (fecha: string, hoy: string) => {
  const { d, dia, corto } = partesDelDia(fecha);
  return new RegExp(`^${fecha === hoy ? 'Hoy' : corto} ${d}, ${dia} ${d}(,|$)`);
};

/** El día de hoy en Cancún, «2026-12-05»: la hora del estudio, no la de la máquina. */
export const hoyEnCancun = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(new Date());

/**
 * El primer botón de la tira de días, como debe verse y nombrarse: el primer día con clase desde hoy (de
 * tests/e2e/fixtures/horario.json, que escribe scripts/e2e-prepare.ts). Es «HOY» solo si hoy tiene clase; pasada la
 * última del día, o en domingo, la tira empieza mañana. Hoy se mira al correr: la preparación pudo ser antes de las 12.
 * `hoys` son los «hoy» de antes y de después de cargar la página: si la medianoche cae en medio, vale cualquiera.
 */
export function primerDiaDeLaTira(hoys: string[]): { texto: RegExp; nombre: RegExp } {
  const { diasConClase } = horarioDePrueba();
  const formas = [...new Set(hoys)].map((hoy) => {
    const fecha = diasConClase.find((d) => d >= hoy);
    if (!fecha) throw new Error(`El horario de prueba no tiene clases desde ${hoy}.`);
    const { d, corto } = partesDelDia(fecha);
    const texto = fecha === hoy ? `^HOY\\s*${d}$` : `^${corto.toUpperCase()}\\s*${d}$`;
    return { texto, nombre: nombreDelDia(fecha, hoy).source };
  });
  return { texto: new RegExp(formas.map((f) => `(${f.texto})`).join('|')), nombre: new RegExp(formas.map((f) => `(${f.nombre})`).join('|')) };
}

/** `cambiar` es la reserva de Olga (en `anotada`) y `llenaDia` el día de `llena`: no son clases. */
export type CasoEspera = 'llena' | 'anotada' | 'tiempo' | 'libre' | 'oferta' | 'noLoQuiero' | 'cambiar' | 'llenaDia' | 'avisoYa' | 'claseYa' | 'relojYa' | 'yendoYa' | 'pestanasYa';
/** Las clases que preparó `scripts/e2e-prepare.ts` para cada ancho del 2e-espera (tests/e2e/.auth/espera.json). */
export const casos = (ancho: 'cel' | 'compu') => (JSON.parse(readFileSync('tests/e2e/.auth/espera.json', 'utf8')) as Record<'cel' | 'compu', Record<CasoEspera, string>>)[ancho];

/**
 * Una página nueva con la alumna adentro (entra con su código), al ancho del proyecto o al que se pida (las capturas de la 4c
 * lo cambian a 360, 768, 1024 o 1440), con la letra a tamaño real.
 */
export async function entrarComo(browser: Browser, info: TestInfo, correo: string, viewport?: { width: number; height: number }): Promise<Page> {
  const compu = info.project.name === 'alumna-computadora';
  const page = await browser.newPage({
    viewport: viewport ?? (compu ? { width: 1280, height: 900 } : info.project.use.viewport),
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

/**
 * El ícono de la app (components/alumna/icono-app.tsx, parte D de la 4c): su tamaño, sus esquinas y la línea fina por
 * dentro (`rgba(44,44,44,.1)`), que va encima del ícono y no lo achica (con un borde, la imagen medía 2 px menos). De la
 * sombra se quitan las capas transparentes que Tailwind pone para el anillo. El tamaño es el de la caja sin transformar
 * (`offsetWidth`): la ventana de computadora entra creciendo de .96 a 1 en 450 ms, y medida a medio camino daba 31 por 32.
 */
export async function iconoApp(img: Locator): Promise<{ ancho: number; alto: number; radio: string; borde: string; linea: string }> {
  return img.evaluate((el) => {
    const caja = el.parentElement!;
    const imagen = el as HTMLImageElement;
    return { ancho: imagen.offsetWidth, alto: imagen.offsetHeight, radio: getComputedStyle(caja).borderRadius, borde: getComputedStyle(el).borderTopWidth, linea: getComputedStyle(caja, '::after').boxShadow.split(/,\s*(?=rgba?\()/).filter((s) => !s.startsWith('rgba(0, 0, 0, 0)')).join(', ') };
  });
}
/** La línea fina del ícono, como la da el navegador. */
export const LINEA_ICONO = 'rgba(44, 44, 44, 0.1) 0px 0px 0px 1px inset';

// --- bloque 14 B ---
/**
 * Cuántos botones trae la tira del horario con la base de prueba, de los datos y no de la pantalla: los días con clase de
 * hoy a hoy + abreDias (7, o E2E_ABRE_DIAS en su grupo; horario.json). Las clases nacen solo hacia adelante y las de hoy
 * ya pasadas siguen en la tira (`loadHorario`): la cuenta queda fija desde la preparación.
 */
export function botonesDeLaTira(): number {
  const { diasConClase } = horarioDePrueba();
  const hoy = hoyEnCancun();
  const hasta = masDias(hoy, Number(process.env.E2E_ABRE_DIAS) || ABRE_DIAS);
  return diasConClase.filter((d) => d >= hoy && d <= hasta).length;
}
/** ¿Con la base de prueba, la tira es la larga (más de 7 botones, bloque 14 B)? */
export const conTiraLarga = () => botonesDeLaTira() > 7;
