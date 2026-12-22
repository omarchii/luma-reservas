import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { CAJA_METHODS, auditLog, booking, classSession, creditMovement, packageAdjustment, packageType, payment, sale, saleLine, student, studentPackage, user, type CajaMethod } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { NOTA_SIN_LUGAR, NOTA_VENTA_ANULADA } from '@/lib/booking/notas';
import { dayLabelShort, dayMonth, studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { capitalizar } from '@/lib/text';
import { isStudentId } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { cuandoPaso } from '@/lib/panel/alumnas/secciones';
import { MOTIVO_TEXTO } from './saldo';
import { PAY_DE, comoPago, loQueSeLleva } from './ventas';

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

/**
 * Un renglón de «Lo que ha pasado», ya armado como lo pinta el dibujo (`movs` y `secMovs`, p2-linea.js:158-163; decidido
 * por el usuario el 2026-12-12): la pantalla solo lo pinta.
 */
export type RenglonHistorial = {
  id: string;
  tipo: TipoRenglon;
  /** Lo que pasó, corto y en un renglón: «Reservó la del mié 2 dic», «Ximena le vendió 12 clases». */
  titulo: string;
  /** Cuántas clases movió, con signo («−1», «+12»); `null` si no movió ninguna (un Ilimitado, un cambio, cancelar tarde, el alta). */
  numero: string | null;
  /** Abajo, antes del cuándo: quién, dónde o cómo («Ella, en su app», «En el estudio», «$2,100 en efectivo», «Corrección»). */
  detalle: string | null;
  /** Cuándo pasó, en el día de Cancún: «hoy», «ayer», «30 nov». */
  cuando: string;
};

/** «+12», «−1» (con el menos de verdad, como el dibujo) o nada. */
const conSigno = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : null);
const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Cuántos renglones trae «Lo que ha pasado». */
export const HISTORIAL_MAX = 60;

/**
 * «Lo que ha pasado» en la ficha (D-36; como el dibujo: «Ximena le vendió 12 clases», «+12», «$2,100 en efectivo · hoy»):
 * sus movimientos de clases, cada venta con cuánto y cómo (una o varias formas, abajo), cada devolución o ajuste con su
 * motivo (y si se deshizo) y su alta por el equipo, con quién lo hizo. `now` da el «hoy» del cuándo y de «la clase de hoy». Lo de Soporte y lo del sistema salen como «El estudio» (`shownName`). Los movimientos de
 * devolver y ajustar salen de `package_adjustment` (con su motivo), no de `credit_movement`. Solo alumnas activas, como la
 * ficha. Con «Ver las alumnas».
 */
