import { expect, type Locator, type Page } from '@playwright/test';

// Lo común de las capturas (la red de la base compartida): las del panel (capturas-panel.spec.ts) y las de la alumna
// (capturas*.alumna.ts) se toman igual, sin reloj y sin animaciones, para que dos corridas salgan iguales punto por punto.
// `pnpm red panel|alumna` las corre en el contenedor de test:e2e:hora a una hora fija y las compara con la base.

/**
 * La rueda de «…ando» (`Spinner`: «Tomando tu lugar…», «Anotándote…», «Saliendo de la lista…») quieta en las fotos, sin
 * cambiar la app: en la página de la prueba no gira nunca (`animation: none`) y sale siempre en su primer cuadro, el mismo
 * que dejaba `detenerInfinitas`. Detenerla justo antes de la foto no bastaba: mientras gira tiene su propia capa (y dentro
 * de una hoja, con el botón ocupado a .82, se pinta aparte), y en 5 fotos de la lista de espera la cuenta de la máquina y
 * la de la CI no cuadraban (de 2 a 209 puntos, Red de la tanda 3 de la 4c). Así nunca tiene capa. Va en una hoja de estilo
 * adoptada (no en el DOM: React no la ve al hidratar) desde que abre cada página. La pone `visit` con CAPTURAS=1.
 *
 * Igual la entrada de las piezas del panel (`.rise`, globals.css: sube 8 px y aparece en .25 s): en las fotos nunca corre
 * y cada pieza sale desde el principio como queda al terminar (opacidad 1, sin desplazamiento), sin capa propia. Mientras
 * corre, cada pieza va en su capa, y Chromium pinta su letra con suavizado gris y no con el de color (subpíxel): en la Red
 * salían las píldoras de «Tu semana» del Inicio de la coach unas con uno y otras con otro (de 192 a 796 puntos, cada
 * corrida otras), y la ficha de Permisos (`Entra`, la tarjeta de «Su cuenta» y la de sus permisos) a veces en su primer
 * cuadro, vacía (54 y 56 %): repetirla antes de la foto (`sinAnimacionesTerminadas`) le daba otra vez capa, y con la
 * máquina cargada el compositor se quedaba en el primer cuadro aunque la página la diera por terminada. Las de
 * `luma-entra` que no van con `.rise` (Ajustes, Políticas, Textos) siguen como estaban.
 *
 * Y la entrada de los avisos de la alumna (el de «Listo», `a-aviso-entra`, y el del lugar liberado que flota,
 * `a-oferta-entra`: bajan unos px y aparecen; su último cuadro es su estilo de siempre), por lo mismo que `.rise`: en la Red
 * 50461853395 `4c-horario-flota-dos-1024` salió sin el aviso (7 %) aunque seguía puesto, sin irse y con su punto esperando
 * (a 1280 y 1440, en la misma prueba, salió bien: al cambiar el ancho se volvió a pintar). No era su cuenta de 8 s: ido, no
 * vuelve. Su salida (`data-saliendo`) sí corre: la necesitan las pruebas que lo dejan irse (`avisoSuelto`).
 */
export const RUEDA_QUIETA = '.animate-spin,.rise,.reporte-entra,.aro-se-cierra,.disco-crece,.se-abre,[data-aviso]:not([data-saliendo]),[data-aviso-oferta]:not([data-saliendo]){animation:none!important}';
const conRuedaQuieta = new WeakSet<Page>();

/**
 * Lo mismo en cada página que abre `visit` con CAPTURAS=1: además de la rueda quieta, las cuentas de los avisos de la
 * alumna en pausa desde el principio (`cuentasQuietas`, abajo).
 */
export async function ruedaQuieta(page: Page) {
  if (conRuedaQuieta.has(page)) return;
  conRuedaQuieta.add(page);
  await page.addInitScript((css) => {
    const hoja = new CSSStyleSheet();
    hoja.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja];
    (window as typeof window & { __cuentasQuietas?: boolean }).__cuentasQuietas = true;
  }, RUEDA_QUIETA);
}

