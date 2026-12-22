import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { booking, classSession, diaAbierto, paymentHold, reformer, sale, waitlistEntry } from '@/db/schema';
import { abrirClaseSola, cerrarClaseSola, deshacerSemana } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { offerFreePlacesTick } from '@/lib/booking/clock';
import { inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { planDelDia } from '@/lib/booking/horario-cambio';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { compraParaAlumna } from '@/lib/compra/leer';
import { apartarLugarTx, cerrarLugarTx, pasarLugarTx } from '@/lib/compra/lugar';
import { claseParaEquipo } from '@/lib/equipo/dia';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { paraMover } from '@/lib/equipo/para-mover';
import { reservarPorAlumna } from '@/lib/equipo/reservas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { mensajeDe, tipoId, ventaDePrueba } from './helpers/dinero-filas';
import { makeEquipo } from './helpers/equipo';

/*
 * L2 del 3b (spec 3b §5 puntos 7 y 8, tabla «Quién lo tiene que conocer»): cada archivo de reservas que cambia, con su
 * prueba, y los que no cambian, con la prueba que lo comprueba. Las carreras (20, 21, 22) van en
 * tests/pg/compra-barrido.pg.test.ts.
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

async function compradora(nombre: string, conPaquete = false): Promise<Compradora> {
  const studentId = await makeStudent(db, nombre);
  if (conPaquete) await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  const { saleId } = await db.transaction((tx) => ventaDePrueba(tx, { studentId, typeId: tipo, status: 'abierta' }));
  return { studentId, saleId };
}
const apartar = (c: Compradora, reformerId: string, classId = clase) =>
  inBookingTx(db, async (tx) => {
    const cls = (await lockClasses(tx, [classId])).get(classId)!;
    await lockStudent(tx, c.studentId);
    return (await apartarLugarTx(tx, { ...c, classId, reformerId, minutosApartado: 10, vistaA: cls.startsAt }, NOW))!;
  });
async function reservada(nombre: string, reformerId: string, classId = clase) {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  const r = await book(db, alumna(studentId), { studentId, classId, reformerId }, NOW);
  return { studentId, bookingId: r.bookingId };
}
async function esperando(nombre: string) {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  await db.insert(waitlistEntry).values({ classId: clase, studentId, createdAt: NOW, updatedAt: NOW });
  return studentId;
}
const lugarDe = async (id: string) => (await db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];
const ofertas = async (classId = clase) =>
  (await db.select().from(waitlistEntry).where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.status, 'ofrecida')))).map((o) => [o.studentId, o.reformerId]);

describe('ella reserva por otro camino (spec 3b §5.8)', () => {
  it('reserva por su paquete el mismo reformer: el lugar se suelta y la fila no se entera', async () => {
    const ana = await compradora('Ana', true);
    const h = await apartar(ana, R(0));
    await esperando('Cris');
    const r = await book(db, alumna(ana.studentId), { studentId: ana.studentId, classId: clase }, mas(1));
    expect(r.reformerId).toBe(R(0));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'reservo_aparte', closedAt: mas(1), bookingId: null });
    expect(await ofertas()).toEqual([]);
  });

  it('reserva otro reformer: el que apartaba se ofrece a la fila', async () => {
    const ana = await compradora('Ana', true);
    const h = await apartar(ana, R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const cris = await esperando('Cris');
    await book(db, alumna(ana.studentId), { studentId: ana.studentId, classId: clase, reformerId: R(1) }, mas(1));
    expect((await lugarDe(h.id)).closeReason).toBe('reservo_aparte');
    expect(await ofertas()).toEqual([[cris, R(0)]]);
  });

  it('cambia una reserva a la clase donde aparta: el lugar se suelta', async () => {
    const otra = await makeClass(db, studio, '2026-12-22', '19:00');
    const ana = await compradora('Ana', true);
    const r = await book(db, alumna(ana.studentId), { studentId: ana.studentId, classId: otra }, NOW);
    const h = await apartar(ana, R(0));
    await moveBooking(db, alumna(ana.studentId), { studentId: ana.studentId, bookingId: r.bookingId, toClassId: clase }, mas(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'reservo_aparte' });
  });
});

describe('el estudio cambia la clase (spec 3b §5.7)', () => {
  it('el estudio cancela la clase: el lugar se suelta y nadie recibe oferta', async () => {
    const h = await apartar(await compradora('Ana'), R(0));
    await esperando('Cris');
    await cancelClass(db, SISTEMA, { classId: clase }, mas(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'clase_cancelada', closedAt: mas(1) });
    expect(await ofertas()).toEqual([]);
  });

  it('el estudio mueve la clase: el lugar se suelta', async () => {
    const h = await apartar(await compradora('Ana'), R(0));
    await moveClass(db, SISTEMA, { classId: clase, time: '09:30' }, mas(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'clase_movida' });
  });

  it('el reformer sale de uso con otro libre: el lugar pasa a ese', async () => {
    const h = await apartar(await compradora('Ana'), R(0));
    const r = await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), mas(1)));
    expect(r).toEqual({ movidas: 0, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 });
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(1) });
  });

  it('el reformer sale de uso sin otro libre: el lugar se suelta', async () => {
    const h = await apartar(await compradora('Ana'), R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), mas(1)));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'reformer_fuera' });
  });

  it('una reserva movida le gana el reformer al lugar apartado: sin otro libre, el lugar se suelta (hallazgo 15)', async () => {
    // R2 a R4 ocupados: el único destino de la reserva de Bety es R1, el que aparta Ana. Con cinco reformers y R2 libre,
    // la reserva iría a R2 y la prueba pasaría aunque el ciclo de los apartados no existiera.
    const bety = await reservada('Bety', R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const h = await apartar(await compradora('Ana'), R(1));
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), mas(1)));
    const [b] = await db.select().from(booking).where(eq(booking.id, bety.bookingId));
    expect(b.reformerId).toBe(R(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'reformer_fuera', closedAt: mas(1) });
  });

  it('con un sexto reformer libre, la reserva movida va al libre y el lugar apartado se queda donde estaba', async () => {
    // El 2 elige destino primero entre los que nadie aparta (`takenReformers` con `now`, que ya cuenta los apartados), y
    // solo si no hay toma uno sin reserva: el lugar apartado no se toca si hay otro libre.
    const [seis] = await db.insert(reformer).values({ number: 6 }).returning({ id: reformer.id });
    const bety = await reservada('Bety', R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const h = await apartar(await compradora('Ana'), R(1));
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), mas(1)));
    const [b] = await db.select().from(booking).where(eq(booking.id, bety.bookingId));
    expect(b.reformerId).toBe(seis.id);
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(1) });
  });

  it('el cambio de horario no la quita como clase vacía', async () => {
    const vacia = await makeClass(db, studio, '2026-12-22', '08:00');
    await reservada('Bety', R(0));
    const conLugar = await makeClass(db, studio, '2026-12-22', '10:00');
    await apartar(await compradora('Ana'), R(0), conLugar);
    const plan = await planDelDia(db, '2026-12-22', 'manana', [], NOW);
    const tipoDe = (id: string) => plan.cambios.find((c) => 'classId' in c && c.classId === id)?.tipo;
    expect(tipoDe(clase)).not.toBe(tipoDe(vacia));
    expect(tipoDe(conLugar)).toBe(tipoDe(clase));
  });
});

describe('el reformer de antes y por qué cambió (T13: O2 «Tu lugar cambió: el Reformer 3 salió de uso.»)', () => {
  const cambio = async (c: Compradora, now = mas(1)) => (await compraParaAlumna(db, c.studentId, c.saleId, now))?.reformerCambio;
  const sacar = (reformerId: string, now = mas(1), revisar?: (tx: Tx) => Promise<void>) =>
    inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, reformerId, now, revisar ? { revisar: () => revisar(tx) } : {}));
  const otraVentaEn = async (tx: Tx, c: Compradora) => (await ventaDePrueba(tx, { studentId: c.studentId, typeId: tipo, status: 'abierta' })).saleId;
  const otraVenta = (c: Compradora) => db.transaction((tx) => otraVentaEn(tx, c));

  it('sin cambio: las dos columnas vacías y la compra sin aviso', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    expect(await lugarDe(h.id)).toMatchObject({ reformerAntesId: null, reformerCambio: null });
    expect(await cambio(ana)).toBeNull();
  });

  it('salió su reformer: guarda el de antes con «fuera» y la compra dice su número', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(1), reformerAntesId: R(0), reformerCambio: 'fuera' });
    expect(await cambio(ana)).toEqual({ antes: studio.reformers[0].number });
  });

  it('se mueve dos veces: guarda el último cambio (el 2 salió de uso, no el 1)', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0), mas(1));
    await sacar(R(1), mas(2));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(2), reformerAntesId: R(1), reformerCambio: 'fuera' });
    expect(await cambio(ana, mas(2))).toEqual({ antes: studio.reformers[1].number });
  });

  it('se mueve y regresa al primero (3 → 5 → 3): el de antes es el 5, y la compra dice el 5', async () => {
    // El 1, el 2 y el 4 ocupados: del 3 solo puede ir al 5, y del 5, con el 3 otra vez en uso, solo al 3.
    for (const i of [0, 1, 3]) await reservada(`B${i}`, R(i));
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(2));
    await sacar(R(2), mas(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(4), reformerAntesId: R(2), reformerCambio: 'fuera' });
    await db.update(reformer).set({ inUse: true }).where(eq(reformer.id, R(2)));
    await sacar(R(4), mas(2));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: R(2), reformerAntesId: R(4), reformerCambio: 'fuera' });
    expect(await cambio(ana, mas(2))).toEqual({ antes: studio.reformers[4].number });
  });

  it('una reserva movida le toma el suyo (cedido): guarda «cedido» y la compra dice el que tiene ahora (R36)', async () => {
    // Bety en R1 y R3 a R5 ocupados: su único destino es R2, el que aparta Ana (`soloReservas`). Con el plan ya hecho, un
    // sexto reformer entra (`revisar` corre después del plan y antes de escribir): es el libre al que pasa Ana. Sin esa
    // ventana el planeador nunca deja un libre a un lugar cedido (lo habría tomado la reserva).
    const bety = await reservada('Bety', R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(1));
    let seis = '';
    await sacar(R(0), mas(1), async (tx) => {
      seis = (await tx.insert(reformer).values({ number: 6 }).returning({ id: reformer.id }))[0].id;
    });
    const [b] = await db.select().from(booking).where(eq(booking.id, bety.bookingId));
    expect(b.reformerId).toBe(R(1));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'apartado', reformerId: seis, reformerAntesId: R(1), reformerCambio: 'cedido' });
    expect(await cambio(ana)).toEqual({ ahora: 6 });
  });

  it('sin otro libre se suelta: no escribe el de antes', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    await sacar(R(0));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'reformer_fuera', reformerId: R(0), reformerAntesId: null, reformerCambio: null });
    expect(await cambio(ana)).toBeNull();
  });

  it('con el lugar ya cerrado, la compra no dice nada aunque las columnas sigan', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0));
    await inBookingTx(db, (tx) => cerrarLugarTx(tx, h.id, { status: 'vencido', reason: 'tiempo', ofrecer: false }, mas(2)));
    expect(await lugarDe(h.id)).toMatchObject({ status: 'vencido', reformerAntesId: R(0), reformerCambio: 'fuera' });
    expect(await cambio(ana, mas(2))).toBeNull();
  });

  it('ella elige otro reformer después: el lugar nuevo va sin aviso', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0));
    const saleId = await otraVenta(ana);
    const nuevo = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h.id, saleId, reformerId: R(2) }, mas(2)));
    expect(nuevo).toMatchObject({ reformerId: R(2), reformerAntesId: null, reformerCambio: null });
    expect(await cambio({ studentId: ana.studentId, saleId }, mas(2))).toBeNull();
  });

  it('ella regresa al reformer que el estudio le quitó (ya otra vez en uso): el lugar nuevo va sin aviso', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0));
    await db.update(reformer).set({ inUse: true }).where(eq(reformer.id, R(0)));
    const nuevo = await inBookingTx(db, async (tx) => pasarLugarTx(tx, { holdId: h.id, saleId: await otraVentaEn(tx, ana), reformerId: R(0) }, mas(2)));
    expect(nuevo).toMatchObject({ reformerId: R(0), reformerAntesId: null, reformerCambio: null });
  });

  it('pasa a otra compra con el mismo reformer (otro paquete): el aviso la sigue, porque el lugar no lo eligió ella', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    await sacar(R(0));
    const saleId = await otraVenta(ana);
    const nuevo = await inBookingTx(db, (tx) => pasarLugarTx(tx, { holdId: h.id, saleId, reformerId: R(1) }, mas(2)));
    expect(nuevo).toMatchObject({ reformerId: R(1), reformerAntesId: R(0), reformerCambio: 'fuera' });
    expect(await cambio({ studentId: ana.studentId, saleId }, mas(2))).toEqual({ antes: studio.reformers[0].number });
  });
});

describe('los «Deshacer» del panel con una compra en la clase (hallazgos 13 y 25)', () => {
  /** Una clase extra en pie: «Deshacer» la borra si nadie la tocó. */
  async function extra() {
    const id = await makeClass(db, studio, '2026-12-22', '12:00');
    await db.update(classSession).set({ extra: true }).where(eq(classSession.id, id));
    return id;
  }
  const existe = async (id: string) => (await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.id, id))).length === 1;

  it('no se deshace una clase extra que alguien está pagando: frena con el texto de «ya reservada» (pregunta 6)', async () => {
    const id = await extra();
    const h = await apartar(await compradora('Ana'), R(0), id);
    const err = await deshacerClaseExtra(db, SISTEMA, { classId: id }, mas(1)).catch((e: unknown) => e);
    expect(mensajeDe(err)).toContain('Alguien ya la reservó');
    expect(await existe(id)).toBe(true);
    expect((await lugarDe(h.id)).status).toBe('apartado');
  });

  it('ni una que ya pidió una venta, aunque su lugar ya se cerró o nunca tuvo (sin el freno, 23503 sin traducir)', async () => {
    const id = await extra();
    const ana = await makeStudent(db, 'Ana');
    await compraDePrueba(db, { studentId: ana, now: NOW, classId: id, status: 'vencida', pendiente: null });
    const err = await deshacerClaseExtra(db, SISTEMA, { classId: id }, mas(1)).catch((e: unknown) => e);
    expect(mensajeDe(err)).toContain('Alguien ya la reservó');
    expect(await existe(id)).toBe(true);
  });

  it('Deshacer la semana con un lugar apartado lo trata como cancelar la clase: suelta el lugar y la compra sigue (pregunta 5)', async () => {
    // Un día que las alumnas solo ven por el lote (más allá de `abreDias`, 7): «Deshacer» lo cierra.
    const lote = randomUUID();
    await db.insert(diaAbierto).values({ localDate: '2026-12-30', lote });
    const lejos = await makeClass(db, studio, '2026-12-30', '09:00');
    const h = await apartar(await compradora('Ana'), R(0), lejos);
    expect(await deshacerSemana(db, SISTEMA, { lote }, mas(1))).toMatchObject({ cerrados: ['2026-12-30'], siguenAbiertos: [] });
    // El lugar apartado no deja abierto el día: se cierra como uno sin reservas (sale de `dia_abierto`).
    expect(await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-30'))).toEqual([]);
    // Como al cancelar la clase: `soltado` con `clase_cancelada`, a la hora del «Deshacer».
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'clase_cancelada', closedAt: mas(1), bookingId: null });
    // La compra sigue abierta: puede pagar y recibir su paquete sin esa clase.
    expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, h.saleId)))[0].status).toBe('abierta');
  });

  it('cerrar una clase abierta sola (3a, crítica 1, F1) con un lugar apartado lo suelta como cancelar la clase, y la compra sigue (como la pregunta 5)', async () => {
    // Un día que las alumnas aún no ven (más allá de `abreDias`, 7): solo esa clase, abierta sola.
    const lejos = await makeClass(db, studio, '2026-12-30', '09:00');
    expect(await abrirClaseSola(db, SISTEMA, { classId: lejos }, NOW)).toEqual({ yaEstaba: false });
    const h = await apartar(await compradora('Ana'), R(0), lejos);
    // El lugar apartado no la deja abierta (no es una reserva ni una espera): se cierra, y el lugar se suelta.
    expect(await cerrarClaseSola(db, SISTEMA, { classId: lejos }, mas(1))).toEqual({ yaEstaba: false });
    expect((await db.select({ a: classSession.abiertaSolaAt }).from(classSession).where(eq(classSession.id, lejos)))[0].a).toBeNull();
    expect(await lugarDe(h.id)).toMatchObject({ status: 'soltado', closeReason: 'clase_cancelada', closedAt: mas(1), bookingId: null });
    expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, h.saleId)))[0].status).toBe('abierta');
  });

  it('un día que sale del lote pero ella sigue viendo no se cierra: el lugar apartado se queda', async () => {
    // 2026-12-22 ya está en su semana (`abreDias`): sale del lote, pero la clase sigue en su horario.
    const lote = randomUUID();
    await db.insert(diaAbierto).values({ localDate: '2026-12-22', lote });
    const h = await apartar(await compradora('Ana'), R(0));
    expect(await deshacerSemana(db, SISTEMA, { lote }, mas(1))).toMatchObject({ cerrados: [], siguenAbiertos: [] });
    expect(await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-22'))).toEqual([]);
    expect((await lugarDe(h.id)).status).toBe('apartado');
  });

  it('con otra clase reservada ese día, el día se queda abierto y el lugar apartado también (pregunta 5)', async () => {
    // Un día que ella solo ve por el lote, como el de arriba (más allá de `abreDias`): sin la otra reserva, se cerraría.
    const lote = randomUUID();
    await db.insert(diaAbierto).values({ localDate: '2026-12-30', lote });
    const lejos = await makeClass(db, studio, '2026-12-30', '09:00');
    const otra = await makeClass(db, studio, '2026-12-30', '18:00');
    await reservada('Bea', R(1), otra);
    const h = await apartar(await compradora('Ana'), R(0), lejos);
    expect(await deshacerSemana(db, SISTEMA, { lote }, mas(1))).toMatchObject({ cerrados: [] });
    expect(await db.select({ lote: diaAbierto.lote }).from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-30'))).toEqual([{ lote: null }]);
    expect((await lugarDe(h.id)).status).toBe('apartado');
  });
});

