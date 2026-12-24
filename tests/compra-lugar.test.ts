import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, paymentHold, reformer, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { freeReformers, inBookingTx, lockClasses, lockStudent, takenReformers } from '@/lib/booking/core';
import { heldReformer, reformerForStudent } from '@/lib/booking/offers';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import {
  apartadosDeClase,
  apartarLugarTx,
  cerrarLugarTx,
  lugarApartadoDe,
  lugarDeVenta,
  miLugarEnPago,
  pasarLugarTx,
  usarLugarTx,
} from '@/lib/compra/lugar';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { mensajeDe, tipoId, ventaDePrueba } from './helpers/dinero-filas';

/*
 * L1 del 3b (spec 3b §5): apartar, cerrar, pasar y usar un lugar, y lo que cambia en la cuenta de lugares del 2
 * (`takenReformers`, `heldReformer`, `couldTake`). Casos 17, 18, 19 y 23 de la spec 3b §17. Las carreras (12, 13, 14) van
 * con Postgres real en tests/pg/compra-lugar.pg.test.ts.
 */

const NOW = at('2026-12-21', '10:00');
const mas = (min: number) => new Date(NOW.getTime() + min * 60_000);

let db: Db;
let studio: Studio;
let clase: string;
let tipo: string;
const R = (i: number) => studio.reformers[i].id;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  clase = await makeClass(db, studio, '2026-12-22', '09:00');
  tipo = await tipoId(db, '12');
});

type Compradora = { studentId: string; saleId: string };

/** Una alumna con una venta en línea abierta (otra venta si se pide de nuevo). */
async function compradora(nombre: string, studentId?: string): Promise<Compradora> {
  const id = studentId ?? (await makeStudent(db, nombre));
  const { saleId } = await db.transaction((tx) => ventaDePrueba(tx, { studentId: id, typeId: tipo, status: 'abierta' }));
  return { studentId: id, saleId };
}

/** Aparta como lo hará K2: con la clase y la alumna ya bloqueadas, y la hora de la clase que ella vio (por omisión, la de ahora). */
const apartar = (c: Compradora, reformerId: string, now = NOW, classId = clase, minutosApartado = 10, vistaA?: Date) =>
  inBookingTx(db, async (tx) => {
    const cls = (await lockClasses(tx, [classId])).get(classId)!;
    await lockStudent(tx, c.studentId);
    return apartarLugarTx(tx, { ...c, classId, reformerId, minutosApartado, vistaA: vistaA ?? cls.startsAt }, now);
  });
const cerrar = (holdId: string, now = NOW, cierre: Parameters<typeof cerrarLugarTx>[2] = { status: 'vencido', reason: 'tiempo', ofrecer: true }) =>
  inBookingTx(db, (tx) => cerrarLugarTx(tx, holdId, cierre, now));
const lugarDe = async (id: string) => (await db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];

/** Con paquete de 12 y una reserva en el reformer que se diga. */
async function reservada(nombre: string, reformerId: string, classId = clase): Promise<{ studentId: string; bookingId: string }> {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  const r = await book(db, alumna(studentId), { studentId, classId, reformerId }, NOW);
  return { studentId, bookingId: r.bookingId };
}

