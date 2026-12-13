import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, creditMovement, reformer, student, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { expireOffers, offerFreePlacesTick } from '@/lib/booking/clock';
import { balanceOf, freeReformers } from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { NOTA_SIN_LUGAR, planReformerFuera } from '@/lib/booking/reformer-fuera';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { historialAlumna } from '@/lib/equipo/historial';
import * as reformers from '@/lib/equipo/reformers';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de los servicios de reformers en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const leerReformers = red(reformers.leerReformers);
const agregarReformer = red(reformers.agregarReformer);
const cambiarReformer = red(reformers.cambiarReformer);
const sacarDeUso = red(reformers.sacarDeUso);
const previaSacar = red(reformers.previaSacar);
const volverAUsar = red(reformers.volverAUsar);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(5)); // la red sí atrapó mensajes

let db: Db;
let studio: Studio;
let gerencia: Equipo;
const DIO = at('2026-11-20', '10:00');
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
});

type Reserva = { studentId: string; bookingId: string; pkg: string };
/** Una alumna nueva, con su paquete, que reserva ese reformer (por número) en la clase. */
async function reservaEn(classId: string, numero: number, nombre: string, typeKey = '12'): Promise<Reserva> {
  const studentId = await makeStudent(db, nombre);
  const pkg = await grantPackage(db, SISTEMA, { studentId, typeKey }, DIO);
  const { bookingId } = await book(db, alumna(studentId), { studentId, classId, reformerId: studio.reformers[numero - 1].id }, DIO);
  return { studentId, bookingId, pkg };
}
/** La clase con los cinco reformers reservados, por número; `ilimitada` es el número que reserva con Ilimitado. */
async function llena(classId: string, ilimitada?: number): Promise<Record<number, Reserva>> {
  const out: Record<number, Reserva> = {};
  for (const n of [1, 2, 3, 4, 5]) out[n] = await reservaEn(classId, n, `Llena ${n}`, n === ilimitada ? 'ilimitado' : '12');
  return out;
}
/** Una alumna con paquete que se anota en la lista de espera de la clase (llena). */
async function enEspera(classId: string, nombre: string) {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, DIO);
  const { entryId } = await joinWaitlist(db, alumna(studentId), { studentId, classId }, DIO);
  return { studentId, entryId };
}
const soltar = (r: Reserva, now = NOW) => cancelBooking(db, alumna(r.studentId), { studentId: r.studentId, bookingId: r.bookingId, expected: 'a_tiempo' }, now);
const reservaDe = async (id: string) => (await db.select().from(booking).where(eq(booking.id, id)))[0];
const filaDe = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0];
const avisosDe = (studentId: string) => db.select().from(studentNotification).where(eq(studentNotification.studentId, studentId));
const rf = (n: number) => studio.reformers[n - 1].id;
/** El reformer `n` como lo lee la pantalla, con su marca. */
const leido = async (n: number) => (await leerReformers(db, gerencia, NOW)).reformers.find((r) => r.number === n)!;
/** Lo que vio la hoja de «¿Sacar de uso…?»: su vista previa, que trae el `visto` que se manda al confirmar. */
const previa = async (n: number, now = NOW, e = gerencia) => previaSacar(db, e, (await leido(n)).id, now);
const vistoDe = async (n: number, now = NOW) => {
  const p = await previa(n, now);
  if (p.estado !== 'lista') throw new Error(`El reformer ${n} no tiene vista previa: ${p.estado}`);
  return p.visto;
};
const sacar = async (n: number, now = NOW) => sacarDeUso(db, gerencia, { reformerId: (await leido(n)).id, visto: await vistoDe(n, now) }, now);
const choqueDe = (err: unknown) => (err as CambioMientrasError).actual as reformers.ChoqueSacar;
const logsDe = (action: string) => db.select().from(auditLog).where(eq(auditLog.action, action));

describe('leer los reformers', () => {
  it('cada uno con dónde está, si está en uso, sus reservas por venir y su marca; cuántos en uso y el número que sigue', async () => {
    await db.update(reformer).set({ label: 'junto a la entrada' }).where(eq(reformer.id, rf(1)));
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    await reservaEn(c, 1, 'Ana');
    const yaEmpezo = await makeClass(db, studio, '2026-11-23', '09:30');
    await reservaEn(yaEmpezo, 1, 'Bea'); // ya empezó: no cuenta
    const v = await leerReformers(db, gerencia, NOW);
    expect(v).toMatchObject({ enUso: 5, siguiente: 6 });
    expect(v.reformers.map((r) => r.number)).toEqual([1, 2, 3, 4, 5]);
    expect(v.reformers[0]).toMatchObject({ id: rf(1), label: 'junto a la entrada', inUse: true, reservas: 1 });
    expect(v.reformers[1].reservas).toBe(0);
    expect(v.reformers[0].marca).toMatch(/\S/);
    expect(v.reformers[0].marca).not.toBe(v.reformers[1].marca);
  });
});