describe('quién lo ve', () => {
  it('el salón ve el lugar en pago; los demás lugares no traen la marca', async () => {
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), clase, NOW);
    const hasta = (await lugarDe(h.id)).expiresAt;
    expect(c.lugares.find((l) => l.reformer.id === R(0))).toMatchObject({ reserva: null, apartado: false, enPago: { alumna: { id: ana.studentId, nombre: 'Ana' }, hasta } });
    expect('enPago' in c.lugares.find((l) => l.reformer.id === R(1))!).toBe(false);
  });

  it('mover la clase da los lugares en pago con nombre y hora (T7); sin ellos, el campo no está', async () => {
    const e = await makeEquipo(db, 'duena');
    expect('lugaresEnPago' in (await paraMover(db, e, clase, NOW))).toBe(false);
    const ana = await compradora('Ana');
    const h = await apartar(ana, R(0));
    expect((await paraMover(db, e, clase, NOW)).lugaresEnPago).toEqual([{ alumna: { id: ana.studentId, nombre: 'Ana' }, hasta: (await lugarDe(h.id)).expiresAt }]);
  });

  it('ella ve su lugar en pago en el horario, en su clase y en la lista de espera', async () => {
    const ana = await compradora('Ana', true);
    await apartar(ana, R(0));
    const pagando = { saleId: ana.saleId, reformerId: R(0), reformer: 1, hasta: mas(10).toISOString(), typeId: tipo, priceCents: 210000, classes: 12, validityDays: 30 };
    const horario = await loadHorario(db, ana.studentId, NOW);
    const vista = horario.days.flatMap((d) => d.classes).find((c) => c.id === clase)!;
    expect(vista.pagando).toEqual(pagando);
    expect((await loadClase(db, clase, ana.studentId, NOW))!.pagando).toEqual(pagando);
    expect((await loadEspera(db, clase, ana.studentId, NOW))?.pagando).toEqual(pagando);
    const bety = await compradora('Bety', true);
    expect((await loadClase(db, clase, bety.studentId, NOW))!.pagando).toBeUndefined();
    expect('pagando' in (await loadEspera(db, clase, bety.studentId, NOW))!).toBe(false);
    expect(horario.days.flatMap((d) => d.classes).filter((c) => 'pagando' in c).map((c) => c.id)).toEqual([clase]);
  });

  it('si su lugar apartado es el último, la clase sale llena también para ella, pero con `pagando` en las tres', async () => {
    // Las cuentas de lugares lo cuentan ocupado también para ella (como su oferta): `pagando` le dice a la pantalla que es suyo.
    const ana = await compradora('Ana', true);
    await apartar(ana, R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const pagando = { saleId: ana.saleId, reformerId: R(0), reformer: 1, hasta: mas(10).toISOString(), typeId: tipo, priceCents: 210000, classes: 12, validityDays: 30 };
    const vista = (await loadHorario(db, ana.studentId, NOW)).days.flatMap((d) => d.classes).find((c) => c.id === clase)!;
    expect(vista).toMatchObject({ state: 'llena', free: 0, myReformer: null, pagando });
    expect(await loadClase(db, clase, ana.studentId, NOW)).toMatchObject({ razon: 'llena', mine: null, pagando });
    expect(await loadEspera(db, clase, ana.studentId, NOW)).toMatchObject({ estado: 'nada', pagando });
  });
});

