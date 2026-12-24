import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { cuandoDe, datosDe, revisadaDe, tarjetaDe, type IconoEstado } from './frases';

/*
 * Lo que pinta la página «Por revisar» (T4), ya en palabras: se arma en el servidor, con la hora de la página, y baja a la
 * vista sin fechas que convertir. Lo usan la página y el muestrario (los dos pasan por las mismas frases de T3 y R1).
 */

/**
 * Una cosa por revisar. `que` y `estado` null: ningún dibujo trae sus frases para ese caso (`tarjetaDe`); se pinta sin
 * ellas, con quién, cuánto y cuándo, para que nada se quede escondido. Solo `estado` null: el pago de más ya devuelto desde
 * Conekta y sin anotar conserva su frase de arriba.
 */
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
  /** La venta tiene recibo vigente: solo así sale «Ver la venta» (T8). */
  conRecibo: boolean;
  /** El pago de más, si se puede anotar como ya devuelto (`sePuedeAnotarDevuelto`): sale «Ya se devolvió». null: no. */
  pagoPorAnotar: string | null;
};

/** Una cosa ya revisada: la misma tarjeta, con la nota y «{Nombre corto} · {cuándo}». */
export type RevisadaDeLaVista = Omit<CosaDeLaVista, 'estado' | 'pagoPorAnotar'> & { nota: string; por: string };

export function cosasDeLaVista(cosas: CosaPorRevisar[], now: Date): CosaDeLaVista[] {
  return cosas.map((c) => {
    const conRecibo = c.venta?.conRecibo ?? false;
    const pagoPorAnotar = c.sePuedeAnotarDevuelto ? (c.pago?.id ?? null) : null;
    const t = tarjetaDe(c, now);
    if (t) return { id: t.id, que: t.que, alumna: t.alumna, montoCents: t.montoCents, cuando: cuandoDe(t.cuando, now), estado: t.estado, ventaId: t.ventaId, conRecibo, pagoPorAnotar };
    // Sin frase en ningún dibujo: solo quién, cuánto y cuándo.
    const d = datosDe(c);
    return { id: d.id, que: null, alumna: d.alumna, montoCents: d.montoCents, cuando: cuandoDe(d.cuando, now), estado: null, ventaId: d.ventaId, conRecibo, pagoPorAnotar };
  });
}

export function revisadasDeLaVista(cosas: CosaRevisada[], now: Date): RevisadaDeLaVista[] {
  return cosas.map((c) => {
    const r = revisadaDe(c, now);
    return { id: r.id, que: r.que, alumna: r.alumna, montoCents: r.montoCents, cuando: cuandoDe(r.cuando, now), ventaId: r.ventaId, conRecibo: c.venta?.conRecibo ?? false, nota: r.nota, por: r.por };
  });
}
