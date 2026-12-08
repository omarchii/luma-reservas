import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, student, studentNote, studentPackage } from '@/db/schema';
import { balanceOf } from '@/lib/booking/core';
import { HOLDING, cancelKind, movidaDespues } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, type Equipo } from './acceso';
import { saludDe, type SaludParaEquipo } from './dia';

/*
 * La alumna desde la clase (decisión 11 del plan de la 2b; sección 9 de la spec del panel): lo que enseña la hoja que se
 * abre al tocarla en la lista. Quien ve la clase ve su paquete y la nota del equipo; el teléfono, solo con «Ver alumnas»;
 * la salud, con la misma regla que la lista (`acceso().salud`) y solo por `saludDe`. Solo lectura: lo que se hace desde
 * aquí (cancelar, cancelar tarde y regresar) lo vuelven a revisar sus servicios con candado. Nada de salud va a un error.
 */

export const NO_RESERVA = 'No encontramos esa reserva.';

export type AlumnaDeLaClase = {
  reserva: { id: string; status: 'reservada' | 'tomada' | 'falta'; reformer: { number: number; label: string } };
  alumna: { id: string; name: string; lastName: string; image: string | null };
  /** Solo con «Ver alumnas» (`alumnas.ver`); si no, null. */
  telefono: string | null;
  /**
   * El paquete de esta reserva. `quedan`: las que no ha usado de ese paquete; null en el Ilimitado. Con el paquete
   * vencido (`vencido`), `quedan` cuenta clases que ya no sirven: si se le regresa una, `devolverEnTx` le deja solo esa.
   */
  paquete: { name: string; classes: number | null; quedan: number | null; expiresOn: string; vencido: boolean };
  /** Con `acceso().salud` y solo si queda algo que enseñar (`saludDe`); si no, null. */
  salud: SaludParaEquipo | null;
  /** La nota del equipo sobre ella (D-36, 4), como en la lista. */
  notaAlumna: string | null;
  puede: {
    /**
     * Con «Reservar por una alumna», la reserva en pie, sin marcar como que llegó y la clase sin empezar: «a tiempo» o
     * «tarde» con la regla de `cancelBooking`.
     */
    cancelar: 'a_tiempo' | 'tarde' | null;
    /**
     * «Cancelar tarde y regresar» (tarea 9): ya es tarde, tiene «Devolver una clase», su paquete no es Ilimitado y, si
     * ya venció, tiene también «Devolver con el paquete vencido».
     */
    regresar: boolean;
    /** Abrir su ficha (Alumnas): con «Ver alumnas». */
    ficha: boolean;
  };
};

/** La hoja de una alumna desde la lista de una clase. Si no ve la clase, la clase no existe; si la reserva no es de ella, tampoco. */
export async function alumnaDeLaClase(db: DbOrTx, e: Equipo, input: { classId: string; bookingId: string }, now: Date): Promise<AlumnaDeLaClase> {
  if (!isUuid(input.classId)) throw new UserFacingError(NO_ENCONTRADA);
  const [c] = await db.select().from(classSession).where(eq(classSession.id, input.classId));
  if (!c) throw new UserFacingError(NO_ENCONTRADA);
  const rules = await getBookingRules(db);
  const a = acceso(e, c, now, rules);
  if (!a.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_RESERVA);
  const has = (k: PermissionKey) => e.permissions.has(k);
  const [r] = await db
    .select({
      b: booking,
      s: { id: student.id, name: student.name, lastName: student.lastName, image: student.image },
      // Lo que no se puede ver, no se lee (como la salud): el teléfono solo sale de la base con «Ver alumnas».
      phone: has('alumnas.ver') ? student.phone : sql<string | null>`null`,
      rf: { number: reformer.number, label: reformer.label },
      p: { id: studentPackage.id, name: studentPackage.name, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn },
    })
    .from(booking)
    .innerJoin(student, eq(student.id, booking.studentId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
    .where(and(eq(booking.id, input.bookingId), eq(booking.classId, c.id), inArray(booking.status, HOLDING)));
  if (!r) throw new UserFacingError(NO_RESERVA);
  const ilimitado = r.p.classes === null;
  // La nota, la salud y el saldo no dependen entre sí.
  const [[nota], salud, quedan] = await Promise.all([
    db.select({ text: studentNote.text }).from(studentNote).where(eq(studentNote.studentId, r.s.id)),
    a.salud ? saludDe(db, [r.s.id]).then((m) => m.get(r.s.id) ?? null) : null,
    ilimitado ? null : balanceOf(db, r.p.id),
  ]);
  const vencido = r.p.expiresOn < studioDate(now);
  // La misma regla que `cancelBooking` (también la de «el estudio la movió después de que reservó»): la pantalla pregunta
  // con este texto y el servicio lo vuelve a revisar con candado.
  // Marcada como que llegó (la lista abre antes de la hora), ya no se cancela: `cancelBookingTx` la rechaza (2026-12-08).
  const kind = cancelKind(c.startsAt, now, rules, movidaDespues(c, r.b));
  const enPie = c.status === 'programada' && r.b.status === 'reservada' && r.b.attendance !== 'llego';
  const cancelar = has('reservas.alumnas') && enPie && kind !== 'ya_empezo' ? kind : null;
  return {
    reserva: { id: r.b.id, status: r.b.status as AlumnaDeLaClase['reserva']['status'], reformer: r.rf },
    alumna: { id: r.s.id, name: r.s.name, lastName: r.s.lastName, image: r.s.image },
    telefono: r.phone,
    paquete: {
      name: r.p.name,
      classes: r.p.classes,
      quedan,
      expiresOn: r.p.expiresOn,
      vencido,
    },
    salud,
    notaAlumna: nota?.text ?? null,
    puede: {
      cancelar,
      // Las mismas reglas que `cancelarTardeYRegresar` (y `devolverEnTx`): con el paquete vencido pide además «Devolver
      // con el paquete vencido»; sin él, la hoja no lo ofrece (el servicio no cancelaría nada).
      regresar: cancelar === 'tarde' && has('clases.devolver') && !ilimitado && (!vencido || has('clases.devolver_vencido')),
      ficha: has('alumnas.ver'),
    },
  };
}
