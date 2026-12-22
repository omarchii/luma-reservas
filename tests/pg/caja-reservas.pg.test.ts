import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, freezeRequest, reformer, studentPackage } from '@/db/schema';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { loadPackages } from '@/lib/booking/core';
import { leerDineroDeVenta } from '@/lib/caja/dinero-venta';
import { leerLoReservado, mismoVio, mismosPagos, paqueteDeVenta, porQueNoElUso, porQueNoSeCambia, usoDePaquete, vioDeVenta } from '@/lib/caja/reservas';
import { ajustarPaquete, deshacerCambio } from '@/lib/equipo/saldo';
import type { Equipo } from '@/lib/equipo/acceso';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');
let gerencia: Equipo;
let EQUIPO: { kind: 'equipo'; id: string };

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  EQUIPO = { kind: 'equipo', id: gerencia.id };
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

let minuto = 0;
/** Una clase en esa fecha; sin hora, una que nadie más usa en este archivo (dos clases no empiezan a la vez, `class_session_start_idx`). */
const clase = (date: string, time = `${12 + Math.floor(minuto / 60)}:${String(minuto++ % 60).padStart(2, '0')}`) => makeClass(ctx.db, studio, date, time);
const reservar = async (studentId: string, date: string, time?: string) => {
  const classId = await clase(date, time);
  return { classId, ...(await book(ctx.db, alumna(studentId), { studentId, classId }, NOW)) };
};
const paquete = async (id: string) => (await ctx.db.select().from(studentPackage).where(eq(studentPackage.id, id)))[0];

