import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, creditMovement, packageAdjustment, student, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { moveClass } from '@/lib/booking/class-move';
import { cancelBooking, cancelBookingTx } from '@/lib/booking/cancel';
import { balanceOf, inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { getBookingRules } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import * as reservas from '@/lib/equipo/reservas';
import { ILIMITADO, SIN_DESHACER_REGRESO, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `cancelarTardeYRegresar` se revisa. «No tienes permiso…» queda fuera: le habla a quien
// está en el panel y sale del permiso, no del servicio. La prueba de la bitácora rota llama al servicio sin la red (el
// error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const cancelarTardeYRegresar = async (...a: Parameters<typeof reservas.cancelarTardeYRegresar>) => {
  try {
    return await reservas.cancelarTardeYRegresar(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
let ana: string;
let pkg: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
/** La clase es el miércoles 25 a las 8:00 AM: a las 5:00 faltan 3 horas (a tiempo es hasta 6 antes), así que es tarde. */
const TARDE = at('2026-11-25', '05:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
  reserva = (await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW)).bookingId;
});

const reservaDe = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];
const movimientos = async (bookingId: string) =>
  (await db.select().from(creditMovement).where(eq(creditMovement.bookingId, bookingId))).map((m) => `${m.reason}:${m.delta}`).sort();
const avisos = (studentId: string, kind: string) =>
  db.select().from(studentNotification).where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind)));