describe('apartar un lugar (spec 3b §5.2 y §5.3)', () => {
  it('aparta el reformer libre por diez minutos y cuenta como ocupado', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    expect(h).toMatchObject({ status: 'apartado', classId: clase, reformerId: R(0), saleId: ana.saleId, expiresAt: mas(10), createdAt: NOW });
    expect((await takenReformers(db, [clase], { now: NOW })).get(clase)!.has(R(0))).toBe(true);
    expect((await freeReformers(db, clase)).map((r) => r.id)).not.toContain(R(0));
    // Una reserva le gana el lugar a uno apartado (spec 3b §5.7), como a una oferta: `soloReservas` no lo cuenta.
    expect((await takenReformers(db, [clase], { soloReservas: true })).get(clase)!.has(R(0))).toBe(false);
  });

  it('guarda la hora de la clase que ella vio al apartar; pasarlo a otra compra la conserva (Fable 2, F1)', async () => {
    const ana = await compradora('Ana');
    const [cls] = await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, clase));
    const h = await apartar(ana, R(0));
    expect(h!.classStartsAt).toEqual(cls.startsAt);
    const nueva = await compradora('', ana.studentId);
    const p = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(1) }, mas(4)));
    expect(p.classStartsAt).toEqual(cls.startsAt);
  });

  it('cuenta por su estado, no por su hora (spec 3b §5.5)', async () => {
    await apartar(await compradora('Ana'), R(0));
    expect((await takenReformers(db, [clase], { now: mas(30) })).get(clase)!.has(R(0))).toBe(true);
  });

  it('no aparta un reformer reservado, ofrecido o fuera de uso', async () => {
    await reservada('Bety', R(0));
    const otra = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: otra, status: 'ofrecida', reformerId: R(1), offeredAt: NOW, offerExpiresAt: mas(30) });
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, R(2)));
    const ana = await compradora('Ana');
    expect(await apartar(ana, R(0))).toBeNull();
    expect(await apartar(ana, R(1))).toBeNull();
    expect(await apartar(ana, R(2))).toBeNull();
    expect(await apartar(ana, R(3))).not.toBeNull();
  });

  it('una oferta ya vencida, sin nadie más en la fila, no aparta su reformer', async () => {
    const otra = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: otra, status: 'ofrecida', reformerId: R(1), offeredAt: mas(-40), offerExpiresAt: mas(-10) });
    expect(await apartar(await compradora('Ana'), R(1))).not.toBeNull();
    // Apartar venció la oferta antes de contar (`expireDueOffers`, como `bookTx`): no queda «ofrecida» con la hora pasada.
    const [cris] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, otra));
    expect(cris.status).not.toBe('ofrecida');
  });

  it('una oferta vencida con alguien más esperando: el lugar es de la fila, no de quien compra (hallazgo 7)', async () => {
    // Clase llena salvo R(0), que tenía ofrecido Cris y se le venció; Dani espera detrás.
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const cris = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: cris, status: 'ofrecida', reformerId: R(0), offeredAt: mas(-40), offerExpiresAt: mas(-10) });
    const dani = await makeStudent(db, 'Dani');
    await grantPackage(db, SISTEMA, { studentId: dani, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(dani), { studentId: dani, classId: clase }, mas(-30));
    // Si apartar contara con `{ now }` sin vencer antes, Ana se quedaría con R(0) y se saltaría a Dani.
    expect(await apartar(await compradora('Ana'), R(0))).toBeNull();
    const [deDani] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, dani));
    expect(deDani).toMatchObject({ status: 'ofrecida', reformerId: R(0) });
  });

  it('no aparta si ella ya tiene reserva u oferta viva en esa clase', async () => {
    const bety = await reservada('Bety', R(0));
    expect(await apartar(await compradora('', bety.studentId), R(1))).toBeNull();
    const cris = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: cris, status: 'ofrecida', reformerId: R(2), offeredAt: NOW, offerExpiresAt: mas(30) });
    expect(await apartar(await compradora('', cris), R(3))).toBeNull();
  });

  it('no aparta en una clase cancelada ni en una que todavía no abre', async () => {
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, clase));
    expect(await apartar(await compradora('Ana'), R(0))).toBeNull();
    const lejos = await makeClass(db, studio, '2026-12-31', '09:00');
    expect(await apartar(await compradora('Bety'), R(0), NOW, lejos)).toBeNull();
  });

  it('aparta en una clase abierta sola aunque su día todavía no abra (crítica 1, F1; como `assertBookable`)', async () => {
    const lejos = await makeClass(db, studio, '2026-12-31', '09:00');
    await db.update(classSession).set({ abiertaSolaAt: NOW }).where(eq(classSession.id, lejos));
    expect(await apartar(await compradora('Ana'), R(0), NOW, lejos)).toMatchObject({ classId: lejos, reformerId: R(0), status: 'apartado' });
  });

  it('caso 19: en una clase que empieza en 4 minutos, vence al empezar', async () => {
    const pronto = await makeClass(db, studio, '2026-12-21', '10:04');
    const h = await apartar(await compradora('Ana'), R(0), NOW, pronto);
    expect(h!.expiresAt).toEqual(at('2026-12-21', '10:04'));
  });

  it('no aparta si la clase ya no empieza a la hora que ella vio (spec §5.7; hallazgo 17)', async () => {
    const vista = at('2026-12-22', '09:00');
    await db.update(classSession).set({ startsAt: at('2026-12-22', '10:00') }).where(eq(classSession.id, clase));
    expect(await apartar(await compradora('Ana'), R(0), NOW, clase, 10, vista)).toBeNull();
    expect(await apartadosDeClase(db, clase)).toEqual([]);
  });

  it('caso 17: deja vencer el tiempo, sale y vuelve a la misma clase: va sin lugar', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    expect(await cerrar(h!.id, mas(10))).toBe(true);
    expect(await apartar(await compradora('', ana.studentId), R(0), mas(11))).toBeNull();
  });

  it('caso 18: alterna entre dos clases: nunca dos a la vez y cada una con sus diez minutos desde la primera vez', async () => {
    const otra = await makeClass(db, studio, '2026-12-22', '19:00');
    const ana = await compradora('Ana');
    const enA = await apartar(ana, R(0));
    // Mientras tenga uno apartado, apartar otro es un error de programa: K2 suelta o pasa el anterior antes.
    await expect(apartar(await compradora('', ana.studentId), R(0), mas(1), otra)).rejects.toThrow('ya tiene un lugar apartado');
    expect(await cerrar(enA!.id, mas(3), { status: 'soltado', reason: 'otra_compra', ofrecer: true })).toBe(true);
    const enB = await apartar(await compradora('', ana.studentId), R(0), mas(3), otra);
    expect(enB!.expiresAt).toEqual(mas(13));
    expect(await cerrar(enB!.id, mas(6), { status: 'soltado', reason: 'otra_compra', ofrecer: true })).toBe(true);
    const otraVezA = await apartar(await compradora('', ana.studentId), R(0), mas(6));
    expect(otraVezA!.expiresAt).toEqual(mas(10));
  });

  it('decisión 10: tras pagar un lugar, volver a comprar esa clase da sus minutos completos (cuentan solo los de después de su último usado)', async () => {
    const ana = await compradora('Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana.studentId, typeKey: '12' }, NOW);
    const h = await apartar(ana, R(0));
    // Cambió de paquete: el lugar pasa a la compra nueva (el viejo queda soltado/otra_compra) y esa sí se paga.
    const nueva = await compradora('', ana.studentId);
    const p = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(0) }, mas(2)));
    const bookingId = await inBookingTx(db, async (tx) => {
      const [b] = await tx.insert(booking).values({ studentId: ana.studentId, classId: clase, reformerId: R(0), packageId: pkg, createdAt: mas(3), updatedAt: mas(3) }).returning({ id: booking.id });
      await usarLugarTx(tx, p.id, b.id, mas(3));
      return b.id;
    });
    await cancelBooking(db, alumna(ana.studentId), { studentId: ana.studentId, bookingId }, mas(20));
    const otraVez = await apartar(await compradora('', ana.studentId), R(0), mas(30));
    expect(otraVez!.expiresAt).toEqual(mas(40));
    // Y después de ese, salir y volver sin pagar sigue sin dar más tiempo.
    expect(await cerrar(otraVez!.id, mas(32), { status: 'soltado', reason: 'otra_compra', ofrecer: true })).toBe(true);
    const terceraVez = await apartar(await compradora('', ana.studentId), R(0), mas(35));
    expect(terceraVez!.expiresAt).toEqual(mas(40));
  });

  it('los lugares que cerró el estudio siguen contando desde la primera vez', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    expect(await cerrar(h!.id, mas(3), { status: 'soltado', reason: 'reformer_fuera', ofrecer: false })).toBe(true);
    const otraVez = await apartar(await compradora('', ana.studentId), R(1), mas(4));
    expect(otraVez!.expiresAt).toEqual(mas(10));
  });

  it('un reformer que no es UUID no está libre (sin error de la base)', async () => {
    expect(await apartar(await compradora('Ana'), 'no-es-uuid')).toBeNull();
  });
});