/**
 * El interruptor de las cuentas de los avisos de la alumna (`use-cuenta-pausable.ts`; solo existe con NEXT_PUBLIC_E2E=1,
 * lo pone playwright.config.ts): con `true`, el aviso de «Listo» (6 s) y el del lugar liberado que flota (8 s) no se van
 * solos, como con el puntero encima; con `false`, siguen con lo que les quedaba. En las capturas empieza en `true` en cada
 * página (`ruedaQuieta`): la foto ya no corre contra la cuenta (antes, con la máquina cargada, pasaban los 6 u 8 s y la foto
 * salía sin el aviso). Sin cambiar nada a la vista: no es el puntero, así que nada sale «al pasar».
 */
export async function cuentasQuietas(page: Page, quietas: boolean) {
  await page.evaluate((quietas) => {
    (window as typeof window & { __cuentasQuietas?: boolean }).__cuentasQuietas = quietas;
    window.dispatchEvent(new Event('luma:cuentas-quietas'));
  }, quietas);
}

/** Espera a que carguen las fotos y a que la página deje de moverse. */
export async function quieta(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Las diferidas (loading=lazy) fuera de la vista no cargan solas: no se esperan.
    const pendientes = [...document.images].filter((img) => !img.complete && img.loading !== 'lazy');
    await Promise.all(
      pendientes.map(
        (img) =>
          new Promise((ok) => {
            img.addEventListener('load', ok, { once: true });
            img.addEventListener('error', ok, { once: true });
          }),
      ),
    );
  });
  await page.waitForTimeout(800);
}

/**
 * Las fotos diferidas (loading=lazy) de más abajo de la ventana, ya cargadas: en una foto entera salían a veces sí y a veces
 * no. Solo la llaman las del Inicio del panel (las caras de las coaches en las clases de hoy); `quieta` no las espera.
 */
export async function cargarDiferidas(page: Page) {
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = 'eager';
        return img.decode().catch(() => undefined);
      }),
    );
  });
}

/**
 * Lo que cambia con el tiempo que tarda la corrida, y no con el código, escrito igual en todas las corridas (solo en la
 * página capturada; la app no se toca). La red corre a una hora fija (RED_HORA) y el reloj sigue corriendo desde ahí, así
 * que las horas de las clases, las fechas y el día de la semana ya salen iguales y se quedan como son (antes se
 * reescribían todas y la red no veía si una hora o una fecha cambiaba). Se fija solo:
 * - las cuentas regresivas y su aro (`role="timer"`, la lista de espera): avanzan con cada segundo de la corrida;
 *   también la del aviso «Se liberó tu lugar», que va como texto suelto («Te quedan 3 min para tomarlo»), y los
 *   segundos de «Reenviar en 0:25» (quedan en «00»);
 * - «Hace 5 min» / «hace 2 h» (avisos, «Lo último»), con su mayúscula; «Sigue en 12 min» (las clases de hoy del Inicio);
 * - la hora de algo que pasó durante la corrida: «Hoy, 3:12 p. m.», «ayer, 03:12», «hoy a la 1:12 p. m.»,
 *   «Lun 7 dic, 11:02» (Mis movimientos);
 * - el saludo según la hora, por si la corrida cruza el mediodía o la tarde.
 * Con `vigilar`, se queda vigilando hasta `soltarReloj`: lo que la app vuelva a escribir (la cuenta regresiva, cada 30 s)
 * se fija otra vez en el acto, antes de que se pinte. Con `horas`, «Hoy, 8:20 AM» y las demás horas se quedan como son: solo
 * para una escena de hora fija (la del muestrario), que sale igual en todas las corridas.
 */
