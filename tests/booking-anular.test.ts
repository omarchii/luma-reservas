import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { creditMovement, freezeRequest, packageType, sale, saleLine, studentPackage } from '@/db/schema';
import { ANULAR_CON_RESERVAS, NO_PAQUETE, anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { inBookingTx, loadPackages, lockStudentRow, type StudioActor } from '@/lib/booking/core';
import { enFila, filaFechas, ultimoDeLaFila, type PackageView } from '@/lib/booking/decide';
import { muestraTomadaTx } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ, darPaqueteTx, grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { invariantesReservas } from './helpers/invariantes-reservas';

const HOY = '2026-11-23';
const NOW = at(HOY, '10:00');
const A: PackageView = { id: 'A', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 29 };
const B: PackageView = { id: 'B', classes: 12, startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12, pauses: [], followsId: 'A', validityDays: 30 };

describe('la fila salta los anulados (spec del dinero, §11.2, I17)', () => {
  it('un anulado no espera en fila', () => {
    expect(enFila(B, HOY)).toBe(true);
    expect(enFila({ ...B, anulado: true }, HOY)).toBe(false);
  });

  it('el nuevo no se forma detrás de un anulado', () => {
    expect(ultimoDeLaFila([A, B], HOY)?.id).toBe('B');
    expect(ultimoDeLaFila([A, { ...B, anulado: true }], HOY)?.id).toBe('A');
  });

  it('filaFechas no mueve a un anulado ni cuenta a uno anulado como el de adelante', () => {
    expect(filaFechas([{ ...A, balance: 0 }, B], HOY, {})).toEqual([{ id: 'B', startsOn: HOY, expiresOn: '2026-12-23' }]);
    expect(filaFechas([{ ...A, balance: 0 }, { ...B, anulado: true }], HOY, {})).toEqual([]);
    expect(filaFechas([{ ...A, balance: 0, anulado: true }, B], HOY, {})).toEqual([]);
  });
});

let db: Db;
let studio: Studio;
let sofia: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  // Un paquete de vigencia corta, para armar una fila de tres con una reserva en el de atrás dentro de los días abiertos.
  await db.insert(packageType).values({ key: 'corto', name: '3 clases cortas', priceCents: 30000, classes: 3, validityDays: 2, sortOrder: 5 });
  sofia = await makeStudent(db);
});

const dar = (typeKey: string, startsOn?: string) => grantPackage(db, SISTEMA, { studentId: sofia, typeKey, ...(startsOn ? { startsOn } : {}) }, NOW);
const anular = (packageId: string, actor: StudioActor = SISTEMA, motivo = 'Se reembolsó') =>
  inBookingTx(db, async (tx) => {
    await lockStudentRow(tx, sofia);
    return anularPaqueteTx(tx, actor, { packageId, motivo }, NOW);
  });
const fechasDe = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return p;
};
const anulacionDe = (id: string) => db.select().from(creditMovement).where(and(eq(creditMovement.packageId, id), eq(creditMovement.reason, 'anulacion')));

describe('loadPackages y los anulados', () => {
  it('por omisión no los trae (y la forma no cambia); con `conAnulados`, todos y marcados', async () => {
    const doce = await dar('12');
    const tres = await dar('3');
    await anular(tres);
    const sin = await loadPackages(db, sofia);
    expect(sin.map((p) => p.id)).toEqual([doce]);
    expect(Object.keys(sin[0])).not.toContain('anulado');
    const con = await loadPackages(db, sofia, { conAnulados: true });
    expect(con.map((p) => [p.id, p.anulado]).sort()).toEqual([[doce, false], [tres, true]].sort());
  });
});

/** Una venta en línea `abierta` con un renglón: lo que deja el cobro del 3b mientras espera el pago. */
async function ventaAbierta(typeKey: string): Promise<string> {
  const [t] = await db.select().from(packageType).where(eq(packageType.key, typeKey));
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(sale).values({
      id, studentId: sofia, channel: 'en_linea', status: 'abierta', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents,
      cortesia: false, expiresAt: new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, termsVersion: 'prueba',
    });
    await tx.insert(saleLine).values({
      saleId: id, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays,
      isTrial: t.isTrial, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false,
    });
  });
  return id;
}

