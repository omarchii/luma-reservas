import { and, eq, isNotNull, like, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import {
  auditLog, booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaDiferencia, nominaPago, nominaSueldoPeriodo,
  paymentHold, student, teamMember, user, waitlistEntry,
} from '@/db/schema';
import type { ClassRow } from '@/lib/booking/core';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { delAl } from '@/lib/nomina/textos';
import { isUuid } from '@/lib/validation';
import type { PorLeer } from './borrar-alumna';
import { limpiaMotivo, partesDeNomina, puedeSerDe, type Motivo, type QuienEra } from './borrar-textos';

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
export type SuNomina = {
  cambios: CambioNomina[];
  /** Cada motivo que la nombra, una vez aunque esté copiado en la foto y en la bitácora. */
  porLeer: PorLeer[];
  /** Las clases de `nomina_clase` que cambian: pasar lista también escribe ahí, con la clase bloqueada. */
  claseIds: string[];
};

type Escrito = { que: string; cuando: string; claseId: string | null; texto: string; donde: Omit<CambioNomina, 'valor'> };
type Hallado = Escrito & { motivo: Motivo };
/** Una frase de la bitácora: lo de la app tal cual, y cada motivo aparte. `partes` null: no se reconoce. */
type Frase = Pick<Escrito, 'que' | 'cuando' | 'donde'> & { partes: (string | Hallado)[] | null };

const DE_RENGLON: Readonly<Record<string, string>> = { sueldo: 'El motivo del sueldo de un periodo', bono: 'El motivo de un bono', correccion: 'El motivo de una corrección a mano' };
const DE_CLASE = 'El motivo de pagar o no una clase';
const DE_BITACORA = 'Una frase de la bitácora del pago a coaches';

/** Lo escrito a mano en sus tablas y en la foto. `claseDe`: la clase de un «No pagarla», por su diferencia o por su envío. */
async function losEscritos(db: DbOrTx, claseDe: ReadonlyMap<string, string>): Promise<Escrito[]> {
  const out: Escrito[] = [];
  const pon = (tabla: CambioNomina['tabla'], id: string, texto: string, que: string, cuando: string, x: { claseId?: string | null; ruta?: string[]; llave?: string } = {}) =>
    out.push({ que, cuando, claseId: x.claseId ?? null, texto, donde: { tabla, llave: x.llave ?? 'id', id, ruta: x.ruta ?? ['motivo'] } });
  const s = nominaSueldoPeriodo;
  for (const x of await db.select({ id: s.id, motivo: s.motivo, desde: s.desde, hasta: s.hasta }).from(s).where(isNotNull(s.motivo)).orderBy(s.desde, s.id)) pon('nomina_sueldo_periodo', x.id, x.motivo!, DE_RENGLON.sueldo, delAl(x));
  const b = nominaBono;
  for (const x of await db.select({ id: b.id, motivo: b.motivo, dia: b.dia }).from(b).orderBy(b.dia, b.id)) pon('nomina_bono', x.id, x.motivo, DE_RENGLON.bono, dayLabelShort(x.dia));
  const n = nominaClase;
  for (const x of await db.select({ id: n.id, motivo: n.motivo, claseId: n.claseId, localDate: classSession.localDate, startsAt: classSession.startsAt }).from(n).innerJoin(classSession, eq(classSession.id, n.claseId)).where(isNotNull(n.motivo)).orderBy(classSession.startsAt, n.id)) {
    pon('nomina_clase', x.id, x.motivo!, DE_CLASE, cuando(x), { claseId: x.claseId });
  }
  const c = nominaCorreccion;
  for (const x of await db.select({ id: c.id, motivo: c.motivo, dia: c.dia }).from(c).orderBy(c.dia, c.id)) pon('nomina_correccion', x.id, x.motivo, DE_RENGLON.correccion, dayLabelShort(x.dia));
  const cc = nominaCierreCoach;
  const periodo = { desde: nominaCierre.desde, hasta: nominaCierre.hasta };
  const p = nominaPago;
  for (const x of await db.select({ id: p.cierreCoachId, nota: p.nota, ...periodo }).from(p).innerJoin(cc, eq(cc.id, p.cierreCoachId)).innerJoin(nominaCierre, eq(nominaCierre.id, cc.cierreId)).where(isNotNull(p.nota)).orderBy(nominaCierre.desde, p.cierreCoachId)) {
    pon('nomina_pago', x.id, x.nota!, 'La nota de un pago a una coach', delAl(x), { llave: 'cierre_coach_id', ruta: ['nota'] });
  }
  const r = nominaCierreRenglon;
  const motivo = sql<string | null>`${r.datos} ->> 'motivo'`;
  const deClase = sql<string | null>`${r.datos} #>> '{clase,decision,motivo}'`;
  const fotos = await db
    .select({ id: r.id, clave: r.clave, claseId: r.claseId, tipo: sql<string>`${r.datos} ->> 'tipo'`, dia: sql<string | null>`${r.datos} ->> 'dia'`, motivo, deClase, ...periodo })
    .from(r)
    .innerJoin(cc, eq(cc.id, r.cierreCoachId))
    .innerJoin(nominaCierre, eq(nominaCierre.id, cc.cierreId))
    .where(sql`coalesce(${motivo}, ${deClase}) is not null`)
    .orderBy(nominaCierre.desde, r.id);
  for (const x of fotos) {
    const claseId = x.claseId ?? claseDe.get(x.clave) ?? null;
    if (x.motivo !== null) pon('nomina_cierre_renglon', x.id, x.motivo, DE_RENGLON[x.tipo] ?? DE_CLASE, x.dia ? dayLabelShort(x.dia) : delAl(x), { claseId, ruta: ['datos', 'motivo'] });
    if (x.deClase !== null) pon('nomina_cierre_renglon', x.id, x.deClase, DE_CLASE, delAl(x), { claseId, ruta: ['datos', 'clase', 'decision', 'motivo'] });
  }
  return out;
}

/** «No pagarla» no dice su clase en la foto ni en la bitácora: la dice su diferencia, por su id y por su envío. */
async function clasesDeNoPagadas(db: DbOrTx): Promise<Map<string, string>> {
  const d = nominaDiferencia;
  const filas = await db.select({ id: d.id, lote: d.lote, claseId: nominaClase.claseId }).from(d).innerJoin(nominaClase, eq(nominaClase.id, d.decisionId));
  return new Map(filas.flatMap((x) => [[`diferencia:${x.id}`, x.claseId], [x.lote, x.claseId]]));
}

/**
 * ¿El nombre puede ser de otra persona? Con una clase en la que ella estuvo, solo cuentan las de esa clase y sus coaches. Sin
 * clase, o en una en la que no estuvo, cualquier otra alumna o persona del equipo.
 */
async function otrasPersonas(db: DbOrTx, studentId: string, claseIds: string[]): Promise<(claseId: string | null) => string[]> {
  const deClase = new Map<string, string[]>();
  for (const claseId of claseIds) {
    const suya = sql`(select ${booking.classId} from ${booking} where ${booking.studentId} = ${studentId} union select ${waitlistEntry.classId} from ${waitlistEntry} where ${waitlistEntry.studentId} = ${studentId} union select ${paymentHold.classId} from ${paymentHold} where ${paymentHold.studentId} = ${studentId})`;
    const [estuvo] = await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.id, claseId), sql`${classSession.id} in ${suya}`));
    if (!estuvo) continue;
    // La de hoy, la titular y las que lo eran al decidirlo o al cerrar.
    const coaches = await db
      .select({ nombre: teamMember.name })
      .from(teamMember)
      .where(sql`${teamMember.id} in (select unnest(array[${classSession.coachId}, ${classSession.coachTitularId}]) from ${classSession} where ${classSession.id} = ${claseId} union select ${nominaClase.coachId} from ${nominaClase} where ${nominaClase.claseId} = ${claseId} union select ${nominaCierreCoach.coachId} from ${nominaCierreCoach} join ${nominaCierreRenglon} on ${nominaCierreRenglon.cierreCoachId} = ${nominaCierreCoach.id} where ${nominaCierreRenglon.claseId} = ${claseId})`);
    deClase.set(claseId, [...(await otrasDeLaClase(db, claseId, studentId)), ...coaches].map((x) => x.nombre));
  }
  const alumnas = await db.select({ nombre: sql<string>`${student.name} || ' ' || ${student.lastName}` }).from(student).where(sql`${student.id} <> ${studentId}`);
  const todas = [...alumnas, ...(await db.select({ nombre: teamMember.name }).from(teamMember)), ...(await db.select({ nombre: user.name }).from(user))].map((x) => x.nombre);
  return (claseId) => (claseId === null ? todas : (deClase.get(claseId) ?? todas));
}

