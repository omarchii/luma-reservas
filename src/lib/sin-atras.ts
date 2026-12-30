/*
 * Que Atrás (el botón, el gesto del aparato o la tecla) no saque de la página mientras trabaja algo que no tiene salida
 * («Bajar todo»; el hook es `use-sin-atras.ts`). Pone un paso de más en el historial, igual al de ahora y con su marca; si
 * Atrás lo quita, se vuelve a él hacia adelante (ponerlo otra vez sin un toque no sirve: el navegador se lo salta). Dónde se
 * está lo dice la marca, no la dirección: dos Atrás sin pausa, o un salto de dos, llegan antes de poder contestar el primero.
 *
 * Nadie más debe ver esos pasos: Next pintaría la pantalla de antes y se llevaría la hoja con su bajada. En Chrome los que
 * oyen `popstate` corren en el orden en que se pusieron, aunque sean de `capture`: por eso este se pone una sola vez y antes que
 * Next, en `instrumentation-client.ts`.
 */

const MARCA = 'sinAtras';
/** Lo que se le da al historial para volver al suyo, si el paso que se espera ya no llega. */
const ESPERA_MS = 1_000;

const marcado = () => !!(window.history.state as Record<string, unknown> | null)?.[MARCA];

/** Ya terminó y falta soltar: `regresa`, va hacia adelante al paso de más; `quita`, ya va de ahí al de verdad. Hasta entonces nadie ve por dónde pasa. */
let fase: 'no' | 'trabaja' | 'regresa' | 'quita' = 'no';
/** Atrás quitó el paso de más y todavía no se llega de regreso. */
let volviendo = false;
let espera: ReturnType<typeof setTimeout> | undefined;

function terminar() {
  clearTimeout(espera);
  fase = 'no';
  volviendo = false;
}

function quitar() {
  fase = 'quita';
  window.history.back();
}

function alMoverse(e: PopStateEvent) {
  if (fase === 'no') {
    if (!marcado()) return;
    // Uno que se quedó (se recargó a media bajada, o se tocó Adelante): no es un lugar, se pasa al de verdad.
    e.stopImmediatePropagation();
    return window.history.back();
  }
  e.stopImmediatePropagation();
  if (marcado()) {
    volviendo = false;
    if (fase !== 'trabaja') quitar();
  } else if (fase === 'quita') terminar();
  else {
    volviendo = true;
    window.history.forward();
  }
}

/** Una vez, antes de que Next escuche el historial. */
export function escucharAtras() {
  window.addEventListener('popstate', alMoverse, true);
  if (marcado()) window.history.back();
}

/** Desde aquí Atrás no saca. Devuelve cómo soltarlo. */
export function detenerAtras(): () => void {
  const h = window.history;
  clearTimeout(espera);
  fase = 'trabaja';
  // Con el estado que dejó Next: así lo toma por suyo. Si el de antes todavía no se quita, sirve el mismo.
  if (!marcado()) h.pushState({ ...h.state, [MARCA]: true }, '', window.location.href);
  return () => {
    // Ya en otra pantalla, por otro camino: el paso de más se quedó atrás y se salta al pasar por él.
    if (!marcado() && !volviendo) return terminar();
    espera = setTimeout(terminar, ESPERA_MS);
    if (marcado()) quitar();
    else fase = 'regresa';
  };
}
