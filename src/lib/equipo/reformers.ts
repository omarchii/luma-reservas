import { and, asc, count, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, reformer, student, studentPackage } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { candadoReformers, planReformerFuera, sacarReformerEnTx, type PlanReformerFuera, type ReformerFuera } from '@/lib/booking/reformer-fuera';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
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
/** El choque de quien confirma «Sí, sacarlo…» cuando otra persona (o el mismo botón dos veces) ya lo sacó. */
export const YA_LO_SACARON = 'Alguien más ya lo sacó de uso.';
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

/** Un renglón de «No cabe en su clase»: la hora de su clase y, con «Ver alumnas», su nombre con inicial («Renata M.»). */
export type FilaNoCabe = { bookingId: string; cuando: string; alumna: string | null };
/**
 * Un lugar apartado mientras una alumna paga en línea que no cabe en otro reformer y se suelta (T7): su nombre completo, como
 * en el salón (`LugarEquipo.enPago`), la hora de su clase y hasta qué hora lo tiene.
 */
export type ApartadoFuera = { id: string; alumna: string; cuando: string; hasta: Date };
/**
 * Lo que dice la hoja «¿Sacar de uso…?» antes de confirmar, con el mismo cálculo que la acción (`planReformerFuera`).
 * `fuera`: ya está fuera de uso; `unico`: es el único en uso. `lista`: sus reservas por venir, cuántas pasan a otro
 * reformer, cuántas se cancelan (y de esas, cuántas con Ilimitado: no se les regresa clase), los lugares por clase que
 * quedan, las que no caben por hora, los lugares apartados mientras pagan que no caben en otro reformer (`apartadosFuera`;
 * los que caben los mueve el servidor sin decir nada) y `visto`, la marca de lo que se ve, que se manda al confirmar.
 */
export type PreviaSacar =
  | { estado: 'fuera' }
  | { estado: 'unico' }
  | { estado: 'lista'; reservas: number; pasan: number; cancelan: number; ilimitadas: number; lugares: number; noCaben: FilaNoCabe[]; apartadosFuera: ApartadoFuera[]; visto: string };
/** El `actual` del choque al sacar de uso: la lista de ahora y la vista previa de ahora (con su `visto` nuevo). */
export type ChoqueSacar = { vista: ReformersVista; previa: PreviaSacar };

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

/** El reformer (en una transacción con el candado de reformers, nadie más lo cambia mientras). */
async function elReformer(tx: DbOrTx, reformerId: string): Promise<Fila> {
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

const enUsoAhora = async (db: DbOrTx) => (await db.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true)))[0].n;

const porId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * La marca de lo que se ve en la hoja: dónde está (bajo el título, en computadora); las reservas que pasan, solo por
 * número; las que se cancelan, por reserva y por la hora de su clase (lo que se ve en la lista); los lugares que quedan
 * por clase; los apartados mientras pagan que se sueltan (también salen en la lista, T7). Sin nombres: con o sin «Ver
 * alumnas» se ve lo mismo. Sin las ofertas de la lista de espera ni los apartados que caben en otro reformer (no salen en la hoja).
 */
function vistoDe(r: Fila, lugares: number, plan: PlanReformerFuera): string {
  const cancelan = plan.reservas
    .filter((x) => x.destino === null)
    .map((x) => ({ id: x.booking.id, inicio: x.clase.startsAt }))
    .sort(porId);
  const sueltan = plan.apartados
    .filter((x) => x.destino === null)
    .map((x) => ({ id: x.apartado.id }))
    .sort(porId);
  // Sin apartados que se sueltan, la marca es la de antes (`sueltan` no entra).
  return marcaDe({ reformerId: r.id, label: r.label, lugares, pasan: plan.reservas.length - cancelan.length, cancelan, ...(sueltan.length > 0 ? { sueltan } : {}) });
}

const PARTICULAS = new Set(['de', 'la', 'del', 'los', 'las']);

/**
 * «Renata M.»: el nombre y la inicial del primer apellido, saltando «de», «la», «del», «los» y «las» («de la O
 * Villaseñor» → «O.»). Si el apellido es solo partículas, la inicial de la primera. Sin apellido, solo el nombre.
 */
export function conInicial(name: string, lastName: string): string {
  const palabras = lastName.trim().split(/\s+/).filter(Boolean);
  const palabra = palabras.find((p) => !PARTICULAS.has(p.toLocaleLowerCase('es-MX'))) ?? palabras[0];
  const inicial = palabra ? [...palabra][0] : undefined;
  return inicial ? `${name.trim()} ${inicial.toLocaleUpperCase('es-MX')}.` : name.trim();
}

/** «Hoy · 7:00 PM» o «Sáb 12 dic · 9:00 AM», con la hora del estudio. */
function cuandoEs(startsAt: Date, now: Date): string {
  const dia = studioDate(startsAt);
  return `${dia === studioDate(now) ? 'Hoy' : dayLabelShort(dia)} · ${timeLabel(studioTime(startsAt))}`;
}

