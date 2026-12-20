import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { cuandoDe, datosDe, revisadaDe, tarjetaDe, type IconoEstado } from './frases';

/*
 * Lo que pinta la página «Por revisar» (T4), ya en palabras: se arma en el servidor, con la hora de la página, y baja a la
 * vista sin fechas que convertir. Lo usan la página y el muestrario (los dos pasan por las mismas frases de T3).
 */

/** Una cosa por revisar. `que` y `estado` null: el dibujo todavía no trae sus frases (apartado A2); se pinta sin ellas. */
export type CosaDeLaVista = {
  id: string;
  que: string | null;
  /** null: «No sabemos de quién es», con el círculo de línea y sin ligas. */
  alumna: { id: string; nombre: string } | null;
  montoCents: number | null;
  /** «Hoy, 8:14 AM» (`cuandoDe`). */
  cuando: string;
  estado: { icono: IconoEstado; frase: string } | null;
  ventaId: string | null;
};

/** Una cosa ya revisada: la misma tarjeta, con la nota y «{Nombre corto} · {cuándo}». */
export type RevisadaDeLaVista = Omit<CosaDeLaVista, 'estado'> & { nota: string; por: string };

export function cosasDeLaVista(cosas: CosaPorRevisar[], now: Date): CosaDeLaVista[] {
  return cosas.map((c) => {
    const t = tarjetaDe(c, now);
    if (t) return { id: t.id, que: t.que, alumna: t.alumna, montoCents: t.montoCents, cuando: cuandoDe(t.cuando, now), estado: t.estado, ventaId: t.ventaId };
    // A2: frase pendiente de Fable. Solo quién, cuánto y cuándo.
    const d = datosDe(c);
    return { id: d.id, que: null, alumna: d.alumna, montoCents: d.montoCents, cuando: cuandoDe(d.cuando, now), estado: null, ventaId: d.ventaId };
  });
}

export function revisadasDeLaVista(cosas: CosaRevisada[], now: Date): RevisadaDeLaVista[] {
  return cosas.map((c) => {
    const r = revisadaDe(c, now);
    return { id: r.id, que: r.que, alumna: r.alumna, montoCents: r.montoCents, cuando: cuandoDe(r.cuando, now), ventaId: r.ventaId, nota: r.nota, por: r.por };
  });
}