export async function sinReloj(page: Page, { vigilar = false, horas = false } = {}) {
  await page.evaluate(({ vigilar, horas }) => {
    // La hora de algo que pasó en la corrida va después de «Hoy, », «ayer, », «hoy a las » o de un día corto («Lun 7 dic, »).
    // La hora se escribe con la misma forma que traía: «12:00», «12:00 p. m.» o «12:00 PM» («Entró por última vez», Personas).
    const HORA = String.raw`\d{1,2}:\d{2}(\s?(?:[ap]\.\s?m\.|[AP]M\b))?`;
    type Cambio = [RegExp, string | ((...m: string[]) => string)];
    const hora = (sufijo?: string) => (!sufijo ? '12:00' : /M$/.test(sufijo) ? '12:00 PM' : '12:00 p. m.');
    const deHoras: Cambio[] = [
      [new RegExp(String.raw`\b([Hh]oy|[Aa]yer), ${HORA}`, 'g'), (_t, dia, s) => `${dia}, ${hora(s)}`],
      [new RegExp(String.raw`\b([Hh]oy|[Aa]yer) a las? ${HORA}`, 'g'), (_t, dia, s) => `${dia} a las ${hora(s)}`],
      [new RegExp(String.raw`\b((?:Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d{1,2} [a-z]{3}), ${HORA}`, 'g'), (_t, dia, s) => `${dia}, ${hora(s)}`],
    ];
    const cambios: Cambio[] = [
      ...(horas ? [] : deHoras),
      [/\b([Hh]ace) \d+ (?:segundos?|minutos?|min|horas?|h)\b/g, '$1 1 min'],
      // «Reenviar en 0:26» (el código de Entrar y el del correo nuevo): la app lo escribe en un solo texto (code-step.tsx y
      // hoja-correo.tsx); partido en «0:» y «26», no se podría fijar aquí.
      [/\b(Reenviar en 0):\d{2}\b/g, '$1:00'],
      [/\bSigue en \d+ min\b/g, 'Sigue en 8 min'],
      [/\bBuen(?:os días|as tardes|as noches)\b/g, 'Buenos días'],
    ];
    // «Lo último» (Inicio del panel): solo cuándo pasó («ahora», «8:02 PM»). La hora de la clase, en la frase, no cambia.
    const enUltimo: Cambio[] = [
      [/^ahora$/, 'hace 1 min'],
      [/^\d{1,2}:\d{2} [AP]M$/, '12:00 PM'],
    ];
    // Dentro de la cuenta regresiva: «26:41», «3 h 56 min», «27 min», «45 s».
    const enReloj: Cambio[] = [
      [/\b\d+:\d{2}\b/g, '30:00'],
      [/\b\d+ h(?: \d+ min)?\b/g, '1 h 30 min'],
      [/\b\d+ (?:min|s)\b/g, '30 min'],
    ];
    // Fuera del reloj, la misma cuenta regresiva escrita en el texto (el aviso «Se liberó tu lugar»: «Te quedan 3 min para
    // tomarlo»). Dentro del reloj ya la fija `enReloj`; no se aplica ahí para no cambiar la del boleto.
    const fueraDelReloj: Cambio[] = [
      [/\b([Tt]e queda(?:n)?) (?:\d+ h(?: \d+ min)?|\d+ (?:min|s))\b/g, '$1 30 min'],
    ];
    // Solo escribe lo que hay que cambiar: lo ya fijo no se toca (así el vigilante no se despierta a sí mismo sin fin).
    const fijar = () => {
      const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = recorrido.nextNode(); n; n = recorrido.nextNode()) {
        const antes = n.nodeValue ?? '';
        const padre = n.parentElement;
        const propios = padre?.closest('[role="timer"]')
          ? enReloj
          : padre?.closest('section[aria-labelledby="ini-ultimo"] time')
            ? enUltimo
            : fueraDelReloj;
        const despues = [...propios, ...cambios].reduce(
          (t, [re, por]) => (typeof por === 'string' ? t.replace(re, por) : t.replace(re, por)),
          antes,
        );
        if (despues !== antes) n.nodeValue = despues;
      }
      // El aro de la cuenta regresiva (`role="timer"`, components/alumna/espera/reloj.tsx) avanza con el reloj: se dibuja
      // siempre a tres cuartos, sin su transición de 1 s (para que la foto no la tome a medias).
      for (const aro of document.querySelectorAll<SVGElement>('[role="timer"] circle[stroke-dasharray]')) {
        if (aro.getAttribute('stroke-dasharray') === '216.8 289') continue;
        aro.style.transition = 'none';
        aro.setAttribute('stroke-dasharray', '216.8 289');
      }
      // Con menos de una hora, el número va solo («11») y «min» aparte.
      for (const b of document.querySelectorAll('[role="timer"] b')) {
        if (/^\d+$/.test(b.textContent ?? '') && b.textContent !== '30') b.textContent = '30';
      }
      // La barra de horarios de Entrar (app/entrar/hoy-del-estudio.tsx): la hora, lo que falta y el avance de la clase de
      // ahora corren con el reloj. Se escribe en su mismo nodo de texto, para que React siga con el suyo. El avance cambia
      // junto con el minuto (un cambio de texto): con eso el vigilante ya lo vuelve a fijar, sin vigilar cada `style`.
      const texto = (sel: string, de: (t: string) => string) => {
        for (const e of document.querySelectorAll(sel)) {
          const n = e.firstChild;
          if (n && n.nodeType === Node.TEXT_NODE && n.nodeValue !== de(n.nodeValue ?? '')) n.nodeValue = de(n.nodeValue ?? '');
        }
      };
      texto('[data-reloj-h]', () => '11');
      texto('[data-reloj-m]', () => '00');
      texto('[data-reloj-frase]', (t) => t.replace(/\b\d+ h(?: \d+ min)?|\b\d+ min/g, '30 min'));
      for (const e of document.querySelectorAll<HTMLElement>('[data-avance="ancho"]')) if (e.style.width !== '50%') e.style.width = '50%';
      for (const e of document.querySelectorAll<HTMLElement>('[data-avance="marca"]')) if (!e.style.translate.startsWith('50%')) e.style.translate = '50% 0';
    };
    fijar();
    const w = window as typeof window & { __relojFijo?: MutationObserver };
    if (vigilar && !w.__relojFijo) {
      // El vigilante corre justo después de cada cambio de la app (una microtarea) y antes de pintar.
      w.__relojFijo = new MutationObserver(fijar);
      w.__relojFijo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['stroke-dasharray'] });
    }
  }, { vigilar, horas });
}

