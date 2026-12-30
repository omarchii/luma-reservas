import { addDays } from '@/lib/booking/time';
import { porDesde } from './periodos';
import type { BaseSueldo, PeriodoN, Salida, Sueldo, SueldoEscrito, Tarifa } from './tipos';

/** Con `cents` null, o null: no tiene. La escrita para días cerrados manda en los suyos. */
export function tarifaDe(tarifas: readonly Tarifa[], dia: string): Tarifa | null {
  const cerrada = tarifas.filter((t) => t.hasta !== null && t.desde <= dia && dia <= t.hasta).sort((a, b) => a.orden - b.orden).at(-1);
  return cerrada ?? tarifas.filter((t) => t.hasta === null && t.desde <= dia).sort(porDesde).at(-1) ?? null;
}

export type SueldoN =
  | { tipo: 'sin' } | { tipo: 'falta' }
  | ({ tipo: 'incompleto'; porque: 'corto' | 'empezo_tarde' | 'salio' | 'regreso' } & BaseSueldo & Escritos)
  | ({ tipo: 'completo' } & BaseSueldo & Escritos);
/** `escrito`: el que vale. `porConfirmar`: hay uno, pero no se escribió para lo de hoy; no se paga y el periodo no se cierra. */
type Escritos = { escrito: SueldoEscrito | null; porConfirmar: SueldoEscrito | null };
export type DatosSueldo = { sueldos: readonly Sueldo[]; escritos: readonly SueldoEscrito[]; salidas: readonly Salida[] };

/** Quitarla y devolverla el mismo día no cuenta: no hubo ningún día fuera. */
const deVerdad = (salidas: readonly Salida[]) => salidas.filter((s) => s.volvio !== s.salio);
const enEquipo = (salidas: readonly Salida[], p: PeriodoN) => !deVerdad(salidas).some((s) => s.salio < p.desde && (s.volvio === null || s.volvio > p.hasta));
/** Los días fuera del equipo dentro del periodo, del que salió a la víspera del que volvió: «2027-01-10..2027-01-15», con coma si son varios tramos. */
export function diasFuera(salidas: readonly Salida[], p: PeriodoN): string {
  const tramos: { desde: string; hasta: string }[] = [];
  const suyas = deVerdad(salidas)
    .map((s) => ({ desde: s.salio < p.desde ? p.desde : s.salio, hasta: s.volvio === null || s.volvio > p.hasta ? p.hasta : addDays(s.volvio, -1) }))
    .filter((t) => t.desde <= t.hasta)
    .sort((a, b) => (a.desde < b.desde ? -1 : 1));
  for (const t of suyas) {
    const ultimo = tramos.at(-1);
    // Seguidos, o uno sobre otro, son el mismo tramo: importa qué días fueron, no en cuántas salidas.
    if (ultimo && t.desde <= addDays(ultimo.hasta, 1)) ultimo.hasta = t.hasta > ultimo.hasta ? t.hasta : ultimo.hasta;
    else tramos.push({ ...t });
  }
  return tramos.map((t) => `${t.desde}..${t.hasta}`).join(',');
}
export const mismaBase = (a: BaseSueldo, b: BaseSueldo) => a.deCents === b.deCents && a.fuera === b.fuera;

/** Los que pueden valer en el periodo `i`: de su frecuencia (o «Sin sueldo») y escritos desde que esa frecuencia empezó para ella. */
function candidatos(ps: readonly PeriodoN[], i: number, sueldos: readonly Sueldo[]): Sueldo[] {
  const p = ps[i];
  let racha = i;
  while (racha > 0 && ps[racha - 1].cada === p.cada) racha--;
  return sueldos
    .filter((s) => (s.cada === null || s.cada === p.cada) && (s.desde === null || s.desde <= p.desde) && (racha === 0 || (s.desde !== null && s.desde >= ps[racha].desde)))
    .sort(porDesde);
}
function elQueVale(ps: readonly PeriodoN[], i: number, d: DatosSueldo): Sueldo | 'sin' | 'falta' {
  const p = ps[i];
  if (!enEquipo(d.salidas, p)) return 'sin';
  const s = candidatos(ps, i, d.sueldos).at(-1);
  if (s && s.cents !== null) return s;
  // Nada de su frecuencia: si lo último que tuvo fue un sueldo, falta escribir el nuevo.
  const manda = s ?? d.sueldos.filter((x) => x.desde === null || x.desde <= p.desde).sort(porDesde).at(-1);
  if (!manda) return 'sin';
  if (manda.cents !== null) return 'falta';
  // «Sin sueldo», y después uno de la otra frecuencia que ya empezó o empieza en este periodo: nunca en $0 sin decirlo.
  return d.sueldos.some((x) => x.cada !== null && x.cada !== p.cada && (x.desde === null || x.desde <= p.hasta) && porDesde(x, manda) > 0) ? 'falta' : 'sin';
}

/** El sueldo del último periodo de la lista (`periodosHasta`). */
export function sueldoDe(ps: readonly PeriodoN[], d: DatosSueldo): SueldoN {
  const i = ps.length - 1;
  const p = ps[i];
  const s = elQueVale(ps, i, d);
  if (typeof s === 'string') return { tipo: s };
  const porque = ((): Extract<SueldoN, { tipo: 'incompleto' }>['porque'] | null => {
    if (p.corto) return 'corto';
    const salidas = deVerdad(d.salidas);
    if (salidas.some((x) => x.salio >= p.desde && x.salio <= p.hasta)) return 'salio';
    if (salidas.some((x) => x.salio < p.desde && x.volvio !== null && x.volvio > p.desde && x.volvio <= p.hasta)) return 'regreso';
    if (i === 0 || elQueVale(ps, i - 1, d) !== 'sin') return null;
    // Sin mirar las salidas: si lo tenía escrito y no lo llevó por estar fuera, también vuelve a tenerlo.
    for (let j = i - 1; j >= 0; j--) if (elQueVale(ps, j, { ...d, salidas: [] }) !== 'sin') return 'regreso';
    // Solo los de después del último «Sin sueldo»: uno ya anulado no hace que lo tuviera.
    const c = candidatos(ps, i, d.sueldos);
    const escritos = c.slice(c.findLastIndex((x) => x.cents === null) + 1).map((x) => x.dia).sort();
    return escritos[0] > p.desde ? 'empezo_tarde' : null;
  })();
  const base: BaseSueldo = { deCents: s.cents!, fuera: diasFuera(d.salidas, p) };
  const suyo = d.escritos.find((x) => x.desde === p.desde && x.hasta === p.hasta && x.cada === p.cada) ?? null;
  // Lo escrito para un periodo incompleto va sin motivo, y lo cambiado en uno completo, con él: si pasó de uno a otro, se confirma.
  const vale = suyo !== null && (suyo.motivo === null) === (porque !== null) && mismaBase(suyo, base);
  const escritos: Escritos = { escrito: vale ? suyo : null, porConfirmar: vale ? null : suyo };
  return porque ? { tipo: 'incompleto', porque, ...base, ...escritos } : { tipo: 'completo', ...base, ...escritos };
}