/** La vista previa, con el reformer ya leído y cuántos hay en uso. */
async function previaDe(db: DbOrTx, e: Equipo, r: Fila, enUso: number, now: Date): Promise<PreviaSacar> {
  if (!r.inUse) return { estado: 'fuera' };
  if (enUso <= 1) return { estado: 'unico' };
  const plan = await planReformerFuera(db, r.id, now);
  const lugares = enUso - 1;
  const noCabe = plan.reservas.filter((x) => x.destino === null).sort((a, b) => a.clase.startsAt.getTime() - b.clase.startsAt.getTime() || (a.booking.id < b.booking.id ? -1 : 1));
  const paquetes = [...new Set(noCabe.map((x) => x.booking.packageId))];
  const ilimitados = new Set(
    paquetes.length === 0
      ? []
      : (await db.select({ id: studentPackage.id, classes: studentPackage.classes }).from(studentPackage).where(inArray(studentPackage.id, paquetes)))
          .filter((p) => p.classes === null)
          .map((p) => p.id),
  );
  // Los apartados mientras pagan que se sueltan, por la hora de su clase. Su nombre completo, como en el salón.
  const sueltan = plan.apartados.flatMap((x) => (x.destino === null ? [x.apartado] : [])).sort((a, b) => plan.porId.get(a.classId)!.startsAt.getTime() - plan.porId.get(b.classId)!.startsAt.getTime());
  const deQuien = new Map(
    sueltan.length > 0
      ? (
          await db
            .select({ id: student.id, name: student.name, lastName: student.lastName })
            .from(student)
            .where(
              inArray(
                student.id,
                sueltan.map((a) => a.studentId),
              ),
            )
        ).map((a) => [a.id, `${a.name} ${a.lastName}`.trim()])
      : [],
  );
  // El nombre solo sale de la base con «Ver alumnas».
  const alumnas = [...new Set(noCabe.map((x) => x.booking.studentId))];
  const nombres = new Map(
    e.permissions.has('alumnas.ver') && alumnas.length > 0
      ? (await db.select({ id: student.id, name: student.name, lastName: student.lastName }).from(student).where(inArray(student.id, alumnas))).map((a) => [a.id, conInicial(a.name, a.lastName)])
      : [],
  );
  return {
    estado: 'lista',
    reservas: plan.reservas.length,
    pasan: plan.reservas.length - noCabe.length,
    cancelan: noCabe.length,
    ilimitadas: noCabe.filter((x) => ilimitados.has(x.booking.packageId)).length,
    lugares,
    noCaben: noCabe.map((x) => ({ bookingId: x.booking.id, cuando: cuandoEs(x.clase.startsAt, now), alumna: nombres.get(x.booking.studentId) ?? null })),
    apartadosFuera: sueltan.map((a) => ({ id: a.id, alumna: deQuien.get(a.studentId) ?? '', cuando: cuandoEs(plan.porId.get(a.classId)!.startsAt, now), hasta: a.hasta })),
    visto: vistoDe(r, lugares, plan),
  };
}

/** El choque al sacar de uso, con la lista y la vista previa de ahora; la transacción se deshace. */
async function choqueAlSacar(tx: Tx, e: Equipo, r: Fila, enUso: number, now: Date, mensaje: string): Promise<CambioMientrasError> {
  const actual: ChoqueSacar = { vista: await vista(tx, now), previa: await previaDe(tx, e, r, enUso, now) };
  return new CambioMientrasError(actual, mensaje);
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

/**
 * La hoja «¿Sacar de uso…?» antes de confirmar: qué les pasaría a sus reservas, sin escribir nada. Sin candados, pero en
 * una sola lectura (repeatable read): el reformer, cuántos hay en uso y el plan salen de la misma vista de la base, así que
 * `visto` es el de un momento que existió. Si algo cambia antes de confirmar, `sacarDeUso` lo nota con `visto`.
 */
export async function previaSacar(db: Db, e: Equipo, reformerId: string, now: Date): Promise<PreviaSacar> {
  puede(e, 'horario.editar');
  return db.transaction(
    async (tx) => {
      const r = await elReformer(tx, reformerId);
      return previaDe(tx, e, r, await enUsoAhora(tx), now);
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

/**
 * Sacar de uso (p5, «Sí, sacarlo de uso»): sus reservas y sus ofertas, con `sacarReformerEnTx`. Nunca el último en uso.
 * `visto` es el de la vista previa que se enseñó. Si ya está fuera de uso, choca con `YA_LO_SACARON`; si es el único en
 * uso, con `ULTIMO_EN_USO`; si lo que pasaría ya no es lo que se vio (entró o se fue una reserva, cambiaron los lugares),
 * con `MIENTRAS_LO_VEIAS`. Los tres traen en `actual` la lista y la vista previa de ahora (`ChoqueSacar`), y no se
 * escribe nada: la comparación va dentro de `sacarReformerEnTx`, ya con sus candados y antes de tocar nada.
 */
export async function sacarDeUso(db: Db, e: Equipo, input: { reformerId: string; visto: string }, now: Date): Promise<ReformerFuera & { marca: string }> {
  const actor = puede(e, 'horario.editar');
  return inBookingTx(db, async (tx) => {
    await candadoReformers(tx);
    const r = await elReformer(tx, input.reformerId);
    // Con el candado de reformers, nadie lo saca, lo vuelve a usar ni agrega otro mientras: `n` no cambia hasta el final.
    const n = await enUsoAhora(tx);
    if (!r.inUse) throw await choqueAlSacar(tx, e, r, n, now, YA_LO_SACARON);
    if (n <= 1) throw await choqueAlSacar(tx, e, r, n, now, ULTIMO_EN_USO);
    const fuera = await sacarReformerEnTx(tx, actor, r.id, now, {
      revisar: async (plan) => {
        if (vistoDe(r, n - 1, plan) !== input.visto) throw await choqueAlSacar(tx, e, r, n, now, MIENTRAS_LO_VEIAS);
      },
    });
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
