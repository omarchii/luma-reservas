import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { studentPackage } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { reabrir } from '@/lib/booking/reabrir';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/*
 * Una clase cancelada dice cuántas alumnas tenía (bloque 9 del panel: a la coach, «3 alumnas» bajo la hora tachada). Sus
 * reservas ya no están en pie, así que `ocupados` cuenta las que se cancelaron junto con la clase (la misma hora que la clase),
 * no las que la alumna canceló antes por su cuenta, a tiempo o tarde.
 */

let db: Db;
let studio: Studio;
let ocho: string;
let llena: Filled[];
const NOW = at('2026-11-25', '07:50');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, ocho, at('2026-11-23', '10:00'));
});

const cancelaElla = (f: Filled, now: Date, expected?: 'a_tiempo' | 'tarde') => cancelBooking(db, alumna(f.studentId), { studentId: f.studentId, bookingId: f.bookingId, expected }, now);

describe('una clase cancelada, cuántas alumnas tenía', () => {
  it('cuenta solo las que se cancelaron con la clase: ni la que canceló a tiempo ni la que canceló tarde', async () => {
    await cancelaElla(llena[0], at('2026-11-24', '10:00'));
    await cancelaElla(llena[1], at('2026-11-25', '06:30'), 'tarde');
    await cancelClass(db, SISTEMA, { classId: ocho }, at('2026-11-25', '07:40'));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [c] = await diaParaEquipo(db, coach, '2026-11-25', NOW);
    expect(c).toMatchObject({ status: 'cancelada', ocupados: 3 });
    // Ningún lugar queda tomado: la cuenta no sale de los lugares.
    expect(c.lugares.filter((l) => l.reserva)).toHaveLength(0);
    expect((await claseParaEquipo(db, await makeEquipo(db, 'duena'), ocho, NOW)).ocupados).toBe(3);
  });

  it('la que canceló y volvió a reservar la misma clase cuenta una vez, con la reserva que tenía', async () => {
    await cancelaElla(llena[0], at('2026-11-24', '10:00'));
    await book(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, classId: ocho }, at('2026-11-24', '11:00'));
    await cancelClass(db, SISTEMA, { classId: ocho }, at('2026-11-25', '07:40'));
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(c.ocupados).toBe(5);
  });

  it('sin nadie al cancelarla, 0; y una reserva que se cayó antes por una pausa tampoco cuenta', async () => {
    const nueve = await makeClass(db, studio, '2026-11-25', '09:00');
    await cancelClass(db, SISTEMA, { classId: nueve }, at('2026-11-25', '07:40'));
    const id = llena[2].studentId;
    const [{ pkg }] = await db.select({ pkg: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, id));
    const pausa = await requestFreeze(db, alumna(id), { studentId: id, packageId: pkg, fromDate: '2026-11-24', toDate: '2026-11-26', reason: 'viaje' }, at('2026-11-23', '12:00'));
    expect(await resolveFreeze(db, SISTEMA, { requestId: pausa.requestId, accept: true }, at('2026-11-23', '13:00'))).toEqual({ status: 'aceptada', regresaron: 1 });
    await cancelClass(db, SISTEMA, { classId: ocho }, at('2026-11-25', '07:40'));
    const dia = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(dia.map((c) => [c.time, c.status, c.ocupados])).toEqual([['08:00', 'cancelada', 4], ['09:00', 'cancelada', 0]]);
  });

  it('al cerrar el día también cuenta las que tenía cada clase', async () => {
    await cancelaElla(llena[0], at('2026-11-24', '10:00'));
    await closeDay(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-25', '07:40'));
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(c).toMatchObject({ status: 'cancelada', ocupados: 4 });
  });

  it('cerrar el día, volverlo a abrir, que una reserve otra vez y volver a cerrar: cuenta solo la reserva nueva', async () => {
    await closeDay(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-24', '10:00'));
    expect(await reabrir(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-24', '11:00'))).toEqual({ reabiertas: 1, ocupadas: 0, sinCoach: 0 });
    await book(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, classId: ocho }, at('2026-11-24', '12:00'));
    await closeDay(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-24', '13:00'));
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(c).toMatchObject({ status: 'cancelada', ocupados: 1 });
  });

  it('cerrar, volver a abrir y volver a cancelar sin reservas nuevas: 0, las del primer cierre ya no cuentan', async () => {
    await closeDay(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-24', '10:00'));
    await reabrir(db, SISTEMA, { date: '2026-11-25', parte: 'dia' }, at('2026-11-24', '11:00'));
    await cancelClass(db, SISTEMA, { classId: ocho }, at('2026-11-24', '13:00'));
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(c).toMatchObject({ status: 'cancelada', ocupados: 0 });
  });

  it('una clase en pie sigue contando sus reservas en pie, como siempre', async () => {
    await cancelaElla(llena[0], at('2026-11-24', '10:00'));
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW);
    expect(c).toMatchObject({ status: 'programada', ocupados: 4 });
  });
});
