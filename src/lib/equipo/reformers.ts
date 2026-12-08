import { and, asc, count, eq, gt, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { candadoReformers, sacarReformerEnTx, type ReformerFuera } from '@/lib/booking/reformer-fuera';
import { UserFacingError } from '@/lib/errors';
import { isUuid, sinTextoVisible } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/*
 * Los reformers (Ajustes › Los reformers, p5 y p6 del bloque 3; decisión 12 del plan de la 2b). Solo con «Cambiar el horario
 * y los reformers» (`horario.editar`). Cada reformer es una pieza con su marca (decisión 13): quien guarda manda la marca de
 * lo que leyó y, si alguien lo cambió mientras, recibe «Alguien cambió esto mientras lo veías.» con la lista nueva en
 * `actual`. Todo lo que cambia reformers va uno detrás del otro (`candadoReformers`) y con su bitácora en la misma
 * transacción. El cupo de cada clase sale de los que están en uso (`freeReformers`): agregar uno o volverlo a usar da un
 * lugar más en cada clase al momento, y las listas de espera lo toman con el siguiente paso del reloj (`offerFreePlacesTick`).
 */

export const LUGAR_MAX = 40;
export const NO_REFORMER = 'No encontramos ese reformer.';
export const ULTIMO_EN_USO = 'Es el único reformer en uso: sin él, las clases se quedarían sin lugares.';
export const YA_FUERA = 'Ese reformer ya está fuera de uso.';
export const YA_EN_USO = 'Ese reformer ya está en uso.';

export type ReformerVista = {
  id: string;
  number: number;
  /** Dónde está, como se le dice a la alumna («junto a la entrada»). */
  label: string;
  inUse: boolean;
  /** Reservas en pie en él, en clases que aún no empiezan: las que cuenta la hoja de «¿Sacar de uso…?». */
  reservas: number;
  /** La marca de esta pieza: la mandan `cambiarReformer`, `sacarDeUso` y `volverAUsar`. */
  marca: string;
};
export type ReformersVista = {
  reformers: ReformerVista[];
  /** Cuántos están en uso: los lugares de cada clase. */
  enUso: number;
  /** El número del que se agregaría («Agregar el reformer 6»): `agregarReformer` lo recibe de vuelta. */
  siguiente: number;
};

type Fila = { id: string; number: number; label: string; inUse: boolean };
const marcaDeReformer = (r: Fila) => marcaDe({ number: r.number, label: r.label, inUse: r.inUse });

/** Dónde está, como se escribió: sin espacios en las orillas, con algo visible y hasta `LUGAR_MAX` letras. */
function lugarValido(raw: string): string {
  const v = raw.trim();
  if (sinTextoVisible(v)) throw new UserFacingError('Escribe dónde está.', 'label');
  if ([...v].length > LUGAR_MAX) throw new UserFacingError(`Es muy largo. Usa hasta ${LUGAR_MAX} letras.`, 'label');
  return v;
}

async function vista(db: DbOrTx, now: Date): Promise<ReformersVista> {
  const filas = await db.select({ id: reformer.id, number: reformer.number, label: reformer.label, inUse: reformer.inUse }).from(reformer).orderBy(asc(reformer.number));
  const porVenir = await db
    .select({ reformerId: booking.reformerId, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .groupBy(booking.reformerId);
  const reservas = new Map(porVenir.map((x) => [x.reformerId, x.n]));
  return {
    reformers: filas.map((r) => ({ ...r, reservas: reservas.get(r.id) ?? 0, marca: marcaDeReformer(r) })),
    enUso: filas.filter((r) => r.inUse).length,
    // Los números no se repiten: uno fuera de uso conserva el suyo.
    siguiente: filas.reduce((m, r) => Math.max(m, r.number), 0) + 1,
  };
}

/** El reformer, ya con el candado de reformers (nadie más lo cambia mientras). */
async function elReformer(tx: Tx, reformerId: string): Promise<Fila> {
  const [r] = isUuid(reformerId)
    ? await tx.select({ id: reformer.id, number: reformer.number, label: reformer.label, inUse: reformer.inUse }).from(reformer).where(eq(reformer.id, reformerId))
    : [];
  if (!r) throw new UserFacingError(NO_REFORMER);
  return r;
}

/** Si no es lo que se leyó: «Alguien cambió esto mientras lo veías.» con la lista de ahora. */
async function mismaMarca(tx: Tx, r: Fila, marca: string, now: Date): Promise<void> {
  if (marcaDeReformer(r) !== marca) throw new CambioMientrasError(await vista(tx, now));
}

function resumenFuera(numero: number, r: ReformerFuera): string {
  const partes = [
    r.movidas > 0 ? `${r.movidas} ${r.movidas === 1 ? 'reserva cambió' : 'reservas cambiaron'} de lugar` : '',
    r.canceladas > 0 ? `${r.canceladas} ${r.canceladas === 1 ? 'reserva se canceló' : 'reservas se cancelaron'} por falta de lugar` : '',
    // Para entender después por qué alguien de la lista de espera cambió de lugar o volvió a esperar (revisión de calidad, M6).
    r.ofertasMovidas > 0 ? `${r.ofertasMovidas} de la lista de espera ${r.ofertasMovidas === 1 ? 'pasó' : 'pasaron'} a otro reformer` : '',
    r.ofertasEsperando > 0 ? `${r.ofertasEsperando} de la lista de espera ${r.ofertasEsperando === 1 ? 'volvió' : 'volvieron'} a esperar` : '',
  ].filter(Boolean);
  return `Sacó de uso el reformer ${numero}${partes.length ? ` · ${partes.join(', ')}` : ''}`;
}

/** La lista de Ajustes › Los reformers. */
export async function leerReformers(db: DbOrTx, e: Equipo, now: Date): Promise<ReformersVista> {
  puede(e, 'horario.editar');
  return vista(db, now);
}

/**
 * Agregar uno (p6, «Agregar el reformer 6»): el número que sigue, en uso desde que se guarda. `numero` es el que enseñó la
 * hoja: si ya no es el que sigue, otra persona (o el mismo botón dos veces) agregó uno mientras.
 */
export async function agregarReformer(db: Db, e: Equipo, input: { label: string; numero: number }, now: Date): Promise<{ reformerId: string; number: number; marca: string }> {
  puede(e, 'horario.editar');
  const label = lugarValido(input.label);
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const antes = await vista(tx, now);
    if (input.numero !== antes.siguiente) throw new CambioMientrasError(antes);
    const [r] = await tx.insert(reformer).values({ number: antes.siguiente, label, inUse: true }).returning({ id: reformer.id, number: reformer.number });
    await logAudit(tx, { actorId: e.id, action: 'reformer.agregar', entity: 'reformer', entityId: r.id, summary: `Agregó el reformer ${r.number} · ${label}` });
    return { reformerId: r.id, number: r.number, marca: marcaDeReformer({ id: r.id, number: r.number, label, inUse: true }) };
  });
}

/** Cambiar dónde está (lo ve la alumna al elegir su lugar). */
export async function cambiarReformer(db: Db, e: Equipo, input: { reformerId: string; label: string; marca: string }, now: Date): Promise<{ marca: string }> {
  puede(e, 'horario.editar');
  const label = lugarValido(input.label);
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (r.label === label) return { marca: input.marca };
    await tx.update(reformer).set({ label }).where(eq(reformer.id, r.id));
    await logAudit(tx, { actorId: e.id, action: 'reformer.cambiar', entity: 'reformer', entityId: r.id, summary: `Cambió dónde está el reformer ${r.number}: ${label}` });
    return { marca: marcaDeReformer({ ...r, label }) };
  });
}

