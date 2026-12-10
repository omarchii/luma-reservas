import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, packageSale, packageSalePayment, packageType, student, studentPackage, user } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { NOTA_SIN_LUGAR } from '@/lib/booking/notas';
import { dayMonth } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { cuando } from './reservas';
import { MOTIVO_TEXTO } from './saldo';
import { comoPago, loQueSeLleva } from './ventas';

/**
 * De qué es cada renglón, para su ícono (plan de Alumnas, tarea 1): lo dice quien arma el texto, y la pantalla no lo
 * adivina por las palabras. Uno por cada forma de texto de `historialAlumna`: `venta` (le vendió), `cortesia` (le dio … de
 * cortesía), `paquete` (le dio un paquete sin venta: el equipo sin cobro anotado, o el sistema), `reserva`, `cambio`,
 * `cancelacion` (a tiempo), `cancelacion_tarde`, `clase_cancelada` (el estudio canceló la clase, o su reserva porque un
 * reformer salió de uso), `pausa` (su pausa le regresó una clase), `devolucion` (le regresó una clase), `ajuste` (sus
 * clases o su vencimiento), `deshecho` (deshizo una devolución o un ajuste) y `alta` (la dio de alta el equipo).
 */
export type TipoRenglon =
  | 'venta'
  | 'cortesia'
  | 'paquete'
  | 'reserva'
  | 'cambio'
  | 'cancelacion'
  | 'cancelacion_tarde'
  | 'clase_cancelada'
  | 'pausa'
  | 'devolucion'
  | 'ajuste'
  | 'deshecho'
  | 'alta';

export type RenglonHistorial = { id: string; at: Date; texto: string; tipo: TipoRenglon };

/** Cuántos renglones trae «Lo que ha pasado». */
export const HISTORIAL_MAX = 60;

/**
 * «Lo que ha pasado» en la ficha (D-36; «Ximena le vendió 12 clases · $2,100 en efectivo»): sus movimientos de clases,
 * cada venta con cuánto y cómo (una o varias formas), cada devolución o ajuste con su motivo (y si se deshizo) y su alta por
 * el equipo, con quién lo hizo. Lo de Soporte y lo del sistema salen como «El estudio» (`shownName`). Los movimientos de
 * devolver y ajustar salen de `package_adjustment` (con su motivo), no de `credit_movement`. Solo alumnas activas, como la
 * ficha. Con «Ver las alumnas».
 */
