import { porDesde } from './periodos';
import type { PeriodoN, Salida, Sueldo, SueldoEscrito, Tarifa } from './tipos';

/** Con `cents` null, o null: no tiene. La escrita para días cerrados manda en los suyos. */
export function tarifaDe(tarifas: readonly Tarifa[], dia: string): Tarifa | null {
  const cerrada = tarifas.filter((t) => t.hasta !== null && t.desde <= dia && dia <= t.hasta).sort((a, b) => a.orden - b.orden).at(-1);
  return cerrada ?? tarifas.filter((t) => t.hasta === null && t.desde <= dia).sort(porDesde).at(-1) ?? null;
}

export type SueldoN =
  | { tipo: 'sin' } | { tipo: 'falta' }
  | { tipo: 'incompleto'; porque: 'corto' | 'empezo_tarde' | 'salio' | 'regreso'; deCents: number; escrito: SueldoEscrito | null }
  | { tipo: 'completo'; deCents: number; escrito: SueldoEscrito | null };
export type DatosSueldo = { sueldos: readonly Sueldo[]; escritos: readonly SueldoEscrito[]; salidas: readonly Salida[] };

/** Quitarla y devolverla el mismo día no cuenta: no hubo ningún día fuera. */
const deVerdad = (salidas: readonly Salida[]) => salidas.filter((s) => s.volvio !== s.salio);
const enEquipo = (salidas: readonly Salida[], p: PeriodoN) => !deVerdad(salidas).some((s) => s.salio < p.desde && (s.volvio === null || s.volvio > p.hasta));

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
  if (s) return s.cents === null ? 'sin' : s;
  // Nada de su frecuencia: si lo último que tuvo fue un sueldo, falta escribir el nuevo.
  const ultimo = d.sueldos.filter((x) => x.desde === null || x.desde <= p.desde).sort(porDesde).at(-1);
  return ultimo && ultimo.cents !== null ? 'falta' : 'sin';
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
  // Lo escrito para un periodo incompleto va sin motivo, y lo cambiado en uno completo, con él: si pasó de uno a otro, se pide de nuevo.
  const escrito = d.escritos.find((x) => x.desde === p.desde && x.hasta === p.hasta && x.cada === p.cada && (x.motivo === null) === (porque !== null)) ?? null;
  return porque ? { tipo: 'incompleto', porque, deCents: s.cents!, escrito } : { tipo: 'completo', deCents: s.cents!, escrito };
}
