import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, setting } from '@/db/schema';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadClase } from '@/lib/alumna/clase';
import { loadHecha } from '@/lib/alumna/hecha';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf, inBookingTx } from '@/lib/booking/core';
import { cancelKind, cancelarHorasDeLaClase, cancelarHorasEn, limiteSinCosto } from '@/lib/booking/decide';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema, getBookingRules, guardarReglasTx, type BookingRules } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * Una regla que vale desde una fecha (tarea 2b de venta): «Cancela sin perder su clase» sube de 6 a 24 horas desde el
 * jueves 26 de noviembre de 2026. Antes de ese día valen 6 para todas; desde sus 00:00 de Cancún, 24.
 */
const DIA = '2026-11-26';
const CAMBIO = at(DIA, '00:00');
const R: BookingRules = { ...structuredClone(DEFAULT_BOOKING_RULES), cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } };
const NOW = at('2026-11-23', '10:00');

describe('la regla de cada momento', () => {
  it('antes del día valen las de antes; desde sus 00:00, las nuevas; sin cambio, la de siempre', () => {
    expect(cancelarHorasEn(R, at('2026-11-25', '23:59'))).toBe(6);
    expect(cancelarHorasEn(R, new Date(CAMBIO.getTime() - 1))).toBe(6);
    expect(cancelarHorasEn(R, CAMBIO)).toBe(24);
    expect(cancelarHorasEn(R, at('2026-12-01', '10:00'))).toBe(24);
    expect(cancelarHorasEn(DEFAULT_BOOKING_RULES, NOW)).toBe(6);
  });

  it('cancelKind usa la del momento de cancelar, también en el borde de la medianoche', () => {
    // Jueves 26 a las 10:00: con las de antes, a tiempo hasta las 04:00 del 26; con las nuevas, solo hasta el 25 a las 10:00.
    const clase = at(DIA, '10:00');
    expect(cancelKind(clase, at('2026-11-25', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(clase, new Date(CAMBIO.getTime() - 1), R)).toBe('a_tiempo');
    expect(cancelKind(clase, CAMBIO, R)).toBe('tarde');
    // Miércoles 25 a las 18:00: todo su tiempo cae antes del cambio.
    expect(cancelKind(at('2026-11-25', '18:00'), at('2026-11-25', '12:00'), R)).toBe('a_tiempo');
    expect(cancelKind(at('2026-11-25', '18:00'), at('2026-11-25', '12:01'), R)).toBe('tarde');
    // Sábado 28 a las 18:00: con las nuevas.
    expect(cancelKind(at('2026-11-28', '18:00'), at('2026-11-27', '18:00'), R)).toBe('a_tiempo');
    expect(cancelKind(at('2026-11-28', '18:00'), at('2026-11-27', '18:01'), R)).toBe('tarde');
    // Movida después de que reservó: a tiempo hasta que empieza.
    expect(cancelKind(clase, CAMBIO, R, true)).toBe('a_tiempo');
  });

  it('el límite sin costo es el último instante a tiempo; la nota dice las horas de su límite', () => {
    expect(limiteSinCosto(at('2026-11-25', '18:00'), R)).toEqual(at('2026-11-25', '12:00'));
    expect(limiteSinCosto(at('2026-11-28', '18:00'), R)).toEqual(at('2026-11-27', '18:00'));
    expect(limiteSinCosto(at(DIA, '10:00'), R)).toEqual(new Date(CAMBIO.getTime() - 1));
    expect(limiteSinCosto(at('2026-11-25', '18:00'), DEFAULT_BOOKING_RULES)).toEqual(at('2026-11-25', '12:00'));
    // Para cualquier clase: en su límite, a tiempo; un milisegundo después, tarde.
    for (const c of [at('2026-11-25', '18:00'), at(DIA, '03:00'), at(DIA, '10:00'), at('2026-11-27', '00:00'), at('2026-11-27', '05:59'), at('2026-11-28', '18:00')]) {
      const l = limiteSinCosto(c, R);
      expect(cancelKind(c, l, R)).toBe('a_tiempo');
      expect(cancelKind(c, new Date(l.getTime() + 1), R)).toBe('tarde');
    }
    expect(cancelarHorasDeLaClase(at('2026-11-25', '18:00'), R)).toBe(6);
    // En el borde dice las nuevas: menos tiempo del que tiene, nunca más.
    expect(cancelarHorasDeLaClase(at(DIA, '10:00'), R)).toBe(24);
    expect(cancelarHorasDeLaClase(at('2026-11-28', '18:00'), R)).toBe(24);
    expect(cancelarHorasDeLaClase(at('2026-11-28', '18:00'), DEFAULT_BOOKING_RULES)).toBe(6);
  });
});

describe('dónde se guarda', () => {
  it('en el mismo ajuste, vacío de arranque; un día que no existe o unas horas fuera de rango no pasan', () => {
    expect(DEFAULT_BOOKING_RULES.valeDesde).toEqual({});
    expect(bookingRulesSchema.parse({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } }).valeDesde).toEqual({ cancelarHoras: { dia: DIA, antes: 6 } });
    expect(bookingRulesSchema.safeParse({ valeDesde: { cancelarHoras: { dia: '2026-02-30', antes: 6 } } }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ valeDesde: { cancelarHoras: { dia: DIA, antes: 73 } } }).success).toBe(false);
  });

  it('al guardar otra regla, el cambio que ya llegó se quita y el que viene se queda', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: R });
    await inBookingTx(db, (tx) => guardarReglasTx(tx, null, at('2026-11-25', '23:00'), () => ({ pocasClases: 3 })));
    expect((await getBookingRules(db)).valeDesde).toEqual({ cancelarHoras: { dia: DIA, antes: 6 } });
    const r = await inBookingTx(db, (tx) => guardarReglasTx(tx, null, CAMBIO, () => ({ pocasClases: 4 })));
    expect(r.antes.valeDesde).toEqual({});
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 24, pocasClases: 4, valeDesde: {} });
  });
});

