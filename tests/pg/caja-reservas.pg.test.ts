import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, freezeRequest, packageType, reformer, student, studentPackage, waitlistEntry } from '@/db/schema';
import { ANULAR_CON_RESERVAS, anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, NoCreditError, balanceOf, loadPackages } from '@/lib/booking/core';
import { NOTA_VENTA_ANULADA } from '@/lib/booking/notas';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { leerDineroDeVenta } from '@/lib/caja/dinero-venta';
import {
  NO_VENTA, cancelarLoReservadoTx, darEnSuLugarTx, enVentaBloqueada, leerLoReservado, mismoVio, mismosPagos, paqueteDeVenta, pasarLoReservadoTx,
  porQueNoElUso, porQueNoSeCambia, soltarLugaresTx, usoDePaquete, vioDeVenta,
} from '@/lib/caja/reservas';
import { candadoCaja } from '@/lib/dinero/candados';
import { ajustarPaquete, deshacerCambio } from '@/lib/equipo/saldo';
import type { Equipo } from '@/lib/equipo/acceso';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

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
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);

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

/** La secuencia de Anular (S4), sin su dinero: cancela lo reservado, anula el paquete y suelta los lugares. */
const anular = (saleId: string, db = ctx.newDb(), now = NOW) =>
  enVentaBloqueada(db, { saleId }, now, async (tx, b) => {
    if (b.paquete.voidedAt) return 'ya_anulada' as const;
    const quitado = await cancelarLoReservadoTx(tx, EQUIPO, b, now);
    await anularPaqueteTx(tx, EQUIPO, { packageId: b.paquete.id, motivo: 'Prueba' }, now);
    await soltarLugaresTx(tx, b, quitado, now);
    return quitado;
  });
/** La secuencia de Cambiar solo el paquete (S7), sin su dinero. Devuelve el paquete nuevo. */
const cambiar = (saleId: string, typeKey: string, db = ctx.newDb()) =>
  enVentaBloqueada(db, { saleId }, NOW, async (tx, b) => {
    const [t] = await tx.select().from(packageType).where(eq(packageType.key, typeKey));
    const copia = { typeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial };
    const { id } = await darEnSuLugarTx(tx, EQUIPO, { viejo: b.paquete, copia, reservado: b.reservado }, NOW);
    await pasarLoReservadoTx(tx, EQUIPO, { reservado: b.reservado, viejo: b.paquete, nuevo: { id, classes: t.classes } }, NOW);
    await anularPaqueteTx(tx, EQUIPO, { packageId: b.paquete.id, motivo: 'Prueba' }, NOW);
    return id;
  });
const conPaquete = async (nombre: string, typeKey = '12') => {
  const id = await makeStudent(ctx.db, nombre);
  await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return id;
};
/** Llena los demás lugares de una clase donde ya hay una reservada. */
const llenarCon4 = async (classId: string) => {
  for (let i = 0; i < 4; i++) {
    const x = await conPaquete(`Llena ${i}`);
    await book(ctx.db, alumna(x), { studentId: x, classId }, NOW);
  }
};
const reservasDe = (studentId: string) =>
  ctx.db.select({ id: booking.id, classId: booking.classId, status: booking.status, packageId: booking.packageId }).from(booking).where(eq(booking.studentId, studentId));
const movimientos = async (packageId: string) =>
  (await ctx.db.select({ r: creditMovement.reason, d: creditMovement.delta }).from(creditMovement).where(eq(creditMovement.packageId, packageId))).map((m) => `${m.r}:${m.d}`).sort();
