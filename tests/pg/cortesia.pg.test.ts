import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cortesiaVista, creditMovement, packageType, sale, saleLine, studentPackage } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { venderPaquete } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';

/*
 * «Te regalamos clases» (G1, T17) con Postgres real: qué cortesías salen en la hoja y cómo se marcan vistas en
 * `cortesia_vista`. Los disparadores de esa tabla (solo de agregar, solo cortesías de su alumna) los prueba la migración
 * (`migracion-0028.pg.test.ts`); aquí, lo que hace el servicio con los ids que llegan del aparato.
 */

vi.mock('server-only', () => ({}));
const { cortesiasSinVer, marcarCortesiasVistas } = await import('@/lib/alumna/cortesia');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let tipoTres: string;
const NOW = at('2026-12-15', '10:00');
const HOY = '2026-12-15';

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db); // paquetes muestra, 12, 3 e ilimitado
  gerencia = await makeEquipo(ctx.db, 'duena');
  [{ id: tipoTres }] = await ctx.db.select({ id: packageType.id }).from(packageType).where(eq(packageType.key, '3'));
});
afterAll(async () => ctx?.stop());

const regalar = async (studentId: string, typeKey: string, now = NOW) =>
  (await venderPaquete(ctx.db, gerencia, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: true } }, now)).ventaId;
const vender = async (studentId: string, typeKey: string) => {
  const [{ precio }] = await ctx.db.select({ precio: packageType.priceCents }).from(packageType).where(eq(packageType.key, typeKey));
  return (
    await venderPaquete(
      ctx.db,
      gerencia,
      { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] } },
      NOW,
    )
  ).ventaId;
};
const vistas = (saleId: string) => ctx.db.select().from(cortesiaVista).where(eq(cortesiaVista.saleId, saleId));