/** Lo del pago a coaches que la nombra, y qué cambia. Solo lee; sin nada escrito, son consultas vacías. */
export async function suNomina(db: DbOrTx, studentId: string, q: QuienEra): Promise<SuNomina> {
  const claseDe = await clasesDeNoPagadas(db);
  const con = (e: Escrito): Hallado => ({ ...e, motivo: limpiaMotivo(e.texto, q) });
  const laNombra = ({ motivo, texto }: Hallado) => motivo.sigue || motivo.limpio !== texto;
  const escritos = (await losEscritos(db, claseDe)).map(con).filter(laNombra);

  const a = auditLog;
  const renglones = await db.select({ id: a.id, action: a.action, entityId: a.entityId, summary: a.summary, createdAt: a.createdAt }).from(a).where(and(like(a.action, 'nomina.%'), like(a.summary, '%«%'))).orderBy(a.createdAt, a.id);
  const frases = renglones.flatMap((r): Frase[] => {
    const base = { que: DE_BITACORA, cuando: dayLabelShort(studioDate(r.createdAt)), donde: { tabla: 'audit_log' as const, llave: 'id', id: r.id, ruta: ['summary'] } };
    const partes = partesDeNomina(r.action, r.summary);
    // Una frase que no se reconoce: no se sabe qué es del motivo, así que no se toca.
    if (!partes) return [...r.summary.matchAll(/«([^«»]*)»/g)].some((m) => laNombra(con({ ...base, claseId: null, texto: m[1] }))) ? [{ ...base, partes: null }] : [];
    const deClase = r.action === 'nomina.decidir_clase' || r.action === 'nomina.regresar_clase' ? r.entityId : (claseDe.get(r.entityId ?? '') ?? null);
    const motivos = partes.map((texto, i) => (i % 2 === 1 ? con({ ...base, claseId: deClase, texto }) : null));
    return motivos.some((m) => m && laNombra(m)) ? [{ ...base, partes: motivos.map((m, i) => m ?? partes[i]) }] : [];
  });
  if (escritos.length === 0 && frases.length === 0) return { cambios: [], porLeer: [], claseIds: [] };

  const motivosDeFrase = frases.flatMap((f) => (f.partes ?? []).filter((x): x is Hallado => typeof x !== 'string'));
  const ids = [...new Set([...escritos, ...motivosDeFrase].flatMap((x) => (x.claseId !== null && isUuid(x.claseId) ? [x.claseId] : [])))].sort();
  const otras = await otrasPersonas(db, studentId, ids);
  /** Depende solo del texto y de la clase: todas las copias de un motivo quedan igual. */
  const queda = (x: Hallado) => (x.motivo.nombres.some((h) => otras(x.claseId).some((o) => puedeSerDe(h, o))) ? { valor: x.texto, sigue: true } : { valor: x.motivo.limpio, sigue: x.motivo.sigue });

  const cambios: CambioNomina[] = [];
  const porLeer: PorLeer[] = [];
  const dichos = new Set<string>();
  const decir = (x: Pick<Escrito, 'que' | 'cuando'>, sigue: boolean) => {
    const ya = porLeer.find((y) => y.que === x.que && y.cuando === x.cuando);
    if (!ya) porLeer.push({ que: x.que, cuando: x.cuando, pago: sigue ? 'sigue' : 'sin_nombre' });
    else if (sigue) ya.pago = 'sigue';
  };
  for (const x of escritos) {
    const { valor, sigue } = queda(x);
    if (valor !== x.texto) cambios.push({ ...x.donde, valor });
    const este = `${x.claseId}|${x.texto}`;
    if (!dichos.has(este) || x.donde.tabla !== 'nomina_cierre_renglon') decir(x, sigue);
    dichos.add(este);
  }
  for (const f of frases) {
    if (!f.partes) {
      decir(f, true);
      continue;
    }
    const partes = f.partes.map((x) => (typeof x === 'string' ? { antes: x, valor: x, sigue: false, nuevo: false } : { antes: x.texto, ...queda(x), nuevo: laNombra(x) && !dichos.has(`${x.claseId}|${x.texto}`) }));
    const valor = partes.map((x) => x.valor).join('');
    if (valor !== partes.map((x) => x.antes).join('')) cambios.push({ ...f.donde, valor });
    if (partes.some((x) => x.nuevo)) decir(f, partes.some((x) => x.nuevo && x.sigue));
  }
  const cambian = new Set(cambios.filter((x) => x.tabla === 'nomina_clase').map((x) => x.id));
  return { cambios, porLeer, claseIds: [...new Set(escritos.filter((x) => cambian.has(x.donde.id)).map((x) => x.claseId!))] };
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