describe('el suyo no cuenta como ocupado para ella; para las demás, sí', () => {
  it('heldReformer y reformerForStudent le dan su lugar apartado', async () => {
    const ana = await compradora('Ana');
    await apartar(ana, R(0));
    expect(await heldReformer(db, ana.studentId, clase, mas(30))).toEqual({ id: R(0), number: 1 });
    expect(await inBookingTx(db, (tx) => reformerForStudent(tx, clase, ana.studentId, undefined, NOW))).toEqual({ id: R(0), number: 1 });
  });

  it('otra alumna no puede reservar ese reformer', async () => {
    await apartar(await compradora('Ana'), R(0));
    const bety = await makeStudent(db, 'Bety');
    await grantPackage(db, SISTEMA, { studentId: bety, typeKey: '12' }, NOW);
    const err = await book(db, alumna(bety), { studentId: bety, classId: clase, reformerId: R(0) }, NOW).catch((e: unknown) => e);
    expect(mensajeDe(err)).toContain('Alguien acaba de tomar ese lugar.');
  });

  it('la fila se salta a quien tiene un lugar apartado en esa clase (couldTake)', async () => {
    const ana = await compradora('Ana');
    await grantPackage(db, SISTEMA, { studentId: ana.studentId, typeKey: '12' }, NOW);
    await apartar(ana, R(0));
    const llenas = [await reservada('B1', R(1)), await reservada('B2', R(2)), await reservada('B3', R(3)), await reservada('B4', R(4))];
    // La clase cuenta como llena: el último lugar es el apartado de Ana. Ana y luego Cris se anotan.
    await joinWaitlist(db, alumna(ana.studentId), { studentId: ana.studentId, classId: clase }, NOW);
    const cris = await makeStudent(db, 'Cris');
    await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(cris), { studentId: cris, classId: clase }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, mas(1));
    const filas = await db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, clase));
    expect(filas.find((f) => f.studentId === ana.studentId)!.status).toBe('esperando');
    expect(filas.find((f) => f.studentId === cris)).toMatchObject({ status: 'ofrecida', reformerId: R(1) });
  });
});