export async function historialAlumna(db: DbOrTx, e: Equipo, studentId: string, _now: Date): Promise<RenglonHistorial[]> {
  void _now; // misma firma que las demás lecturas de la ficha; el historial no depende de la hora
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select({ id: student.id }).from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const quien = (n: string | null) => n ?? 'El estudio';
  // `k` desempata los renglones con la misma hora (dentro de una transacción la base da la misma a todo): el que se
  // armó después va arriba. Los de cada fuente se leen en orden (`createdAt` y luego `orden`).
  const out: (RenglonHistorial & { k: number })[] = [];
  let k = 0;

  const pagos = new Map<string, { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[]>();
  for (const p of await db
    .select({ saleId: packageSalePayment.saleId, method: packageSalePayment.method, amountCents: packageSalePayment.amountCents })
    .from(packageSalePayment)
    .innerJoin(packageSale, eq(packageSale.id, packageSalePayment.saleId))
    .where(eq(packageSale.studentId, studentId))
    .orderBy(asc(packageSalePayment.method))) {
    pagos.set(p.saleId, [...(pagos.get(p.saleId) ?? []), { method: p.method, amountCents: p.amountCents }]);
  }

  const movs = await db
    .select({ m: creditMovement, c: classSession, bCreated: booking.createdAt, pkgName: studentPackage.name, pkgClasses: studentPackage.classes, pkgTrial: packageType.isTrial, por: shownName, venta: packageSale })
    .from(creditMovement)
    .innerJoin(studentPackage, eq(studentPackage.id, creditMovement.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(user, eq(user.id, creditMovement.actorId))
    .leftJoin(packageSale, and(eq(packageSale.packageId, creditMovement.packageId), eq(creditMovement.reason, 'alta')))
    .where(and(eq(creditMovement.studentId, studentId), inArray(creditMovement.reason, ['alta', 'reserva', 'cambio', 'cancelacion', 'cancelacion_tarde', 'clase_cancelada', 'pausa'])))
    // Tope en la base: los más nuevos primero y luego al derecho. Cada renglón gasta a lo más dos movimientos (el par del
    // cambio, o la pausa y su «reserva»), así que con el triple siempre salen más de `HISTORIAL_MAX`.
    .orderBy(desc(creditMovement.createdAt), desc(creditMovement.id))
    .limit(HISTORIAL_MAX * 3)
    .then((xs) => xs.reverse());

  // C11: acomodar la fila por una pausa escribe «pausa» +1 y «reserva» −1 sobre la misma reserva, en la misma transacción
  // (fila.ts:186-187): ese «reserva» no lo hizo nadie y no sale.
  const deUnaPausa = new Set(movs.filter((x) => x.m.reason === 'pausa').map((x) => `${x.m.bookingId}|${x.m.createdAt.getTime()}`));
  // C11: cambiar de clase escribe dos «cambio» en la misma transacción (move.ts:89, la vieja; book.ts:66, la nueva), con la
  // misma hora de la base: van juntos en un renglón. La vieja es la reserva más antigua del par.
  const cambios = new Map<number, (typeof movs)[number][]>();
  for (const x of movs.filter((x) => x.m.reason === 'cambio')) cambios.set(x.m.createdAt.getTime(), [...(cambios.get(x.m.createdAt.getTime()) ?? []), x]);

  // Las reservas canceladas tarde a las que se les regresó la clase y no se deshizo (menor 2 de la revisión de la rama
  // de la 2b): su renglón lo dice, para que no se lea como una clase perdida. Solo las de los movimientos ya leídos.
  const tardes = [...new Set(movs.flatMap((x) => (x.m.reason === 'cancelacion_tarde' && x.m.bookingId ? [x.m.bookingId] : [])))];
  const regresadas = new Set(
    tardes.length === 0
      ? []
      : (
          await db
            .select({ bookingId: packageAdjustment.bookingId })
            .from(packageAdjustment)
            .where(and(eq(packageAdjustment.studentId, studentId), inArray(packageAdjustment.bookingId, tardes), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
        ).flatMap((x) => (x.bookingId ? [x.bookingId] : [])),
  );

  for (const { m, c, pkgName, pkgClasses, pkgTrial, por, venta } of movs) {
    if (m.reason === 'reserva' && deUnaPausa.has(`${m.bookingId}|${m.createdAt.getTime()}`)) continue;
    const equipo = m.actorKind === 'equipo';
    const clase = c ? ` la clase del ${cuando(c)}` : ' una clase';
    const que = loQueSeLleva({ name: pkgName, classes: pkgClasses, isTrial: pkgTrial });
    let texto: string | null;
    let tipo: TipoRenglon;
    switch (m.reason) {
      case 'alta':
        tipo = venta?.cortesia ? 'cortesia' : venta ? 'venta' : 'paquete';
        if (venta?.cortesia) texto = `${quien(por)} le dio ${que} de cortesía`;
        else if (venta) texto = `${quien(por)} le vendió ${que} · ${comoPago(venta.totalCents, pagos.get(venta.id) ?? [])}`;
        // Sin venta: lo dio el equipo sin cobro anotado (o el sistema): dice quién (menor 8).
        else texto = `${equipo ? quien(por) : 'El estudio'} le dio ${que}`;
        break;
      case 'reserva':
        tipo = 'reserva';
        texto = equipo ? `${quien(por)} le reservó${clase}` : `Reservó${clase}`;
        break;
      case 'cambio': {
        tipo = 'cambio';
        const key = m.createdAt.getTime();
        const par = cambios.get(key);
        if (par?.length === 2) {
          cambios.delete(key); // el otro del par ya no sale
          const [vieja, nueva] = [...par].sort((x, y) => (x.bCreated?.getTime() ?? 0) - (y.bCreated?.getTime() ?? 0));
          const de = vieja.c ? `la clase del ${cuando(vieja.c)}` : 'una clase';
          const a = nueva.c ? `la del ${cuando(nueva.c)}` : 'otra';
          texto = equipo ? `${quien(por)} la cambió de ${de} a ${a}` : `Se cambió de ${de} a ${a}`;
        } else if (!par) {
          texto = null; // ya salió con su par
        } else {
          texto = equipo ? `${quien(por)} la cambió a${clase}` : `Se cambió a${clase}`;
        }
        break;
      }
      case 'cancelacion':
        tipo = 'cancelacion';
        texto = equipo ? `${quien(por)} canceló a tiempo${clase}` : `Canceló a tiempo${clase}`;
        break;
      case 'cancelacion_tarde':
        tipo = 'cancelacion_tarde';
        texto = (equipo ? `${quien(por)} canceló tarde${clase}` : `Canceló tarde${clase}`) + (m.bookingId && regresadas.has(m.bookingId) ? ' · se le regresó la clase' : '');
        break;
      case 'clase_cancelada':
        tipo = 'clase_cancelada';
        // Un reformer salió de uso y se quedó sin lugar: la clase sigue, lo que se canceló fue su reserva (I-3).
        texto = m.note === NOTA_SIN_LUGAR ? `El estudio canceló su reserva de${clase} · un reformer salió de uso` : `El estudio canceló${clase}`;
        break;
      default:
        tipo = 'pausa';
        texto = 'Su pausa le regresó una clase';
    }
    if (texto) out.push({ id: m.id, at: m.createdAt, texto, tipo, k: k++ });
  }

  const deshizo = alias(user, 'deshizo');
  const ajustes = await db
    .select({ a: packageAdjustment, por: shownName, porDeshacer: deshizo.name, soporteDeshacer: deshizo.support })
    .from(packageAdjustment)
    .leftJoin(user, eq(user.id, packageAdjustment.createdBy))
    .leftJoin(deshizo, eq(deshizo.id, packageAdjustment.undoneBy))
    .where(eq(packageAdjustment.studentId, studentId))
    .orderBy(desc(packageAdjustment.orden))
    .limit(HISTORIAL_MAX)
    .then((xs) => xs.reverse());
  for (const { a, por, porDeshacer, soporteDeshacer } of ajustes) {
    const lo =
      a.kind === 'devolver'
        ? `le regresó una clase${a.expiresAfter !== a.expiresBefore ? ` y le dio hasta el ${dayMonth(a.expiresAfter)}` : ''}`
        : [a.classesDelta !== 0 ? `ajustó sus clases (${a.classesDelta > 0 ? '+' : ''}${a.classesDelta})` : null, a.expiresAfter !== a.expiresBefore ? `movió su vencimiento al ${dayMonth(a.expiresAfter)}` : null]
            .filter(Boolean)
            .join(' y ');
    out.push({ id: a.id, at: a.createdAt, texto: `${quien(por)} ${lo} · ${MOTIVO_TEXTO[a.reason]}`, tipo: a.kind === 'devolver' ? 'devolucion' : 'ajuste', k: k++ });
    if (a.undoneAt) out.push({ id: `${a.id}-deshecho`, at: a.undoneAt, texto: `${quien(soporteDeshacer ? null : porDeshacer)} deshizo: ${lo}`, tipo: 'deshecho', k: k++ });
  }

  const altas = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, por: shownName })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, studentId), eq(auditLog.action, 'alumna.alta')));
  for (const a of altas) out.push({ id: a.id, at: a.at, texto: `${quien(a.por)} la dio de alta`, tipo: 'alta', k: k++ });

  return out
    .sort((x, y) => y.at.getTime() - x.at.getTime() || y.k - x.k)
    .slice(0, HISTORIAL_MAX)
    .map(({ id, at, texto, tipo }) => ({ id, at, texto, tipo }));
}
