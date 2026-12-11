import { addDays, studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { VentanaDeDias } from './ventana';

/*
 * El reloj de Clases y cuándo se vuelve a leer la pantalla (puro; lo usan `use-reloj.ts` y `clases-vista.tsx`, en
 * `src/app/panel/clases`). Los instantes van en milisegundos.
 */

const MIN = 60_000;

/** El minuto de ese instante: la pantalla solo cambia con él, no con cada segundo. */
export const alMinuto = (ms: number) => Math.floor(ms / MIN) * MIN;

/** Avisa cada 10 segundos mientras la pestaña se ve y, al volver a verla, en ese momento (dormida no corre). */
export function escucharReloj(avisar: () => void, doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>): () => void {
  const siSeVe = () => {
    if (doc.visibilityState === 'visible') avisar();
  };
  const t = setInterval(siSeVe, 10_000);
  doc.addEventListener('visibilitychange', siSeVe);
  return () => {
    clearInterval(t);
    doc.removeEventListener('visibilitychange', siSeVe);
  };
}

/**
 * Las horas en que lo que el servidor contestó deja de valer: cuando una clase termina (sus lugares pasan a «Llegaron N» y
 * se puede corregir); en las que da esta persona, cuando abre su lista (salen los círculos de marcar; `acceso`); y la
 * medianoche de Cancún: «Hoy» ya es otro día.
 */
export function limitesDeLectura(
  clases: readonly (Pick<ClaseEquipo, 'startsAt' | 'durationMinutes' | 'status'> & { acceso: Pick<ClaseEquipo['acceso'], 'esSuya'> })[],
  { hoy, listaAbreMinutos }: Pick<VentanaDeDias, 'hoy' | 'listaAbreMinutos'>,
): number[] {
  const medianoche = studioInstant(addDays(hoy, 1), '00:00').getTime();
  const deClases = clases
    .filter((c) => c.status === 'programada')
    .flatMap((c) => {
      const empieza = c.startsAt.getTime();
      return [...(c.acceso.esSuya ? [empieza - listaAbreMinutos * MIN] : []), empieza + c.durationMinutes * MIN];
    });
  return [...deClases, medianoche];
}

export type Relectura = { limite: number; veces: number; en: number };

/**
 * Si toca volver a leer: `ahora` ya pasó una de esas horas y la lectura que se ve (`leido`, la hora del servidor) es de antes.
 * Una vez por hora pasada (varias juntas, una sola lectura); si aun así el servidor todavía no llegaba (el reloj del aparato
 * va unos segundos adelante), una más al minuto siguiente, y ya.
 */
export function tocaReleer({ limites, leido, ahora, previo }: { limites: readonly number[]; leido: number; ahora: number; previo: Relectura | null }): Relectura | null {
  const pasadas = limites.filter((l) => leido < l && l <= ahora);
  if (pasadas.length === 0) return null;
  const limite = Math.max(...pasadas);
  if (previo?.limite !== limite) return { limite, veces: 1, en: ahora };
  return previo.veces < 2 && ahora > previo.en ? { limite, veces: previo.veces + 1, en: ahora } : null;
}

export type ClaseLeida<C> = { clase: C; leido: number };

/**
 * La clase que se enseña y la hora en que se leyó: la recién leída o, si falló volver a leer la misma (al terminar, a
 * medianoche, tras una marca), la de antes, para no quitar la lista ni la nota a medias. Al cerrarla se olvida.
 */
export function claseQueSeVe<C extends { id: string }>(lectura: { ok: true; data: C } | { ok: false } | null, id: string | null, previa: ClaseLeida<C> | null, leido: number): ClaseLeida<C> | null {
  if (!lectura) return null;
  if (lectura.ok) return previa?.clase === lectura.data ? previa : { clase: lectura.data, leido };
  return previa?.clase.id === id ? previa : null;
}

/** Corre `hacer` ya, si hay internet, o una vez en cuanto vuelva. Devuelve con qué dejar de esperar. */
export function alHaberInternet(hacer: () => void, win: Pick<Window, 'addEventListener' | 'removeEventListener'>, hay: boolean): () => void {
  if (hay) {
    hacer();
    return () => {};
  }
  win.addEventListener('online', hacer, { once: true });
  return () => win.removeEventListener('online', hacer);
}