export async function historialAlumna(db: DbOrTx, e: Equipo, studentId: string, now: Date): Promise<RenglonHistorial[]> {
  puede(e, 'alumnas.ver');
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  const [s] = await db.select({ id: student.id }).from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
  if (!s) throw new UserFacingError(NO_ALUMNA);
  const quien = (n: string | null) => n ?? 'El estudio';
  const hoy = studioDate(now);
  /** La clase, corta: «la clase de hoy», «la del mié 2 dic» o, sin clase, «una clase». */
  const laDel = (c: { localDate: string } | null | undefined) => (!c ? 'una clase' : c.localDate === hoy ? 'la clase de hoy' : `la del ${dayLabelShort(c.localDate).toLowerCase()}`);
  // `k` desempata los renglones con la misma hora (dentro de una transacción la base da la misma a todo): el que se
  // armó después va arriba. Los de cada fuente se leen en orden (`createdAt` y luego `orden`).
  const out: (Omit<RenglonHistorial, 'cuando'> & { at: Date; k: number })[] = [];
  let k = 0;

  // Los pagos en pie de caja de sus ventas, como los dice la pantalla del 2 («terminal» → «con tarjeta», spec del dinero, §17).
  const pagos = new Map<string, { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[]>();
  for (const p of await db
    .select({ saleId: payment.saleId, method: payment.method, amountCents: payment.amountCents })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(and(eq(sale.studentId, studentId), eq(payment.status, 'pagado'), inArray(payment.method, [...CAJA_METHODS])))
    .orderBy(asc(payment.method))) {
    pagos.set(p.saleId, [...(pagos.get(p.saleId) ?? []), { method: PAY_DE[p.method as CajaMethod], amountCents: p.amountCents }]);
  }

  const movs = await db
    .select({ m: creditMovement, c: classSession, bCreated: booking.createdAt, pkgName: studentPackage.name, pkgClasses: studentPackage.classes, pkgTrial: packageType.isTrial, por: shownName, venta: sale })
    .from(creditMovement)
    .innerJoin(studentPackage, eq(studentPackage.id, creditMovement.packageId))
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(user, eq(user.id, creditMovement.actorId))
    // La venta de su alta: el renglón que dio ese paquete y su venta (una venta de caja del 2 o del 3a).
    .leftJoin(saleLine, and(eq(saleLine.packageId, creditMovement.packageId), eq(creditMovement.reason, 'alta')))
    .leftJoin(sale, eq(sale.id, saleLine.saleId))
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
    // Abajo, quién lo hizo cuando el título no lo dice: ella desde su app o el equipo en el estudio (Soporte y el sistema, nada).
    const deQuien = m.actorKind === 'alumna' ? 'Ella, en su app' : equipo && por ? 'En el estudio' : null;
    const que = loQueSeLleva({ name: pkgName, classes: pkgClasses, isTrial: pkgTrial });
    let titulo: string;
    let detalle: string | null = null;
    let numero = conSigno(m.delta);
    let tipo: TipoRenglon;
    switch (m.reason) {
      case 'alta':
        tipo = venta?.cortesia ? 'cortesia' : venta ? 'venta' : 'paquete';
        if (venta?.cortesia) {
          titulo = `${quien(por)} le dio ${que}`;
          detalle = 'Cortesía';
        } else if (venta) {
          titulo = `${quien(por)} le vendió ${que}`;
          detalle = comoPago(venta.totalCents, pagos.get(venta.id) ?? []);
        } else {
          // Sin venta: lo dio el equipo sin cobro anotado (o el sistema): dice quién (menor 8).
          titulo = `${equipo ? quien(por) : 'El estudio'} le dio ${que}`;
          detalle = equipo ? deQuien : null;
        }
        break;
      case 'reserva':
        tipo = 'reserva';
        titulo = equipo ? `${quien(por)} le reservó ${laDel(c)}` : `Reservó ${laDel(c)}`;
        detalle = deQuien;
        break;
      case 'cambio': {
        tipo = 'cambio';
        const key = m.createdAt.getTime();
        const par = cambios.get(key);
        if (!par) continue; // ya salió con su par
        if (par.length === 2) {
          cambios.delete(key); // el otro del par ya no sale
          const [vieja, nueva] = [...par].sort((x, y) => (x.bCreated?.getTime() ?? 0) - (y.bCreated?.getTime() ?? 0));
          titulo = equipo ? `${quien(por)} la cambió a ${laDel(nueva.c)}` : `Se cambió a ${laDel(nueva.c)}`;
          detalle = `En vez de ${laDel(vieja.c)}`;
          numero = conSigno(vieja.m.delta + nueva.m.delta); // +1 y −1: no movió ninguna
        } else {
          titulo = equipo ? `${quien(por)} la cambió a ${laDel(c)}` : `Se cambió a ${laDel(c)}`;
          detalle = deQuien;
        }
        break;
      }
      case 'cancelacion':
      case 'cancelacion_tarde':
        tipo = m.reason;
        titulo = equipo ? `${quien(por)} canceló ${laDel(c)}` : `Canceló ${laDel(c)}`;
        detalle = m.reason === 'cancelacion' ? 'A tiempo' : `Tarde${m.bookingId && regresadas.has(m.bookingId) ? ' · se le regresó la clase' : ''}`;
        break;
      case 'clase_cancelada':
        tipo = 'clase_cancelada';
        // Un reformer salió de uso y se quedó sin lugar: la clase sigue, lo que se canceló fue su reserva (I-3).
        if (m.note === NOTA_SIN_LUGAR) {
          titulo = 'El estudio canceló su reserva';
          detalle = `${capitalizar(laDel(c))} · un reformer salió de uso`;
        } else if (m.note === NOTA_VENTA_ANULADA) {
          // Se anuló la venta de su paquete (3c): la clase sigue.
          titulo = 'El estudio canceló su reserva';
          detalle = capitalizar(laDel(c));
        } else {
          titulo = c ? 'El estudio canceló la clase' : 'El estudio canceló una clase';
          detalle = c ? capitalizar(laDel(c)) : null;
        }
        break;
      default:
        tipo = 'pausa';
        titulo = 'Se le regresó una clase';
        detalle = 'Por su pausa';
    }
    out.push({ id: m.id, at: m.createdAt, tipo, titulo, numero, detalle, k: k++ });
  }

  const deshizo = alias(user, 'deshizo');
  const ajustes = await db
    .select({ a: packageAdjustment, por: shownName, porDeshacer: deshizo.name, soporteDeshacer: deshizo.support, clase: classSession, cuenta: studentPackage.classes })
    .from(packageAdjustment)
    .innerJoin(studentPackage, eq(studentPackage.id, packageAdjustment.packageId))
    .leftJoin(user, eq(user.id, packageAdjustment.createdBy))
    .leftJoin(deshizo, eq(deshizo.id, packageAdjustment.undoneBy))
    .leftJoin(booking, eq(booking.id, packageAdjustment.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(packageAdjustment.studentId, studentId))
    .orderBy(desc(packageAdjustment.orden))
    .limit(HISTORIAL_MAX)
    .then((xs) => xs.reverse());
  for (const { a, por, porDeshacer, soporteDeshacer, clase, cuenta } of ajustes) {
    const devolver = a.kind === 'devolver';
    // Un Ilimitado no cuenta clases: sin número.
    const numero = (n: number) => (cuenta === null ? null : conSigno(n));
    const laClase = devolver && clase ? `La del ${dayLabelShort(clase.localDate).toLowerCase()}` : null;
    const hasta = a.expiresAfter !== a.expiresBefore ? `hasta el ${dayMonth(a.expiresAfter)}` : null;
    const motivo = MOTIVO_TEXTO[a.reason];
    out.push({
      id: a.id,
      at: a.createdAt,
      tipo: devolver ? 'devolucion' : 'ajuste',
      titulo: devolver ? `${quien(por)} le regresó una clase` : `${quien(por)} ajustó lo suyo`,
      numero: numero(a.classesDelta),
      detalle: [laClase, laClase ? minuscula(motivo) : motivo, hasta].filter(Boolean).join(' · '),
      k: k++,
    });
    if (a.undoneAt) {
      out.push({
        id: `${a.id}-deshecho`,
        at: a.undoneAt,
        tipo: 'deshecho',
        titulo: `${quien(soporteDeshacer ? null : porDeshacer)} deshizo ${devolver ? 'la devolución' : 'el ajuste'}`,
        numero: numero(-a.classesDelta),
        detalle: devolver ? laClase : motivo,
        k: k++,
      });
    }
  }

  const altas = await db
    .select({ id: auditLog.id, at: auditLog.createdAt, por: shownName })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, studentId), eq(auditLog.action, 'alumna.alta')));
  for (const a of altas) out.push({ id: a.id, at: a.at, tipo: 'alta', titulo: `${quien(a.por)} la dio de alta`, numero: null, detalle: a.por ? 'En el estudio' : null, k: k++ });

  return out
    .sort((x, y) => y.at.getTime() - x.at.getTime() || y.k - x.k)
    .slice(0, HISTORIAL_MAX)
    .map(({ id, at, tipo, titulo, numero, detalle }) => ({ id, tipo, titulo, numero, detalle, cuando: cuandoPaso(at, hoy) }));
}