describe('sacar un reformer de uso', () => {
  it('su reserva pasa al primer reformer libre de su clase, con aviso; la clase que ya empezó no se toca', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const bea = await reservaEn(c, 1, 'Bea');
    const ana = await reservaEn(c, 4, 'Ana');
    const enCurso = await makeClass(db, studio, '2026-11-23', '09:30');
    const dora = await reservaEn(enCurso, 4, 'Dora');
    expect(await sacar(4)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await reservaDe(ana.bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(2) }); // el 1 es de Bea
    expect((await reservaDe(dora.bookingId)).reformerId).toBe(rf(4));
    expect(await balanceOf(db, ana.pkg)).toBe(11);
    const [aviso] = (await avisosDe(ana.studentId)).filter((n) => n.kind === 'lugar_cambiado');
    expect(aviso).toMatchObject({ title: 'Cambiamos tu lugar', href: `/clase/${c}` });
    expect(aviso.body).toMatch(/reformer 2\b/);
    expect((await avisosDe(dora.studentId)).filter((n) => n.kind === 'lugar_cambiado')).toEqual([]);
    expect((await freeReformers(db, c)).map((x) => x.number)).toEqual([3, 5]);
    expect((await db.select().from(reformer).where(eq(reformer.id, rf(4))))[0].inUse).toBe(false);
    const [log] = await logsDe('reformer.fuera');
    expect(log).toMatchObject({ actorId: gerencia.id, entity: 'reformer', entityId: rf(4), summary: 'Sacó de uso el reformer 4 · 1 reserva cambió de lugar' });
    for (const s of [ana, bea, dora]) expect(await invariantesReservas(db, s.studentId, NOW)).toEqual([]);
  });

  it('en una clase llena se cancela su reserva, se le regresa la clase y se le avisa; con Ilimitado no hay clase que regresar', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c, 3);
    expect(await sacar(4)).toMatchObject({ movidas: 0, canceladas: 1 });
    expect(await reservaDe(s[4].bookingId)).toMatchObject({ status: 'cancelada', cancelledAt: NOW });
    expect(await balanceOf(db, s[4].pkg)).toBe(12);
    const [mov] = await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, s[4].bookingId), eq(creditMovement.reason, 'clase_cancelada')));
    expect(mov).toMatchObject({ delta: 1, actorKind: 'equipo', actorId: gerencia.id, note: NOTA_SIN_LUGAR });
    // Canceló el estudio, no ella ni la clase: así lo dicen sus movimientos y el historial del panel (I-3).
    expect((await loadMovimientos(db, s[4].studentId, NOW)).grupos[0].filas[0].titulo).toBe('El estudio canceló tu reserva');
    expect((await historialAlumna(db, gerencia, s[4].studentId, NOW))[0]).toMatchObject({ titulo: 'El estudio canceló su reserva', numero: '+1', detalle: expect.stringMatching(/^La del .+ · un reformer salió de uso$/) });
    const [aviso] = (await avisosDe(s[4].studentId)).filter((n) => n.kind === 'reserva_cancelada');
    expect(aviso).toMatchObject({ title: 'El estudio canceló tu reserva', href: '/mis-clases', dedupeKey: `reserva-cancelada:${s[4].bookingId}` });
    expect(aviso.body).toContain('ya no quedó lugar');
    expect(aviso.body).toContain('La clase regresó a tu paquete.');
    // El Ilimitado también se cancela: su movimiento queda en 0 y el aviso habla de su día.
    expect(await sacar(3)).toMatchObject({ movidas: 0, canceladas: 1 });
    const [movIl] = await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, s[3].bookingId), eq(creditMovement.reason, 'clase_cancelada')));
    expect(movIl.delta).toBe(0);
    const [avisoIl] = (await avisosDe(s[3].studentId)).filter((n) => n.kind === 'reserva_cancelada');
    expect(avisoIl.body).toContain('Puedes reservar otra clase ese día.');
    const [log] = (await logsDe('reformer.fuera')).filter((l) => l.entityId === rf(4));
    expect(log.summary).toBe('Sacó de uso el reformer 4 · 1 reserva se canceló por falta de lugar');
    for (const n of [1, 2, 3, 4, 5]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
  });

  it('la oferta de la lista que apartaba ese reformer pasa a otro libre, sin aviso', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2]); // a Wendy se le aparta el 2
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
    await soltar(s[4]); // nadie más espera: el 4 queda libre
    const antes = await filaDe(w.entryId);
    expect(await sacar(2)).toMatchObject({ movidas: 0, canceladas: 0, ofertasMovidas: 1, ofertasEsperando: 0 });
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(4), offerExpiresAt: antes.offerExpiresAt });
    const tipos = (await avisosDe(w.studentId)).map((n) => n.kind);
    expect(tipos.filter((k) => k === 'lugar_liberado')).toHaveLength(1);
    expect(tipos).not.toContain('tiempo_acabado');
    expect(tipos).not.toContain('lugar_cambiado');
    const [log] = await logsDe('reformer.fuera');
    expect(log.summary).toBe('Sacó de uso el reformer 2 · 1 de la lista de espera pasó a otro reformer');
  });

  it('sin lugar libre, la oferta vuelve a esperar con su turno y sin aviso (G18); al volver a usarlo, el reloj se lo aparta otra vez', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2]);
    const r = await sacar(2);
    expect(r).toMatchObject({ ofertasMovidas: 0, ofertasEsperando: 1 });
    const fila = await filaDe(w.entryId);
    expect(fila).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(fila.offeredAt).not.toBeNull();
    expect((await avisosDe(w.studentId)).map((n) => n.kind)).not.toContain('tiempo_acabado');
    await volverAUsar(db, gerencia, { reformerId: rf(2), marca: r.marca }, NOW);
    const [log] = await logsDe('reformer.en_uso');
    expect(log).toMatchObject({ entity: 'reformer', entityId: rf(2), summary: 'Volvió a poner en uso el reformer 2' });
    expect(await offerFreePlacesTick(db, at('2026-11-23', '10:01'))).toBe(1);
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
  });

  it('una oferta ya vencida en ese reformer no se mueve: la vence el reloj, como siempre (G18)', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2], at('2026-11-23', '09:00')); // la oferta vence a las 9:30
    expect(await sacar(2)).toMatchObject({ ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(2) });
    await expireOffers(db, NOW);
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'esperando', reformerId: null });
    expect((await avisosDe(w.studentId)).map((n) => n.kind)).not.toContain('tiempo_acabado');
  });

  it('una reserva va antes que la fila: el lugar de una oferta ya vencida es para ella', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[2], at('2026-11-23', '09:00')); // a Wendy se le aparta el 2 hasta las 9:30
    expect(await sacar(4)).toMatchObject({ movidas: 1, canceladas: 0 });
    expect((await reservaDe(s[4].bookingId)).reformerId).toBe(rf(2));
    await expireOffers(db, NOW);
    expect((await filaDe(w.entryId)).status).toBe('vencida');
    for (const n of [1, 2, 3, 4, 5]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
  });

  it('la reserva le gana el lugar a una oferta en pie: sin otro libre, la oferta se lo cede y vuelve a esperar sin aviso; nadie se cancela', async () => {
    // Decidido por el usuario el 2026-12-07 (revisión del plan, P2-I2): la reserva confirmada va antes que la lista de espera.
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[5]); // a Wendy se le aparta el 5 hasta las 10:30: a las 10:00 sigue en pie
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(5) });
    expect(await sacar(2)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 1 });
    expect(await reservaDe(s[2].bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(5) });
    for (const n of [1, 3, 4]) expect((await reservaDe(s[n].bookingId)).status).toBe('reservada');
    const [aviso] = (await avisosDe(s[2].studentId)).filter((n) => n.kind === 'lugar_cambiado');
    expect(aviso.body).toMatch(/reformer 5\b/);
    expect((await avisosDe(s[2].studentId)).filter((n) => n.kind === 'reserva_cancelada')).toEqual([]);
    // La oferta cedió el lugar: vuelve a esperar con su turno, sin «Se acabó el tiempo» ni otro aviso (G18).
    const fila = await filaDe(w.entryId);
    expect(fila).toMatchObject({ status: 'esperando', reformerId: null, offerExpiresAt: null });
    expect(fila.offeredAt).not.toBeNull();
    const tipos = (await avisosDe(w.studentId)).map((n) => n.kind);
    expect(tipos).not.toContain('tiempo_acabado');
    expect(tipos).not.toContain('lugar_cambiado');
    expect(await logsDe('reformer.fuera')).toEqual([expect.objectContaining({ summary: 'Sacó de uso el reformer 2 · 1 reserva cambió de lugar, 1 de la lista de espera volvió a esperar' })]);
    for (const n of [1, 2, 3, 4]) expect(await invariantesReservas(db, s[n].studentId, NOW)).toEqual([]);
    expect(await invariantesReservas(db, w.studentId, NOW)).toEqual([]);
  });

  it('con un reformer que nadie tiene, la reserva va ahí y la oferta en pie se queda con el suyo', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const w = await enEspera(c, 'Wendy');
    await soltar(s[4]); // a Wendy se le aparta el 4
    await soltar(s[5]); // nadie más espera: el 5 queda libre
    expect(await sacar(2)).toMatchObject({ movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect((await reservaDe(s[2].bookingId)).reformerId).toBe(rf(5));
    expect(await filaDe(w.entryId)).toMatchObject({ status: 'ofrecida', reformerId: rf(4) });
  });

  // Bordes del camino que regresa clases (revisión de calidad de la tarea 14, I1).
  it('la misma alumna sin lugar en dos clases llenas: dos clases de regreso, dos avisos, y su saldo y su fila cuadran', async () => {
    const [c1, c2] = [await makeClass(db, studio, '2026-11-25', '18:00'), await makeClass(db, studio, '2026-11-26', '18:00')];
    const ana = await makeStudent(db, 'Ana');
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
    const suyas: string[] = [];
    for (const c of [c1, c2]) {
      for (const n of [1, 2, 3, 5]) await reservaEn(c, n, `Otra ${n}`);
      suyas.push((await book(db, alumna(ana), { studentId: ana, classId: c, reformerId: rf(4) }, DIO)).bookingId);
    }
    expect(await balanceOf(db, pkg)).toBe(10);
    expect(await sacar(4)).toMatchObject({ movidas: 0, canceladas: 2 });
    expect(await balanceOf(db, pkg)).toBe(12);
    for (const id of suyas) expect(await reservaDe(id)).toMatchObject({ status: 'cancelada', cancelledAt: NOW });
    const movs = await db.select().from(creditMovement).where(and(eq(creditMovement.studentId, ana), eq(creditMovement.reason, 'clase_cancelada')));
    expect(movs.map((m) => [m.bookingId, m.delta, m.note]).sort()).toEqual(suyas.map((id) => [id, 1, NOTA_SIN_LUGAR]).sort());
    const avisos = (await avisosDe(ana)).filter((n) => n.kind === 'reserva_cancelada');
    expect(avisos.map((n) => n.dedupeKey).sort()).toEqual(suyas.map((id) => `reserva-cancelada:${id}`).sort());
    const [log] = await logsDe('reformer.fuera');
    expect(log.summary).toBe('Sacó de uso el reformer 4 · 2 reservas se cancelaron por falta de lugar');
    expect(await invariantesReservas(db, ana, NOW)).toEqual([]);
  });

  it('la clase que regresa a un paquete que espera en la fila lo devuelve a su lugar (regla 1), como al cancelarla ella', async () => {
    // Como «la clase que el primero no puede tomar tras su pausa adelanta al de la fila» (booking-fila.test.ts).
    const el20 = at('2026-12-20', '10:00');
    const sofia = await makeStudent(db, 'Sofía');
    const a = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado' }, NOW);
    const b = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const manana = await makeClass(db, studio, '2026-12-26', '07:00');
    const noche = await makeClass(db, studio, '2026-12-26', '19:00');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: manana }, el20)).packageId).toBe(b);
    const suya = await book(db, alumna(sofia), { studentId: sofia, classId: noche, reformerId: rf(4) }, el20);
    expect(suya.packageId).toBe(b);
    for (const n of [1, 2, 3, 5]) {
      const otra = await makeStudent(db, `Otra ${n}`);
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, el20);
      await book(db, alumna(otra), { studentId: otra, classId: noche, reformerId: rf(n) }, el20);
    }
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-25', reason: 'viaje' }, el20);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el20);
    const fechasDe = async (id: string) => (await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, id)))[0];
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-12-26', expiresOn: '2027-01-25' });
    expect(await sacar(4, el20)).toMatchObject({ movidas: 0, canceladas: 1 });
    expect(await reservaDe(suya.bookingId)).toMatchObject({ status: 'cancelada' });
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    expect(await balanceOf(db, b)).toBe(12); // la de la mañana pasó al Ilimitado con la pausa; la de la noche regresó
    expect(await invariantesReservas(db, sofia, el20)).toEqual([]);
  });

  it('la clase que empieza justo a esa hora ya empezó: su reserva se queda en ese reformer y no hay aviso', async () => {
    const justo = await makeClass(db, studio, '2026-11-23', '10:00'); // NOW
    const ana = await reservaEn(justo, 4, 'Ana');
    expect(await sacar(4)).toMatchObject({ movidas: 0, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await reservaDe(ana.bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(4) });
    expect((await avisosDe(ana.studentId)).filter((n) => n.kind === 'lugar_cambiado' || n.kind === 'reserva_cancelada')).toEqual([]);
    expect(await balanceOf(db, ana.pkg)).toBe(11);
  });

  it('el doble envío de «Sí, sacarlo de uso»: el segundo choca y no regresa otra clase ni avisa otra vez', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const s = await llena(c);
    const input = { reformerId: rf(4), visto: await vistoDe(4) };
    expect(await sacarDeUso(db, gerencia, input, NOW)).toMatchObject({ canceladas: 1 });
    const err = await sacarDeUso(db, gerencia, input, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: reformers.YA_LO_SACARON });
    expect(await balanceOf(db, s[4].pkg)).toBe(12);
    expect(await db.select().from(creditMovement).where(and(eq(creditMovement.bookingId, s[4].bookingId), eq(creditMovement.reason, 'clase_cancelada')))).toHaveLength(1);
    expect((await avisosDe(s[4].studentId)).filter((n) => n.kind === 'reserva_cancelada')).toHaveLength(1);
    expect(await logsDe('reformer.fuera')).toHaveLength(1);
    expect(await invariantesReservas(db, s[4].studentId, NOW)).toEqual([]);
  });

  it('no se puede sacar el último en uso; uno ya fuera de uso no se saca otra vez; uno en uso no se vuelve a poner', async () => {
    const vistos = { 1: await vistoDe(1), 5: await vistoDe(5) };
    for (const n of [1, 2, 3, 4]) await sacar(n);
    expect(await previa(5)).toEqual({ estado: 'unico' });
    expect(await previa(1)).toEqual({ estado: 'fuera' });
    // d: la hoja se abrió con los cinco en uso y los demás salieron mientras.
    const ultimo = await sacarDeUso(db, gerencia, { reformerId: rf(5), visto: vistos[5] }, NOW).catch((x: unknown) => x);
    expect(ultimo).toBeInstanceOf(CambioMientrasError);
    expect(ultimo).toMatchObject({ code: 'conflict', message: reformers.ULTIMO_EN_USO });
    expect(choqueDe(ultimo)).toMatchObject({ previa: { estado: 'unico' }, vista: { enUso: 1 } });
    expect((await db.select().from(reformer).where(eq(reformer.inUse, true))).map((r) => r.number)).toEqual([5]);
    const fuera = await sacarDeUso(db, gerencia, { reformerId: rf(1), visto: vistos[1] }, NOW).catch((x: unknown) => x);
    expect(fuera).toMatchObject({ code: 'conflict', message: reformers.YA_LO_SACARON });
    expect(choqueDe(fuera)).toMatchObject({ previa: { estado: 'fuera' }, vista: { enUso: 1 } });
    const cinco = await leido(5);
    await expect(volverAUsar(db, gerencia, { reformerId: cinco.id, marca: cinco.marca }, NOW)).rejects.toThrow(reformers.YA_EN_USO);
    await expect(sacarDeUso(db, gerencia, { reformerId: crypto.randomUUID(), visto: 'x' }, NOW)).rejects.toThrow(reformers.NO_REFORMER);
    await expect(sacarDeUso(db, gerencia, { reformerId: 'x', visto: 'x' }, NOW)).rejects.toThrow(reformers.NO_REFORMER);
    await expect(previaSacar(db, gerencia, 'x', NOW)).rejects.toThrow(reformers.NO_REFORMER);
    expect(await logsDe('reformer.fuera')).toHaveLength(4);
  });
});

