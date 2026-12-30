import { and, eq, isNotNull, like, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import {
  auditLog, booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaDiferencia, nominaPago, nominaSueldoPeriodo,
  student, teamMember, user, waitlistEntry,
} from '@/db/schema';
import type { ClassRow } from '@/lib/booking/core';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { cierresDe, leerBase } from '@/lib/nomina/leer';
import { diaCerrado } from '@/lib/nomina/periodos';
import { delAl } from '@/lib/nomina/textos';
import type { PorLeer } from './borrar-alumna';
import { limpiaMotivo, puedeSerDe, type Motivo } from './borrar-motivos';
import { partesDeNomina, type QuienEra } from './borrar-textos';

/*
 * El nombre de una alumna que pide que la borren, en los motivos del pago a coaches (spec 4c §16, 41), también en la foto de un
 * periodo cerrado y en la bitácora. Cambia solo el texto del motivo. Quien lo aplica ya tiene el candado del pago
 * (`bloquearNomina`), sus clases y, para la foto, los de la base (`sinCandados`).
 */

export const cuando = (c: Pick<ClassRow, 'localDate' | 'startsAt'>) => `${dayLabelShort(c.localDate)} · ${timeLabel(studioTime(c.startsAt))}`;

/** El de `enNomina`, y como ahí, antes que las clases. Lo toma la transacción del borrado, que ya trae su límite de espera. */
export const bloquearNomina = (tx: Tx) => tx.execute(sql`lock table nomina_cierre in share row exclusive mode`);

/** Las demás alumnas de una clase, con reserva (también cancelada) o en su lista de espera. */
export const otrasDeLaClase = (db: DbOrTx, claseId: string, studentId: string) =>
  db
    .selectDistinct({ nombre: sql<string>`${student.name} || ' ' || ${student.lastName}` })
    .from(student)
    .where(sql`${student.id} <> ${studentId} and ${student.id} in (select ${booking.studentId} from ${booking} where ${booking.classId} = ${claseId} union select ${waitlistEntry.studentId} from ${waitlistEntry} where ${waitlistEntry.classId} = ${claseId})`);

/** Un texto que cambia. `ruta`: dónde está dentro del renglón, visto como JSON. */
export type CambioNomina = { tabla: 'nomina_sueldo_periodo' | 'nomina_bono' | 'nomina_clase' | 'nomina_correccion' | 'nomina_pago' | 'nomina_cierre_renglon' | 'audit_log'; llave: string; id: string; ruta: string[]; valor: string };
export type ComoQueda = { que: string; cuando: string; antes: string; despues: string };
export type SuNomina = {
  cambios: CambioNomina[];
  /** Cada motivo que la nombra, una vez aunque esté copiado en la foto y en la bitácora. */
  porLeer: PorLeer[];
  /** Cómo está y cómo queda cada motivo que cambia, una vez aunque tenga copias: quien corre el comando lo lee antes de aplicar. */
  comoQueda: ComoQueda[];
  /** Las clases de `nomina_clase` que cambian: pasar lista también escribe ahí, con la clase bloqueada. */
  claseIds: string[];
};

/** `claseId`: solo en `nomina_clase`. `fijo`: por qué no se corrige desde el panel. `deFila`: en la foto, de qué fila es copia. */
type Escrito = { que: string; cuando: string; texto: string; donde: Omit<CambioNomina, 'valor'>; claseId?: string; fijo?: string; deFila?: string };

const CERRADO = 'en un periodo ya cerrado: ahí ya no se puede corregir desde el panel';
const ANULADA = 'esa decisión se anuló y ya no sale en el panel';
const EN_BITACORA = 'la bitácora no se corrige desde el panel';
const DE_RENGLON: Readonly<Record<string, string>> = { sueldo: 'El motivo del sueldo de un periodo', bono: 'El motivo de un bono', correccion: 'El motivo de una corrección a mano' };
const DE_CLASE = 'El motivo de pagar o no una clase';
const DE_BITACORA = 'Una frase de la bitácora del pago a coaches';

/** Lo escrito a mano en sus tablas y en la foto. */
async function losEscritos(db: DbOrTx): Promise<Escrito[]> {
  const out: Escrito[] = [];
  const pon = (tabla: CambioNomina['tabla'], id: string, texto: string, que: string, cuando: string, x: { claseId?: string; deFila?: string | null; fijo?: string | false | null; ruta?: string[]; llave?: string } = {}) =>
    out.push({ que, cuando, claseId: x.claseId, deFila: x.deFila ?? undefined, fijo: x.fijo || undefined, texto, donde: { tabla, llave: x.llave ?? 'id', id, ruta: x.ruta ?? ['motivo'] } });
  const base = await leerBase(db);
  const cierres = cierresDe(base);
  // Cada coach puede tener su frecuencia: lo cerrado de una puede seguir abierto para otra.
  const cerrado = (coachId: string, dia: string) => base.cal && cierres.size > 0 && diaCerrado(base.cal, coachId, cierres, dia) && CERRADO;
  const s = nominaSueldoPeriodo;
  for (const x of await db.select({ id: s.id, coachId: s.coachId, motivo: s.motivo, desde: s.desde, hasta: s.hasta }).from(s).where(isNotNull(s.motivo)).orderBy(s.desde, s.id)) pon('nomina_sueldo_periodo', x.id, x.motivo!, DE_RENGLON.sueldo, delAl(x), { fijo: cerrado(x.coachId, x.desde) });
  const b = nominaBono;
  for (const x of await db.select({ id: b.id, coachId: b.coachId, motivo: b.motivo, dia: b.dia }).from(b).orderBy(b.dia, b.id)) pon('nomina_bono', x.id, x.motivo, DE_RENGLON.bono, dayLabelShort(x.dia), { fijo: cerrado(x.coachId, x.dia) });
  const n = nominaClase;
  // Un «No pagarla» de después del cierre se puede regresar mientras siga abierto el periodo que lo enseña (el día de su diferencia).
  const sale = sql<string | null>`(select max(${nominaDiferencia.dia})::text from ${nominaDiferencia} where ${nominaDiferencia.decisionId} = ${n.id})`;
  for (const x of await db.select({ id: n.id, coachId: n.coachId, motivo: n.motivo, claseId: n.claseId, anuladaAt: n.anuladaAt, sale, localDate: classSession.localDate, startsAt: classSession.startsAt }).from(n).innerJoin(classSession, eq(classSession.id, n.claseId)).where(isNotNull(n.motivo)).orderBy(classSession.startsAt, n.id)) {
    pon('nomina_clase', x.id, x.motivo!, DE_CLASE, cuando(x), { claseId: x.claseId, fijo: x.anuladaAt ? ANULADA : cerrado(x.coachId, x.sale ?? x.localDate) });
  }
  const c = nominaCorreccion;
  for (const x of await db.select({ id: c.id, coachId: c.coachId, motivo: c.motivo, dia: c.dia }).from(c).orderBy(c.dia, c.id)) pon('nomina_correccion', x.id, x.motivo, DE_RENGLON.correccion, dayLabelShort(x.dia), { fijo: cerrado(x.coachId, x.dia) });
  const cc = nominaCierreCoach;
  const periodo = { desde: nominaCierre.desde, hasta: nominaCierre.hasta };
  const p = nominaPago;
  for (const x of await db.select({ id: p.cierreCoachId, nota: p.nota, ...periodo }).from(p).innerJoin(cc, eq(cc.id, p.cierreCoachId)).innerJoin(nominaCierre, eq(nominaCierre.id, cc.cierreId)).where(isNotNull(p.nota)).orderBy(nominaCierre.desde, p.cierreCoachId)) {
    pon('nomina_pago', x.id, x.nota!, 'La nota de un pago a una coach', delAl(x), { llave: 'cierre_coach_id', ruta: ['nota'] });
  }
  const r = nominaCierreRenglon;
  const motivo = sql<string | null>`${r.datos} ->> 'motivo'`;
  const deClase = sql<string | null>`${r.datos} #>> '{clase,decision,motivo}'`;
  // De qué fila es copia: su clave la dice; la de una clase, en su decisión; la de un «No pagarla», en su diferencia.
  const deFila = sql<string | null>`case ${r.datos} ->> 'tipo'
    when 'clase' then ${r.datos} #>> '{clase,decision,id}'
    when 'no_pagada' then (select ${nominaDiferencia.decisionId}::text from ${nominaDiferencia} where ${nominaDiferencia.id}::text = split_part(${r.clave}, ':', 2))
    when 'sueldo' then (select ${s.id}::text from ${s} where ${s.coachId} = ${cc.coachId} and ${s.desde} = ${nominaCierre.desde} and ${s.hasta} = ${nominaCierre.hasta} and ${s.cada} = ${nominaCierre.cada})
    else split_part(${r.clave}, ':', 2) end`;
  const fotos = await db
    .select({ id: r.id, deFila, tipo: sql<string>`${r.datos} ->> 'tipo'`, dia: sql<string | null>`${r.datos} ->> 'dia'`, motivo, deClase, ...periodo })
    .from(r)
    .innerJoin(cc, eq(cc.id, r.cierreCoachId))
    .innerJoin(nominaCierre, eq(nominaCierre.id, cc.cierreId))
    .where(sql`coalesce(${motivo}, ${deClase}) is not null`)
    .orderBy(nominaCierre.desde, r.id);
  for (const x of fotos) {
    if (x.motivo !== null) pon('nomina_cierre_renglon', x.id, x.motivo, DE_RENGLON[x.tipo] ?? DE_CLASE, x.dia ? dayLabelShort(x.dia) : delAl(x), { fijo: CERRADO, deFila: x.deFila, ruta: ['datos', 'motivo'] });
    if (x.deClase !== null) pon('nomina_cierre_renglon', x.id, x.deClase, DE_CLASE, delAl(x), { fijo: CERRADO, deFila: x.deFila, ruta: ['datos', 'clase', 'decision', 'motivo'] });
  }
  return out;
}

/** Todas las demás: las otras alumnas, el equipo y las coaches con el nombre que tenían al cerrar. */
async function otrasPersonas(db: DbOrTx, studentId: string): Promise<string[]> {
  const alumnas = await db.select({ nombre: sql<string>`${student.name} || ' ' || ${student.lastName}` }).from(student).where(sql`${student.id} <> ${studentId}`);
  const equipo = [await db.select({ nombre: teamMember.name }).from(teamMember), await db.select({ nombre: user.name }).from(user), await db.selectDistinct({ nombre: nominaCierreCoach.nombre }).from(nominaCierreCoach)];
  return [...new Set([alumnas, ...equipo].flat().map((x) => x.nombre))];
}

/** Lo del pago a coaches que la nombra, y qué cambia. Solo lee; sin nada escrito, son consultas vacías. */
export async function suNomina(db: DbOrTx, studentId: string, q: QuienEra): Promise<SuNomina> {
  const todos = await losEscritos(db);
  const a = auditLog;
  const renglones = await db.select({ id: a.id, action: a.action, summary: a.summary, createdAt: a.createdAt }).from(a).where(and(like(a.action, 'nomina.%'), like(a.summary, '%«%'))).orderBy(a.createdAt, a.id);
  if (todos.length === 0 && renglones.length === 0) return { cambios: [], porLeer: [], comoQueda: [], claseIds: [] };

  // Depende solo del texto: todas las copias de un motivo quedan igual.
  const otras = await otrasPersonas(db, studentId);
  const mirar = (texto: string) => limpiaMotivo(texto, q, (hallado) => otras.some((o) => puedeSerDe(hallado, o)));
  const laNombra = (texto: string, m: Motivo) => m.sigue || m.limpio !== texto;

  const cambios: CambioNomina[] = [];
  const claseIds = new Set<string>();
  const porLeer: PorLeer[] = [];
  const comoQueda: ComoQueda[] = [];
  const dichos = new Set<string>();
  // Dos del mismo día se dicen una vez, salvo que con uno se pueda hacer algo y con el otro no.
  const decir = (x: Pick<Escrito, 'que' | 'cuando' | 'fijo'>, sigue: boolean) => {
    const este: PorLeer = { que: x.que, cuando: x.cuando, pago: sigue ? 'sigue' : 'sin_nombre', ...(sigue && x.fijo ? { fijo: x.fijo } : {}) };
    if (!porLeer.some((y) => y.que === este.que && y.cuando === este.cuando && y.pago === este.pago && y.fijo === este.fijo)) porLeer.push(este);
  };
  const queda = ({ que, cuando }: Pick<Escrito, 'que' | 'cuando'>, antes: string, despues: string) => {
    if (antes !== despues && !comoQueda.some((y) => y.antes === antes)) comoQueda.push({ que, cuando, antes, despues });
  };
  const filas = new Map(todos.filter((x) => x.donde.tabla !== 'nomina_cierre_renglon').map((x) => [x.donde.id, x]));
  for (const x of todos) {
    const m = mirar(x.texto);
    if (!laNombra(x.texto, m)) continue;
    queda(x, x.texto, m.limpio);
    if (m.limpio !== x.texto) {
      cambios.push({ ...x.donde, valor: m.limpio });
      if (x.claseId) claseIds.add(x.claseId);
    }
    // La copia de la foto no se repite si su fila ya dice lo mismo: el mismo texto, y que ahí ya no se corrige.
    const fila = x.deFila === undefined ? undefined : filas.get(x.deFila);
    if (fila?.texto !== x.texto || (m.sigue && fila.fijo !== CERRADO)) decir(x, m.sigue);
    dichos.add(x.texto);
  }
  for (const r of renglones) {
    const base = { que: DE_BITACORA, cuando: dayLabelShort(studioDate(r.createdAt)), fijo: EN_BITACORA };
    const partes = partesDeNomina(r.action, r.summary);
    if (!partes) {
      // Una frase que no se reconoce: no se sabe qué es del motivo, así que no se toca.
      if ([...r.summary.matchAll(/«([^«»]*)»/g)].some((m) => laNombra(m[1], mirar(m[1])))) decir(base, true);
      continue;
    }
    const motivos = partes.map((texto, i) => (i % 2 === 1 ? mirar(texto) : { limpio: texto, sigue: false }));
    const valor = motivos.map((m) => m.limpio).join('');
    if (valor !== r.summary) cambios.push({ tabla: 'audit_log', llave: 'id', id: r.id, ruta: ['summary'], valor });
    motivos.forEach((m, i) => queda(base, partes[i], m.limpio));
    const nuevos = motivos.filter((m, i) => laNombra(partes[i], m) && !dichos.has(partes[i]));
    if (nuevos.length > 0) decir(base, nuevos.some((m) => m.sigue));
  }
  return { cambios, porLeer, comoQueda, claseIds: [...claseIds] };
}

/**
 * Escribe esos textos y comprueba, renglón por renglón, que todo lo demás quedó idéntico (cantidades, fechas, claves, clase,
 * tarifa y bonos). Si no, lanza y se deshace todo.
 */
export async function cambiarMotivos(tx: Tx, cambios: readonly CambioNomina[]): Promise<void> {
  for (const c of cambios) {
    const fila = sql`from ${sql.identifier(c.tabla)} x where x.${sql.identifier(c.llave)} = ${c.id}`;
    const ruta = sql`${`{${c.ruta.join(',')}}`}::text[]`;
    const leer = async (que: ReturnType<typeof sql>) => (await tx.execute(sql`select ${que}::text as fila ${fila}`)).rows.map((r) => (r as { fila: string }).fila);
    const debe = await leer(sql`jsonb_set(to_jsonb(x), ${ruta}, to_jsonb(${c.valor}::text), false)`);
    const [columna, ...dentro] = c.ruta;
    const col = sql.identifier(columna);
    const valor = dentro.length === 0 ? sql`${c.valor}` : sql`jsonb_set(${col}, ${`{${dentro.join(',')}}`}::text[], to_jsonb(${c.valor}::text), false)`;
    await tx.execute(sql`update ${sql.identifier(c.tabla)} set ${col} = ${valor} where ${sql.identifier(c.llave)} = ${c.id}`);
    const quedo = await leer(sql`to_jsonb(x)`);
    if (debe.length !== 1 || quedo.length !== 1 || quedo[0] !== debe[0]) throw new Error(`Un motivo del pago a coaches no quedó igual en lo demás (${c.tabla}): se deshace todo.`);
  }
}