describe('la clase muestra, una sola vez (M7; spec 3b §7 y §15 fila 14)', () => {
  it('una muestra anulada ya no cuenta: se le puede volver a dar', async () => {
    const m = await dar('muestra');
    await expect(dar('muestra')).rejects.toThrow(MUESTRA_UNA_VEZ);
    await anular(m);
    expect(await fechasDe(await dar('muestra'))).toMatchObject({ startsOn: HOY, followsId: null });
  });

  it('una compra en línea abierta con la muestra no la frena: la persona está enfrente (spec 3b §7)', async () => {
    await ventaAbierta('muestra');
    expect(await inBookingTx(db, (tx) => muestraTomadaTx(tx, sofia))).toBe(false);
    await dar('muestra');
    expect(await inBookingTx(db, (tx) => muestraTomadaTx(tx, sofia))).toBe(true);
    // Cancelar esa compra desde la caja (y preguntar antes a la pasarela) es del 3b-1: aquí la compra sigue abierta.
    expect(await db.select({ status: sale.status }).from(sale)).toEqual([{ status: 'abierta' }]);
  });

  it('darPaqueteTx da la copia, con su origen, aunque el tipo ya sea otro', async () => {
    const [t] = await db.select().from(packageType).where(eq(packageType.key, '12'));
    const copia = { typeId: t.id, name: '12 clases', classes: 12, validityDays: 30, isTrial: false };
    await db.update(packageType).set({ classes: 14, validityDays: 45 }).where(eq(packageType.id, t.id));
    const { id } = await inBookingTx(db, async (tx) => {
      await lockStudentRow(tx, sofia);
      return darPaqueteTx(tx, SISTEMA, { studentId: sofia, copia, origin: 'venta' }, NOW);
    });
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p).toMatchObject({ name: '12 clases', classes: 12, validityDays: 30, startsOn: HOY, expiresOn: '2026-12-23', origin: 'venta', createdBy: null, followsId: null });
    expect(await db.select({ delta: creditMovement.delta, reason: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.packageId, id))).toEqual([{ delta: 12, reason: 'alta' }]);
  });
});

