import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import {
  booking, classSession, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaDiferencia, nominaFrecuencia, nominaRegla, nominaSueldo, nominaSueldoPeriodo, nominaTarifa, setting, teamMember,
} from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { addDays } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { ponerBono } from '@/lib/nomina/bonos';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { decidirClase, quitarSuplencia, regresarClase, volverSuplencia } from '@/lib/nomina/clases';
import { ponerCorreccion, quitarCorreccion } from '@/lib/nomina/correcciones';
import { decidir, diferencias, noPagarla, regresarLote } from '@/lib/nomina/diferencias';
import { leerBase, periodosAbiertos } from '@/lib/nomina/leer';
import type { Cada, Condicion } from '@/lib/nomina/tipos';
import { SISTEMA, at, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { otraCoach, quienCobra } from './helpers/nomina';

/*
 * El pago a coaches al azar, con semilla fija (spec 4c §8.1; plan de N1, T16). Cada historia inventa coaches, tarifas,
 * reglas y clases, cierra periodos y después corrige listas, cambia de coach, pasa, deja así, no paga y regresa. Al lado va
 * una cuenta aparte, en memoria y escrita desde la spec: no usa nada de `calcular`, `reglas`, `comparar`, `periodos` ni
 * `vigente`. Lo que se cierra, lo que se decide y lo que sale por decidir se compara con ella, y al final:
 * - la foto y lo que se pasó dan lo que vale hoy, por coach y por clase o bono;
 * - lo dejado así tapa hasta su cantidad, y volver a buscar no enseña nada;
 * - ninguna clase queda pagada a dos, y lo cobrado en todos los periodos es lo que ganó cada quien.
 * Si falla, quita pasos y clases mientras siga fallando y enseña la historia que queda.
 */

const SEMILLA = 20270101;
const HISTORIAS = 200;

// ---------- la historia: números al azar que cada paso lee contra lo que haya en ese momento, para poder quitar pasos

type Op =
  | 'cerrar' | 'mover' | 'lista' | 'cancelar' | 'decidir' | 'regresarClase' | 'sena' | 'pasar' | 'dejar' | 'noPagar' | 'regresar'
  | 'bono' | 'corregir' | 'quitarCorreccion' | 'tarifa' | 'regla' | 'ajuste' | 'cupo' | 'sale' | 'buscar';
type Paso = { op: Op; a: number; b: number; c: number };
type Inicial = { dia: number; hora: string; coach: number; titular: number | null; lugares: number; lista: string[]; cancelada: boolean };
type ReglaM = { condicion: Condicion; n: number | null; por: Cada | null; dias: number[]; horas: string[]; cents: number; coaches: number[]; desde: string | null; hasta: string | null };
type Historia = {
  semilla: number; inicio: string; cada: Cada; excepcion: Cada | null; cambio: number | null; tarifas: (number | null)[]; sueldo: number | null;
  ajustes: AjustesM; reglas: ReglaM[]; clases: Inicial[]; pasos: Paso[]; seDeja: boolean;
};
type AjustesM = { contarFaltas: boolean; pagarVacias: boolean };

const HORAS = ['08:00', '09:00', '18:00', '19:00'];
const NOMBRES = ['Ana', 'Beto', 'Ceci', 'Dora'];
/** Siempre la de sueldo; la de la excepción, y la que cambia de periodo a la mitad. */
const [EXCEPCION, CAMBIA, DE_SUELDO] = [1, 2, 3];
const PESOS: Record<Op, number> = {
  cerrar: 2.5, mover: 7, lista: 5, cancelar: 2, decidir: 3, regresarClase: 1.5, sena: 2, pasar: 5, dejar: 4, noPagar: 6, regresar: 5,
  bono: 0.5, corregir: 0.7, quitarCorreccion: 1, tarifa: 1, regla: 0.5, ajuste: 0.5, cupo: 1.5, sale: 0.3, buscar: 0.6,
};

/** mulberry32: la misma semilla da siempre lo mismo. */
function azarDe(semilla: number) {
  let s = semilla >>> 0;
  const uno = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const de = <T,>(xs: readonly T[]) => xs[Math.floor(uno() * xs.length)];
  return { uno, de, hasta: (n: number) => Math.floor(uno() * (n + 1)), si: (p: number) => uno() < p };
}

function inventar(semilla: number): Historia {
  const { uno, de, hasta, si } = azarDe(semilla);
  const inicio = de(['2027-01-01', '2027-02-01', '2027-01-06']);
  const cada: Cada = si(0.65) ? 'quincena' : 'semana';
  const otra: Cada = cada === 'semana' ? 'quincena' : 'semana';
  const seDeja = si(0.5);
  const regla = (): ReglaM => {
    const condicion = de<Condicion>(['vinieron', 'vinieron', 'por_alumna', 'se_lleno', 'dia_hora', 'cubrio', 'cubrio', 'n_clases', 'n_clases']);
    const conN = condicion === 'vinieron' || condicion === 'por_alumna' || condicion === 'n_clases';
    const deDia = condicion === 'dia_hora';
    const dias = deDia && si(0.7) ? [0, 1, 2, 3, 4, 5, 6].filter(() => si(0.4)) : [];
    const horas = deDia && (dias.length === 0 || si(0.4)) ? [de(HORAS), '10:00'] : [];
    return {
      condicion, n: conN ? 1 + hasta(3) : null, por: condicion === 'n_clases' ? de<Cada>(['semana', 'quincena', cada]) : null, dias, horas, cents: 100 * de([10, 17, 23, 40, 50, 80, 200]),
      coaches: si(0.6) ? [] : [0, 1, 2, 3].filter(() => si(0.5)), desde: condicion === 'n_clases' && si(0.5) ? null : addDays(inicio, de([0, 0, 0, 5, 16])), hasta: si(0.8) ? null : addDays(inicio, 18 + hasta(12)),
    };
  };
  const vistas = new Set<string>();
  const clases = Array.from({ length: 7 + hasta(7) }, (): Inicial => {
    const coach = hasta(3);
    const cuantas = si(0.15) ? 0 : 1 + hasta(4);
    const vacia = si(0.3);
    return {
      dia: hasta(26), hora: de(HORAS), coach, titular: si(0.05) ? null : si(0.7) ? coach : hasta(3), lugares: cuantas + hasta(5 - cuantas) || 1,
      lista: Array.from({ length: cuantas }, () => (vacia ? de(['falta', 'falta', 'cancelada_tarde']) : de(['tomada', 'tomada', 'tomada', 'falta', 'cancelada_tarde']))), cancelada: si(0.12),
    };
  }).filter((c) => !vistas.has(`${c.dia} ${c.hora}`) && vistas.add(`${c.dia} ${c.hora}`));
  const ops = (Object.keys(PESOS) as Op[]).filter((op) => seDeja || op !== 'dejar');
  const total = ops.reduce((n, op) => n + PESOS[op], 0);
  const paso = (op?: Op): Paso => {
    let x = uno() * total;
    return { op: op ?? ops.find((o) => (x -= PESOS[o]) < 0) ?? 'mover', a: uno(), b: uno(), c: uno() };
  };
  return {
    semilla, inicio, cada, excepcion: si(0.6) ? otra : null, cambio: si(0.35) ? 1 + hasta(2) : null, tarifas: NOMBRES.map((_, i) => (si(i === DE_SUELDO ? 0.5 : 0.12) ? null : de([25000, 25000, 27000, 30050, 0]))),
    sueldo: si(0.6) ? de([150000, 200000]) : null, ajustes: { contarFaltas: si(0.3), pagarVacias: si(0.75) }, clases, seDeja,
    reglas: [...Array.from({ length: 1 + hasta(3) }, regla), ...([['cubrio', 6000], ['se_lleno', 3300]] as const).filter(() => si(0.6)).map(([condicion, cents]) => ({ condicion, n: null, por: null, dias: [], horas: [], cents, coaches: [], desde: inicio, hasta: null }))],
    // Antes del primer cierre, algo decidido: así también queda en la foto.
    pasos: [...Array.from({ length: hasta(3) }, () => paso()), ...(['decidir', 'decidir', 'sena', 'sena'] as const).filter(() => si(0.6)).map((op) => paso(op)), paso('cerrar'), ...(si(0.6) ? [paso('cerrar')] : []), ...Array.from({ length: 14 + hasta(10) }, () => paso())],
  };
}

// ---------- la cuenta aparte, en memoria

type P = { desde: string; hasta: string; cada: Cada; corto: boolean };
type Queda = 'dada' | 'vacia' | 'cancelada';
type ClaseM = {
  id: string; dia: string; hora: string; coach: number; titular: number | null; lugares: number; lista: string[]; cancelada: boolean;
  decision: { pagar: boolean; lote: string | null } | null; senaQuitada: boolean;
};
type EnFoto = { cents: number; tarifa: number | null; lugares: number; queda: Queda; pagar: boolean | null; senaQuitada: boolean };
type FotoM = { id: string; p: P; coaches: number[]; ajustes: AjustesM; reglas: ReglaM[]; clases: Map<number, Map<ClaseM, EnFoto>>; n: Map<number, number>; totales: Map<number, number> };
type FilaM = { lote: string; foto: FotoM; coach: number; clave: ClaseM | 'n'; que: 'paso' | 'asi' | 'no_pagada'; cents: number; dia: string | null };
type CausaM = { clave: ClaseM | 'n'; cents: number; sinTarifa: boolean; puede: boolean; hoy: number; resta: number; asi: number };

const quedaDe = (c: ClaseM): Queda => (c.cancelada ? 'cancelada' : c.lista.includes('tomada') ? 'dada' : 'vacia');
const deLunes = (dia: string) => (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
const suma = (xs: Iterable<number>) => [...xs].reduce((n, x) => n + x, 0);
const clavePeriodo = (p: P) => `${p.desde}|${p.hasta}|${p.cada}`;

/** La tabla de §4.4 y las condiciones de §5.1: de cada una, la que más da. */
function vale(c: ClaseM, coach: number, x: { tarifa: number | null; lugares: number; pagar: boolean | null; senaQuitada: boolean }, reglas: readonly ReglaM[], ajustes: AjustesM) {
  const queda = quedaDe(c);
  const cuenta = queda === 'dada' || (queda === 'vacia' && (x.pagar ?? ajustes.pagarVacias));
  const cobra = cuenta || (queda === 'cancelada' && x.pagar === true);
  const cuentan = c.lista.filter((r) => r === 'tomada' || (r === 'falta' && ajustes.contarFaltas)).length;
  const cubrio = c.titular !== null && c.titular !== coach && !x.senaQuitada;
  const mejor: Partial<Record<Condicion, number>> = {};
  for (const r of cuenta ? reglas : []) {
    if (r.condicion === 'n_clases' || (r.coaches.length > 0 && !r.coaches.includes(coach)) || c.dia < r.desde! || (r.hasta && c.dia > r.hasta)) continue;
    if (queda === 'vacia' && r.condicion !== 'cubrio' && r.condicion !== 'dia_hora') continue;
    let da = 0;
    if (r.condicion === 'vinieron' && cuentan >= r.n!) da = r.cents;
    if (r.condicion === 'por_alumna') for (let i = r.n!; i <= cuentan; i++) da += r.cents;
    if (r.condicion === 'se_lleno' && x.lugares > 0 && cuentan >= x.lugares) da = r.cents;
    if (r.condicion === 'cubrio' && cubrio) da = r.cents;
    if (r.condicion === 'dia_hora' && !(r.dias.length > 0 && !r.dias.includes(deLunes(c.dia))) && !(r.horas.length > 0 && !r.horas.includes(c.hora))) da = r.cents;
    mejor[r.condicion] = Math.max(mejor[r.condicion] ?? 0, da);
  }
  return { cents: (cobra ? (x.tarifa ?? 0) : 0) + suma(Object.values(mejor)), cuenta, cobra };
}
const porN = (reglas: readonly ReglaM[], coach: number, p: P, van: number) =>
  Math.max(0, ...reglas.filter((r) => r.condicion === 'n_clases' && r.por === p.cada && van >= r.n! && (r.coaches.length === 0 || r.coaches.includes(coach)) && (r.desde ?? '') <= p.desde && (r.hasta ?? '9') >= p.hasta).map((r) => r.cents));

class Cuenta {
  clases: ClaseM[] = [];
  tarifas: { coach: number; cents: number | null; desde: string; hasta: string | null }[] = [];
  reglas: ReglaM[];
  ajustes: AjustesM;
  fotos: FotoM[] = [];
  filas: FilaM[] = [];
  bonos: { coach: number; dia: string; cents: number }[] = [];
  correcciones: { id: string; foto: FotoM; coach: number; dia: string; cents: number }[] = [];
  fuera = new Set<number>();
  hoy: string;
  /** Los periodos de cada coach, 130 días: cada tramo seguido con la misma frecuencia y el mismo corte natural. */
  periodos: P[][];
  desdeCambio: string | null = null;

  constructor(readonly h: Historia) {
    this.reglas = structuredClone(h.reglas);
    this.ajustes = { ...h.ajustes };
    this.hoy = addDays(h.inicio, 9);
    const base = this.armar(() => h.cada);
    if (h.cambio !== null) this.desdeCambio = base[h.cambio].desde;
    const otra: Cada = h.cada === 'semana' ? 'quincena' : 'semana';
    this.periodos = NOMBRES.map((_, i) => (i === EXCEPCION && h.excepcion ? this.armar(() => h.excepcion!) : i === CAMBIA && this.desdeCambio ? this.armar((d) => (d >= this.desdeCambio! ? otra : h.cada)) : base));
  }
  private armar(cadaDe: (dia: string) => Cada): P[] {
    const corte = (dia: string, cada: Cada) => (cada === 'semana' ? addDays(dia, -deLunes(dia)) : `${dia.slice(0, 7)}${dia.slice(8) > '15' ? 'b' : 'a'}`);
    const out: (P & { corte: string; natural: number })[] = [];
    for (let i = 0; i < 130; i++) {
      const dia = addDays(this.h.inicio, i);
      const cada = cadaDe(dia);
      const ultimo = out.at(-1);
      if (ultimo && ultimo.cada === cada && ultimo.corte === corte(dia, cada)) ultimo.hasta = dia;
      else out.push({ desde: dia, hasta: dia, cada, corte: corte(dia, cada), corto: false, natural: 0 });
    }
    // El último puede quedar a medias: ninguna historia llega tan lejos.
    return out.slice(0, -1).map(({ desde, hasta, cada }) => {
      const empieza = cada === 'semana' ? deLunes(desde) === 0 : ['01', '16'].includes(desde.slice(8));
      const termina = cada === 'semana' ? deLunes(hasta) === 6 : hasta.endsWith('-15') || addDays(hasta, 1).endsWith('-01');
      return { desde, hasta, cada, corto: !(empieza && termina) };
    });
  }

  fotoDe = (coach: number, p: P) => this.fotos.find((f) => f.coaches.includes(coach) && clavePeriodo(f.p) === clavePeriodo(p));
  abierto = (coach: number) => this.periodos[coach].find((p) => !this.fotoDe(coach, p))!;
  cerrado = (coach: number, dia: string) => dia < this.abierto(coach).desde;
  /** Con el que entra lo que va al abierto. */
  diaQueEntra = (coach: number) => (this.hoy < this.abierto(coach).hasta ? this.hoy : this.abierto(coach).hasta);
  sueldo = (coach: number, p: P) => (coach === DE_SUELDO && this.h.sueldo !== null ? (p.corto ? 70000 : this.h.sueldo) : 0);
  conSueldo = (coach: number) => coach === DE_SUELDO && this.h.sueldo !== null;
  tarifa(coach: number, dia: string): number | null {
    const suyas = this.tarifas.filter((t) => t.coach === coach && t.desde <= dia);
    const deCerrados = suyas.findLast((t) => t.hasta !== null && t.hasta >= dia);
    if (deCerrados) return deCerrados.cents;
    let gana: (typeof suyas)[number] | null = null;
    for (const t of suyas) if (t.hasta === null && (!gana || t.desde >= gana.desde)) gana = t;
    return gana?.cents ?? null;
  }
  private suyas = (coach: number, p: P) => this.clases.filter((c) => c.coach === coach && c.dia >= p.desde && c.dia <= p.hasta);

  /** Un periodo abierto, con lo de hoy. */
  cuenta(coach: number, p: P) {
    const clases = new Map(this.suyas(coach, p).map((c) => {
      const x = { tarifa: this.tarifa(coach, c.dia), lugares: c.lugares, pagar: c.decision?.pagar ?? null, senaQuitada: c.senaQuitada };
      return [c, { ...x, ...vale(c, coach, x, this.reglas, this.ajustes), queda: quedaDe(c) }] as const;
    }));
    const n = porN(this.reglas, coach, p, [...clases.values()].filter((v) => v.cuenta).length);
    const dentro = (x: { coach: number; dia: string | null }) => x.coach === coach && x.dia !== null && x.dia >= p.desde && x.dia <= p.hasta;
    const recibe = this.filas.filter((f) => dentro(f) && (f.que === 'paso' || (f.clave as ClaseM).decision?.lote === f.lote));
    const aMano = [...this.bonos, ...this.correcciones].filter(dentro);
    const total = this.sueldo(coach, p) + suma([...clases.values()].map((v) => v.cents)) + n + suma(recibe.map((f) => f.cents)) + suma(aMano.map((b) => b.cents));
    return { clases, n, total, recibe, sinTarifa: !this.conSueldo(coach) && [...clases.values()].some((v) => v.tarifa === null), conAlgo: clases.size + recibe.length + aMano.length > 0 || n > 0 || this.sueldo(coach, p) > 0 };
  }

  /** Un periodo cerrado como está hoy (§8.1): con lo de la foto y, en una clase que no estaba en la suya, lo de hoy. */
  causas(foto: FotoM, coach: number): CausaM[] {
    const suFoto = foto.clases.get(coach) ?? new Map<ClaseM, EnFoto>();
    const hoy = new Map(this.suyas(coach, foto.p).map((c) => {
      const f = suFoto.get(c);
      const deOtra = this.fotos.flatMap((x) => [...x.clases.values()].flatMap((m) => m.get(c) ?? []))[0];
      const x = f
        ? { tarifa: f.tarifa, lugares: f.lugares, pagar: f.queda === quedaDe(c) ? f.pagar : null, senaQuitada: f.senaQuitada }
        : { tarifa: this.tarifa(coach, c.dia), lugares: deOtra?.lugares ?? c.lugares, pagar: c.decision?.pagar ?? null, senaQuitada: c.senaQuitada };
      const v = vale(c, coach, x, foto.reglas, foto.ajustes);
      return [c, { ...v, sinTarifa: !f && x.tarifa === null && !this.conSueldo(coach) && v.cobra, puede: !f && quedaDe(c) === 'vacia' && v.cuenta }] as const;
    }));
    const suyas = this.filas.filter((x) => x.foto === foto && x.coach === coach);
    const una = (clave: ClaseM | 'n', valeHoy: number, enFoto: number, sinTarifa: boolean, puede: boolean): CausaM => {
      const decididas = suyas.filter((x) => x.clave === clave);
      const resta = valeHoy - enFoto - suma(decididas.filter((x) => x.que === 'paso').map((x) => x.cents));
      const dejadas = decididas.filter((x) => x.que === 'asi');
      const asi = suma(dejadas.map((x) => (x.cents * resta > 0 ? Math.abs(x.cents) : 0)));
      const cents = Math.sign(resta) * Math.max(0, Math.abs(resta) - asi) + 0;
      const falta = sinTarifa && dejadas.length === 0;
      // Con algo de ella ya pasado o dejado así, lo que falta ya no es la clase entera: no se puede no pagar.
      return { clave, cents, sinTarifa: falta || (sinTarifa && cents !== 0), puede: puede && (cents !== 0 || falta) && cents === valeHoy, hoy: valeHoy, resta, asi };
    };
    const clases = new Set([...suFoto.keys(), ...hoy.keys(), ...suyas.flatMap((x) => (x.clave === 'n' ? [] : [x.clave]))]);
    const van = [...hoy.values()].filter((v) => v.cuenta).length;
    return [
      ...[...clases].map((c) => una(c, hoy.get(c)?.cents ?? 0, suFoto.get(c)?.cents ?? 0, hoy.get(c)?.sinTarifa ?? false, hoy.get(c)?.puede ?? false)),
      una('n', porN(foto.reglas, coach, foto.p, van), foto.n.get(coach) ?? 0, false, false),
    ];
  }
  /** Lo que tiene que salir por decidir: sin cambio de dinero no sale, salvo sin tarifa o con una vacía que se puede no pagar. */
  porDecidir() {
    return this.fotos.flatMap((foto) => foto.coaches.map((coach) => ({ foto, coach, causas: this.causas(foto, coach).filter((c) => c.cents !== 0 || c.sinTarifa) })))
      .filter((d) => d.causas.some((c) => c.sinTarifa || c.puede) || suma(d.causas.map((c) => c.cents)) !== 0);
  }
}

// ---------- una historia contra la base

let db: Db;
let e: Equipo;
let st: Studio;
let coachIds: string[];
let alumnas: { studentId: string; packageId: string }[];
const hechos: Partial<Record<Op | 'cierre' | 'frenado' | 'no paso' | 'se compensan', number>> = {};
const cuenta1 = (que: keyof typeof hechos) => void (hechos[que] = (hechos[que] ?? 0) + 1);

const quien = { por: 'Ana', porId: 'prueba', createdAt: at('2026-12-20', '10:00') };
const FUERA = [
  'nomina_pago', 'nomina_diferencia', 'nomina_correccion', 'nomina_cierre_renglon', 'nomina_cierre_coach', 'nomina_cierre', 'nomina_clase', 'nomina_bono', 'nomina_regla', 'nomina_sueldo_periodo',
  'nomina_sueldo', 'nomina_tarifa', 'nomina_frecuencia', 'nomina_salida', 'booking', 'class_session',
];
/** La misma base para todas: una nueva cada vez tarda más que la historia. Sin disparadores, porque la foto no deja borrarse. */
const limpiar = () => db.execute(sql.raw(`do $$ begin
  perform set_config('session_replication_role', 'replica', true);
  ${FUERA.map((t) => `delete from ${t};`).join(' ')}
  delete from setting where key = '${REGLAS_NOMINA_KEY}';
  update team_member set removed_at = null where removed_at is not null;
end $$`));

async function correr(h: Historia, notas: string[] = []): Promise<void> {
  await limpiar();
  const m = new Cuenta(h);
  const ahora = () => at(m.hoy, '12:00');
  const di = (texto: string) => void notas.push(`${m.hoy}  ${texto}`);
  const nombre = (c: ClaseM) => `clase ${m.clases.indexOf(c) + 1} (${c.dia} ${c.hora}, de ${NOMBRES[c.coach]}, ${quedaDe(c)})`;
  const cuales = (cs: readonly CausaM[]) => cs.map((c) => `${c.clave === 'n' ? 'N clases' : `clase ${m.clases.indexOf(c.clave) + 1}`} ${c.cents}${c.sinTarifa ? ' sin tarifa' : ''}`).join(', ');
  const texto = (p: P) => `${p.cada} ${p.desde} a ${p.hasta}`;

  await db.insert(setting).values({ key: REGLAS_NOMINA_KEY, value: { inicio: h.inicio, ...m.ajustes } });
  const otra: Cada = h.cada === 'semana' ? 'quincena' : 'semana';
  await db.insert(nominaFrecuencia).values([
    { cada: h.cada, ...quien },
    ...(h.excepcion ? [{ cada: h.excepcion, coachId: coachIds[EXCEPCION], ...quien }] : []),
    ...(m.desdeCambio ? [{ cada: otra, coachId: coachIds[CAMBIA], desde: m.desdeCambio, ...quien }] : []),
  ]);
  const ponerTarifa = async (coach: number, cents: number | null, desde: string, hasta: string | null = null) => {
    m.tarifas.push({ coach, cents, desde, hasta });
    await db.insert(nominaTarifa).values({ coachId: coachIds[coach], cents, desde, hasta, ...quien });
  };
  for (const [i, cents] of h.tarifas.entries()) if (cents !== null) await ponerTarifa(i, cents, h.inicio);
  if (h.sueldo !== null) {
    await db.insert(nominaSueldo).values({ coachId: coachIds[DE_SUELDO], cada: h.cada, cents: h.sueldo, ...quien });
    const p = m.periodos[DE_SUELDO][0];
    if (p.corto) await db.insert(nominaSueldoPeriodo).values({ coachId: coachIds[DE_SUELDO], desde: p.desde, hasta: p.hasta, cada: p.cada, cents: 70000, deCents: h.sueldo, fuera: '', ...quien });
  }
  const idsDeReglas = (await db.insert(nominaRegla).values(h.reglas.map(({ coaches, ...r }) => ({ ...r, coachIds: coaches.map((c) => coachIds[c]), porQuien: 'Ana', porId: 'prueba', createdAt: quien.createdAt }))).returning({ id: nominaRegla.id, cents: nominaRegla.cents })).map((r) => r.id);
  m.clases = h.clases.map(({ dia, titular, ...c }) => ({ ...c, id: randomUUID(), dia: addDays(h.inicio, dia), titular, lista: [...c.lista], lugares: c.cancelada ? 5 : c.lugares, decision: null, senaQuitada: false }));
  const reserva = (c: ClaseM, i: number, status: string) => ({ ...alumnas[i], classId: c.id, reformerId: st.reformers[i].id, status });
  if (m.clases.length > 0) {
    await db.insert(classSession).values(m.clases.map((c) => {
      const startsAt = at(c.dia, c.hora);
      return {
        id: c.id, localDate: c.dia, startsAt, durationMinutes: 50, coachId: coachIds[c.coach], coachTitularId: coachIds[c.titular ?? c.coach],
        ...(c.cancelada ? { status: 'cancelada', cancelledAt: startsAt, cancelOrigen: 'clase' as const } : { closedAt: startsAt, cupo: c.lugares }),
      };
    }));
    const deAntes = m.clases.filter((c) => c.titular === null).map((c) => c.id);
    if (deAntes.length > 0) await db.update(classSession).set({ coachTitularId: null }).where(inArray(classSession.id, deAntes));
    const reservas = m.clases.flatMap((c) => c.lista.map((s, i) => reserva(c, i, s)));
    if (reservas.length > 0) await db.insert(booking).values(reservas);
  }

  const elegir = <T,>(xs: readonly T[], x: number): T | undefined => xs[Math.floor(x * xs.length)];
  const enSuFoto = (c: ClaseM) => m.fotos.some((f) => f.clases.get(c.coach)?.has(c));
  const vio = (causas: readonly CausaM[]) => Object.fromEntries(causas.map((c) => [c.clave === 'n' ? 'n_clases' : `clase:${c.clave.id}`, c.cents]));
  const lasCorrecciones = (foto: FotoM, coach: number) => m.correcciones.filter((x) => x.foto === foto && x.coach === coach).map((x) => x.id);
  /** Con su decisión en la cuenta aparte, la que está guardada. */
  const suDecision = async (c: ClaseM) => (c.decision ? (await db.select({ id: nominaClase.id }).from(nominaClase).where(and(eq(nominaClase.claseId, c.id), eq(nominaClase.tipo, 'pago'), isNull(nominaClase.anuladaAt))))[0].id : null);
  const codigoDe = async (fn: Promise<unknown>) => fn.then(() => 'entro', (err: { codigo?: string }) => { if (!err.codigo) throw err; return err.codigo; });

  /** Decide todo lo de una coach en un periodo cerrado, con lo que dice la cuenta aparte: si no es lo mismo, `CAMBIO`. */
  const decide = async (d: ReturnType<Cuenta['porDecidir']>[number], que: 'paso' | 'asi') => {
    const lote = randomUUID();
    const dia = que === 'paso' ? m.diaQueEntra(d.coach) : null;
    di(`${que === 'paso' ? 'Se pasa' : 'Se deja así'} lo de ${NOMBRES[d.coach]}, ${texto(d.foto.p)}: ${cuales(d.causas)}`);
    await decidir(db, e, { lote, cierreId: d.foto.id, coachId: coachIds[d.coach], que, pasaA: m.abierto(d.coach), vio: vio(d.causas), vioCorrecciones: lasCorrecciones(d.foto, d.coach) }, ahora());
    m.filas.push(...d.causas.map((c) => ({ lote, foto: d.foto, coach: d.coach, clave: c.clave, que, cents: c.cents, dia })));
  };
  const regresa = async (lote: string) => {
    const [f] = m.filas.filter((x) => x.lote === lote);
    const cerrado = f.que === 'paso' && m.cerrado(f.coach, f.dia!);
    di(`Se regresa a «Por decidir» (${f.que}) lo de ${NOMBRES[f.coach]}, ${texto(f.foto.p)}${cerrado ? ': ya no se puede' : ''}`);
    expect(await codigoDe(regresarLote(db, e, lote, ahora()))).toBe(cerrado ? 'PERIODO_CERRADO' : 'entro');
    if (cerrado) return cuenta1('no paso');
    for (const x of m.filas) if (x.lote === lote && x.clave !== 'n' && x.clave.decision?.lote === lote) x.clave.decision = null;
    m.filas = m.filas.filter((x) => x.lote !== lote);
  };
  /** Lo que sale por decidir, igual que en la cuenta aparte: coach, periodo, a dónde pasa y cada causa. */
  const busca = async () => {
    const claves = (d: { cierre: string; coach: string; pasaA: string; causas: (string | number | boolean)[][] }) => JSON.stringify({ ...d, causas: d.causas.map((c) => JSON.stringify(c)).sort() });
    const sale = (await diferencias(db, await leerBase(db), ahora())).map((d) => claves({ cierre: texto(d.periodo), coach: d.nombre, pasaA: texto(d.pasaA), causas: d.causas.map((c) => [c.clave, c.cents, c.sinTarifa, c.puedeNoPagarse]) }));
    const debe = m.porDecidir().map((d) => claves({ cierre: texto(d.foto.p), coach: NOMBRES[d.coach], pasaA: texto(m.abierto(d.coach)), causas: d.causas.map((c) => [c.clave === 'n' ? 'n_clases' : `clase:${c.clave.id}`, c.cents, c.sinTarifa, c.puede]) }));
    // Con todo a la vista: el resumen de Vitest corta las listas.
    const llano = (xs: string[]) => m.clases.reduce((t, c, i) => t.replaceAll(c.id, `${i + 1}`), xs.sort().join(' ').replaceAll('\\', '')) || 'nada';
    if (llano(sale) !== llano(debe)) throw new Error(`Sale por decidir ${llano(sale)}, y debía salir ${llano(debe)}`);
  };

  const cerrar = async (): Promise<void> => {
    const abiertos = NOMBRES.map((_, i) => m.abierto(i)).sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : a.hasta < b.hasta ? -1 : 1));
    const [p] = abiertos;
    const suyas = NOMBRES.flatMap((_, i) => (m.periodos[i].some((q) => clavePeriodo(q) === clavePeriodo(p)) ? [i] : []));
    if (m.hoy <= p.hasta) m.hoy = addDays(p.hasta, 1);
    for (let vuelta = 0; ; vuelta++) {
      const cuentas = new Map(suyas.map((i) => [i, m.cuenta(i, p)]));
      const salen = suyas.filter((i) => !m.fuera.has(i) || cuentas.get(i)!.conAlgo);
      const frenos = suyas.flatMap((i) => [...(cuentas.get(i)!.sinTarifa ? [`sin_tarifa ${NOMBRES[i]}`] : []), ...(cuentas.get(i)!.total < 0 ? [`en_contra ${NOMBRES[i]} ${-cuentas.get(i)!.total}`] : [])]).sort();
      const id = randomUUID();
      di(`Se cierra ${texto(p)}: ${salen.map((i) => `${NOMBRES[i]} ${cuentas.get(i)!.total}`).join(', ')}${frenos.length > 0 ? `; frena ${frenos.join(', ')}` : ''}`);
      const r = await cerrarPeriodo(db, e, { id, periodo: p, vio: Object.fromEntries(salen.map((i) => [coachIds[i], cuentas.get(i)!.total])) }, ahora());
      const dice = r.estado === 'frenado' ? r.frenos.map((f) => (f.tipo === 'en_contra' ? `en_contra ${NOMBRES[coachIds.indexOf(f.coachId)]} ${f.faltanCents}` : 'coachId' in f ? `${f.tipo} ${NOMBRES[coachIds.indexOf(f.coachId)]}` : JSON.stringify(f))).sort() : r;
      expect(dice, 'al cerrar').toEqual(frenos.length > 0 ? frenos : { estado: 'cerrado', cierreId: id, totalCents: suma(salen.map((i) => cuentas.get(i)!.total)) });
      if (frenos.length === 0) {
        m.fotos.push({
          id, p, coaches: suyas, ajustes: { ...m.ajustes }, reglas: structuredClone(m.reglas), n: new Map(suyas.map((i) => [i, cuentas.get(i)!.n])), totales: new Map(suyas.map((i) => [i, cuentas.get(i)!.total])),
          clases: new Map(suyas.map((i) => [i, new Map([...cuentas.get(i)!.clases].map(([c, v]) => [c, { cents: v.cents, tarifa: v.tarifa, lugares: v.lugares, queda: v.queda, pagar: v.pagar, senaQuitada: v.senaQuitada }]))])),
        });
        return cuenta1('cierre');
      }
      cuenta1('frenado');
      if (vuelta > 6) throw new Error('No se pudo cerrar');
      for (const i of suyas) {
        if (cuentas.get(i)!.sinTarifa) {
          di(`Tarifa de 26000 para ${NOMBRES[i]} desde ${p.desde}`);
          await ponerTarifa(i, 26000, p.desde);
          // Una «Sin tarifa desde…» de más adelante seguiría mandando.
          const despues = m.tarifas.findLast((t) => t.coach === i && t.cents === null && t.desde > p.desde && t.desde <= p.hasta);
          if (despues) await ponerTarifa(i, 26000, despues.desde);
        }
        if (cuentas.get(i)!.total < 0) {
          const lotes = new Set(m.filas.filter((f) => f.que === 'paso' && f.coach === i && f.dia! >= p.desde && f.dia! <= p.hasta).map((f) => f.lote));
          for (const lote of lotes) if (suma(m.filas.filter((f) => f.lote === lote).map((f) => f.cents)) < 0) await regresa(lote);
          for (const c of m.correcciones.filter((x) => x.coach === i && x.cents < 0 && x.dia >= p.desde && x.dia <= p.hasta)) await quitaCorreccion(c);
        }
      }
    }
  };
  const quitaCorreccion = async (c: Cuenta['correcciones'][number]) => {
    const cerrado = m.cerrado(c.coach, c.dia);
    di(`Se quita la corrección de ${c.cents} de ${NOMBRES[c.coach]}${cerrado ? ': ya no se puede' : ''}`);
    expect(await codigoDe(quitarCorreccion(db, e, c.id, ahora()))).toBe(cerrado ? 'PERIODO_CERRADO' : 'entro');
    if (!cerrado) m.correcciones = m.correcciones.filter((x) => x !== c);
  };
  /** Con `UPDATE` directo, como lo dejan Clases, la lista y el reloj: los disparadores son los que anulan lo decidido. */
  const cambiaClase = (c: ClaseM, x: Partial<typeof classSession.$inferInsert>) => db.update(classSession).set(x).where(eq(classSession.id, c.id));

  const hacer: Record<Op, (p: Paso) => Promise<void | false>> = {
    cerrar: async () => (m.fotos.length < 5 ? cerrar() : false),
    mover: async ({ a, b, c: x }) => {
      const enCerrado = m.clases.filter((c) => m.cerrado(c.coach, c.dia));
      const seFueron = enCerrado.filter((c) => m.fotos.some((f) => [...f.clases].some(([i, suyas]) => i !== c.coach && suyas.has(c))));
      const conSena = enCerrado.filter((c) => m.fotos.some((f) => f.clases.get(c.coach)?.get(c)?.senaQuitada));
      const c = elegir(x < 0.3 && seFueron.length > 0 ? seFueron : x < 0.45 && conSena.length > 0 ? conSena : x < 0.75 && enCerrado.length > 0 ? enCerrado : m.clases, a);
      if (!c) return false;
      // Muchas veces a otra que también ya cerró ese día, o de regreso a quien la tenía.
      const otras = NOMBRES.map((_, i) => i).filter((i) => i !== c.coach);
      const cerradas = otras.filter((i) => m.cerrado(i, c.dia));
      const tenia = otras.filter((i) => m.fotos.some((f) => f.clases.get(i)?.has(c)));
      const coach = elegir(x < 0.3 && tenia.length > 0 ? tenia : x < 0.65 && cerradas.length > 0 ? cerradas : otras, b)!;
      di(`La ${nombre(c)} pasa a ${NOMBRES[coach]}`);
      Object.assign(c, { coach, decision: null, senaQuitada: false });
      await cambiaClase(c, { coachId: coachIds[coach] });
    },
    lista: async ({ a, b, c: x }) => {
      const c = elegir(m.clases, a);
      if (!c) return false;
      const antes = [...c.lista];
      if (antes.length < 5 && x < 0.2) c.lista.push('tomada');
      else if (b < 0.25) c.lista = antes.map(() => 'falta');
      else c.lista = antes.map((_, i) => (i < Math.ceil(b * antes.length) ? 'tomada' : i % 2 === 0 ? 'falta' : 'cancelada_tarde'));
      di(`Lista de la ${nombre(c)}: ${c.lista.join(', ') || 'nadie'}`);
      if (c.lista.length > antes.length) await db.insert(booking).values(reserva(c, antes.length, 'tomada'));
      for (const status of new Set(c.lista)) {
        const quienes = antes.flatMap((s, i) => (s !== c.lista[i] && c.lista[i] === status ? [st.reformers[i].id] : []));
        if (quienes.length > 0) await db.update(booking).set({ status }).where(sql`${booking.classId} = ${c.id} and ${inArray(booking.reformerId, quienes)}`);
      }
      // Llegó alguien a una que se decidió vacía: esa decisión ya no vale.
      if (!c.cancelada && !antes.includes('tomada') && c.lista.includes('tomada')) c.decision = null;
    },
    cancelar: async ({ a, b }) => {
      // La mitad, una que ya se había decidido: lo decidido deja de valer.
      const decididas = m.clases.filter((x) => x.decision || m.fotos.some((f) => typeof f.clases.get(x.coach)?.get(x)?.pagar === 'boolean'));
      const c = elegir(b < 0.5 && decididas.length > 0 ? decididas : m.clases, a);
      if (!c) return false;
      di(`Se ${c.cancelada ? 'vuelve a abrir' : 'cancela'} la ${nombre(c)}`);
      await cambiaClase(c, c.cancelada ? { status: 'programada', cancelledAt: null, cancelOrigen: null, closedAt: ahora(), cupo: c.lugares } : { status: 'cancelada', cancelledAt: ahora(), cancelOrigen: 'clase' });
      Object.assign(c, { cancelada: !c.cancelada, decision: null });
    },
    decidir: async ({ a, b }) => {
      const c = elegir(m.clases.filter((x) => quedaDe(x) !== 'dada' && x.dia < m.hoy && !m.cerrado(x.coach, x.dia) && (!x.cancelada || m.tarifa(x.coach, x.dia) !== null)), a);
      if (!c) return false;
      const pagar = quedaDe(c) === 'cancelada' ? b < 0.8 : b < 0.4;
      di(`${pagar ? 'Sí' : 'No'} se paga la ${nombre(c)}`);
      await decidirClase(db, e, { claseId: c.id, pagar, motivo: 'Al azar', vio: { coachId: coachIds[c.coach], estado: quedaDe(c) as 'vacia' | 'cancelada', decisionId: await suDecision(c) } }, ahora());
      c.decision = { pagar, lote: null };
    },
    regresarClase: async ({ a }) => {
      const c = elegir(m.clases.filter((x) => x.decision), a);
      if (!c) return false;
      const cerrada = m.cerrado(c.coach, c.dia);
      di(`Se regresa la decisión de la ${nombre(c)}${cerrada ? ': ya no se puede' : ''}`);
      expect(await codigoDe(regresarClase(db, e, { claseId: c.id, vio: await suDecision(c) }, ahora()))).toBe(cerrada ? 'PERIODO_CERRADO' : 'entro');
      if (!cerrada) c.decision = null;
    },
    sena: async ({ a }) => {
      const c = elegir(m.clases.filter((x) => x.titular !== null && x.titular !== x.coach), a);
      if (!c) return false;
      const enFoto = enSuFoto(c);
      di(`${c.senaQuitada ? 'Vuelve a contar' : 'No cuenta'} como suplencia la ${nombre(c)}${enFoto ? ': ya no se puede' : ''}`);
      expect(await codigoDe((c.senaQuitada ? volverSuplencia : quitarSuplencia)(db, e, [{ claseId: c.id, coachId: coachIds[c.coach] }], ahora()))).toBe(enFoto ? 'YA_EN_LA_FOTO' : 'entro');
      if (!enFoto) c.senaQuitada = !c.senaQuitada;
    },
    pasar: async ({ a }) => {
      const d = elegir(m.porDecidir().filter((x) => !x.causas.some((c) => c.sinTarifa)), a);
      return d ? decide(d, 'paso') : false;
    },
    dejar: async ({ a }) => {
      const d = elegir(m.porDecidir(), a);
      return d ? decide(d, 'asi') : false;
    },
    noPagar: async ({ a }) => {
      const d = elegir(m.porDecidir().flatMap((x) => x.causas.flatMap((c) => (c.puede && c.clave !== 'n' ? [{ ...x, clase: c.clave }] : []))), a);
      if (!d) return false;
      const lote = randomUUID();
      di(`No se paga la ${nombre(d.clase)}, de ${texto(d.foto.p)}`);
      await noPagarla(db, e, { lote, cierreId: d.foto.id, coachId: coachIds[d.coach], claseId: d.clase.id, motivo: 'No abrió', vioCorrecciones: lasCorrecciones(d.foto, d.coach) }, ahora());
      d.clase.decision = { pagar: false, lote };
      m.filas.push({ lote, foto: d.foto, coach: d.coach, clave: d.clase, que: 'no_pagada', cents: 0, dia: m.diaQueEntra(d.coach) });
    },
    regresar: async ({ a }) => {
      const lote = elegir([...new Set(m.filas.map((f) => f.lote))], a);
      return lote ? regresa(lote) : false;
    },
    bono: async ({ a, b }) => {
      const coach = Math.floor(a * 4);
      const cents = 100 * (1 + Math.floor(b * 300));
      di(`Bono a mano de ${cents} para ${NOMBRES[coach]}`);
      m.bonos.push({ coach, dia: m.diaQueEntra(coach), cents });
      await ponerBono(db, e, { id: randomUUID(), coachId: coachIds[coach], periodo: m.abierto(coach), cents, motivo: 'Apoyo' }, ahora());
    },
    corregir: async ({ a, b, c }) => {
      const f = elegir(m.fotos, a);
      if (!f) return false;
      const coach = elegir(f.coaches, b)!;
      const cents = (c < 0.5 ? -1 : 1) * 100 * (1 + Math.floor(c * 90));
      di(`Corrección de ${cents} para ${NOMBRES[coach]}, de ${texto(f.p)}`);
      const id = randomUUID();
      const d = m.porDecidir().find((x) => x.foto === f && x.coach === coach);
      await ponerCorreccion(db, e, { id, cierreId: f.id, coachId: coachIds[coach], cents, motivo: 'Mal escrita', entraA: m.abierto(coach), vio: vio(d?.causas ?? []), vioCorrecciones: lasCorrecciones(f, coach) }, ahora());
      m.correcciones.push({ id, foto: f, coach, dia: m.diaQueEntra(coach), cents });
    },
    quitarCorreccion: async ({ a }) => {
      const c = elegir(m.correcciones, a);
      return c ? quitaCorreccion(c) : false;
    },
    tarifa: async ({ a, b, c }) => {
      const coach = Math.floor(a * 4);
      const cents = c < 0.15 ? null : 100 * (200 + Math.floor(c * 150));
      // A veces también en días ya cerrados: el sistema no lo deja (§4.1), y si pasara, la foto manda.
      const desde = b < 0.2 ? h.inicio : addDays(m.abierto(coach).desde, Math.floor(b * 12));
      di(`Tarifa de ${cents} para ${NOMBRES[coach]} desde ${desde}`);
      await ponerTarifa(coach, cents, desde);
    },
    regla: async ({ a, b }) => {
      const i = Math.floor(a * m.reglas.length);
      const cents = 100 * (5 + Math.floor(b * 90));
      di(`La regla ${i + 1} (${m.reglas[i].condicion}) pasa de ${m.reglas[i].cents} a ${cents}`);
      m.reglas[i].cents = cents;
      await db.update(nominaRegla).set({ cents }).where(eq(nominaRegla.id, idsDeReglas[i]));
    },
    ajuste: async ({ a }) => {
      const cual = a < 0.5 ? 'contarFaltas' : 'pagarVacias';
      m.ajustes[cual] = !m.ajustes[cual];
      di(`Ajuste ${cual}: ${m.ajustes[cual]}`);
      await db.update(setting).set({ value: { inicio: h.inicio, ...m.ajustes } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    },
    cupo: async ({ a, b, c: x }) => {
      // Con el día cerrado para todas: antes, dos fotos podrían traer lugares distintos de la misma clase.
      const todas = m.clases.filter((k) => !k.cancelada && NOMBRES.every((_, i) => m.cerrado(i, k.dia)));
      const conOtra = todas.filter((k) => !enSuFoto(k));
      const c = elegir(x < 0.6 && conOtra.length > 0 ? conOtra : todas, a);
      if (!c) return false;
      c.lugares = 1 + Math.floor(b * 5);
      di(`La ${nombre(c)} queda con ${c.lugares} lugares`);
      await cambiaClase(c, { cupo: c.lugares });
    },
    sale: async ({ a }) => {
      const coach = Math.floor(a * 3);
      if (m.fuera.has(coach)) return false;
      di(`${NOMBRES[coach]} sale del equipo`);
      m.fuera.add(coach);
      await db.update(teamMember).set({ removedAt: ahora() }).where(eq(teamMember.id, coachIds[coach]));
    },
    buscar: async () => busca(),
  };
  for (const p of h.pasos) if ((await hacer[p.op](p)) !== false) cuenta1(p.op);

  // Al final se decide todo lo que sale: con su tarifa a la que le falte, y pasándolo.
  await busca();
  for (let vuelta = 0; ; vuelta++) {
    const [d] = m.porDecidir();
    if (!d) break;
    if (vuelta > 60) throw new Error('No se acaba lo que sale por decidir');
    const sinTarifa = d.causas.find((c) => c.sinTarifa);
    if (sinTarifa) {
      const { dia } = sinTarifa.clave as ClaseM;
      di(`Tarifa de 24000 para ${NOMBRES[d.coach]}, solo el ${dia}, ya cerrado`);
      await ponerTarifa(d.coach, 24000, dia, dia);
    } else await decide(d, 'paso');
  }
  di('Se revisa el final');
  await busca();

  // Lo de la base, sumado por coach y por clase o bono de cada periodo cerrado.
  const enFotos = await db
    .select({ cierreId: nominaCierreCoach.cierreId, coachId: nominaCierreCoach.coachId, clave: nominaCierreRenglon.clave, cents: nominaCierreRenglon.cents })
    .from(nominaCierreRenglon)
    .innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, nominaCierreRenglon.cierreCoachId));
  const pasado = await db.select().from(nominaDiferencia).where(eq(nominaDiferencia.que, 'paso'));
  const pagado = new Map<string, number>();
  for (const x of [...enFotos, ...pasado]) {
    const k = `${x.cierreId}|${x.coachId}|${x.clave}`;
    pagado.set(k, (pagado.get(k) ?? 0) + x.cents);
  }
  const faltan = new Map<number, number>();
  const cobran = new Map<string, Set<number>>();
  let seCompensan = false;
  for (const foto of m.fotos) {
    for (const coach of foto.coaches) {
      const causas = m.causas(foto, coach);
      const deMas = causas.map((c) => {
        const clave = c.clave === 'n' ? 'n_clases' : `clase:${c.clave.id}`;
        const cents = pagado.get(`${foto.id}|${coachIds[coach]}|${clave}`) ?? 0;
        if (c.clave !== 'n' && cents !== 0) cobran.set(clave, (cobran.get(clave) ?? new Set()).add(coach));
        faltan.set(coach, (faltan.get(coach) ?? 0) + c.hoy - cents);
        // Lo que falta nunca pasa de lo que se dejó así de ese signo.
        return Math.sign(c.hoy - cents) * Math.max(0, Math.abs(c.hoy - cents) - c.asi);
      });
      const quien1 = `${NOMBRES[coach]}, ${texto(foto.p)}`;
      expect(suma(deMas) + 0, `foto + pasado de ${quien1}`).toBe(0);
      // Solo si varias se compensan queda cada una con lo suyo y la suma igual (spec §16, 36).
      if (deMas.some((x) => x !== 0)) seCompensan = true;
      if (!h.seDeja) expect(suma(causas.map((c) => c.resta)) + 0, `sin dejar nada así, ${quien1}`).toBe(0);
    }
  }
  if (seCompensan) cuenta1('se compensan');

  // Lo abierto, y todo junto: lo cobrado y por cobrar de cada quien es lo que ganó, menos lo que se dejó así.
  const abiertos = await periodosAbiertos(db, e, ahora());
  // Cada uno con su total, y a la vista de su coach solo lo que se decidió no pagar y sigue así.
  const enAbiertos = abiertos.flatMap((x) => x.cuenta.coaches.map((c) => [NOMBRES[coachIds.indexOf(c.coachId)], texto(x.periodo), c.totalCents, c.clases, c.suplencias, c.renglones.filter((r) => r.tipo === 'no_pagada').length]));
  const debenIr = abiertos.flatMap((x) => x.cuenta.coaches.map((c) => {
    const coach = coachIds.indexOf(c.coachId);
    const { total, clases, recibe } = m.cuenta(coach, x.periodo);
    const cuentan = [...clases].filter(([, v]) => v.cuenta).map(([k]) => k);
    return [NOMBRES[coach], texto(x.periodo), total, cuentan.length, cuentan.filter((k) => k.titular !== null && k.titular !== coach && !k.senaQuitada).length, recibe.filter((f) => f.que === 'no_pagada').length];
  }));
  expect(enAbiertos, 'lo abierto').toEqual(debenIr);
  const recibe = (coach: number) => suma(m.fotos.map((f) => f.totales.get(coach) ?? 0)) + suma(abiertos.flatMap((x) => x.cuenta.coaches.filter((c) => c.coachId === coachIds[coach]).map((c) => c.totalCents)));
  for (const r of abiertos.flatMap((x) => x.cuenta.coaches).flatMap((c) => c.renglones.flatMap((y) => (y.tipo === 'clase' && y.cents !== 0 ? [{ clave: y.clave, coach: coachIds.indexOf(c.coachId) }] : [])))) {
    cobran.set(r.clave, (cobran.get(r.clave) ?? new Set()).add(r.coach));
  }
  for (const coach of NOMBRES.keys()) {
    const gano = m.periodos[coach].filter((p) => p.desde <= m.hoy).map((p) => {
      const foto = m.fotoDe(coach, p);
      if (foto) return m.sueldo(coach, p) + suma(m.causas(foto, coach).map((c) => c.hoy));
      const { clases, n } = m.cuenta(coach, p);
      return m.sueldo(coach, p) + suma([...clases.values()].map((v) => v.cents)) + n;
    });
    const aMano = [...m.bonos, ...m.correcciones].filter((x) => x.coach === coach).map((x) => x.cents);
    expect(recibe(coach), `todo lo que recibe ${NOMBRES[coach]}`).toBe(suma(gano) + suma(aMano) - (faltan.get(coach) ?? 0));
  }
  if (!h.seDeja && !seCompensan) {
    for (const [clave, coaches] of cobran) expect([...coaches].map((i) => NOMBRES[i]), clave).toEqual([NOMBRES[m.clases.find((c) => `clase:${c.id}` === clave)!.coach]]);
  }
}

