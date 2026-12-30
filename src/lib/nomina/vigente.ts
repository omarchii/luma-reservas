import { addDays } from '@/lib/booking/time';
import { porDesde } from './periodos';
import type { BaseSueldo, LoEscrito, PeriodoN, Salida, Sueldo, SueldoEscrito, SueldoVisto, Tarifa } from './tipos';

/** Con `cents` null, o null: no tiene. La escrita para días cerrados manda en los suyos. */
export function tarifaDe(tarifas: readonly Tarifa[], dia: string): Tarifa | null {
  const cerrada = tarifas.filter((t) => t.hasta !== null && t.desde <= dia && dia <= t.hasta).sort((a, b) => a.orden - b.orden).at(-1);
  return cerrada ?? tarifas.filter((t) => t.hasta === null && t.desde <= dia).sort(porDesde).at(-1) ?? null;
}

/** `sueldo`: el que lo causa, si empieza a medio periodo o es de la otra frecuencia y viene después de un «Sin sueldo» (§16, 40 y 43). */
type Falta = { tipo: 'falta'; sueldo?: Sueldo };
export type SueldoN =
  | { tipo: 'sin' } | Falta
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
export const loMismoEscrito = (a: LoEscrito | null, b: LoEscrito | null) => a?.cents === b?.cents && a?.motivo === b?.motivo;
/** Lo que enseña la pantalla de ese sueldo: con esto se compara lo que alguien veía. */
export function sueldoVisto(s: SueldoN): SueldoVisto | null {
  if (s.tipo === 'sin' || s.tipo === 'falta') return null;
  const x = s.escrito ?? s.porConfirmar;
  return { deCents: s.deCents, fuera: s.fuera, incompleto: s.tipo === 'incompleto', escrito: x && { id: x.id, cents: x.cents, motivo: x.motivo } };
}

/** Los que pueden valer en el periodo `i`: de su frecuencia (o «Sin sueldo») y escritos desde que esa frecuencia empezó para ella. */
function candidatos(ps: readonly PeriodoN[], i: number, sueldos: readonly Sueldo[]): Sueldo[] {
  const p = ps[i];
  let racha = i;
  while (racha > 0 && ps[racha - 1].cada === p.cada) racha--;
  return sueldos
    .filter((s) => (s.cada === null || s.cada === p.cada) && (s.desde === null || s.desde <= p.desde) && (racha === 0 || (s.desde !== null && s.desde >= ps[racha].desde)))
    .sort(porDesde);
}
/** El que lleva en el periodo `i`, sin ver si va completo. */
export function elQueVale(ps: readonly PeriodoN[], i: number, d: DatosSueldo): { tipo: 'vale'; sueldo: Sueldo } | { tipo: 'sin' } | Falta {
  const p = ps[i];
  if (!enEquipo(d.salidas, p)) return { tipo: 'sin' };
  const s = candidatos(ps, i, d.sueldos).at(-1);
  if (s && s.cents !== null) return { tipo: 'vale', sueldo: s };
  // Los que ya empezaron o empiezan en este periodo; de varios que empiezan el mismo día, solo el último (§4.1).
  const hasta = d.sueldos.filter((x) => x.desde === null || x.desde <= p.hasta).sort(porDesde).filter((x, j, xs) => x.desde !== xs[j + 1]?.desde);
  const [antes, aMedias] = [hasta.filter((x) => x.desde === null || x.desde <= p.desde).at(-1), hasta.filter((x) => x.desde !== null && x.desde > p.desde && x.cents !== null).at(-1)];
  // Nada de su frecuencia: si lo último que tuvo fue un sueldo, falta escribir el nuevo.
  if (!s && antes && antes.cents !== null) return { tipo: 'falta' };
  // Uno de la otra frecuencia después de «Sin sueldo», o cualquiera que empieza a medio periodo, aunque después siga otro «Sin
  // sueldo»: nunca en $0 sin decirlo. Si son varios, el último.
  const causa = aMedias ?? (antes?.cents ? antes : undefined);
  return causa ? { tipo: 'falta', sueldo: causa } : { tipo: 'sin' };
}

/** El sueldo del último periodo de la lista (`periodosHasta`). */
export function sueldoDe(ps: readonly PeriodoN[], d: DatosSueldo): SueldoN {
  const i = ps.length - 1;
  const p = ps[i];
  const v = elQueVale(ps, i, d);
  if (v.tipo !== 'vale') return v;
  const s = v.sueldo;
  const porque = ((): Extract<SueldoN, { tipo: 'incompleto' }>['porque'] | null => {
    if (p.corto) return 'corto';
    const salidas = deVerdad(d.salidas);
    if (salidas.some((x) => x.salio >= p.desde && x.salio <= p.hasta)) return 'salio';
    if (salidas.some((x) => x.salio < p.desde && x.volvio !== null && x.volvio > p.desde && x.volvio <= p.hasta)) return 'regreso';
    if (i === 0 || elQueVale(ps, i - 1, d).tipo !== 'sin') return null;
    // Sin mirar las salidas: si lo tenía escrito y no lo llevó por estar fuera, también vuelve a tenerlo.
    for (let j = i - 1; j >= 0; j--) if (elQueVale(ps, j, { ...d, salidas: [] }).tipo !== 'sin') return 'regreso';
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
