import type { Locator, Page } from '@playwright/test';

// Lo común de las capturas (la red de la base compartida): las del panel (capturas-panel.spec.ts) y las de la alumna
// (capturas*.alumna.ts) se toman igual, sin reloj y sin animaciones, para que dos corridas salgan iguales punto por punto.
// `pnpm red panel|alumna` las corre en el contenedor de test:e2e:hora a una hora fija y las compara con la base.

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
 * Lo que cambia con el reloj y no con el código, escrito igual en todas las corridas (solo en la página
 * capturada; la app no se toca): horas («3:12 a. m.», «hoy, 03:12»), «hace 5 min», fechas, el día de la
 * semana y el saludo según la hora. Así una corrida de otro día u otra hora sale igual.
 * También las cuentas regresivas («Quedan 11 min», «3 h 51 min») y su aro: cambian según cuánto tarda la corrida en llegar.
 * Con `vigilar`, se queda vigilando hasta `soltarReloj`: lo que la app vuelva a escribir (la cuenta regresiva, cada 30 s)
 * se fija otra vez en el acto, antes de que se pinte.
 */
export async function sinReloj(page: Page, { vigilar = false } = {}) {
  await page.evaluate((vigilar) => {
    const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sep|sept|oct|nov|dic';
    const DIAS = 'lunes|martes|miércoles|jueves|viernes|sábado|domingo';
    const cambios: [RegExp, string][] = [
      // Primero las cuentas regresivas; «hace N min» va después y queda como siempre.
      [/\b\d+ h \d+ min\b/g, '1 h 30 min'],
      [/\b\d+ h\b/g, '1 h'],
      [/\b\d+ min\b/g, '30 min'],
      // «Reenviar en 0:26» (el código de Entrar y el del correo nuevo) es una cuenta regresiva, no una hora. La app lo
      // escribe en un solo texto (code-step.tsx y hoja-correo.tsx): partido en «0:» y «26», no se podría fijar.
      [/\bReenviar en \d+:\d{2}\b/g, 'Reenviar en 0:30'],
      [/(?<!Reenviar en )\b\d{1,2}:\d{2}\b/g, '12:00'],
      [/\bhace \d+ (?:segundos?|minutos?|min|horas?|h|días?)\b/gi, 'hace 1 min'],
      [new RegExp(`\\b(?:${DIAS}),? \\d{1,2} de (?:${MESES})\\b`, 'gi'), 'lunes 7 de diciembre'],
      [new RegExp(`\\b\\d{1,2} (?:de )?(?:${MESES})\\.?(?: (?:de )?\\d{4})?\\b`, 'gi'), '7 de diciembre'],
      [/\bBuen(?:os días|as tardes|as noches)\b/g, 'Buenos días'],
    ];
    // Solo escribe lo que hay que cambiar: lo ya fijo no se toca (así el vigilante no se despierta a sí mismo sin fin).
    const fijar = () => {
      const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = recorrido.nextNode(); n; n = recorrido.nextNode()) {
        const antes = n.nodeValue ?? '';
        const despues = cambios.reduce((t, [re, por]) => t.replace(re, por), antes);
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
    };
    fijar();
    const w = window as typeof window & { __relojFijo?: MutationObserver };
    if (vigilar && !w.__relojFijo) {
      // El vigilante corre justo después de cada cambio de la app (una microtarea) y antes de pintar.
      w.__relojFijo = new MutationObserver(fijar);
      w.__relojFijo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['stroke-dasharray'] });
    }
  }, vigilar);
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
 * «Lo último que pasó» (Inicio): los sucesos del arranque comparten la hora y salen en cualquier orden. Ya sin reloj,
 * se ordenan por su texto (solo en la captura): la lista sigue en la red, con sus letras y sus líneas.
 */
export async function ultimoEnOrden(page: Page) {
  await page.evaluate(() => {
    for (const ul of document.querySelectorAll('section[aria-labelledby="actividad-t"] ul')) {
      const filas = [...ul.children].sort((a, b) => (a.textContent ?? '').localeCompare(b.textContent ?? ''));
      ul.append(...filas);
    }
  });
}

/**
 * Antes de la foto: que las ventanas y hojas (`role="dialog"`) estén en su lugar final (la misma caja dos cuadros
 * seguidos), que Chromium termine de volver a pintar lo que cambió sinReloj (si la foto llegaba antes, en las hojas del
 * celular salía a veces con otro suavizado) y que todo quede pintado de nuevo en su lugar final.
 */
async function asentada(page: Page) {
  await sinAnimacionesTerminadas(page);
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
    // página, con el estilo calculado en medio, obliga a pintar todo de nuevo; no se ve ni mueve nada.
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
 * Solo las de escala que están en `ESCALA`, por su nombre: quitar todas (también las que solo suben y aparecen, como
 * `luma-rise` en las tarjetas del panel) hacía que Chromium volviera a pintar esas tarjetas y su letra y sus esquinas salían
 * distintas de una corrida a otra.
 */
const ESCALA = ['a-co-m'];

async function sinAnimacionesTerminadas(page: Page) {
  await page.evaluate((ESCALA) => {
    const valor = (el: Element, prop: string) => {
      const v = getComputedStyle(el).getPropertyValue(prop.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`));
      return prop === 'transform' ? new DOMMatrix(v === 'none' ? undefined : v).toString() : v;
    };
    for (const a of document.getAnimations()) {
      const efecto = a.effect as KeyframeEffect | null;
      const el = efecto?.target;
      if (a.playState !== 'finished' || !efecto || !el || !ESCALA.includes((a as CSSAnimation).animationName)) continue;
      const props = [...new Set(efecto.getKeyframes().flatMap((k) => Object.keys(k)))].filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p));
      const antes = props.map((p) => valor(el, p));
      a.cancel();
      if (props.some((p, i) => valor(el, p) !== antes[i])) {
        a.play();
        a.finish();
      }
    }
  }, ESCALA);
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

/** La captura de siempre, sin reloj y sin animaciones: lo que la red compara. `fullPage` como la pida cada prueba. */
export async function fotoFija(page: Page, path: string, opciones: { fullPage?: boolean } = {}) {
  const regresar = await alAnchoPedido(page, path);
  try {
    await fotoFijaAlAncho(page, path, opciones);
  } finally {
    await regresar().catch(() => undefined);
  }
}

async function fotoFijaAlAncho(page: Page, path: string, opciones: { fullPage?: boolean }) {
  await quieta(page);
  await sinReloj(page, { vigilar: true });
  try {
    await ultimoEnOrden(page);
    await asentada(page);
    await page.screenshot({ path, fullPage: opciones.fullPage ?? false, animations: 'disabled', caret: 'hide' });
  } finally {
    // Si la página ya se cerró o se fue, no hay nada que soltar: que no tape el error de la foto.
    await soltarReloj(page).catch(() => undefined);
  }
}

/** Lo mismo que `fotoFija`, de un pedazo de la página (la semana, una celda): sin reloj y sin animaciones. */
export async function fotoFijaDe(pedazo: Locator, path: string) {
  const page = pedazo.page();
  await quieta(page);
  await sinReloj(page, { vigilar: true });
  try {
    await ultimoEnOrden(page);
    await asentada(page);
    await pedazo.screenshot({ path, animations: 'disabled', caret: 'hide' });
  } finally {
    // Si la página ya se cerró o se fue, no hay nada que soltar: que no tape el error de la foto.
    await soltarReloj(page).catch(() => undefined);
  }
}