describe('anularPaqueteTx (spec del dinero, §11.2 «La fila», §11.3 «quitar el paquete»)', () => {
  /**
   * A: 3 clases del 25 oct al 24 nov (con fecha fija, en uso). B: «3 clases cortas» (2 días) espera a A: 25 al 27 nov.
   * C: 3 clases espera a B: 28 nov al 28 dic, con una reserva el 29 (la única que lo cubre).
   */
  async function filaDeTres() {
    const a = await dar('3', '2026-10-25');
    const b = await dar('corto');
    const c = await dar('3');
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-11-25', expiresOn: '2026-11-27', followsId: a });
    expect(await fechasDe(c)).toEqual({ startsOn: '2026-11-28', expiresOn: '2026-12-28', followsId: b });
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-29', '10:00') }, NOW);
    expect(r.packageId).toBe(c);
    return { a, b, c };
  }

  it('el de en medio de una fila de tres, con reservas en el de atrás: el de atrás espera al de adelante (I17)', async () => {
    const { a, b, c } = await filaDeTres();
    expect(await anular(b)).toEqual({ clasesQuitadas: 3 });
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, b));
    expect(p).toMatchObject({ voidedAt: NOW, voidedBy: null, voidReason: 'Se reembolsó' });
    expect(await anulacionDe(b)).toMatchObject([{ delta: -3, actorKind: 'sistema', actorId: null, bookingId: null }]);
    expect(await fechasDe(c)).toEqual({ startsOn: '2026-11-25', expiresOn: '2026-12-25', followsId: a });
    expect(await invariantesReservas(db, sofia, NOW)).toEqual([]);
  });

  it('el de adelante: el que lo esperaba ya no espera a nadie y empieza hoy; el de atrás se recorre', async () => {
    const { a, b, c } = await filaDeTres();
    await anular(a);
    expect(await fechasDe(b)).toEqual({ startsOn: HOY, expiresOn: '2026-11-25', followsId: null });
    expect(await fechasDe(c)).toEqual({ startsOn: '2026-11-26', expiresOn: '2026-12-26', followsId: b });
    expect(await invariantesReservas(db, sofia, NOW)).toEqual([]);
  });

  it('con una reserva en pie no se anula; ya anulado, tampoco; el motivo va de 1 a 140', async () => {
    const { b, c } = await filaDeTres();
    await expect(anular(c)).rejects.toThrow(ANULAR_CON_RESERVAS);
    await anular(b);
    await expect(anular(b)).rejects.toThrow(NO_PAQUETE);
    await expect(anular('00000000-0000-4000-8000-000000000000')).rejects.toThrow(NO_PAQUETE);
    const otro = await dar('ilimitado', '2026-11-23');
    await expect(anular(otro, SISTEMA, '   ')).rejects.toThrow(/1 a 140/);
    await expect(anular(otro, SISTEMA, 'x'.repeat(141))).rejects.toThrow(/1 a 140/);
    expect(await anulacionDe(c)).toEqual([]);
  });

  it('el Ilimitado, y uno ya sin clases, dejan su movimiento `anulacion` de 0 (siempre se escribe)', async () => {
    const il = await dar('ilimitado');
    expect(await anular(il)).toEqual({ clasesQuitadas: 0 });
    expect(await anulacionDe(il)).toMatchObject([{ delta: 0 }]);
    const tres = await dar('3', '2026-11-23');
    await db.insert(creditMovement).values({ packageId: tres, studentId: sofia, delta: -3, reason: 'ajuste', actorKind: 'sistema', note: 'Prueba: sin clases' });
    expect(await anular(tres)).toEqual({ clasesQuitadas: 0 });
    expect(await anulacionDe(tres)).toMatchObject([{ delta: 0 }]);
  });

  it('quien anula desde el equipo queda anotado; su pausa en revisión queda «no aceptada» por quien anuló, no «retirada» por ella', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const doce = await dar('12');
    await db.insert(freezeRequest).values({ packageId: doce, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' });
    await anular(doce, { kind: 'equipo', id: gerencia.id }, '  Rehecha a otra alumna  ');
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, doce));
    expect(p).toMatchObject({ voidedBy: gerencia.id, voidReason: 'Rehecha a otra alumna' });
    expect(await anulacionDe(doce)).toMatchObject([{ delta: -12, actorKind: 'equipo', actorId: gerencia.id }]);
    // `retirada` es «la alumna la retiró» (2d): aquí la cerró el estudio. Sin aviso a la alumna y sin nota.
    expect(await db.select({ status: freezeRequest.status, decidedBy: freezeRequest.decidedBy, decidedAt: freezeRequest.decidedAt, teamNote: freezeRequest.teamNote }).from(freezeRequest)).toEqual([
      { status: 'no_aceptada', decidedBy: gerencia.id, decidedAt: NOW, teamNote: null },
    ]);
  });

  it('anulada por el sistema, la pausa en revisión queda sin quién; una pausa ya aceptada se queda como está (es lo que pasó)', async () => {
    const doce = await dar('12');
    const tres = await dar('3');
    await db.insert(freezeRequest).values({ packageId: doce, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' });
    await db.insert(freezeRequest).values({ packageId: tres, studentId: sofia, fromDate: '2026-12-10', toDate: '2026-12-12', reason: 'viaje', status: 'aceptada', decidedAt: NOW });
    await anular(doce);
    await anular(tres);
    const pausas = await db.select({ packageId: freezeRequest.packageId, status: freezeRequest.status, decidedBy: freezeRequest.decidedBy, liftedAt: freezeRequest.liftedAt }).from(freezeRequest);
    expect(pausas.sort((a, b) => a.status.localeCompare(b.status))).toEqual([
      { packageId: tres, status: 'aceptada', decidedBy: null, liftedAt: null },
      { packageId: doce, status: 'no_aceptada', decidedBy: null, liftedAt: null },
    ]);
  });
});

describe('invariante 8: nadie espera a un anulado', () => {
  it('una fila rota a mano (anulado sin re-enlazar, con una reserva en pie) se reporta', async () => {
    const a = await dar('12');
    const b = await dar('3');
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-25', '10:00') }, NOW);
    await db.update(studentPackage).set({ voidedAt: NOW, voidReason: 'A mano, sin anularPaqueteTx' }).where(eq(studentPackage.id, a));
    expect(await invariantesReservas(db, sofia, NOW)).toEqual(
      expect.arrayContaining(['8: reserva en pie del 2026-11-25 de un paquete anulado', `8: ${b.slice(0, 4)} espera en fila a un paquete anulado`]),
    );
  });
});