describe('los que no cambian (spec 3b §5)', () => {
  it('el reloj no ofrece un lugar apartado', async () => {
    await apartar(await compradora('Ana'), R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    await esperando('Cris');
    await offerFreePlacesTick(db, mas(1));
    expect(await ofertas()).toEqual([]);
  });

  it('se anota a la fila si los lugares libres están apartados', async () => {
    await apartar(await compradora('Ana'), R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const cris = await makeStudent(db, 'Cris');
    await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    await expect(joinWaitlist(db, alumna(cris), { studentId: cris, classId: clase }, NOW)).resolves.toHaveProperty('entryId');
  });

  it('el equipo no reserva un lugar apartado', async () => {
    await apartar(await compradora('Ana'), R(0));
    const cris = await makeStudent(db, 'Cris');
    await grantPackage(db, SISTEMA, { studentId: cris, typeKey: '12' }, NOW);
    const e = await makeEquipo(db, 'recepcion');
    const err = await reservarPorAlumna(db, e, { studentId: cris, classId: clase, reformerId: R(0) }, NOW).catch((x: unknown) => x);
    expect(mensajeDe(err)).toContain('Alguien acaba de tomar ese lugar.');
  });

  it('los avisos de la clase van a quien reservó, no a quien aparta', async () => {
    await apartar(await compradora('Ana'), R(0));
    const bety = await reservada('Bety', R(1));
    // «Canceló la clase» solo se sigue con la clase ya cancelada (quien sigue anotada no cuenta).
    await cancelClass(db, SISTEMA, { classId: clase }, NOW);
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: clase, tipo: 'clase_cancelada' }, NOW);
    expect(r.map((x) => x.alumna.id)).toEqual([bety.studentId]);
  });

  it.each(['src/lib/booking/freeze.ts', 'src/lib/avisos/vigencia.ts', 'src/lib/equipo/entrega.ts'])('%s no conoce el lugar apartado', (archivo) => {
    expect(readFileSync(archivo, 'utf8')).not.toMatch(/paymentHold|payment_hold|compra\/lugar/);
  });
});
