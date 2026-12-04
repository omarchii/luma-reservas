import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { setting, waitlistEntry } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NoCreditError } from '@/lib/booking/core';
import { HOLDING, USES_DAY, usesDay } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';
import { SIN_CLASE_PARA_ANOTARSE, joinWaitlist } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
// Faltan 5 h para la clase de las 6 PM del 25: cancelar es tarde.
const TARDE = at('2026-11-25', '13:00');
let db: Db;
let studio: Studio;
let vero: string;
/** Su reserva del jueves 26 a las 7 AM: la que se cambia al 25. */
let del26: string;
const apagado = () => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ilimitadoTardeGastaDia: false } });

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  vero = await makeStudent(db, 'Vero');
  await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
  const clase18 = await makeClass(db, studio, '2026-11-25', '18:00');
  const b = await book(db, alumna(vero), { studentId: vero, classId: clase18 }, NOW);
  del26 = (await book(db, alumna(vero), { studentId: vero, classId: await makeClass(db, studio, '2026-11-26', '07:00') }, NOW)).bookingId;
  // Cancela tarde la del 25: con el Ilimitado no hay saldo que mover; queda `cancelada_tarde`.
  await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, expected: 'tarde' }, TARDE);
});

describe('qué estados gastan el día del Ilimitado (H9)', () => {
  it('encendido, también la cancelada tarde; apagado, solo las que ocupan reformer', () => {
    expect(usesDay({ ilimitadoTardeGastaDia: true })).toEqual(USES_DAY);
    expect(usesDay({ ilimitadoTardeGastaDia: false })).toEqual(HOLDING);
    expect(USES_DAY).toContain('cancelada_tarde');
    expect(HOLDING).not.toContain('cancelada_tarde');
  });

  it('las reglas guardadas antes del ajuste lo leen encendido', () => {
    const antes: Record<string, unknown> = { ...DEFAULT_BOOKING_RULES };
    delete antes.ilimitadoTardeGastaDia;
    expect(bookingRulesSchema.parse(antes).ilimitadoTardeGastaDia).toBe(true);
  });
});

describe('cancelar tarde con Ilimitado', () => {
  it('encendido (de inicio): ese día ya no puede reservar otra', async () => {
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(vero), { studentId: vero, classId: clase19 }, TARDE)).rejects.toBeInstanceOf(NoCreditError);
  });

  it('apagado: puede reservar otra ese día', async () => {
    await apagado();
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    expect((await book(db, alumna(vero), { studentId: vero, classId: clase19 }, TARDE)).bookingId).toBeTruthy();
  });

  it('encendido: no se puede cambiar a otra clase de ese día; apagado, sí', async () => {
    const clase19 = await makeClass(db, studio, '2026-11-25', '19:00');
    expect((await loadCambio(db, vero, del26, TARDE))?.fechas).not.toContain('2026-11-25');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: del26, toClassId: clase19 }, TARDE)).rejects.toBeInstanceOf(UserFacingError);
    await apagado();
    expect((await loadCambio(db, vero, del26, TARDE))?.fechas).toContain('2026-11-25');
    expect((await moveBooking(db, alumna(vero), { studentId: vero, bookingId: del26, toClassId: clase19 }, TARDE)).bookingId).toBeTruthy();
  });

  it('encendido: no se puede anotar a la lista de espera de ese día; apagado, sí', async () => {
    const llena = await makeClass(db, studio, '2026-11-25', '20:00');
    await fillClass(db, llena, NOW);
    await expect(joinWaitlist(db, alumna(vero), { studentId: vero, classId: llena }, TARDE)).rejects.toThrow(SIN_CLASE_PARA_ANOTARSE);
    await apagado();
    expect((await joinWaitlist(db, alumna(vero), { studentId: vero, classId: llena }, TARDE)).entryId).toBeTruthy();
  });
});

describe('las ofertas de la lista de espera con Ilimitado (couldTake)', () => {
  /**
   * Vero espera en la clase llena de las 8 PM del 25 (se anotó antes de cancelar tarde la de las 6 PM). Otra alumna
   * cancela a tiempo la de las 8 PM y se libera un lugar, por turnos. Devuelve cómo quedó Vero en esa fila.
   */
  async function seLibera(gasta: boolean): Promise<string> {
    if (!gasta) await apagado();
    const llena = await makeClass(db, studio, '2026-11-25', '20:00');
    const [otra] = await fillClass(db, llena, NOW);
    const [{ id }] = await db.insert(waitlistEntry).values({ classId: llena, studentId: vero, status: 'esperando' }).returning({ id: waitlistEntry.id });
    await cancelBooking(db, alumna(otra.studentId), { studentId: otra.studentId, bookingId: otra.bookingId, expected: 'a_tiempo' }, TARDE);
    const [e] = await db.select({ status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, id));
    return e.status;
  }

  it('encendido: la cancelada tarde gasta el día y no se le ofrece el lugar', async () => {
    expect(await seLibera(true)).toBe('esperando');
  });

  it('apagado: se le ofrece el lugar', async () => {
    expect(await seLibera(false)).toBe('ofrecida');
  });
});
