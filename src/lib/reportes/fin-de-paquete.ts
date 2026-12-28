import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, max, or, sql, type SQLWrapper } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, packageAdjustment, studentPackage } from '@/db/schema';
import { studioDate } from '@/lib/booking/time';
import { SE_DESHIZO } from '@/lib/equipo/saldo';
import { conTope, type Turno } from './lecturas';

/*
 * Cuándo se acabó un paquete (spec de reportes, §7.1). `finDePaquete` es la cuenta; `leerPaquetesFin`, la lectura. La
 * lectura no revisa permisos: los revisa el reporte que la llama.
 */

export type MovimientoFin = { delta: number; reason: string; note: string | null; dia: string };
export type PaqueteFin = {
  id: string; studentId: string; typeId: string; name: string; classes: number | null;
  startsOn: string; expiresOn: string; createdAt: Date; saldo: number;
  /** Tiene una reserva `reservada`. */
  porVenir: boolean;
  /** Fecha de clase de su última reserva que gastó y no se devolvió. En el Ilimitado, null: no gasta clases. */
  ultimaGastada: string | null;
  /** Sus `ajuste` y `anulacion` que siguen en pie, en orden: lo que se deshizo ya no viene (`sinLoDeshecho`). */
  movimientos: MovimientoFin[];
};

/** El día en que se acabó, o null si no se ha acabado (sigue vigente, espera en fila o tiene una reserva por venir). */
export function finDePaquete(p: PaqueteFin, hoy: string): string | null {
  if (p.porVenir) return null;
  if (p.classes !== null && p.saldo <= 0) {
    const dias = p.movimientos.filter((m) => m.delta < 0).map((m) => m.dia);
    if (p.ultimaGastada) dias.push(p.ultimaGastada);
    const ultimo = dias.sort().at(-1);
    if (ultimo) return ultimo < p.expiresOn ? ultimo : p.expiresOn;
  }
  return p.expiresOn < hoy ? p.expiresOn : null;
}

/** Un cambio deshecho que le había quitado clases: cuántas, y a qué hora se pidió. */
export type Deshecho = { quito: number; at: Date };

/**
 * Los movimientos sin lo que se deshizo: ni los que escribió «Deshacer» (por su nota) ni los que quitó cada cambio
 * deshecho. Ese se reconoce por su cantidad y su hora, la más cercana a la del cambio: `created_at` es la hora en que
 * empezó su transacción, y el cambio guarda la de su petición, unos milisegundos antes. No se usa el orden de las filas,
 * que puede empatar o cruzarse cuando una transacción esperó a otra.
 */
export function sinLoDeshecho<M extends { delta: number; note: string | null; at: Date }>(movimientos: M[], deshechos: Deshecho[]): M[] {
  const quedan = movimientos.filter((m) => m.note !== SE_DESHIZO);
  for (const d of deshechos) {
    const lejos = (m: M) => Math.abs(m.at.getTime() - d.at.getTime());
    const suyo = quedan.filter((m) => m.delta === -d.quito).sort((x, y) => lejos(x) - lejos(y) || y.at.getTime() - x.at.getTime())[0];
    if (suyo) quedan.splice(quedan.indexOf(suyo), 1);
  }
  return quedan;
}

function porPaquete<T extends { packageId: string }>(filas: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const f of filas) {
    const suyas = out.get(f.packageId);
    if (suyas) suyas.push(f);
    else out.set(f.packageId, [f]);
  }
  return out;
}

/**
 * Sin anulados. Consultas agrupadas; sin `studentIds`, todas las alumnas. Van en paralelo: por eso pide el pool (`Db`),
 * como `leerNumeros`, con el tope de `turno`. Los ids viajan en un solo parámetro (un arreglo), así que no hay tope de alumnas.
 */