/** Deja de vigilar (`sinReloj(page, { vigilar: true })`): después de la foto, la app sigue como siempre. */
export async function soltarReloj(page: Page) {
  await page.evaluate(() => {
    const w = window as typeof window & { __relojFijo?: MutationObserver };
    w.__relojFijo?.disconnect();
    delete w.__relojFijo;
  });
}

/**
 * Antes de la foto: que las ventanas y hojas (`role="dialog"`) estén en su lugar final (la misma caja dos cuadros
 * seguidos), que Chromium termine de volver a pintar lo que cambió sinReloj (si la foto llegaba antes, en las hojas del
 * celular salía a veces con otro suavizado) y que todo quede pintado de nuevo en su lugar final.
 */
async function asentada(page: Page) {
  await sinAnimacionesTerminadas(page);
  await detenerInfinitas(page);
  await page.evaluate(async () => {
    const cuadro = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const lugares = () =>
      [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')]
        .map((e) => {
          const r = e.getBoundingClientRect();
          return `${r.x},${r.y},${r.width},${r.height}`;
        })
        .join('|');
    let antes = lugares();
    for (let i = 0; i < 30; i++) {
      await cuadro();
      const ahora = lugares();
      if (ahora === antes) break;
      antes = ahora;
    }
    // Todo pintado otra vez donde está ahora. Chromium reusa lo ya pintado de lo que no cambió, y si lo que lo contiene se
    // movió una fracción de píxel (la ventana centrada o la hoja que crece al salir un error), lo reusado se queda con el
    // redondeo de antes: el borde de «Cuéntanos cuál» 1 px más arriba, el «1 h 30 min» del aro 2 px de la foto más abajo. Qué pieza
    // queda así depende de si se volvió a pintar antes o después de moverse (una transición de 200 ms que alcanzó o no,
    // el reloj que la app reescribió o no entre dos fotos), y eso cambia de una corrida a otra. Ocultar y mostrar la
    // página, con el estilo calculado en medio, obliga a pintar todo de nuevo; no se ve ni mueve nada. Menos lo que lleva
    // `visible` escrito (lo abierto de un desplegable): eso no se oculta con <html> y no se vuelve a pintar aquí.
    const html = document.documentElement;
    const antesVisible = html.style.visibility;
    html.style.visibility = 'hidden';
    // Calcula el estilo (y la caja) de toda la página con la página oculta.
    html.getBoundingClientRect();
    html.style.visibility = antesVisible;
    await cuadro();
  });
  await page.waitForTimeout(300);
}

/**
 * Las animaciones de entrada que ya terminaron (el menú de coach, `.a-co-m`: crece de 0.9 a 1) se quedan sostenidas en su
 * último cuadro, y Chromium sigue pintando ese pedazo a la escala que eligió a media animación: los íconos de trazo salían
 * con otro suavizado de una corrida a otra. Se quita, ya terminada, y Chromium lo vuelve a pintar a su tamaño (termina igual
 * que la página sin ella: no cambia nada a la vista; si dejara algo distinto, se queda como estaba).
 * Igual la sacudida de las casillas del código (`.a-tiembla`): la foto agarraba a veces un resto de menos de 0.01 px de su
 * desplazamiento y el borde de las casillas salía con otro tono.
 * Y el sello que se estampa en Tu camino (`.a-estampa`: baja de 1.9 a 1): los aros y las letras salían borrosos, y el último en
 * caer, además, pálido en unas corridas y en otras no.
 * Solo las que están en `SE_QUITAN`, por su nombre: quitar todas (también las que solo suben y aparecen, como
 * `luma-entra` en las tarjetas del panel) hacía que Chromium volviera a pintar esas tarjetas y su letra y sus esquinas salían
 * distintas de una corrida a otra.
 */
const SE_QUITAN = ['a-co-m', 'a-tiembla', 'a-estampa'];
/**
 * La entrada de las piezas del panel (`.rise`). En el contenedor, al abrir una página, a veces una pieza se queda pintada
 * en su primer cuadro (opacidad 0) aunque su entrada ya terminó y el navegador diga que se ve (en Windows no pasó):
 * faltaba el saludo del Inicio o la tarjeta de Avisos, y esperar más no la traía. Se repite con la página ya quieta;
 * termina igual, punto por punto. No se quita: con `cancel` las tarjetas salían con otro suavizado (arriba).
 * Las de `.rise` ya no corren en las fotos (`RUEDA_QUIETA`): repetirlas era lo que, con la máquina cargada, dejaba la
 * ficha de Permisos en su primer cuadro (con la CPU 6 veces más lenta, 6 de 6). Esto queda para las otras `luma-entra`.
 */
const ENTRADA = 'luma-entra';

async function sinAnimacionesTerminadas(page: Page) {
  await page.evaluate(async ({ SE_QUITAN, ENTRADA }) => {
    const valor = (el: Element, prop: string) => {
      const v = getComputedStyle(el).getPropertyValue(prop.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`));
      return prop === 'transform' ? new DOMMatrix(v === 'none' ? undefined : v).toString() : v;
    };
    for (const a of document.getAnimations()) {
      const efecto = a.effect as KeyframeEffect | null;
      const el = efecto?.target;
      if (a.playState !== 'finished' || !efecto || !el || !SE_QUITAN.includes((a as CSSAnimation).animationName)) continue;
      const props = [...new Set(efecto.getKeyframes().flatMap((k) => Object.keys(k)))].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p));
      const antes = props.map((p) => valor(el, p));
      a.cancel();
      if (props.some((p, i) => valor(el, p) !== antes[i])) {
        a.play();
        a.finish();
      }
    }
    const entradas = document.getAnimations().filter((a) => a.playState === 'finished' && (a as CSSAnimation).animationName === ENTRADA);
    for (const a of entradas) {
      a.currentTime = 0;
      a.play();
    }
    await Promise.allSettled(entradas.map((a) => a.finished));
  }, { SE_QUITAN, ENTRADA });
}

/**
 * Las animaciones sin fin (la rueda de «Saliendo de la lista…») tienen su propia capa mientras giran, y lo que va cerca se
 * pinta aparte. Playwright las quita (`animations: 'disabled'`) justo antes de la foto: las capas se juntaban en ese momento,
 * después del repintado de `asentada`, y la ✕ de la hoja salía a veces con otro suavizado (49 puntos). Se quitan antes, igual
 * que él (quedan en su primer cuadro: la foto es la misma), y `soltarInfinitas` las echa a andar después de la foto.
 */
async function detenerInfinitas(page: Page) {
  await page.evaluate(() => {
    const w = window as typeof window & { __infinitas?: Animation[] };
    w.__infinitas = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime === Infinity);
    for (const a of w.__infinitas) a.cancel();
  });
}

async function soltarInfinitas(page: Page) {
  await page.evaluate(() => {
    const w = window as typeof window & { __infinitas?: Animation[] };
    for (const a of w.__infinitas ?? []) if ((a.effect as KeyframeEffect | null)?.target?.isConnected) a.play();
    delete w.__infinitas;
  });
}

/**
 * Con CAP_COMPU_ANCHO (por ejemplo 1024) o CAP_CEL_ANCHO (360, 768), las capturas de computadora o de celular se sacan a
 * ese ancho y la página vuelve después a su ancho de siempre: sirve para revisar los anchos de DESIGN_RULES §11 sin
 * repetir cada prueba. Sin las variables no cambia nada.
 */
async function alAnchoPedido(page: Page, path: string) {
  const ancho = Number(path.includes('/computadora/') ? process.env.CAP_COMPU_ANCHO : path.includes('/celular/') ? process.env.CAP_CEL_ANCHO : 0);
  const vista = page.viewportSize();
  if (!ancho || !vista || vista.width === ancho) return async () => undefined;
  await page.setViewportSize({ width: ancho, height: vista.height });
  return async () => {
    if (!page.isClosed()) await page.setViewportSize(vista);
  };
}

/**
 * El ratón a la orilla de arriba a la izquierda, fuera de todo: el botón que se acaba de tocar no sale en la foto con su color
 * de «ratón encima» (en «¿Volver a abrir…?» y en los errores de mover y cerrar salía en tierra). Lo usan las capturas de
 * Clases (`capturas-clases-*`, fuera de la red); `fotoFija` no lo hace sola para no cambiar las fotos de la red.
 */
export async function ratonAfuera(page: Page) {
  await page.mouse.move(1, 1);
}

/**
 * El aviso de «Listo» de la alumna (`aviso-listo.tsx`) ya a la vista y con su cuenta en pausa: se va solo a los 6 s
 * (`AVISO_DURA_MS`), y entre que sale y la foto pasan la ventana que se va, la espera del `foto` de cada archivo y la de
 * `fotoFija`; con la máquina cargada pasaban de 6 s y la foto salía sin el aviso (4c-cancelar-hecho-768, 6 %). Con
 * CAPTURAS=1 la cuenta ya viene en pausa (`cuentasQuietas`); aquí se asegura también si la página no la abrió `visit`, o
 * si un `avisoSuelto` la soltó. El aviso no cambia a la vista.
 */
export async function avisoQuieto(page: Page) {
  const aviso = page.locator('[data-aviso]:not([data-saliendo])');
  await expect(aviso).toBeVisible();
  await cuentasQuietas(page, true);
}

/**
 * Después de la foto, suelta las cuentas: los avisos siguen con lo que les quedaba y se van solos (hasta la página que
 * sigue, que las trae en pausa otra vez). También quita el puntero que algunas pruebas avisaban a mano
 * (`dispatchEvent('pointerover')` en el aviso que flota): React saca `onPointerLeave` de `pointerout` (con
 * `relatedTarget` nulo, o sea, el puntero salió de la ventana), no del `pointerleave` del navegador.
 */
export async function avisoSuelto(page: Page) {
  await page.locator('[data-aviso], [data-aviso-oferta]').evaluateAll((es) =>
    es.forEach((e) => e.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: null }))),
  );
  await cuentasQuietas(page, false);
}

/**
 * Antes de disparar, que los avisos de la alumna que haya estén quietos y enteros: con su cuenta en pausa, sin irse
 * (`data-saliendo`), sin animación corriendo y con opacidad 1. Si no, la foto sale distinta según cuánto tardó la corrida, y
 * mejor que la prueba lo diga claro que una «distinta» en la Red. Con la cuenta suelta (`avisoSuelto`), la prueba espera a
 * que se vaya antes de la foto siguiente.
 */
async function avisosEnSuLugar(page: Page, path: string) {
  const mal = await page.evaluate(() => {
    const quietas = (window as typeof window & { __cuentasQuietas?: boolean }).__cuentasQuietas === true;
    return [...document.querySelectorAll<HTMLElement>('[data-aviso], [data-aviso-oferta]')].flatMap((e) => {
      const cual = e.hasAttribute('data-aviso') ? 'el aviso de «Listo»' : 'el aviso del lugar liberado';
      if (!quietas) return [`${cual} tiene su cuenta corriendo (falta avisoQuieto, o vino después de un avisoSuelto)`];
      if (e.hasAttribute('data-saliendo')) return [`${cual} se está yendo`];
      if (e.getAnimations().some((a) => a.playState === 'running')) return [`${cual} sigue animándose`];
      if (getComputedStyle(e).opacity !== '1') return [`${cual} tiene opacidad ${getComputedStyle(e).opacity}`];
      return [];
    });
  });
  if (mal.length) throw new Error(`La foto ${path} no se toma: ${mal.join('; ')}.`);
}

/** La captura de siempre, sin reloj y sin animaciones: lo que la red compara. `fullPage` como la pida cada prueba; `horas`, la de `sinReloj`. */
export async function fotoFija(page: Page, path: string, opciones: { fullPage?: boolean; horas?: boolean } = {}) {
  const regresar = await alAnchoPedido(page, path);
  try {
    await fotoFijaAlAncho(page, path, opciones);
  } finally {
    await regresar().catch(() => undefined);
  }
}

/**
 * Para la foto de página entera en un celular, Playwright achica la ventana a 4 px y la regresa, a veces sin que la página
 * alcance a enterarse (su `ResizeObserver` no corre): lo que se recorre de lado (la tira de los días de Clases) se recorta
 * a lo que cabía y la foto enseña otro lugar. A una persona no le pasa: girar el teléfono sí avisa. Lo ya recorrido de
 * lado se anota aquí y se repone en cada cambio de tamaño, antes de que se pinte. Regresa cómo quitarlo.
 */
async function sinPerderLoRecorrido(page: Page) {
  await page.evaluate(() => {
    const w = window as typeof window & { __recorrido?: () => void };
    const donde = [...document.querySelectorAll('*')].filter((e) => e.scrollLeft > 0).map((e) => ({ e, left: e.scrollLeft }));
    w.__recorrido = () => {
      for (const { e, left } of donde) if (Math.abs(e.scrollLeft - left) > 1) e.scrollTo({ left, behavior: 'instant' });
    };
    addEventListener('resize', w.__recorrido);
  });
  return () =>
    page.evaluate(() => {
      const w = window as typeof window & { __recorrido?: () => void };
      if (w.__recorrido) removeEventListener('resize', w.__recorrido);
      delete w.__recorrido;
    });
}

async function fotoFijaAlAncho(page: Page, path: string, opciones: { fullPage?: boolean; horas?: boolean }) {
  await quieta(page);
  await sinReloj(page, { vigilar: true, horas: opciones.horas });
  try {
    await asentada(page);
    await avisosEnSuLugar(page, path);
    const soltar = opciones.fullPage ? await sinPerderLoRecorrido(page) : null;
    try {
      await page.screenshot({ path, fullPage: opciones.fullPage ?? false, animations: 'disabled', caret: 'hide' });
    } finally {
      await soltar?.().catch(() => undefined);
    }
  } finally {
    // Si la página ya se cerró o se fue, no hay nada que soltar: que no tape el error de la foto.
    await soltarReloj(page).catch(() => undefined);
    await soltarInfinitas(page).catch(() => undefined);
  }
}

/** Lo mismo que `fotoFija`, de un pedazo de la página (la semana, una celda): sin reloj y sin animaciones. */
export async function fotoFijaDe(pedazo: Locator, path: string) {
  const page = pedazo.page();
  await quieta(page);
  await sinReloj(page, { vigilar: true });
  try {
    await asentada(page);
    await avisosEnSuLugar(page, path);
    await pedazo.screenshot({ path, animations: 'disabled', caret: 'hide' });
  } finally {
    // Si la página ya se cerró o se fue, no hay nada que soltar: que no tape el error de la foto.
    await soltarReloj(page).catch(() => undefined);
    await soltarInfinitas(page).catch(() => undefined);
  }
}