describe('cerrar, pasar y usar un lugar', () => {
  /** La clase llena alrededor del lugar de Ana (R0) y Cris esperando en la fila. */
  async function llenaConFila() {
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const cris = await makeStudent(db, 'Cris');
    await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(cris), { studentId: cris, classId: clase }, NOW);
    return cris;
  }
  const ofertas = async () => db.select().from(waitlistEntry).where(and(eq(waitlistEntry.classId, clase), eq(waitlistEntry.status, 'ofrecida')));

  it('caso 23: vence el lugar de una clase con lista de espera: se ofrece a la primera, una vez', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    const cris = await llenaConFila();
    expect(await cerrar(h!.id, mas(10))).toBe(true);
    expect(await lugarDe(h!.id)).toMatchObject({ status: 'vencido', closeReason: 'tiempo', closedAt: mas(10), bookingId: null });
    expect((await ofertas()).map((o) => [o.studentId, o.reformerId])).toEqual([[cris, R(0)]]);
    expect(await cerrar(h!.id, mas(11))).toBe(false);
    expect(await ofertas()).toHaveLength(1);
  });

  it('cerrar sin ofrecer no toca la fila', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await llenaConFila();
    expect(await cerrar(h!.id, NOW, { status: 'soltado', reason: 'clase_movida', ofrecer: false })).toBe(true);
    expect(await ofertas()).toEqual([]);
  });

  it('un lugar solo vence por tiempo, y el tiempo solo lo vence', async () => {
    const h = await apartar(await compradora('Ana'), R(0));
    await expect(cerrar(h!.id, NOW, { status: 'vencido', reason: 'clase_cancelada', ofrecer: false })).rejects.toThrow();
    await expect(cerrar(h!.id, NOW, { status: 'soltado', reason: 'tiempo', ofrecer: false })).rejects.toThrow();
    expect((await lugarDe(h!.id)).status).toBe('apartado');
  });

  it('pasar a otra compra con el mismo reformer: mismo tiempo y la fila no se entera', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await llenaConFila();
    const nueva = await compradora('', ana.studentId);
    const p = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(0) }, mas(4)));
    expect(p).toMatchObject({ status: 'apartado', saleId: nueva.saleId, reformerId: R(0), expiresAt: mas(10), createdAt: mas(4) });
    expect(await lugarDe(h!.id)).toMatchObject({ status: 'soltado', closeReason: 'otra_compra' });
    expect(await ofertas()).toEqual([]);
  });

  it('pasar a otra compra con otro reformer: el que deja se ofrece a la fila', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    // Cris se anotó cuando no había lugar (por ejemplo, antes de que el estudio volviera a poner en uso un reformer).
    const cris = await makeStudent(db, 'Cris');
    await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    await db.insert(waitlistEntry).values({ classId: clase, studentId: cris, createdAt: NOW, updatedAt: NOW });
    const nueva = await compradora('', ana.studentId);
    await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(1) }, mas(2)));
    expect((await ofertas()).map((o) => [o.studentId, o.reformerId])).toEqual([[cris, R(0)]]);
  });

  it('pasar a un reformer tomado: «lugar tomado» y nada cambia', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await reservada('Bety', R(1));
    const nueva = await compradora('', ana.studentId);
    const err = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(1) }, mas(2))).catch((e: unknown) => e);
    expect(mensajeDe(err)).toContain('Alguien acaba de tomar ese lugar.');
    expect((await lugarDe(h!.id)).status).toBe('apartado');
    expect(await lugarDeVenta(db, nueva.saleId)).toBeNull();
  });

  it('pasar a un reformer cuya oferta ya venció, sin nadie en la fila: pasa (las ofertas vencidas se vencen antes; hallazgo 7)', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    const cris = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: cris, status: 'ofrecida', reformerId: R(1), offeredAt: mas(-40), offerExpiresAt: mas(-10) });
    const nueva = await compradora('', ana.studentId);
    const p = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(1) }, mas(2)));
    expect(p).toMatchObject({ status: 'apartado', reformerId: R(1), saleId: nueva.saleId });
    const [deCris] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, cris));
    expect(deCris.status).not.toBe('ofrecida');
  });

  it('pasar a un reformer cuya oferta venció con otra esperando: «lugar tomado» y el lugar es de la fila (hallazgo 7)', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const cris = await makeStudent(db, 'Cris');
    await db.insert(waitlistEntry).values({ classId: clase, studentId: cris, status: 'ofrecida', reformerId: R(1), offeredAt: mas(-40), offerExpiresAt: mas(-10) });
    const dani = await makeStudent(db, 'Dani');
    await grantPackage(db, SISTEMA, { studentId: dani, typeKey: '12' }, NOW);
    await joinWaitlist(db, alumna(dani), { studentId: dani, classId: clase }, mas(-30));
    const nueva = await compradora('', ana.studentId);
    // El error deshace la transacción (K2 la responde como `lugar_tomado`): se mira dentro, antes de que se deshaga.
    const visto = await inBookingTx(db, async (tx) => {
      const err = await pasarLugarTx(tx, { holdId: h!.id, saleId: nueva.saleId, reformerId: R(1) }, mas(2)).catch((e: unknown) => e);
      const [deDani] = await tx.select().from(waitlistEntry).where(eq(waitlistEntry.studentId, dani));
      return { err, deDani };
    });
    expect(mensajeDe(visto.err)).toContain('Alguien acaba de tomar ese lugar.');
    expect(visto.deDani).toMatchObject({ status: 'ofrecida', reformerId: R(1) });
  });

  it('pasar a una venta de otra alumna es un error de programa', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    const deBety = await compradora('Bety');
    await expect(inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h!.id, saleId: deBety.saleId, reformerId: R(0) }, mas(2)))).rejects.toThrow('otra alumna');
    expect((await lugarDe(h!.id)).status).toBe('apartado');
  });

  it('usar el lugar con una reserva que no es suya, de esa clase y de ese reformer es un error de programa', async () => {
    const ana = await compradora('Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana.studentId, typeKey: '12' }, NOW);
    const h = await apartar(ana, R(0));
    const otraClase = await makeClass(db, studio, '2026-12-22', '19:00');
    const bety = await reservada('Bety', R(1));
    const ajena = async (values: { studentId: string; classId: string; reformerId: string; packageId: string }) =>
      inBookingTx(db, async (tx) => {
        const [b] = await tx.insert(booking).values({ ...values, createdAt: NOW, updatedAt: NOW }).returning({ id: booking.id });
        await usarLugarTx(tx, h!.id, b.id, NOW);
      });
    await expect(inBookingTx(db, (tx) => usarLugarTx(tx, h!.id, bety.bookingId, NOW))).rejects.toThrow('no es de ese lugar');
    await expect(ajena({ studentId: ana.studentId, classId: otraClase, reformerId: R(0), packageId: pkg })).rejects.toThrow('no es de ese lugar');
    await expect(ajena({ studentId: ana.studentId, classId: clase, reformerId: R(2), packageId: pkg })).rejects.toThrow('no es de ese lugar');
    await expect(inBookingTx(db, (tx) => usarLugarTx(tx, h!.id, '00000000-0000-4000-8000-000000000000', NOW))).rejects.toThrow('no es de ese lugar');
    expect((await lugarDe(h!.id)).status).toBe('apartado');
  });

  it('usar el lugar: queda usado con su reserva; dos veces, no', async () => {
    const ana = await compradora('Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana.studentId, typeKey: '12' }, NOW);
    const h = await apartar(ana, R(0));
    const bookingId = await inBookingTx(db, async (tx) => {
      const [b] = await tx.insert(booking).values({ studentId: ana.studentId, classId: clase, reformerId: R(0), packageId: pkg, createdAt: NOW, updatedAt: NOW }).returning({ id: booking.id });
      await usarLugarTx(tx, h!.id, b.id, NOW);
      return b.id;
    });
    expect(await lugarDe(h!.id)).toMatchObject({ status: 'usado', bookingId, closedAt: NOW, closeReason: null });
    await expect(inBookingTx(db, (tx) => usarLugarTx(tx, h!.id, bookingId, NOW))).rejects.toThrow('ya no está apartado');
  });
});

describe('los lectores', () => {
  it('su lugar apartado, los de la clase y el último de una venta', async () => {
    const ana = await compradora('Ana');
    const bety = await compradora('Bety');
    const a = await apartar(ana, R(0));
    const b = await apartar(bety, R(1));
    expect((await lugarApartadoDe(db, ana.studentId))!.id).toBe(a!.id);
    expect((await apartadosDeClase(db, clase)).map((x) => x.id).sort()).toEqual([a!.id, b!.id].sort());
    expect(await miLugarEnPago(db, ana.studentId)).toEqual({ classId: clase, lugar: { saleId: ana.saleId, reformerId: R(0), reformer: 1, hasta: mas(10).toISOString(), typeId: tipo, priceCents: 210000, classes: 12, validityDays: 30 } });
    await cerrar(a!.id, mas(10));
    expect(await lugarApartadoDe(db, ana.studentId)).toBeNull();
    expect(await miLugarEnPago(db, ana.studentId)).toBeNull();
    expect((await lugarDeVenta(db, ana.saleId))!.status).toBe('vencido');
    expect((await apartadosDeClase(db, clase)).map((x) => x.id)).toEqual([b!.id]);
  });
});