export async function leerPaquetesFin(db: Db, studentIds?: string[], turno: Turno = conTope()): Promise<PaqueteFin[]> {
  if (studentIds?.length === 0) return [];
  const suyas = (columna: SQLWrapper) => (studentIds ? sql`${columna} = any(${sql.param(studentIds)}::text[])` : undefined);

  // Cada reserva, en el paquete donde de verdad gastó: si la pausa la pasó a otro, en el primero suma 0; devuelta, también.
  const gastadas = db
    .select({ bookingId: creditMovement.bookingId, packageId: creditMovement.packageId })
    .from(creditMovement)
    .where(and(isNotNull(creditMovement.bookingId), suyas(creditMovement.studentId)))
    .groupBy(creditMovement.bookingId, creditMovement.packageId)
    .having(sql`sum(${creditMovement.delta}) < 0`)
    .as('gastadas');

  const [paquetes, saldos, porVenir, ultimas, movimientos, deshechos] = await Promise.all([
    turno(() =>
      db
        .select({
          id: studentPackage.id, studentId: studentPackage.studentId, typeId: studentPackage.typeId, name: studentPackage.name, classes: studentPackage.classes,
          startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, createdAt: studentPackage.createdAt,
        })
        .from(studentPackage)
        .where(and(isNull(studentPackage.voidedAt), suyas(studentPackage.studentId)))
        .orderBy(asc(studentPackage.studentId), asc(studentPackage.createdAt), asc(studentPackage.id)),
    ),
    turno(() =>
      db
        .select({ packageId: creditMovement.packageId, total: sql<number>`sum(${creditMovement.delta})::int` })
        .from(creditMovement)
        .where(suyas(creditMovement.studentId))
        .groupBy(creditMovement.packageId),
    ),
    turno(() =>
      db
        .selectDistinct({ packageId: booking.packageId })
        .from(booking)
        .where(and(eq(booking.status, 'reservada'), suyas(booking.studentId))),
    ),
    turno(() =>
      db
        .select({ packageId: booking.packageId, dia: max(classSession.localDate) })
        .from(gastadas)
        .innerJoin(booking, and(eq(booking.id, gastadas.bookingId), eq(booking.packageId, gastadas.packageId)))
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(inArray(booking.status, ['tomada', 'falta', 'cancelada_tarde']))
        .groupBy(booking.packageId),
    ),
    turno(() =>
      db
        .select({ packageId: creditMovement.packageId, delta: creditMovement.delta, reason: creditMovement.reason, note: creditMovement.note, at: creditMovement.createdAt })
        .from(creditMovement)
        .where(and(inArray(creditMovement.reason, ['ajuste', 'anulacion']), suyas(creditMovement.studentId)))
        .orderBy(asc(creditMovement.createdAt), asc(creditMovement.id)),
    ),
    // Un cambio quita clases de una sola forma: las que no usó de un paquete vencido, o un ajuste a menos.
    turno(() =>
      db
        .select({
          packageId: packageAdjustment.packageId, at: packageAdjustment.createdAt,
          quito: sql<number>`case when ${packageAdjustment.vencidasQuitadas} > 0 then ${packageAdjustment.vencidasQuitadas} else -${packageAdjustment.classesDelta} end`,
        })
        .from(packageAdjustment)
        .where(and(isNotNull(packageAdjustment.undoneAt), or(gt(packageAdjustment.vencidasQuitadas, 0), lt(packageAdjustment.classesDelta, 0)), suyas(packageAdjustment.studentId)))
        .orderBy(asc(packageAdjustment.orden)),
    ),
  ]);

  const saldo = new Map(saldos.map((s) => [s.packageId, s.total]));
  const conReserva = new Set(porVenir.map((b) => b.packageId));
  const ultima = new Map(ultimas.map((u) => [u.packageId, u.dia]));
  const movs = porPaquete(movimientos);
  const quitados = porPaquete(deshechos);
  return paquetes.map((p) => ({
    ...p,
    saldo: saldo.get(p.id) ?? 0,
    porVenir: conReserva.has(p.id),
    ultimaGastada: ultima.get(p.id) ?? null,
    movimientos: sinLoDeshecho(movs.get(p.id) ?? [], quitados.get(p.id) ?? []).map(({ delta, reason, note, at }) => ({ delta, reason, note, dia: studioDate(at) })),
  }));
}