// ---------- si falla, la historia más corta

async function falla(h: Historia): Promise<{ err: Error; notas: string[] } | null> {
  const notas: string[] = [];
  try {
    await correr(h, notas);
    return null;
  } catch (err) {
    return { err: err as Error, notas };
  }
}
async function acortar(h: Historia): Promise<Historia> {
  const tope = Date.now() + 60_000;
  let corta = h;
  for (let cambio = true; cambio && Date.now() < tope; ) {
    cambio = false;
    for (const que of ['pasos', 'reglas', 'clases'] as const) {
      for (let i = corta[que].length - 1; i >= (que === 'reglas' && corta.reglas.length === 1 ? 1 : 0) && Date.now() < tope; i--) {
        const sin = { ...corta, [que]: corta[que].toSpliced(i, 1) };
        if (await falla(sin)) [corta, cambio] = [sin, true];
      }
    }
  }
  return corta;
}
async function contar(h: Historia): Promise<string> {
  const corta = await acortar(h);
  const { err, notas } = (await falla(corta))!;
  const { clases, reglas } = corta;
  const como = { ...corta, pasos: undefined, clases: undefined, reglas: undefined };
  return [
    `Semilla ${h.semilla}: ${err.message}`, JSON.stringify(como), ...reglas.map((r, i) => `  regla ${i + 1}: ${JSON.stringify(r)}`),
    ...clases.map((c, i) => `  clase ${i + 1}: ${addDays(h.inicio, c.dia)} ${c.hora}, ${NOMBRES[c.coach]}, titular ${c.titular === null ? 'no se sabe' : NOMBRES[c.titular]}, ${c.lugares} lugares, ${c.cancelada ? 'cancelada' : c.lista.join(' ') || 'nadie reservó'}`),
    ...notas.map((n) => `  ${n}`),
  ].join('\n');
}

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  st = await makeStudio(db);
  await db.update(teamMember).set({ name: NOMBRES[0] }).where(eq(teamMember.id, st.coachId));
  coachIds = [st.coachId];
  for (const n of NOMBRES.slice(1)) coachIds.push(await otraCoach(db, n));
  e = await quienCobra(db);
  alumnas = [];
  for (let i = 0; i < 5; i++) {
    const studentId = await makeStudent(db, `Alumna ${i}`);
    alumnas.push({ studentId, packageId: await grantPackage(db, SISTEMA, { studentId, typeKey: 'ilimitado' }, at('2027-01-01', '06:00')) });
  }
});

describe('el pago a coaches al azar', () => {
  it(`${HISTORIAS} historias: foto + pasado = lo que vale hoy`, { timeout: 240_000 }, async () => {
    for (let i = 0; i < HISTORIAS; i++) {
      const h = inventar(SEMILLA + i);
      if (await falla(h)) throw new Error(await contar(h));
    }
    // Que las historias de verdad hagan de todo.
    for (const op of Object.keys(PESOS) as Op[]) expect(hechos[op] ?? 0, op).toBeGreaterThan(5);
    expect(hechos.cierre).toBeGreaterThan(HISTORIAS);
    for (const x of ['frenado', 'no paso', 'se compensan'] as const) expect(hechos[x] ?? 0, x).toBeGreaterThan(0);
  });
});