describe('cancelar tarde y regresar la clase', () => {
  it('Recepción, ya tarde: cancela tarde, le regresa la clase con su motivo y queda un solo renglón en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'se_enfermo' }, TARDE);
    // Sin «Deshacer»: el resultado no trae el id de la devolución (revisión del plan, P2-M3).
    expect(r).toEqual({ kind: 'tarde', quedan: 12, vence: '2026-12-23' });
    expect((await reservaDe(reserva)).status).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion_tarde:0', 'devolucion:1', 'reserva:-1']);
    // La devolución queda como cualquier «Devolver una clase»: con su porqué, para la ficha.
    const ajustes = await db.select().from(packageAdjustment);
    expect(ajustes).toHaveLength(1);
    expect(ajustes[0]).toMatchObject({
      kind: 'devolver', reason: 'se_enfermo', bookingId: reserva, classesDelta: 1, vencidasQuitadas: 0, createdBy: recepcion.id,
    });
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({
        actorId: recepcion.id, action: 'reserva.cancelar_regresar', entity: 'reserva', entityId: reserva,
        summary: 'Canceló tarde una reserva del mié 25 nov · 8:00 AM y regresó la clase a su paquete · Se enfermó',
      }),
    ]);
    expect((await db.select().from(auditLog))[0].summary).not.toMatch(/Ana|Pérez/);
    expect(await invariantesReservas(db, ana, TARDE)).toEqual([]);
  });

  it('el último día del paquete, «Cancelar tarde y regresar» sigue como antes: su hoja no pide días (caso 3 del dinero solo es la ficha)', async () => {
    await db.update(studentPackage).set({ expiresOn: '2026-11-25' }).where(eq(studentPackage.id, pkg));
    const r = await cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'se_enfermo' }, TARDE);
    expect(r).toEqual({ kind: 'tarde', quedan: 12, vence: '2026-11-25' });
  });

  it('el aviso a la alumna dice que la clase regresó a su paquete, no que se usó', async () => {
    await cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE);
    const a = await avisos(ana, 'reserva_cancelada');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ title: 'El estudio canceló tu reserva', body: 'Mié 25 nov · 8:00 AM con Gaby. La clase regresó a tu paquete.' });
  });

  it('todo o nada: si no se puede escribir la bitácora, no se cancela, no se devuelve y no se avisa', async () => {
    // `not valid`: el `check` no revisa los renglones que ya están (si el armado ya escribió en la bitácora, el `alter` fallaría).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(
      reservas.cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE),
    ).rejects.toThrow();
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await movimientos(reserva)).toEqual(['reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    expect(await avisos(ana, 'reserva_cancelada')).toEqual([]);
  });

  it('un permiso solo no basta: hacen falta «Reservar por una alumna» y «Devolver una clase»', async () => {
    const soloUno: PermissionKey[][] = [
      ['clases.ver_todas', 'reservas.alumnas'],
      ['clases.ver_todas', 'clases.devolver'],
    ];
    for (const permissions of soloUno) {
      const e = await makeEquipo(db, 'recepcion', { permissions });
      await expect(cancelarTardeYRegresar(db, e, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow(SIN_PERMISO);
    }
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'coach'), { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow(SIN_PERMISO);
    expect((await reservaDe(reserva)).status).toBe('reservada');
  });

  it('con Ilimitado no aplica y no se cancela nada', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, NOW);
    const suya = (await book(db, alumna(bea), { studentId: bea, classId: cls }, NOW)).bookingId;
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: bea, bookingId: suya, motivo: 'cortesia' }, TARDE)).rejects.toThrow(ILIMITADO);
    expect((await reservaDe(suya)).status).toBe('reservada');
  });

  it('si al guardar ya no es tarde (el estudio movió la clase después), se cancela a tiempo y no hay devolución', async () => {
    // Se mueve un día después de que reservó (`movidaDespues` compara con la hora de la reserva).
    await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-11-24', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE);
    expect(r).toEqual({ kind: 'a_tiempo' });
    expect((await reservaDe(reserva)).status).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion:1', 'reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    expect((await avisos(ana, 'reserva_cancelada'))[0].body).toBe('Mié 25 nov · 9:00 AM con Gaby. La clase regresó a tu paquete.');
    expect((await db.select().from(auditLog))[0].summary).toBe('Canceló a tiempo una reserva del mié 25 nov · 9:00 AM (ya no era tarde: la clase regresó sola)');
    expect(await invariantesReservas(db, ana, TARDE)).toEqual([]);
  });

  it('dos veces seguidas: la segunda ya no encuentra la reserva en pie y no devuelve otra vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE);
    await expect(cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion_tarde:0', 'devolucion:1', 'reserva:-1']);
    expect(await db.select().from(packageAdjustment)).toHaveLength(1);
  });

  it('el lugar pasa a la lista de espera, como en cualquier cancelación', async () => {
    const llenaId = await makeClass(db, studio, '2026-11-25', '18:00');
    const llena = await fillClass(db, llenaId, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { entryId } = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: llenaId }, NOW);
    // A las 2:00 PM faltan 4 horas: tarde, y todavía por turnos (más de 60 minutos antes).
    const tarde = at('2026-11-25', '14:00');
    await cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'cortesia' }, tarde);
    const [w] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
    expect(w).toMatchObject({ status: 'ofrecida', reformerId: llena[0].reformerId });
    expect(await avisos(sofia, 'lugar_liberado')).toHaveLength(1);
    expect(await invariantesReservas(db, llena[0].studentId, tarde)).toEqual([]);
  });

  it('con el paquete vencido, como «Devolver una clase»: Recepción no; Gerencia, con días y esa sola clase', async () => {
    // En la práctica no pasa (una reserva en pie cae dentro de su vigencia); se fuerza para ver que se porta igual.
    await db.update(studentPackage).set({ expiresOn: '2026-11-24' }).where(eq(studentPackage.id, pkg));
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE)).rejects.toThrow(
      // La cancelación tampoco se guardó, y el texto lo dice (revisión de calidad, M3).
      `Su paquete ya venció. Pídele a Gerencia que se la devuelva. ${reservas.NO_SE_CANCELO}`,
    );
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await avisos(ana, 'reserva_cancelada')).toEqual([]);
    const gerencia = await makeEquipo(db, 'duena');
    await expect(cancelarTardeYRegresar(db, gerencia, { studentId: ana, bookingId: reserva, motivo: 'error_nuestro' }, TARDE)).rejects.toMatchObject({
      field: 'dias', message: `Su paquete ya venció: elige cuántos días darle. ${reservas.NO_SE_CANCELO}`,
    });
    expect((await reservaDe(reserva)).status).toBe('reservada');
    const r = await cancelarTardeYRegresar(db, gerencia, { studentId: ana, bookingId: reserva, motivo: 'error_nuestro', dias: 7 }, TARDE);
    expect(r).toMatchObject({ kind: 'tarde', quedan: 1, vence: '2026-12-02' });
    expect(await balanceOf(db, pkg)).toBe(1);
    expect((await db.select().from(packageAdjustment))[0]).toMatchObject({ classesDelta: 1, vencidasQuitadas: 11, expiresAfter: '2026-12-02' });
    expect((await db.select().from(auditLog))[0].summary).toBe(
      'Canceló tarde una reserva del mié 25 nov · 8:00 AM y regresó la clase a su paquete con 7 días · Error nuestro',
    );
    // La 5 (vence a lo más su vigencia y sus pausas) no vale cuando el equipo le da días a propósito (como en equipo-saldo).
    expect((await invariantesReservas(db, ana, TARDE)).filter((x) => !x.startsWith('5:'))).toEqual([]);
  });

  // Revisión de calidad de la tarea 9 (p1-t9-calidad.md).

  it('sin «Deshacer»: el servidor no deshace esa devolución aunque le llegue su id (M1)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'se_enfermo' }, TARDE);
    const [aj] = await db.select().from(packageAdjustment);
    const UN_MINUTO = new Date(TARDE.getTime() + 60_000);
    await expect(deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: aj.id }, UN_MINUTO)).rejects.toThrow(SIN_DESHACER_REGRESO);
    await expect(deshacerCambio(db, await makeEquipo(db, 'duena'), { studentId: ana, adjustmentId: aj.id }, UN_MINUTO)).rejects.toThrow(SIN_DESHACER_REGRESO);
    expect(await balanceOf(db, pkg)).toBe(12);
    expect(await movimientos(reserva)).toEqual(['cancelacion_tarde:0', 'devolucion:1', 'reserva:-1']);
    expect((await db.select().from(packageAdjustment))[0].undoneAt).toBeNull();
    expect(await invariantesReservas(db, ana, UN_MINUTO)).toEqual([]);
  });

  it('si ella ya la canceló tarde, se le dice al equipo que use «Devolver una clase»; esa devolución sí se deshace (M4 y M1)', async () => {
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: reserva, expected: 'tarde' }, TARDE);
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow(reservas.YA_CANCELADA_TARDE);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
    // La de siempre no tiene renglón de «Cancelar tarde y regresar»: su «Deshacer» sigue.
    const UN_MINUTO = new Date(TARDE.getTime() + 60_000);
    const d = await devolverClase(db, recepcion, { studentId: ana, bookingId: reserva, motivo: 'otro' }, UN_MINUTO);
    expect(await balanceOf(db, pkg)).toBe(12);
    await deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: d.adjustmentId }, UN_MINUTO);
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await invariantesReservas(db, ana, UN_MINUTO)).toEqual([]);
  });

  it('con la clase ya empezada no cancela ni devuelve (M5a)', async () => {
    const empezada = at('2026-11-25', '08:10');
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: reserva, motivo: 'otro' }, empezada)).rejects.toThrow(
      'Esta clase ya empezó.',
    );
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(packageAdjustment)).toEqual([]);
  });

  it('una coach con los dos permisos, en una clase que no es suya y sin «Ver todas»: no la encuentra (M5b)', async () => {
    const coach = await makeEquipo(db, 'coach', { permissions: ['clases.ver_propias', 'reservas.alumnas', 'clases.devolver'] });
    await expect(cancelarTardeYRegresar(db, coach, { studentId: ana, bookingId: reserva, motivo: 'otro' }, TARDE)).rejects.toThrow('No encontramos esa clase.');
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('la reserva de otra alumna no se toca (M5c)', async () => {
    const bea = await makeStudent(db, 'Bea');
    const suPkg = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const suya = (await book(db, alumna(bea), { studentId: bea, classId: cls }, NOW)).bookingId;
    await expect(cancelarTardeYRegresar(db, await makeEquipo(db, 'recepcion'), { studentId: ana, bookingId: suya, motivo: 'otro' }, TARDE)).rejects.toThrow(
      'No encontramos esa reserva.',
    );
    expect((await reservaDe(suya)).status).toBe('reservada');
    expect(await balanceOf(db, suPkg)).toBe(11);
  });

  it('cancelBookingTx no cancela una reserva con la clase de otra (M2)', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(
      inBookingTx(db, async (tx) => cancelBookingTx(tx, alumna(ana), { studentId: ana, bookingId: reserva, classId: otra }, TARDE, await getBookingRules(tx))),
    ).rejects.toThrow('No encontramos esa reserva.');
    expect((await reservaDe(reserva)).status).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });
});