const estadoEspera = async (id: string) => (await ctx.db.select({ s: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].s;
const bien = async (...ids: string[]) => {
  for (const id of ids) expect(await invariantesReservas(ctx.db, id, NOW)).toEqual([]);
};
/** La misma base, contando las transacciones que abre y con algo que pasa justo antes de cada una. */
const conAntes = (antes: () => Promise<unknown>) => {
  const real = ctx.newDb();
  let veces = 0;
  const db = new Proxy(real, {
    get: (t, k) =>
      k === 'transaction'
        ? async (fn: Parameters<Db['transaction']>[0]) => {
            veces++;
            await antes();
            return t.transaction(fn);
          }
        : Reflect.get(t, k, t),
  }) as Db;
  return { db, veces: () => veces };
};

describe('bloquear una venta con lo suyo (D15)', () => {
  it('si entre leer y bloquear reservó otra clase, da una vuelta más y la ve', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Vuelta');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const primera = await reservar(ana, '2026-11-25');
    const otra = await clase('2026-11-25');
    const vistas: number[] = [];
    const r = await conCambioEnMedio(
      holdClass(primera.classId),
      [() => enVentaBloqueada(ctx.newDb(), { saleId: v.saleId }, NOW, async (_tx, b) => void vistas.push(b.reservado.reservas.length))],
      () => book(ctx.newDb(), alumna(ana), { studentId: ana, classId: otra }, NOW),
      [],
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled']);
    expect(vistas).toEqual([2]);
    await bien(ana);
  });

  it('si en las dos vueltas aparece otra clase, CAMBIO, y no se movió nada', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Dos Vueltas');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const { db, veces } = conAntes(() => reservar(ana, '2026-11-26'));
    await expect(anular(v.saleId, db)).rejects.toMatchObject({ code: 'CAMBIO' });
    expect(veces()).toBe(2);
    expect((await reservasDe(ana)).map((b) => b.status)).toEqual(['reservada', 'reservada']);
    expect((await paquete(v.packageId)).voidedAt).toBeNull();
    await bien(ana);
  });

  it('una venta que no existe, o que no es un id: «No encontramos esa venta.»', async () => {
    for (const saleId of [randomUUID(), 'no-es-un-id']) await expect(anular(saleId)).rejects.toThrow(NO_VENTA);
  });

  it('la caja va primero: mientras espera un corte no detiene a quien reserva en esa clase', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Corte');
    const bea = await conPaquete('Bea Corte');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const a = await reservar(ana, '2026-11-25');
    const r = await conCambioEnMedio<unknown>(
      (tx) => candadoCaja(tx, 'exclusivo'),
      [() => anular(v.saleId)],
      () => book(ctx.newDb(), alumna(bea), { studentId: bea, classId: a.classId }, NOW),
      [],
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled']);
    expect((await reservasDe(bea)).map((b) => b.status)).toEqual(['reservada']);
    await bien(ana, bea);
  });

  it('dos ventas con las mismas clases y las alumnas cruzadas pasan las dos a la primera, sin interbloqueo', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Cruza');
    const bea = await makeStudent(ctx.db, 'Bea Cruza');
    const va = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const vb = await ventaDeCajaDePrueba(ctx.db, { studentId: bea, typeKey: '12', now: NOW });
    const c1 = await clase('2026-11-25');
    const c2 = await clase('2026-11-25');
    // Cada una las reservó en el orden contrario.
    for (const [id, cs] of [[ana, [c1, c2]], [bea, [c2, c1]]] as const) for (const classId of cs) await book(ctx.db, alumna(id), { studentId: id, classId }, NOW);
    const a = conAntes(async () => {});
    const b = conAntes(async () => {});
    const quitar = (db: Db, saleId: string, otraAlumna: string) => () =>
      enVentaBloqueada(db, { saleId, otraAlumna }, NOW, async (tx, x) => {
        const q = await cancelarLoReservadoTx(tx, EQUIPO, x, NOW);
        await anularPaqueteTx(tx, EQUIPO, { packageId: x.paquete.id, motivo: 'Prueba' }, NOW);
        await soltarLugaresTx(tx, x, q, NOW);
      });
    const r = await overlap(holdClass([c1, c2].sort()[0]), [quitar(a.db, va.saleId, bea), quitar(b.db, vb.saleId, ana)]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect([a.veces(), b.veces()]).toEqual([1, 1]);
    expect([...(await reservasDe(ana)), ...(await reservasDe(bea))].map((x) => x.status)).toEqual(['cancelada', 'cancelada', 'cancelada', 'cancelada']);
    await bien(ana, bea);
  });
});

describe('cancelar lo reservado al anular (D10)', () => {
  it('regresa las clases al paquete, libera el lugar para la que espera y deja la nota', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Cancela');
    const bea = await conPaquete('Bea Espera');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const a = await reservar(ana, '2026-11-27');
    await llenarCon4(a.classId);
    const espera = await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId: a.classId }, NOW);
    expect(await anular(v.saleId)).toMatchObject({ studentId: ana, reservas: [{ bookingId: a.bookingId }], esperas: [] });
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    expect(await estadoEspera(espera.entryId)).toBe('ofrecida');
    expect(await movimientos(v.packageId)).toEqual(['alta:12', 'anulacion:-12', 'clase_cancelada:1', 'reserva:-1']);
    const [m] = await ctx.db.select({ n: creditMovement.note, b: creditMovement.bookingId }).from(creditMovement).where(and(eq(creditMovement.packageId, v.packageId), eq(creditMovement.reason, 'clase_cancelada')));
    expect(m).toEqual({ n: NOTA_VENTA_ANULADA, b: a.bookingId });
    await bien(ana, bea);
  });

  it('la saca de sus listas: la que ya no podría tomar se retira y su lugar apartado pasa a la siguiente', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Lista');
    const bea = await conPaquete('Bea Sigue');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const llena = await clase('2026-11-27');
    const [primera] = await fillClass(ctx.db, llena, NOW);
    const suya = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId: llena }, NOW);
    const deBea = await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId: llena }, NOW);
    await cancelBooking(ctx.db, alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, NOW);
    expect([await estadoEspera(suya.entryId), await estadoEspera(deBea.entryId)]).toEqual(['ofrecida', 'esperando']);
    expect(await anular(v.saleId)).toMatchObject({ reservas: [], esperas: [{ entryId: suya.entryId, ofrecida: true }] });
    expect([await estadoEspera(suya.entryId), await estadoEspera(deBea.entryId)]).toEqual(['retirada', 'ofrecida']);
    await bien(ana, bea);
  });

  it('con otro paquete en la fila, ese empieza hoy y ella se queda en su lista', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Se Queda');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const segundo = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const llena = await clase('2026-11-27');
    await fillClass(ctx.db, llena, NOW);
    const { entryId } = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId: llena }, NOW);
    expect(await anular(v.saleId)).toMatchObject({ esperas: [] });
    expect(await estadoEspera(entryId)).toBe('esperando');
    expect(await paquete(segundo)).toMatchObject({ followsId: null, startsOn: '2026-11-23' });
    await bien(ana);
  });

  it('un Ilimitado: cancela sus reservas sin mover clases', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Ilimitada Anula');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: 'ilimitado', now: NOW });
    await reservar(ana, '2026-11-26');
    await reservar(ana, '2026-11-27');
    await anular(v.saleId);
    expect((await reservasDe(ana)).map((b) => b.status)).toEqual(['cancelada', 'cancelada']);
    expect(await movimientos(v.packageId)).toEqual(['alta:0', 'anulacion:0', 'clase_cancelada:0', 'clase_cancelada:0', 'reserva:0', 'reserva:0']);
    await bien(ana);
  });

  it('una muestra con otro paquete detrás: se cancela su clase y el otro empieza hoy', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Muestra');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: 'muestra', now: NOW });
    const detras = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    expect(await paquete(detras)).toMatchObject({ followsId: v.packageId, startsOn: '2026-12-24' });
    const a = await reservar(ana, '2026-11-27');
    expect(a.packageId).toBe(v.packageId);
    await anular(v.saleId);
    expect((await reservasDe(ana)).map((b) => b.status)).toEqual(['cancelada']);
    expect(await paquete(detras)).toMatchObject({ followsId: null, startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    await bien(ana);
  });

  it('la pausa que pidió y nadie ha contestado queda no aceptada, por quien anula', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Pide Pausa');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const [f] = await ctx.db.insert(freezeRequest).values({ studentId: ana, packageId: v.packageId, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }).returning({ id: freezeRequest.id });
    await anular(v.saleId);
    expect((await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, f.id)))[0]).toMatchObject({ status: 'no_aceptada', decidedBy: EQUIPO.id });
    await bien(ana);
  });

  it('con una clase que ya empezó sin marcar no se anula, y la que tenía a futuro se queda como estaba', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Empezó');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const empezada = await reservar(ana, '2026-11-24', '09:00');
    const futura = await reservar(ana, '2026-11-26');
    const luego = at('2026-11-24', '09:05');
    expect((await leerLoReservado(ctx.db, (await paqueteDeVenta(ctx.db, v.saleId))!, luego)).reservas.map((r) => r.bookingId)).toEqual([futura.bookingId]);
    expect((await usoDePaquete(ctx.db, v.packageId, luego)).usadas).toBe(1);
    await expect(anular(v.saleId, ctx.newDb(), luego)).rejects.toThrow(ANULAR_CON_RESERVAS);
    expect((await reservasDe(ana)).map((b) => [b.id, b.status]).sort()).toEqual([empezada, futura].map((r) => [r.bookingId, 'reservada']).sort());
    expect((await paquete(v.packageId)).voidedAt).toBeNull();
    expect(await invariantesReservas(ctx.db, ana, luego)).toEqual([]);
  });

  it('quien espera en las dos clases que se sueltan y tiene una sola clase recibe una sola oferta', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Suelta Dos');
    const bea = await conPaquete('Bea Una Clase', 'muestra');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const entradas: string[] = [];
    for (const dia of ['2026-11-26', '2026-11-27']) {
      const { classId } = await reservar(ana, dia);
      await llenarCon4(classId);
      entradas.push((await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId }, NOW)).entryId);
    }
    await anular(v.saleId);
    expect((await Promise.all(entradas.map(estadoEspera))).sort()).toEqual(['esperando', 'ofrecida']);
    await bien(ana, bea);
  });

  it('aunque su cuenta esté dada de baja', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Baja');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    await reservar(ana, '2026-11-27');
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, ana));
    await anular(v.saleId);
    expect((await reservasDe(ana)).map((b) => b.status)).toEqual(['cancelada']);
    await bien(ana);
  });
});