describe('leer lo reservado con un paquete (D9, D10)', () => {
  it('trae sus reservas a futuro y los lugares en lista que sin él no podría tomar; con otro paquete que sirva, no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Leer');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const a = await reservar(ana, '2026-11-25');
    const llena = await clase('2026-11-26');
    await fillClass(ctx.db, llena, NOW);
    const e = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId: llena }, NOW);
    const p = (await paqueteDeVenta(ctx.db, v.saleId))!;
    const r = await leerLoReservado(ctx.db, p, NOW);
    const [{ numero }] = await ctx.db.select({ numero: reformer.number }).from(booking).innerJoin(reformer, eq(reformer.id, booking.reformerId)).where(eq(booking.id, a.bookingId));
    expect(r.reservas.map((x) => [x.bookingId, x.lugar])).toEqual([[a.bookingId, numero]]);
    expect(r.esperas.map((x) => [x.entryId, x.lugar])).toEqual([[e.entryId, 1]]);
    // Con otro paquete que cubre ese día, la lista ya no depende de este.
    await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3', startsOn: '2026-11-23' }, NOW);
    expect((await leerLoReservado(ctx.db, p, NOW)).esperas).toEqual([]);
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
  });

  it('si ya renovó, su siguiente paquete empieza hoy al quitar este y la lista se queda; una lista que este no cubría no es suya', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Renovó');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const segundo = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    expect((await paquete(segundo)).startsOn).toBe('2026-12-24'); // espera: hoy no la cubre
    const llena = await clase('2026-11-26');
    await fillClass(ctx.db, llena, NOW);
    const { entryId } = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId: llena }, NOW);
    const listas = async () => (await leerLoReservado(ctx.db, (await paqueteDeVenta(ctx.db, v.saleId))!, NOW)).esperas.map((x) => x.entryId);
    expect(await listas()).toEqual([]);
    // Sin el segundo, sí la pierde.
    await ctx.db.transaction((tx) => anularPaqueteTx(tx, EQUIPO, { packageId: segundo, motivo: 'Prueba' }, NOW));
    expect(await listas()).toEqual([entryId]);
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
    // Si este vence antes de esa clase, no era con este.
    await ctx.db.update(studentPackage).set({ expiresOn: '2026-11-25' }).where(eq(studentPackage.id, v.packageId));
    expect(await listas()).toEqual([]);
  });

  it('cuenta como usada la tomada, la falta, la cancelada tarde, la que ya empezó y la que ya marcaron como que llegó', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Usa');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const p = (await paqueteDeVenta(ctx.db, v.saleId))!;
    const r1 = await reservar(ana, '2026-11-24', '08:00');
    expect(await usoDePaquete(ctx.db, p.id, NOW)).toEqual({ usadas: 0, conAjustes: false, neto: 0 });
    await ctx.db.update(booking).set({ attendance: 'llego', attendanceAt: NOW }).where(eq(booking.id, r1.bookingId));
    expect((await usoDePaquete(ctx.db, p.id, NOW)).usadas).toBe(1);
    await ctx.db.update(booking).set({ attendance: null, attendanceAt: null }).where(eq(booking.id, r1.bookingId));
    expect((await usoDePaquete(ctx.db, p.id, at('2026-11-24', '08:05'))).usadas).toBe(1);
    for (const status of ['tomada', 'falta', 'cancelada_tarde'] as const) {
      await ctx.db.update(booking).set({ status }).where(eq(booking.id, r1.bookingId));
      expect((await usoDePaquete(ctx.db, p.id, NOW)).usadas, status).toBe(1);
    }
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
  });

  it('un ajuste cuenta con su neto y, deshecho, sigue impidiéndolo con neto 0; si además usó clases, se dice que las usó (D9, F7)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Ajuste');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const { adjustmentId } = await ajustarPaquete(ctx.db, gerencia, { studentId: ana, packageId: v.packageId, quedan: 14, motivo: 'salud_viaje' }, NOW);
    expect(await usoDePaquete(ctx.db, v.packageId, NOW)).toEqual({ usadas: 0, conAjustes: true, neto: 2 });
    await deshacerCambio(ctx.db, gerencia, { studentId: ana, adjustmentId }, NOW);
    const u = await usoDePaquete(ctx.db, v.packageId, NOW);
    expect(u).toEqual({ usadas: 0, conAjustes: true, neto: 0 });
    expect([porQueNoElUso(u), porQueNoElUso({ ...u, usadas: 1 }), porQueNoElUso({ usadas: 0, conAjustes: false, neto: 0 })]).toEqual(['CON_AJUSTES', 'YA_USADO', null]);
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
  });

  it('un paquete anulado no tiene nada, y una venta que no existe no tiene paquete', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Anulada');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    await ctx.db.transaction((tx) => anularPaqueteTx(tx, EQUIPO, { packageId: v.packageId, motivo: 'Prueba' }, NOW));
    expect(await leerLoReservado(ctx.db, (await paqueteDeVenta(ctx.db, v.saleId))!, NOW)).toEqual({ reservas: [], esperas: [] });
    expect(await paqueteDeVenta(ctx.db, randomUUID())).toBeNull();
    expect(await paqueteDeVenta(ctx.db, 'no-es-un-id')).toBeNull();
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
  });

  it('lo que vio la pantalla: los pagos en pie, las reservas y las listas, sin importar el orden (D14)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Vio');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'terminal', amountCents: 110000 }], now: NOW });
    const a = await reservar(ana, '2026-11-25');
    const b = await reservar(ana, '2026-11-26');
    const vio = vioDeVenta((await leerDineroDeVenta(ctx.db, v.saleId))!, await leerLoReservado(ctx.db, (await paqueteDeVenta(ctx.db, v.saleId))!, NOW));
    expect(vio).toEqual({ pagos: [...v.paymentIds].sort(), reservas: [a.bookingId, b.bookingId].sort(), esperas: [] });
    expect(mismoVio(vio, { ...vio, pagos: [...vio.pagos].reverse(), reservas: [...vio.reservas].reverse() })).toBe(true);
    const sinUna = { ...vio, reservas: [a.bookingId] };
    expect([mismoVio(vio, sinUna), mismosPagos(vio, sinUna), mismosPagos(vio, { ...vio, pagos: [v.paymentIds[0]] })]).toEqual([false, true, false]);
    expect(await invariantesReservas(ctx.db, ana, NOW)).toEqual([]);
  });

  it('no se cambia con el paquete vencido ni con una pausa pedida o aceptada que no ha terminado; terminada o quitada, sí (D12)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Pausa');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const porQue = async (hoy: string) => porQueNoSeCambia(ctx.db, (await loadPackages(ctx.db, ana)).find((p) => p.id === v.packageId)!, hoy);
    expect([await porQue('2026-12-23'), await porQue('2026-12-24')]).toEqual([null, 'VENCIDO']);
    const [f] = await ctx.db.insert(freezeRequest).values({ studentId: ana, packageId: v.packageId, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }).returning({ id: freezeRequest.id });
    expect(await porQue('2026-11-23')).toBe('EN_PAUSA');
    const pasa = (status: 'aceptada' | 'quitada') => ctx.db.update(freezeRequest).set({ status, decidedAt: NOW }).where(eq(freezeRequest.id, f.id));
    await pasa('aceptada');
    expect([await porQue('2026-12-05'), await porQue('2026-12-06')]).toEqual(['EN_PAUSA', null]);
    await pasa('quitada');
    expect(await porQue('2026-11-23')).toBeNull();
  });
});
