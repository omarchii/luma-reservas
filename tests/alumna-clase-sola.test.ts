import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadHorario } from '@/lib/alumna/horario';
import { cerrarClaseSola } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { closeDay } from '@/lib/booking/class-cancel';
import { diasQueVeAntes } from '@/lib/booking/dias-abiertos';
import { planDelDia } from '@/lib/booking/horario-cambio';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { reabrir } from '@/lib/booking/reabrir';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

/* Lo que ve la alumna de una clase abierta sola (F1, spec §4). `abierta_sola_at` se pone a mano: abrirla es de la línea A. */

const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30 nov
const DIA = '2026-12-03';
let db: Db;
let studio: Studio;
let sola: string;
let otra: string;
let s: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  otra = await makeClass(db, studio, DIA, '08:00');
  sola = await makeClass(db, studio, DIA, '18:00');
  await db.update(classSession).set({ abiertaSolaAt: NOW }).where(eq(classSession.id, sola));
  s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
});

describe('la alumna y una clase abierta sola', () => {
  it('su horario trae ese día solo con esa clase, como un día abierto antes', async () => {
    const h = await loadHorario(db, s, NOW);
    expect(h.abiertos).toEqual([DIA]);
    expect(h.days.find((d) => d.date === DIA)?.classes.map((c) => c.id)).toEqual([sola]);
  });

  it('la reserva; la otra de ese día, no', async () => {
    await expect(book(db, alumna(s), { studentId: s, classId: otra }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(db, alumna(s), { studentId: s, classId: sola }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
  });

  it('la pantalla de la clase: la abierta sola no dice «se abre»; la otra, sí', async () => {
    expect((await loadClase(db, sola, s, NOW))?.razon).toBeNull();
    expect((await loadClase(db, otra, s, NOW))?.razon).toBe('abre');
  });

  it('cambiar de clase ofrece ese día', async () => {
    const cerca = await makeClass(db, studio, '2026-11-25', '08:00');
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: cerca }, NOW);
    expect((await loadCambio(db, s, bookingId, NOW))?.fechas).toContain(DIA);
  });

  it('los días que ve antes: con su clase sola en pie; cancelada, ya no', async () => {
    expect([...(await diasQueVeAntes(db, '2026-12-01'))]).toEqual([DIA]);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, sola));
    expect([...(await diasQueVeAntes(db, '2026-12-01'))]).toEqual([]);
  });

  it('el horario nuevo no mueve ni cancela la que se abrió sola: ya la ven (regla del 2026-12-08)', async () => {
    const plan = await planDelDia(db, DIA, 'tarde', [{ slotId: null, time: '19:00', coachId: studio.coachId, durationMinutes: 50 }], NOW);
    expect(plan.cambios).toEqual(expect.arrayContaining([{ tipo: 'conAlumnas', classId: sola, ocupa: null }, expect.objectContaining({ tipo: 'crear' })]));
    expect(plan.cambios.some((x) => x.tipo === 'cambia' || x.tipo === 'cancelar')).toBe(false);
  });
});

/* Lo que pidió la revisión de la T0.3: cambiar, la lista de espera, el lugar que se libera, el horario y «Volver a abrir». */
describe('la alumna y una clase abierta sola: lo demás', () => {
  const NO_ABRE = 'Esta clase se abre 7 días antes.';
  const delDia = async () => (await loadHorario(db, s, NOW)).days.find((d) => d.date === DIA)?.classes.map((c) => c.id);

  it('cambiar su reserva a la abierta sola, sí; a la otra de ese día, no', async () => {
    const cerca = await makeClass(db, studio, '2026-11-25', '08:00');
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: cerca }, NOW);
    await expect(moveBooking(db, alumna(s), { studentId: s, bookingId, toClassId: otra }, NOW)).rejects.toThrow(NO_ABRE);
    await expect(moveBooking(db, alumna(s), { studentId: s, bookingId, toClassId: sola }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
  });

  // La otra no hace falta llenarla: se rechaza antes de ver si hay lugar.
  it('anotarse en la lista de la abierta sola llena, sí; en la otra de ese día, no', async () => {
    await fillClass(db, sola, NOW);
    await expect(joinWaitlist(db, alumna(s), { studentId: s, classId: otra }, NOW)).rejects.toThrow(NO_ABRE);
    await expect(joinWaitlist(db, alumna(s), { studentId: s, classId: sola }, NOW)).resolves.toMatchObject({ entryId: expect.any(String) });
  });

  it('llena, si alguien cancela, el lugar se le ofrece a la primera de la lista', async () => {
    const [primera] = await fillClass(db, sola, NOW);
    const { entryId } = await joinWaitlist(db, alumna(s), { studentId: s, classId: sola }, NOW);
    await cancelBooking(db, alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, NOW);
    const [w] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
    expect(w.status).toBe('ofrecida');
  });

  it('con su día abierto después, salen todas las de ese día, sin repetir la sola', async () => {
    await db.insert(diaAbierto).values({ localDate: DIA });
    const h = await loadHorario(db, s, NOW);
    expect(h.abiertos.filter((d) => d === DIA)).toEqual([DIA]);
    expect(await delDia()).toEqual([otra, sola]);
  });

  it('cerrada otra vez («¿Cerrar esta clase?»), ya no sale', async () => {
    await cerrarClaseSola(db, SISTEMA, { classId: sola }, NOW);
    const h = await loadHorario(db, s, NOW);
    expect(h.abiertos).not.toContain(DIA);
    expect((await delDia()) ?? []).toEqual([]);
  });

  it('«Volver a abrir» el día cerrado la deja como estaba: en pie y abierta sola', async () => {
    await closeDay(db, SISTEMA, { date: DIA }, NOW);
    expect(await delDia()).toBeUndefined();
    await reabrir(db, SISTEMA, { date: DIA, parte: 'dia' }, NOW);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, sola));
    expect(c).toMatchObject({ status: 'programada', abiertaSolaAt: NOW });
    expect(await delDia()).toEqual([sola]);
  });
});