describe('la vista previa dice lo mismo que hace', () => {
  it('clase llena, oferta en pie que cede su lugar, oferta vencida, clase que empieza a esa hora y la misma alumna en dos clases llenas', async () => {
    // Clases llenas con Ana en el 4 de las dos: no cabe en ninguna.
    const [c1, c2] = [await makeClass(db, studio, '2026-11-25', '18:00'), await makeClass(db, studio, '2026-11-26', '18:00')];
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, DIO);
    const deAna: string[] = [];
    for (const c of [c1, c2]) {
      for (const n of [1, 2, 3, 5]) await reservaEn(c, n, `Otra ${n}`);
      deAna.push((await book(db, alumna(ana), { studentId: ana, classId: c, reformerId: rf(4) }, DIO)).bookingId);
    }
    // Una oferta en pie en el 5: le cede el lugar a la reserva del 4.
    const c3 = await makeClass(db, studio, '2026-11-27', '18:00');
    const s3 = await llena(c3);
    await enEspera(c3, 'Wendy');
    await soltar(s3[5]);
    // Una oferta ya vencida en el 2: no aparta, la reserva del 4 va ahí.
    const c4 = await makeClass(db, studio, '2026-11-24', '18:00');
    const s4 = await llena(c4);
    await enEspera(c4, 'Wanda');
    await soltar(s4[2], at('2026-11-23', '09:00'));
    // Empieza justo a esa hora: ya empezó, no entra.
    const justo = await makeClass(db, studio, '2026-11-23', '10:00');
    const dora = await reservaEn(justo, 4, 'Dora');

    const plan = await planReformerFuera(db, rf(4), NOW);
    const destinos = new Map(plan.reservas.map((x) => [x.booking.id, x.destino?.id ?? null]));
    expect(destinos).toEqual(
      new Map([
        [deAna[0], null],
        [deAna[1], null],
        [s3[4].bookingId, rf(5)],
        [s4[4].bookingId, rf(2)],
      ]),
    );
    expect(plan.reservas.every((x) => x.clase.id === x.booking.classId)).toBe(true);
    expect(plan.ids).not.toContain(justo);
    // Leerlo no escribe nada.
    expect((await db.select().from(reformer).where(eq(reformer.id, rf(4))))[0].inUse).toBe(true);

    expect(await sacar(4)).toMatchObject({ movidas: 2, canceladas: 2 });
    for (const [id, destino] of destinos) {
      const b = await reservaDe(id);
      if (destino) expect(b).toMatchObject({ status: 'reservada', reformerId: destino });
      else expect(b.status).toBe('cancelada');
    }
    expect(await reservaDe(dora.bookingId)).toMatchObject({ status: 'reservada', reformerId: rf(4) });
  });
});

