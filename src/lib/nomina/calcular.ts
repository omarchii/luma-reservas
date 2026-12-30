import { bonoDePeriodo, bonosDeClase } from './reglas';
import type { Ajustes, ClaseN, CuentaCoach, Freno, PeriodoN, Regla, Renglon, Tarifa } from './tipos';
import { type DatosSueldo, sueldoDe, sueldoVisto, tarifaDe } from './vigente';

export type DatosCoach = DatosSueldo & {
  coachId: string; nombre: string; tarifas: readonly Tarifa[]; clases: readonly ClaseN[]; reglas: readonly Regla[]; ajustes: Ajustes;
  bonos: readonly { id: string; dia: string; cents: number; motivo: string }[];
  /** Correcciones, diferencias que se pasaron y clases que se decidió no pagar, ya con su renglón. */
  deCerrados: readonly Extract<Renglon, { tipo: 'correccion' | 'diferencia' | 'no_pagada' }>[];
};
/** Una clase sola. La usan el periodo abierto y las diferencias, con la tarifa y los datos que le toquen a cada uno. */
export function calcularClase(c: ClaseN, d: { tarifaCents: number | null; conSueldo: boolean; reglas: readonly Regla[]; ajustes: Ajustes; nombreTitular: string | null }): Extract<Renglon, { tipo: 'clase' }> {
  const suplencia = c.titularId !== null && c.titularId !== c.coachId && !c.noSuplencia;
  const sePaga = c.estado === 'dada' || (c.estado === 'vacia' && (c.decision?.pagar ?? d.ajustes.pagarVacias));
  const pagaTarifa = sePaga || (c.estado === 'cancelada' && c.decision?.pagar === true);
  const cuentan = c.vinieron + (d.ajustes.contarFaltas ? c.faltaron : 0);
  const bonos = sePaga ? bonosDeClase(d.reglas, { coachId: c.coachId, dia: c.dia, hora: c.hora, cuentan, lugares: c.lugares, suplencia, vacia: c.estado === 'vacia' }).ganan : [];
  const cents = (pagaTarifa ? (d.tarifaCents ?? 0) : 0) + bonos.reduce((n, b) => n + b.cents, 0);
  return { tipo: 'clase', clave: `clase:${c.id}`, cents, clase: c, suplencia, cubrioA: suplencia ? d.nombreTitular : null, tarifaCents: d.tarifaCents, pagaTarifa, sinTarifa: d.tarifaCents === null && !d.conSueldo, cuenta: sePaga, bonos };
}
/** A la misma hora puede haber una cancelada y otra: con el id, salen siempre igual. */
const enOrden = (c: ClaseN) => `${c.dia} ${c.hora} ${c.id}`;
/** `ps`: los periodos de la coach hasta el que se calcula, que es el último. */
export function calcularCoach(ps: readonly PeriodoN[], d: DatosCoach, nombres: ReadonlyMap<string, string>): CuentaCoach {
  const p = ps.at(-1)!;
  const dentro = (dia: string) => dia >= p.desde && dia <= p.hasta;
  const frenos: Freno[] = [];
  const renglones: Renglon[] = [];
  const sueldo = sueldoDe(ps, d);
  let sueldoCents = 0;
  if (sueldo.tipo === 'falta') {
    const x = sueldo.sueldo;
    frenos.push({ tipo: 'falta_sueldo', coachId: d.coachId, ...(x && { sueldo: { id: x.id, cada: x.cada, cents: x.cents, desde: x.desde } }) });
  }
  if (sueldo.tipo === 'completo' || sueldo.tipo === 'incompleto') {
    const incompleto = sueldo.tipo === 'incompleto';
    const { escrito, porConfirmar, deCents, fuera } = sueldo;
    // También en uno completo: mientras no se confirme, su sueldo va en $0, como todo lo que falta decidir.
    const falta = porConfirmar !== null || (incompleto && !escrito);
    if (falta) frenos.push({ tipo: 'falta_cuanto', coachId: d.coachId, ...(porConfirmar && { porConfirmar: { escrito: porConfirmar, ahora: { deCents, fuera } } }) });
    sueldoCents = falta ? 0 : (escrito?.cents ?? deCents);
    renglones.push({ tipo: 'sueldo', clave: 'sueldo', cents: sueldoCents, motivo: escrito?.motivo ?? null, incompleto });
  }
  const conSueldo = sueldo.tipo !== 'sin';
  const clases = d.clases
    .filter((c) => c.coachId === d.coachId && dentro(c.dia))
    .sort((a, b) => (enOrden(a) < enOrden(b) ? -1 : 1))
    .map((c) => calcularClase(c, { tarifaCents: tarifaDe(d.tarifas, c.dia)?.cents ?? null, conSueldo, reglas: d.reglas, ajustes: d.ajustes, nombreTitular: c.titularId ? (nombres.get(c.titularId) ?? null) : null }));
  renglones.push(...clases);
  const van = clases.filter((c) => c.cuenta).length;
  const regla = bonoDePeriodo(d.reglas, d.coachId, p, van);
  if (regla) renglones.push({ tipo: 'n_clases', clave: 'n_clases', cents: regla.cents, regla, van });
  const bonos = d.bonos.filter((b) => dentro(b.dia));
  renglones.push(...bonos.map((b) => ({ tipo: 'bono' as const, clave: `bono:${b.id}`, cents: b.cents, dia: b.dia, motivo: b.motivo })), ...d.deCerrados);
  const suma = (xs: readonly { cents: number }[]) => xs.reduce((n, x) => n + x.cents, 0);
  const clasesCents = clases.reduce((n, c) => n + (c.pagaTarifa ? (c.tarifaCents ?? 0) : 0), 0);
  const totalCents = suma(renglones);
  if (clases.some((c) => c.sinTarifa)) frenos.push({ tipo: 'sin_tarifa', coachId: d.coachId });
  if (totalCents < 0) frenos.push({ tipo: 'en_contra', coachId: d.coachId, faltanCents: -totalCents });
  return {
    coachId: d.coachId, nombre: d.nombre, renglones, frenos, sueldoCents, clasesCents, reglasCents: suma(clases) - clasesCents + (regla?.cents ?? 0),
    bonosCents: suma(bonos), ajustesCents: suma(d.deCerrados), totalCents, clases: van, suplencias: clases.filter((c) => c.cuenta && c.suplencia).length, sueldoVisto: sueldoVisto(sueldo),
  };
}