describe('a la vez que alguien reserva, cancela o anula (D14, D15)', () => {
  it('ella reserva otra clase mientras se anula: si reservó antes, también se cancela; si se anuló antes, no reserva', async () => {
    for (const primero of ['reservar', 'anular'] as const) {
      const ana = await makeStudent(ctx.db, `Ana Carrera ${primero}`);
      const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
      await reservar(ana, '2026-11-25');
      const otra = await clase('2026-11-26');
      const ops = { anular: () => anular(v.saleId), reservar: () => book(ctx.newDb(), alumna(ana), { studentId: ana, classId: otra }, NOW) };
      const r = await overlap<unknown>(holdStudent(ana), primero === 'anular' ? [ops.anular, ops.reservar] : [ops.reservar, ops.anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', primero === 'anular' ? 'rejected' : 'fulfilled']);
      if (primero === 'anular') expect(reason(r[1])).toBeInstanceOf(NoCreditError);
      expect((await reservasDe(ana)).map((b) => b.status), primero).toEqual(primero === 'anular' ? ['cancelada'] : ['cancelada', 'cancelada']);
      expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
      await bien(ana);
    }
  });

  it('ella reserva otra clase mientras se cambia: en los dos órdenes la reserva queda en el paquete nuevo', async () => {
    for (const primero of ['reservar', 'cambiar'] as const) {
      const ana = await makeStudent(ctx.db, `Ana Cambia ${primero}`);
      const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
      await reservar(ana, '2026-11-25');
      const otra = await clase('2026-11-26');
      const ops = { cambiar: () => cambiar(v.saleId, '12'), reservar: () => book(ctx.newDb(), alumna(ana), { studentId: ana, classId: otra }, NOW) };
      const r = await overlap<unknown>(holdStudent(ana), primero === 'cambiar' ? [ops.cambiar, ops.reservar] : [ops.reservar, ops.cambiar], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'fulfilled']);
      const nuevo = (await ctx.db.select().from(studentPackage).where(and(eq(studentPackage.studentId, ana), isNull(studentPackage.voidedAt))))[0];
      expect((await reservasDe(ana)).map((b) => [b.status, b.packageId]), primero).toEqual([['reservada', nuevo.id], ['reservada', nuevo.id]]);
      expect([await balanceOf(ctx.db, nuevo.id), await balanceOf(ctx.db, v.packageId)], primero).toEqual([10, 0]);
      await bien(ana);
    }
  });

  it('otra quiere el lugar mientras se anula: si llegó antes, la clase está llena; si se anuló antes, lo toma', async () => {
    for (const primero of ['reservar', 'anular'] as const) {
      const ana = await makeStudent(ctx.db, `Ana Lugar ${primero}`);
      const bea = await conPaquete(`Bea Lugar ${primero}`);
      const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
      const a = await reservar(ana, '2026-11-27');
      await llenarCon4(a.classId);
      const ops = { anular: () => anular(v.saleId), reservar: () => book(ctx.newDb(), alumna(bea), { studentId: bea, classId: a.classId }, NOW) };
      const r = await overlap<unknown>(holdClass(a.classId), primero === 'anular' ? [ops.anular, ops.reservar] : [ops.reservar, ops.anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(primero === 'anular' ? ['fulfilled', 'fulfilled'] : ['rejected', 'fulfilled']);
      if (primero === 'reservar') expect(reason(r[0])).toBeInstanceOf(ClassFullError);
      const enPie = await ctx.db.select({ s: booking.studentId, r: booking.reformerId }).from(booking).where(and(eq(booking.classId, a.classId), eq(booking.status, 'reservada')));
      expect([enPie.length, new Set(enPie.map((x) => x.r)).size, enPie.some((x) => x.s === ana), enPie.some((x) => x.s === bea)], primero).toEqual(primero === 'anular' ? [5, 5, false, true] : [4, 4, false, false]);
      await bien(ana, bea);
    }
  });

  it('ella cancela esa misma reserva mientras se anula: la clase regresa una sola vez', async () => {
    for (const primero of ['cancelar', 'anular'] as const) {
      const ana = await makeStudent(ctx.db, `Ana Misma ${primero}`);
      const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
      const a = await reservar(ana, '2026-11-27');
      const ops = { anular: () => anular(v.saleId), cancelar: () => cancelBooking(ctx.newDb(), alumna(ana), { studentId: ana, bookingId: a.bookingId }, NOW) };
      const r = await overlap<unknown>(holdClass(a.classId), primero === 'anular' ? [ops.anular, ops.cancelar] : [ops.cancelar, ops.anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', primero === 'anular' ? 'rejected' : 'fulfilled']);
      expect(await movimientos(v.packageId), primero).toEqual(['alta:12', 'anulacion:-12', primero === 'anular' ? 'clase_cancelada:1' : 'cancelacion:1', 'reserva:-1'].sort());
      await bien(ana);
    }
  });

  it('dos personas anulan la misma venta a la vez: la segunda la encuentra anulada y sin nada reservado', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Doble');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const a = await reservar(ana, '2026-11-27');
    const r = await overlap<unknown>(holdClass(a.classId), [() => anular(v.saleId), () => anular(v.saleId)], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? (x.value === 'ya_anulada' ? x.value : 'anuló') : x.reason))).toEqual(['anuló', 'ya_anulada']);
    expect(await movimientos(v.packageId)).toEqual(['alta:12', 'anulacion:-12', 'clase_cancelada:1', 'reserva:-1']);
    await bien(ana);
  });
});

describe('el paquete nuevo toma el lugar del viejo (D10, D12)', () => {
  it('si ya empezó, el nuevo empieza hoy con sus 2 reservadas, sin perder ni ganar clases', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Pasa');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    const r1 = await reservar(ana, '2026-11-26');
    const r2 = await reservar(ana, '2026-11-28');
    const nuevo = await cambiar(v.saleId, '12');
    expect([await balanceOf(ctx.db, nuevo), await balanceOf(ctx.db, v.packageId)]).toEqual([10, 0]);
    expect((await reservasDe(ana)).map((b) => [b.id, b.status, b.packageId]).sort()).toEqual([r1, r2].map((r) => [r.bookingId, 'reservada', nuevo]).sort());
    expect(await movimientos(v.packageId)).toEqual(['alta:3', 'anulacion:-3', 'cambio_paquete:1', 'cambio_paquete:1', 'reserva:-1', 'reserva:-1']);
    expect(await movimientos(nuevo)).toEqual(['alta:12', 'cambio_paquete:-1', 'cambio_paquete:-1']);
    expect(await paquete(nuevo)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23', origin: 'venta', createdBy: EQUIPO.id });
    // Cancelar después regresa la clase al paquete nuevo.
    await cancelBooking(ctx.db, alumna(ana), { studentId: ana, bookingId: r1.bookingId }, NOW);
    expect(await balanceOf(ctx.db, nuevo)).toBe(11);
    await bien(ana);
  });

  it('en medio de una fila de tres, espera al mismo de adelante y el de atrás lo espera a él', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Fila');
    const a = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const b = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    const c = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const nuevo = await cambiar(b.saleId, '12');
    expect(await paquete(nuevo)).toMatchObject({ followsId: a, startsOn: '2026-12-24' });
    expect(await paquete(c)).toMatchObject({ followsId: nuevo, startsOn: '2027-01-24' });
    await bien(ana);
  });

  it('de un Ilimitado a uno de 12, las reservadas sí se le cuentan', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Ilimitada');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: 'ilimitado', now: NOW });
    await reservar(ana, '2026-11-28');
    const nuevo = await cambiar(v.saleId, '12');
    expect(await balanceOf(ctx.db, nuevo)).toBe(11);
    await bien(ana);
  });

  it('a uno que vence antes que su última reservada: vence ese día, y el de atrás se acomoda', async () => {
    await ctx.db.insert(packageType).values({ key: 'corta', name: '6 clases', priceCents: 250000, classes: 6, validityDays: 5, sortOrder: 5 });
    const ana = await makeStudent(ctx.db, 'Ana Corta');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const c = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await reservar(ana, '2026-11-24');
    await reservar(ana, '2026-11-30');
    const nuevo = await cambiar(v.saleId, 'corta');
    expect(await paquete(nuevo)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-11-30' });
    expect(await paquete(c)).toMatchObject({ followsId: nuevo, startsOn: '2026-12-01' });
    await bien(ana);
  });

  it('de 12 a un Ilimitado con dos el mismo día: las dos se quedan', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Dos Al Día');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    await reservar(ana, '2026-11-26');
    await reservar(ana, '2026-11-26');
    const nuevo = await cambiar(v.saleId, 'ilimitado');
    expect((await reservasDe(ana)).map((b) => [b.status, b.packageId])).toEqual([['reservada', nuevo], ['reservada', nuevo]]);
    expect(await movimientos(nuevo)).toEqual(['alta:0', 'cambio_paquete:0', 'cambio_paquete:0']);
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    await bien(ana);
  });

  it('a una muestra desde la fila: empieza hoy sin esperar a nadie, y el de atrás espera al de adelante', async () => {
    const ana = await makeStudent(ctx.db, 'Ana A Muestra');
    const a = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const b = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    const c = await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const nuevo = await cambiar(b.saleId, 'muestra');
    expect(await paquete(nuevo)).toMatchObject({ followsId: null, startsOn: '2026-11-23', expiresOn: '2026-12-23' });
    expect(await paquete(c)).toMatchObject({ followsId: a, startsOn: '2026-12-24' });
    await bien(ana);
  });

  it('a uno con menos clases que las reservadas: MENOS_QUE_RESERVADAS, y no se movió nada (D10)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Menos');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    await reservar(ana, '2026-11-26');
    await reservar(ana, '2026-11-27');
    await expect(cambiar(v.saleId, 'muestra')).rejects.toMatchObject({ code: 'MENOS_QUE_RESERVADAS' });
    expect((await reservasDe(ana)).map((b) => [b.status, b.packageId])).toEqual([['reservada', v.packageId], ['reservada', v.packageId]]);
    expect(await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ana))).toEqual([{ id: v.packageId }]);
    await bien(ana);
  });

  it('su lugar en la lista de espera se queda (D10)', async () => {
    const ana = await makeStudent(ctx.db, 'Ana En Lista');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: NOW });
    const llena = await clase('2026-11-27');
    await fillClass(ctx.db, llena, NOW);
    const { entryId } = await joinWaitlist(ctx.db, alumna(ana), { studentId: ana, classId: llena }, NOW);
    await cambiar(v.saleId, '12');
    expect(await estadoEspera(entryId)).toBe('esperando');
    await bien(ana);
  });
});