describe('la hoja de «¿Sacar de uso…?»: vista previa y lo que se vio', () => {
  const conApellido = (id: string, lastName: string) => db.update(student).set({ lastName }).where(eq(student.id, id));
  /** Una clase con las reservas dadas (por número de reformer); las demás quedan libres. */
  async function conReservas(date: string, time: string, numeros: number[], nombre = 'Alumna'): Promise<{ c: string; s: Record<number, Reserva> }> {
    const c = await makeClass(db, studio, date, time);
    const s: Record<number, Reserva> = {};
    for (const n of numeros) s[n] = await reservaEn(c, n, `${nombre} ${n}`);
    return { c, s };
  }
  const nada = async () => ({
    enUso: (await db.select().from(reformer).where(eq(reformer.inUse, true))).length,
    reservas: (await db.select().from(booking).where(eq(booking.status, 'reservada'))).length,
    movimientos: (await db.select().from(creditMovement)).length,
    avisos: (await db.select().from(studentNotification)).length,
    bitacora: (await logsDe('reformer.fuera')).length,
  });

  it('a: todas pasan a otro reformer; c: sin reservas por venir', async () => {
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await conReservas(d, '18:00', [4]);
    const p = await previa(4);
    expect(p).toMatchObject({ estado: 'lista', reservas: 3, pasan: 3, cancelan: 0, ilimitadas: 0, lugares: 4, noCaben: [] });
    expect(await previa(2)).toMatchObject({ estado: 'lista', reservas: 0, pasan: 0, cancelan: 0, ilimitadas: 0, lugares: 4, noCaben: [] });
    expect(await sacar(4)).toMatchObject({ movidas: 3, canceladas: 0 });
  });

  it('b: la que no cabe sale con su hora y su nombre con inicial («Renata M.»); bs: sin «Ver alumnas», sin nombre', async () => {
    const { s } = await conReservas('2026-11-23', '19:00', [1, 2, 3, 4, 5]); // hoy, llena
    await conApellido(s[4].studentId, '  martínez López');
    await db.update(student).set({ name: 'Renata' }).where(eq(student.id, s[4].studentId));
    await conReservas('2026-11-24', '18:00', [4]);
    await conReservas('2026-11-25', '09:00', [4]);
    const p = await previa(4);
    expect(p).toMatchObject({ estado: 'lista', reservas: 3, pasan: 2, cancelan: 1, ilimitadas: 0, lugares: 4 });
    expect(p.estado === 'lista' && p.noCaben).toEqual([{ bookingId: s[4].bookingId, cuando: 'Hoy · 7:00 PM', alumna: 'Renata M.' }]);
    // Con «Cambiar el horario y los reformers» y sin «Ver alumnas»: el renglón va sin nombre, y el nombre no se lee.
    const sinAlumnas = await makeEquipo(db, 'duena', { permissions: DEFAULT_ROLE_TEMPLATES.duena.filter((k) => k !== 'alumnas.ver') });
    expect(sinAlumnas.permissions.has('horario.editar')).toBe(true);
    const bs = await previa(4, NOW, sinAlumnas);
    expect(bs.estado === 'lista' && bs.noCaben).toEqual([{ bookingId: s[4].bookingId, cuando: 'Hoy · 7:00 PM', alumna: null }]);
    expect(JSON.stringify(bs)).not.toMatch(/Renata|Mart/i);
    // Lo que se vio no lleva nombres: las dos personas ven la misma marca.
    expect(bs.estado === 'lista' && bs.visto).toBe(p.estado === 'lista' && p.visto);
    const r = await sacarDeUso(db, sinAlumnas, { reformerId: rf(4), visto: p.estado === 'lista' ? p.visto : '' }, NOW);
    expect(r).toMatchObject({ movidas: 2, canceladas: 1 });
  });

  it('bm: varias que no caben, por hora; cuántas tienen Ilimitado', async () => {
    const dias = ['2026-11-27', '2026-11-24', '2026-11-26', '2026-11-25', '2026-11-24'];
    const horas = ['18:00', '19:00', '09:00', '18:00', '07:00'];
    const llenas: Record<number, Reserva>[] = [];
    for (let i = 0; i < dias.length; i++) {
      const c = await makeClass(db, studio, dias[i], horas[i]);
      llenas.push(await llena(c, i < 2 ? 4 : undefined)); // las dos primeras, la del 4 con Ilimitado
    }
    for (const d of ['2026-11-25', '2026-11-26']) for (const h of ['07:00', '20:00']) await conReservas(d, h, [4]);
    const p = await previa(4);
    expect(p).toMatchObject({ estado: 'lista', reservas: 9, pasan: 4, cancelan: 5, ilimitadas: 2, lugares: 4 });
    expect(p.estado === 'lista' && p.noCaben.map((f) => f.cuando)).toEqual([
      'Mar 24 nov · 7:00 AM',
      'Mar 24 nov · 7:00 PM',
      'Mié 25 nov · 6:00 PM',
      'Jue 26 nov · 9:00 AM',
      'Vie 27 nov · 6:00 PM',
    ]);
    expect(p.estado === 'lista' && p.noCaben.map((f) => f.alumna)).toEqual(['Llena 4', 'Llena 4', 'Llena 4', 'Llena 4', 'Llena 4']);
    expect(await sacar(4)).toMatchObject({ movidas: 4, canceladas: 5 });
  });

  it('h: entró otra reserva mientras se veía: choca con lo de ahora y no escribe nada; con lo nuevo, termina', async () => {
    const { c: c24 } = await conReservas('2026-11-24', '18:00', [1, 2, 3, 4]); // un lugar libre (el 5)
    await conReservas('2026-11-25', '18:00', [1, 2, 3, 4, 5]); // llena
    await conReservas('2026-11-26', '18:00', [4]);
    const antes = await previa(4);
    expect(antes).toMatchObject({ pasan: 2, cancelan: 1 });
    const otra = await makeStudent(db, 'Otra');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, DIO);
    await book(db, alumna(otra), { studentId: otra, classId: c24, reformerId: rf(5) }, NOW);
    const quieto = await nada();
    const saldos = await db.select().from(studentPackage);
    const err = await sacarDeUso(db, gerencia, { reformerId: rf(4), visto: antes.estado === 'lista' ? antes.visto : '' }, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    const { previa: ahora, vista } = choqueDe(err);
    expect(ahora).toMatchObject({ estado: 'lista', reservas: 3, pasan: 1, cancelan: 2, lugares: 4 });
    expect(vista.reformers.find((r) => r.number === 4)).toMatchObject({ inUse: true, reservas: 3 });
    expect(await nada()).toEqual(quieto);
    expect(await db.select().from(studentPackage)).toEqual(saldos);
    // Con lo que ahora se ve, termina.
    expect(await sacarDeUso(db, gerencia, { reformerId: rf(4), visto: ahora.estado === 'lista' ? ahora.visto : '' }, NOW)).toMatchObject({ movidas: 1, canceladas: 2 });
  });

  it('h2: otra persona ya lo sacó: «Alguien más ya lo sacó de uso.» y nada más se escribe', async () => {
    const { s } = await conReservas('2026-11-25', '18:00', [1, 2, 3, 4, 5]);
    const otra = await makeEquipo(db, 'duena');
    const input = { reformerId: rf(4), visto: await vistoDe(4) };
    expect(await sacarDeUso(db, otra, input, NOW)).toMatchObject({ canceladas: 1 });
    const quieto = await nada();
    const err = await sacarDeUso(db, gerencia, input, NOW).catch((x: unknown) => x);
    expect(err).toMatchObject({ code: 'conflict', message: reformers.YA_LO_SACARON });
    expect(choqueDe(err)).toMatchObject({ previa: { estado: 'fuera' }, vista: { enUso: 4 } });
    expect(await nada()).toEqual(quieto);
    expect(await balanceOf(db, s[4].pkg)).toBe(12);
  });

  it('un cambio que no se vio no choca: otra reserva que también pasa, o una reserva en otro reformer', async () => {
    const a = await conReservas('2026-11-24', '18:00', [4]);
    await conReservas('2026-11-25', '18:00', [1, 2, 3, 4, 5]);
    const visto = await vistoDe(4);
    // La que pasaba se va y entra otra que también pasa, en otra clase: siguen pasando 1 y cancelándose la misma.
    await soltar(a.s[4]);
    await conReservas('2026-11-26', '18:00', [4], 'Nueva');
    await conReservas('2026-11-26', '19:00', [1], 'Vecina');
    expect(await sacarDeUso(db, gerencia, { reformerId: rf(4), visto }, NOW)).toMatchObject({ movidas: 1, canceladas: 1 });
  });

  it('dónde está sí se ve (bajo el título, en computadora): si cambia entre la vista previa y el sí, choca', async () => {
    await conReservas('2026-11-24', '18:00', [4]);
    const visto = await vistoDe(4);
    const cuatro = await leido(4);
    await cambiarReformer(db, gerencia, { reformerId: cuatro.id, label: 'cerca del ventanal', marca: cuatro.marca }, NOW);
    const err = await sacarDeUso(db, gerencia, { reformerId: rf(4), visto }, NOW).catch((x: unknown) => x);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    const { previa, vista } = choqueDe(err);
    expect(vista.reformers.find((r) => r.number === 4)).toMatchObject({ label: 'cerca del ventanal', inUse: true });
    expect(previa).toMatchObject({ estado: 'lista', pasan: 1 });
    expect(await sacarDeUso(db, gerencia, { reformerId: rf(4), visto: previa.estado === 'lista' ? previa.visto : '' }, NOW)).toMatchObject({ movidas: 1 });
  });

  it('otro reformer en uso cambia los lugares por clase: choca', async () => {
    const visto = await vistoDe(4);
    const v = await leerReformers(db, gerencia, NOW);
    await agregarReformer(db, gerencia, { label: 'junto al espejo', numero: v.siguiente }, NOW);
    const err = await sacarDeUso(db, gerencia, { reformerId: rf(4), visto }, NOW).catch((x: unknown) => x);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect(choqueDe(err).previa).toMatchObject({ estado: 'lista', lugares: 5 });
  });
});