/** Sacar de uso (p5, «Sí, sacarlo de uso»): sus reservas y sus ofertas, con `sacarReformerEnTx`. Nunca el último en uso. */
export async function sacarDeUso(db: Db, e: Equipo, input: { reformerId: string; marca: string }, now: Date): Promise<ReformerFuera & { marca: string }> {
  const actor = puede(e, 'horario.editar');
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (!r.inUse) throw new UserFacingError(YA_FUERA);
    const [{ n }] = await tx.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true));
    if (n <= 1) throw new UserFacingError(ULTIMO_EN_USO);
    const fuera = await sacarReformerEnTx(tx, actor, r.id, now);
    await logAudit(tx, { actorId: e.id, action: 'reformer.fuera', entity: 'reformer', entityId: r.id, summary: resumenFuera(r.number, fuera) });
    return { ...fuera, marca: marcaDeReformer({ ...r, inUse: false }) };
  });
}

/** Volver a ponerlo en uso: solo lo marca; las listas de espera lo toman con el siguiente paso del reloj. */
export async function volverAUsar(db: Db, e: Equipo, input: { reformerId: string; marca: string }, now: Date): Promise<{ marca: string }> {
  puede(e, 'horario.editar');
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    await mismaMarca(tx, r, input.marca, now);
    if (r.inUse) throw new UserFacingError(YA_EN_USO);
    await tx.update(reformer).set({ inUse: true }).where(eq(reformer.id, r.id));
    await logAudit(tx, { actorId: e.id, action: 'reformer.en_uso', entity: 'reformer', entityId: r.id, summary: `Volvió a poner en uso el reformer ${r.number}` });
    return { marca: marcaDeReformer({ ...r, inUse: true }) };
  });
}
