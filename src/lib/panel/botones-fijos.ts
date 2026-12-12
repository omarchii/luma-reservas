/** Cuánto de lo que se ve pueden tapar. */
const TOPE = 0.45;

/** Todo en px. `rellenoBotones` y `rellenoHoja`: el relleno de abajo que tienen ahora; `abajo`: los 28 que la hoja deja abajo. */
export type Medidas = { contenido: number; visible: number; teclado: number; botones: number; rellenoBotones: number; rellenoHoja: number; abajo: number };

/**
 * Los botones de una hoja (`CuerpoHojaD33`) se quedan fijos abajo solo si la hoja no cabe entera. Devuelve cuánto tapan, o 0
 * si no se fijan: cabe, o con poco alto (el teclado abierto, la letra muy grande) taparían casi la mitad de lo que se ve y es
 * mejor llegar a ellos desplazando, como siempre. Se decide con lo que mediría sin fijar: fijos llevan además la orilla de
 * abajo del iPhone, y con ella no se soltarían nunca.
 */
export function medirBotones({ contenido, visible, teclado, botones, rellenoBotones, rellenoHoja, abajo }: Medidas): number {
  const sinFijar = contenido - rellenoBotones - rellenoHoja + abajo;
  if (botones <= 0 || sinFijar <= visible + 1) return 0;
  if (botones + abajo > (visible - teclado) * TOPE) return 0;
  return botones + Math.max(rellenoBotones, abajo);
}

/** Avisa cuando algo cambia de tamaño y cuando se abre o se cierra el teclado. Devuelve cómo soltarlo, al cerrar la hoja. */
export function vigilarHoja(piezas: Element[], medir: () => void, w: Window & typeof globalThis = window): () => void {
  const ojo = new w.ResizeObserver(medir);
  for (const p of piezas) ojo.observe(p);
  const v = w.visualViewport;
  v?.addEventListener('resize', medir);
  return () => {
    ojo.disconnect();
    v?.removeEventListener('resize', medir);
  };
}