describe('agregar y cambiar dónde está', () => {
  it('agregar: el número que sigue, en uso; cada clase gana un lugar; el doble envío no agrega dos', async () => {
    const c = await makeClass(db, studio, '2026-11-25', '18:00');
    const v = await leerReformers(db, gerencia, NOW);
    const r = await agregarReformer(db, gerencia, { label: '  junto al espejo ', numero: v.siguiente }, NOW);
    expect(r).toMatchObject({ number: 6 });
    expect((await db.select().from(reformer).where(eq(reformer.id, r.reformerId)))[0]).toMatchObject({ number: 6, label: 'junto al espejo', inUse: true });
    expect(await freeReformers(db, c)).toHaveLength(6);
    const err = await agregarReformer(db, gerencia, { label: 'otro', numero: v.siguiente }, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ enUso: 6, siguiente: 7 });
    expect(await db.select().from(reformer)).toHaveLength(6);
    const [log] = await logsDe('reformer.agregar');
    expect(log).toMatchObject({ entity: 'reformer', entityId: r.reformerId, summary: 'Agregó el reformer 6 · junto al espejo' });
    // Los números no se repiten: con el 6 fuera de uso, el que sigue es el 7.
    await sacar(6);
    expect((await leerReformers(db, gerencia, NOW)).siguiente).toBe(7);
  });

  it('dónde está: se escribe y no pasa de 40 letras', async () => {
    const v = await leerReformers(db, gerencia, NOW);
    await expect(agregarReformer(db, gerencia, { label: '   ', numero: v.siguiente }, NOW)).rejects.toMatchObject({ message: 'Escribe dónde está.', field: 'label' });
    await expect(agregarReformer(db, gerencia, { label: '​', numero: v.siguiente }, NOW)).rejects.toMatchObject({ field: 'label' });
    await expect(agregarReformer(db, gerencia, { label: 'a'.repeat(41), numero: v.siguiente }, NOW)).rejects.toThrow('Es muy largo. Usa hasta 40 letras.');
    const tres = v.reformers[2];
    await expect(cambiarReformer(db, gerencia, { reformerId: tres.id, label: '', marca: tres.marca }, NOW)).rejects.toMatchObject({ field: 'label' });
    expect(await db.select().from(reformer)).toHaveLength(5);
  });

  it('cambiar dónde está con su marca; dos personas a la vez: la segunda recibe lo nuevo, y otra pieza no choca', async () => {
    const otra = await makeEquipo(db, 'duena');
    const v = await leerReformers(db, gerencia, NOW);
    const [tres, cinco] = [v.reformers[2], v.reformers[4]];
    const r = await cambiarReformer(db, gerencia, { reformerId: tres.id, label: 'al centro del salón', marca: tres.marca }, NOW);
    expect(r.marca).not.toBe(tres.marca);
    const err = await cambiarReformer(db, otra, { reformerId: tres.id, label: 'cerca del espejo', marca: tres.marca }, NOW).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    const actual = (err as CambioMientrasError).actual as reformers.ReformersVista;
    expect(actual.reformers.find((x) => x.number === 3)).toMatchObject({ label: 'al centro del salón', marca: r.marca });
    // El 5 es otra pieza: su marca de antes sigue valiendo.
    await cambiarReformer(db, otra, { reformerId: cinco.id, label: 'junto al ventanal', marca: cinco.marca }, NOW);
    expect((await leerReformers(db, gerencia, NOW)).reformers.map((x) => x.label)).toEqual(['', '', 'al centro del salón', '', 'junto al ventanal']);
    expect((await logsDe('reformer.cambiar')).map((l) => l.summary).sort()).toEqual([
      'Cambió dónde está el reformer 3: al centro del salón',
      'Cambió dónde está el reformer 5: junto al ventanal',
    ]);
  });
});

