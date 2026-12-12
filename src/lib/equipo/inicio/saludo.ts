import type { DbOrTx } from '@/db';
import { greetingFor } from '@/lib/greeting';
import { laHora, studioDate } from '@/lib/booking/time';
import { hayLugarLibre } from '@/lib/panel/reservar';
import type { Equipo } from '../acceso';
import type { ClaseEquipo } from '../dia';
import { fechaLarga } from './fechas';
import { clasesDeHoy } from './hoy';
import { plural, sinClasesHoy } from './textos';

export type ResumenDia = { clases: number; tomados: number; cupo: number; sigue: { time: string; coach: string; llena: boolean } | null };
/** Lo del saludo que no lee la base: sale también mientras carga y si no se pudo cargar. */
export type SaludoBase = {
  nombre: string;
  fecha: string;
  /** «Buenos días», «Buenas tardes» o «Buenas noches» (`greetingFor`). */
  momento: string;
};
/** 'estudio' con «Ver todas las clases», 'coach' con solo las suyas, 'otro' sin ninguno (saludo sin frase). */
export type Quien = 'estudio' | 'coach' | 'otro';
export type Saludo = SaludoBase & { quien: Quien; dia: ResumenDia | null };

/** El nombre de pila, la fecha y el momento del día. */
export const saludoBase = (nombre: string, now: Date): SaludoBase => ({ nombre: nombre.trim().split(/\s+/)[0] ?? '', fecha: fechaLarga(studioDate(now)), momento: greetingFor(now) });

/** Clases, lugares tomados (reservas en pie), cupo y la que sigue (la próxima que no ha empezado). Solo programadas. */
export function resumenDelDia(clases: ClaseEquipo[], now: Date): ResumenDia {
  const vivas = clases.filter((c) => c.status === 'programada');
  const s = vivas.filter((c) => c.startsAt > now).sort((a, b) => +a.startsAt - +b.startsAt)[0];
  return {
    clases: vivas.length,
    tomados: vivas.reduce((n, c) => n + c.ocupados, 0),
    cupo: vivas.reduce((n, c) => n + c.lugares.length, 0),
    sigue: s ? { time: s.time, coach: s.coach.short, llena: !hayLugarLibre(s) } : null,
  };
}

/** La frase de la foto (5.1). Los casos sin clases, sin «Sigue…» y sin «llena» son propuesta de la spec. */
export function fraseSaludo(d: ResumenDia, quien: 'estudio' | 'coach', ancho: 'cel' | 'pc'): string {
  if (d.clases === 0) return sinClasesHoy(quien === 'coach');
  if (ancho === 'cel') return `${plural(d.clases, 'clase', 'clases')} · van ${d.tomados} de ${d.cupo} lugares`;
  const inicio = `Hoy ${quien === 'coach' ? 'das' : 'hay'} ${plural(d.clases, 'clase', 'clases')} y van ${d.tomados} de ${d.cupo} lugares.`;
  if (!d.sigue) return inicio;
  const llena = d.sigue.llena ? ', llena' : '';
  return quien === 'coach' ? `${inicio} Sigue la de ${laHora(d.sigue.time)}${llena}.` : `${inicio} Sigue ${d.sigue.coach} a ${laHora(d.sigue.time)}${llena}.`;
}

/** El saludo: todo el equipo; la coach cuenta solo sus clases. */
export async function leerSaludo(db: DbOrTx, e: Equipo, now: Date): Promise<Saludo> {
  const base = saludoBase(e.name, now);
  const todas = e.permissions.has('clases.ver_todas');
  if (!todas && !e.permissions.has('clases.ver_propias')) return { ...base, quien: 'otro', dia: null };
  const clases = (await clasesDeHoy(db, e, now)).filter((c) => todas || c.coach.id === e.coachId);
  return { ...base, quien: todas ? 'estudio' : 'coach', dia: resumenDelDia(clases, now) };
}