describe('las cortesías que no ha visto (G1)', () => {
  it('solo las suyas, sin ver, con sus clases y su último día; no las pagadas, ni las de otra, ni Ilimitado, ni vencidas', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    // La vencida, primero: dada después, esperaría en fila detrás de las de hoy (regla 1) y vencería más tarde.
    await regalar(sofia, '3', at('2026-09-01', '10:00'));
    const doce = await regalar(sofia, '12');
    await vender(sofia, '3');
    await regalar(ana, '3');
    await regalar(sofia, 'ilimitado'); // sin dibujo: «Choques», 10
    const r = await cortesiasSinVer(ctx.db, sofia, HOY);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ saleId: doce, clases: 12 });
    expect(r[0].vence >= HOY).toBe(true);
  });

  it('dos regalos: los dos, en el orden en que se dieron', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const primero = await regalar(sofia, '12', at('2026-12-14', '10:00'));
    const segundo = await regalar(sofia, '3');
    expect((await cortesiasSinVer(ctx.db, sofia, HOY)).map((x) => [x.saleId, x.clases])).toEqual([
      [primero, 12],
      [segundo, 3],
    ]);
  });

  it('marcarlas: dejan de salir, solo las suyas y solo cortesías; una segunda vez no cambia la fecha', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    const suya = await regalar(sofia, '12');
    const pagada = await vender(sofia, '3');
    const deAna = await regalar(ana, '12');
    // Los ids llegan del aparato: la de Ana y la pagada no cuentan (ni truenan: el disparador las rechazaría).
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [suya, deAna, pagada] }, NOW)).toBe(1);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    expect((await cortesiasSinVer(ctx.db, ana, HOY)).map((x) => x.saleId)).toEqual([deAna]);
    expect(await vistas(suya)).toEqual([{ saleId: suya, studentId: sofia, seenAt: NOW }]);
    expect(await vistas(deAna)).toEqual([]);
    expect(await vistas(pagada)).toEqual([]);
    // Otra vez (otra pestaña, o la hoja que se cerró dos veces): no truena, no duplica y no cambia la fecha.
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [suya, suya] }, at('2026-12-16', '10:00'))).toBe(0);
    expect(await vistas(suya)).toEqual([{ saleId: suya, studentId: sofia, seenAt: NOW }]);
  });

  it('solo ids de otra o de ventas pagadas: no marca nada', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    const deAna = await regalar(ana, '12');
    const pagada = await vender(sofia, '3');
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [deAna, pagada, randomUUID()] }, NOW)).toBe(0);
    expect(await vistas(deAna)).toEqual([]);
  });

  it('con más de 20 sin ver: salen las 20 más viejas, se marcan de una vez y las demás salen la vez siguiente', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    // Ventas directas (sin pasar por el panel): 22 cortesías de una clase, una por minuto, cada una con su alta (la hoja dice
    // lo que le queda, el saldo del paquete).
    const ids: string[] = [];
    for (let i = 0; i < 22; i++) {
      const [{ id: packageId }] = await ctx.db.insert(studentPackage).values({ studentId: sofia, typeId: tipoTres, name: 'Clase', classes: 1, startsOn: HOY, expiresOn: '2027-01-14', validityDays: 30, origin: 'recepcion' }).returning({ id: studentPackage.id });
      await ctx.db.insert(creditMovement).values({ packageId, studentId: sofia, delta: 1, reason: 'alta', actorKind: 'sistema' });
      const id = randomUUID();
      const cuando = new Date(NOW.getTime() + i * 60_000);
      await ctx.db.transaction(async (tx) => {
        await tx.insert(sale).values({ id, studentId: sofia, channel: 'caja', status: 'pagada', listTotalCents: 0, discountCents: 0, totalCents: 0, cortesia: true, createdAt: cuando, paidAt: cuando });
        await tx.insert(saleLine).values({
          saleId: id, position: 1, kind: 'paquete', packageTypeId: tipoTres, name: 'Clase', classes: 1, validityDays: 30, isTrial: false,
          listPriceCents: 0, discountCents: 0, totalCents: 0, cortesia: true, packageId,
        });
      });
      ids.push(id);
    }
    const primera = await cortesiasSinVer(ctx.db, sofia, HOY);
    expect(primera.map((x) => x.saleId)).toEqual(ids.slice(0, 20));
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: primera.map((x) => x.saleId) }, NOW)).toBe(20);
    expect((await cortesiasSinVer(ctx.db, sofia, HOY)).map((x) => x.saleId)).toEqual(ids.slice(20));
  });

  it('dos pestañas a la vez: las dos terminan bien y queda marcada una vez', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const id = await regalar(sofia, '12');
    const r = await Promise.all([marcarCortesiasVistas(ctx.newDb(), sofia, { ids: [id] }, NOW), marcarCortesiasVistas(ctx.newDb(), sofia, { ids: [id] }, NOW)]);
    expect(r.sort()).toEqual([0, 1]);
    expect(await vistas(id)).toHaveLength(1);
  });

  it('ids que no son de venta: «No encontramos ese regalo.»', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await expect(marcarCortesiasVistas(ctx.db, sofia, { ids: ['no-es-uuid'] }, NOW)).rejects.toThrow('No encontramos ese regalo.');
    await expect(marcarCortesiasVistas(ctx.db, sofia, { ids: [] }, NOW)).rejects.toThrow('No encontramos ese regalo.');
    await expect(marcarCortesiasVistas(ctx.db, sofia, null, NOW)).rejects.toThrow();
  });

  it('un regalo cuyo paquete se anuló ya no sale (3a: un anulado no cuenta)', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const id = await regalar(sofia, '12');
    const [l] = await ctx.db.select({ packageId: saleLine.packageId }).from(saleLine).where(eq(saleLine.saleId, id));
    await ctx.db.update(studentPackage).set({ voidedAt: NOW, voidReason: 'Prueba' }).where(eq(studentPackage.id, l.packageId!));
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
  });
});