describe('permisos', () => {
  it('Recepción y la coach no leen ni cambian los reformers', async () => {
    const v = await leerReformers(db, gerencia, NOW);
    const uno = v.reformers[0];
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(leerReformers(db, e, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(agregarReformer(db, e, { label: 'nuevo', numero: v.siguiente }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cambiarReformer(db, e, { reformerId: uno.id, label: 'otro', marca: uno.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(previaSacar(db, e, uno.id, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(sacarDeUso(db, e, { reformerId: uno.id, visto: 'x' }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(volverAUsar(db, e, { reformerId: uno.id, marca: uno.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
    expect(await db.select().from(auditLog).where(eq(auditLog.entity, 'reformer'))).toEqual([]);
  });
});

describe('conInicial: el nombre y la inicial del apellido', () => {
  it('toma la primera letra del apellido', () => {
    expect(reformers.conInicial('Renata', 'Mendoza Ruiz')).toBe('Renata M.');
    expect(reformers.conInicial('  Renata ', ' mendoza')).toBe('Renata M.');
  });
  it('salta «de», «la», «del», «los» y «las», sin importar mayúsculas', () => {
    expect(reformers.conInicial('María Fernanda', 'de la O Villaseñor')).toBe('María Fernanda O.');
    expect(reformers.conInicial('Ana', 'del Sol')).toBe('Ana S.');
    expect(reformers.conInicial('Sofía', 'De Los Santos')).toBe('Sofía S.');
    expect(reformers.conInicial('Paula', 'DE LAS Heras')).toBe('Paula H.');
    expect(reformers.conInicial('Lucía', 'de  la   Rosa')).toBe('Lucía R.');
  });
  it('si el apellido es solo partículas, la inicial de la primera', () => {
    expect(reformers.conInicial('Inés', 'de la')).toBe('Inés D.');
  });
  it('sin apellido, solo el nombre', () => {
    expect(reformers.conInicial('Renata', '')).toBe('Renata');
    expect(reformers.conInicial('Renata', '   ')).toBe('Renata');
  });
});
