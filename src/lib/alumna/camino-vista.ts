import { MONTHS, weekdayOf } from '@/lib/booking/time';
import type { Meta, Tomada } from './camino';
import { DIAS, DIAS_TITULO, MESES } from './fechas';
import { diaMesLargo } from './mis-clases-textos';

/*
 * Tu camino y Todas mis clases (H11 y H13): lo que se pinta, sin base. Los nombres de días y meses salen de
 * `fechas.ts` y `time.ts`.
 */

/** Con menos clases tomadas, «Lo tuyo» no sale: va la nota «Con unas clases más te decimos…» (dibujo: con una, la nota; con 27, Lo tuyo). */
export const LO_TUYO_DESDE = 3;

/** El giro de cada sello logrado, en el orden de las metas (`selloD`). */
const GIROS = [-8, 6, -4, 9, -6, 5];

/** El giro del sello grande de la meta lograda: el de esa meta en Tu camino (`selloD`, con las metas de siempre). */
export function giroMeta(n: number): number {
  return GIROS[[1, 10, 25, 50, 75, 100].indexOf(n)] ?? 0;
}

const anio = (date: string) => date.slice(0, 4);

/** "2026-08-20" → "20 ago"; de otro año, "20 ago 2025". */
export function selloFecha(date: string, today: string): string {
  const base = `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  return anio(date) === anio(today) ? base : `${base} ${anio(date)}`;
}

/** "2026-11-21" → "Sábado 21 de noviembre" (la meta lograda: «Tu sello guarda esta clase»). */
export function metaFecha(date: string): string {
  return `${DIAS_TITULO[weekdayOf(date)]} ${diaMesLargo(date)}`;
}

/** Bajo el título de Tu camino. Null sin clases tomadas. */
export function desdeTexto(tomadas: number, desde: string | null, today: string): string | null {
  if (!tomadas || !desde) return null;
  const otroAnio = anio(desde) === anio(today) ? '' : ` de ${anio(desde)}`;
  if (tomadas === 1) return `Tu primera clase fue el ${DIAS[weekdayOf(desde)]} ${diaMesLargo(desde)}${otroAnio}.`;
  return `Desde el ${diaMesLargo(desde)}${otroAnio}.`;
}

export type SelloVista = {
  n: number;
  /** `rec` el logrado más reciente (en tierra), `on` los demás logrados, `sig` el que sigue, `no` los demás. */
  estado: 'rec' | 'on' | 'sig' | 'no';
  giro: number;
  /** El renglón fuerte de abajo (la fecha o «Faltan 23»), o null. */
  fuerte: string | null;
  suave: string;
};

/** Los seis sellos. `cortos`: el nombre corto de cada coach por id (`coachViews`). */
export function sellosVista(metas: Meta[], today: string, cortos: Record<string, string>): SelloVista[] {
  const ultima = metas.filter((m) => m.lograda).at(-1)?.n;
  const sigue = metas.find((m) => !m.lograda)?.n;
  return metas.map((m, i): SelloVista => {
    if (m.lograda) {
      const c = m.clase;
      return {
        n: m.n,
        estado: m.n === ultima ? 'rec' : 'on',
        giro: GIROS[i] ?? 0,
        fuerte: c ? selloFecha(c.date, today) : null,
        suave: c ? `con ${cortos[c.coachId] ?? c.coachName}` : `${m.n} ${m.n === 1 ? 'clase' : 'clases'}`,
      };
    }
    if (m.n === sigue) return { n: m.n, estado: 'sig', giro: 0, fuerte: m.faltan === 1 ? 'Falta 1' : `Faltan ${m.faltan}`, suave: 'el que sigue' };
    return { n: m.n, estado: 'no', giro: 0, fuerte: null, suave: `${m.n} clases` };
  });
}

export type MesTomadas = { month: string; titulo: string; clases: Tomada[] };

/** Las tomadas por mes, en el orden en que llegan (de la más nueva a la más vieja). */
export function porMes(lista: Tomada[], today: string): MesTomadas[] {
  const out: MesTomadas[] = [];
  for (const t of lista) {
    const month = t.date.slice(0, 7);
    let g = out.at(-1);
    if (!g || g.month !== month) {
      const nombre = MESES[Number(month.slice(5)) - 1];
      const titulo = nombre.charAt(0).toUpperCase() + nombre.slice(1) + (anio(month) === anio(today) ? '' : ` ${anio(month)}`);
      g = { month, titulo, clases: [] };
      out.push(g);
    }
    g.clases.push(t);
  }
  return out;
}

/** El día de un renglón de la lista: 28 y «sáb». */
export function filaDia(date: string): { dia: number; semana: string } {
  return { dia: Number(date.slice(8)), semana: DIAS[weekdayOf(date)].slice(0, 3) };
}

/** Mes a mes: los últimos seis meses, con su nombre corto en mayúsculas («AGO»). */
export function ultimosMeses(meses: { month: string; n: number }[], cuantos = 6): { label: string; n: number }[] {
  return meses.slice(-cuantos).map((m) => ({ label: MONTHS[Number(m.month.slice(5)) - 1].toUpperCase(), n: m.n }));
}

/** «27 clases tomadas»; null sin ninguna (la lista dice «Todas mis clases»). */
export function totalTitulo(n: number): string | null {
  if (!n) return null;
  return n === 1 ? '1 clase tomada' : `${n} clases tomadas`;
}
