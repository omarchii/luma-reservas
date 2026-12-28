import { asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { closeFinishedClasses, runBookingTick } from '@/lib/booking/clock';
import { cupoSql } from '@/lib/booking/cupo';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* El cupo de cada clase, guardado al cerrarla (spec de reportes, §3). */

/** Lunes 23 de noviembre de 2026, 10:00 AM. */
const NOW = at('2026-11-23', '10:00');
const DIA = '2026-11-25';
/** Ya terminaron las clases de las 6 y las 7 PM de ese día. */
const DESPUES = at(DIA, '20:00');

let db: Db;
let studio: Studio;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

const R = (numero: number) => studio.reformers.find((r) => r.number === numero)!.id;
/** Una alumna nueva con su lugar en ese reformer. Devuelve su reserva. */
async function reservar(classId: string, numero: number): Promise<string> {
  const studentId = await makeStudent(db, `Alumna ${numero}`);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  return (await book(db, alumna(studentId), { studentId, classId, reformerId: R(numero) }, NOW)).bookingId;
}
/** Fuera de uso escrito directo en la base: «Sacar de uso» movería a quien lo tiene en una clase por empezar. */
const fuera = (...numeros: number[]) => Promise.all(numeros.map((n) => db.update(reformer).set({ inUse: false }).where(eq(reformer.id, R(n)))));
const cupoDe = async (id: string) => (await db.select({ cupo: classSession.cupo, aproximado: classSession.cupoAproximado }).from(classSession).where(eq(classSession.id, id)))[0];

describe('el cupo se guarda al cerrar la clase', () => {
  it('son los reformers en uso, no las alumnas; sin cerrar está vacío', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await reservar(cls, 1);
    await reservar(cls, 2);
    expect(await cupoDe(cls)).toEqual({ cupo: null, aproximado: false });
    expect(await closeFinishedClasses(db, at(DIA, '18:49'))).toBe(0);
    expect(await cupoDe(cls)).toEqual({ cupo: null, aproximado: false });
    expect(await closeFinishedClasses(db, DESPUES)).toBe(1);
    expect(await cupoDe(cls)).toEqual({ cupo: 5, aproximado: false });
  });

  it('una clase sin reservas también guarda el suyo', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await fuera(5);
    await closeFinishedClasses(db, DESPUES);
    expect(await cupoDe(cls)).toEqual({ cupo: 4, aproximado: false });
  });

  it('uno fuera de uso cuenta si alguien lo tuvo, también si faltó', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await reservar(cls, 4);
    const falto = await reservar(cls, 5);
    const quien = await makeEquipo(db, 'recepcion');
    await markAttendance(db, { kind: 'equipo', id: quien.id }, { bookingId: falto, mark: 'falta' }, at(DIA, '18:10'));
    await fuera(3, 4, 5);
    await closeFinishedClasses(db, DESPUES);
    const estados = await db.select({ s: booking.status }).from(booking).where(eq(booking.classId, cls)).orderBy(asc(booking.status));
    expect(estados.map((e) => e.s)).toEqual(['falta', 'tomada']);
    // 1 y 2 en uso; 4 y 5 con alumna; el 3 no lo tuvo nadie.
    expect(await cupoDe(cls)).toEqual({ cupo: 4, aproximado: false });
  });

  it('uno fuera de uso con una reserva cancelada, a tiempo o tarde, no cuenta', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    const tarde = await reservar(cls, 5);
    const aTiempo = await reservar(cls, 4);
    await db.update(booking).set({ status: 'cancelada_tarde', cancelledAt: NOW }).where(eq(booking.id, tarde));
    await db.update(booking).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(booking.id, aTiempo));
    await fuera(4, 5);
    await closeFinishedClasses(db, DESPUES);
    expect(await cupoDe(cls)).toEqual({ cupo: 3, aproximado: false });
  });

  it('dos clases que se cierran en la misma vuelta: cada una cuenta solo a las suyas', async () => {
    const seis = await makeClass(db, studio, DIA, '18:00');
    const siete = await makeClass(db, studio, DIA, '19:00');
    const vacia = await makeClass(db, studio, DIA, '16:00');
    await reservar(seis, 4);
    await reservar(seis, 5);
    await reservar(siete, 1);
    await reservar(siete, 5);
    await fuera(4, 5);
    expect(await closeFinishedClasses(db, DESPUES)).toBe(3);
    expect((await cupoDe(seis)).cupo).toBe(5);
    expect((await cupoDe(siete)).cupo).toBe(4);
    expect((await cupoDe(vacia)).cupo).toBe(3);
  });

  it('ya no cambia: ni al sacar un reformer, ni al corregir la lista, ni en otra vuelta del reloj', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    const una = await reservar(cls, 5);
    await closeFinishedClasses(db, DESPUES);
    await fuera(1, 2, 5);
    const quien = await makeEquipo(db, 'recepcion');
    await markAttendance(db, { kind: 'equipo', id: quien.id }, { bookingId: una, mark: 'falta' }, DESPUES);
    expect(await closeFinishedClasses(db, at(DIA, '20:01'))).toBe(0);
    await runBookingTick(db, at(DIA, '20:02'));
    expect(await cupoDe(cls)).toEqual({ cupo: 5, aproximado: false });
  });

  it('una clase cancelada no se cierra ni guarda cupo', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, cls));
    await closeFinishedClasses(db, DESPUES);
    expect(await cupoDe(cls)).toEqual({ cupo: null, aproximado: false });
  });

  it('cerrada por el reloj y cancelada ese mismo día: conserva su cupo', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await reservar(cls, 5);
    await fuera(4, 5);
    await closeFinishedClasses(db, DESPUES);
    expect(await cupoDe(cls)).toEqual({ cupo: 4, aproximado: false });
    await cancelClass(db, SISTEMA, { classId: cls }, at(DIA, '20:30'));
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', closedAt: DESPUES, cupo: 4, cupoAproximado: false });
  });

  it('la base no acepta un cupo negativo', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    await expect(db.update(classSession).set({ cupo: -1 }).where(eq(classSession.id, cls))).rejects.toThrow();
    await db.update(classSession).set({ cupo: 0 }).where(eq(classSession.id, cls));
    expect((await cupoDe(cls)).cupo).toBe(0);
  });
});

describe('cupoSql al leer (una clase cerrada con el cupo vacío)', () => {
  it('da un número por clase, en una consulta de una sola tabla y en una con más', async () => {
    const seis = await makeClass(db, studio, DIA, '18:00');
    const siete = await makeClass(db, studio, DIA, '19:00');
    await reservar(seis, 5);
    await reservar(siete, 1);
    await fuera(4, 5);
    await closeFinishedClasses(db, DESPUES);
    // En una sola tabla Drizzle le quita el nombre de la tabla a las columnas: ahí `id` sería ambigua.
    const sola = await db.select({ id: classSession.id, cupo: cupoSql(classSession.id) }).from(classSession).orderBy(asc(classSession.startsAt));
    expect(sola).toEqual([{ id: seis, cupo: 4 }, { id: siete, cupo: 3 }]);
    const conReservas = await db
      .select({ id: classSession.id, cupo: cupoSql(classSession.id) })
      .from(classSession)
      .innerJoin(booking, eq(booking.classId, classSession.id))
      .innerJoin(reformer, eq(reformer.id, booking.reformerId))
      .orderBy(asc(classSession.startsAt));
    expect(conReservas).toEqual(sola);
  });
});