describe('lo que cobra cancelar y lo que lee la alumna', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;
  const reservar = async (date: string, time: string) => {
    const cls = await makeClass(db, studio, date, time);
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    return { cls, bookingId };
  };
  const estado = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;
  const cancelar = (bookingId: string, expected: 'a_tiempo' | 'tarde', now: Date) => cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId, expected }, now);

  beforeEach(async () => {
    db = await createTestDb();
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: R });
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('en el último instante antes del cambio, a tiempo; a las 00:00 ya es tarde y, si la pantalla decía a tiempo, avisa sin cancelar', async () => {
    const a = await reservar(DIA, '10:00');
    const b = await reservar(DIA, '11:00');
    expect(await cancelar(a.bookingId, 'a_tiempo', new Date(CAMBIO.getTime() - 1))).toEqual({ kind: 'a_tiempo' });
    expect(await estado(a.bookingId)).toBe('cancelada');
    await expect(cancelar(b.bookingId, 'a_tiempo', CAMBIO)).rejects.toThrow('Ya faltan menos de 24 horas para tu clase, así que si la cancelas sí se usa de tu paquete.');
    expect(await estado(b.bookingId)).toBe('reservada');
    expect(await cancelar(b.bookingId, 'tarde', CAMBIO)).toEqual({ kind: 'tarde' });
    expect(await estado(b.bookingId)).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('antes del cambio, los mensajes dicen las horas de ese momento (6), no las que vienen', async () => {
    const c = await reservar('2026-11-25', '18:00');
    const otra = await makeClass(db, studio, '2026-11-28', '18:00');
    const cuando = at('2026-11-25', '13:00');
    await expect(cancelar(c.bookingId, 'a_tiempo', cuando)).rejects.toThrow('Ya faltan menos de 6 horas para tu clase, así que si la cancelas sí se usa de tu paquete.');
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: c.bookingId, toClassId: otra }, cuando)).rejects.toThrow(
      'Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.',
    );
    expect((await loadCambio(db, sofia, c.bookingId, cuando))?.cerrado).toBe('Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.');
  });

  it('Mis clases dice hasta cuándo con la regla de cada momento; la nota de cada clase, las horas de su límite', async () => {
    const antes = await reservar('2026-11-25', '18:00');
    const borde = await reservar(DIA, '10:00');
    const despues = await reservar('2026-11-28', '18:00');
    const mis = await loadMisClases(db, sofia, NOW);
    const hasta = (cls: string) => mis.proximas.find((p) => p.classId === cls)?.cambiaHasta;
    expect(hasta(antes.cls)).toEqual(at('2026-11-25', '12:00'));
    expect(hasta(borde.cls)).toEqual(new Date(CAMBIO.getTime() - 1));
    expect(hasta(despues.cls)).toEqual(at('2026-11-27', '18:00'));
    // La nota general dice lo nuevo: menos tiempo del que tiene hoy, nunca más.
    expect(mis.reglas.cancelarHoras).toBe(24);
    expect((await loadClase(db, antes.cls, sofia, NOW))?.nota).toContain('Cancela sin costo hasta 6 horas antes.');
    expect((await loadClase(db, despues.cls, sofia, NOW))?.nota).toContain('Cancela sin costo hasta 24 horas antes.');
    expect((await loadHecha(db, antes.cls, sofia, NOW))?.notas).toContain('Cancela sin costo hasta 6 horas antes.');
    expect((await loadHecha(db, despues.cls, sofia, NOW))?.notas).toContain('Cancela sin costo hasta 24 horas antes.');
  });
});
