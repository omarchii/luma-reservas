import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { cashMovement, packageType, sale } from '@/db/schema';
import { MUESTRA_UNA_VEZ, grantPackage } from '@/lib/booking/packages';
import { candadoCaja } from '@/lib/dinero/candados';
import type { Equipo } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { darDeAltaConPaquete, venderPaquete } from '@/lib/equipo/ventas';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/*
 * Caja primero (spec del dinero, §9 y §17): vender, dar de alta con paquete y «Llegó sin reserva» con venta toman el
 * candado de caja compartido antes que la clase; el corte (3d) lo toma exclusivo. Aquí el corte lo hace otra conexión.
 */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { conCambioEnMedio, lockWaiters, overlap } = overlapTools(() => ctx);
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
const corte = (tx: Tx) => candadoCaja(tx, 'exclusivo');

describe('las tres entradas que venden toman la caja', () => {
  it('con un corte en curso, las tres esperan; al terminar el corte, las tres se guardan con su cobro', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Caja');
    const bea = await makeStudent(ctx.db, 'Bea Caja');
    const cls = await makeClass(ctx.db, studio, '2026-11-23', '18:00');
    const vio = await vioDe(ctx.db, '12');
    const ventas = [randomUUID(), randomUUID(), randomUUID()];
    const nueva = datosSchema.parse({ name: 'Cora', lastName: 'Caja', phone: '9981115540', email: 'cora.caja@correo.mx' });
    const r = await overlap<unknown>(corte, [
      () => venderPaquete(ctx.newDb(), recepcion, { studentId: ana, ventaId: ventas[0], typeKey: '12', vio, pago: efectivo(210000) }, NOW),
      () => darDeAltaConPaquete(ctx.newDb(), recepcion, { datos: nueva, paquete: { ventaId: ventas[1], typeKey: '12', vio, pago: efectivo(210000) } }, NOW),
      () =>
        recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { studentId: bea }, paquete: { ventaId: ventas[2], typeKey: '12', vio, pago: efectivo(210000) }, llegada: true }, at('2026-11-23', '18:05')),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    for (const id of ventas) {
      expect(await ctx.db.select().from(sale).where(eq(sale.id, id))).toHaveLength(1);
      expect(await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, id))).toHaveLength(1);
    }
  });

  it('«Llegó sin reserva» con venta espera la caja antes de tomar la clase: otra llegada sin venta a esa clase no se traba con el corte', async () => {
    const fer = await makeStudent(ctx.db, 'Fer Caja');
    const gina = await makeStudent(ctx.db, 'Gina Caja');
    await grantPackage(ctx.db, SISTEMA, { studentId: gina, typeKey: '12' }, NOW);
    const cls = await makeClass(ctx.db, studio, '2026-11-23', '20:00');
    const vio = await vioDe(ctx.db, '12');
    const llega = at('2026-11-23', '20:05');
    let soltar!: () => void;
    const puerta = new Promise<void>((res) => (soltar = res));
    let tomado!: () => void;
    const tomada = new Promise<void>((res) => (tomado = res));
    const enCorte = ctx.newDb().transaction(async (tx) => {
      await corte(tx);
      tomado();
      await puerta;
    });
    await tomada;
    let conVenta: Promise<unknown> | undefined;
    try {
      conVenta = recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { studentId: fer }, paquete: { ventaId: randomUUID(), typeKey: '12', vio, pago: efectivo(210000) }, llegada: true }, llega).then(
        () => 'ok',
        (err: unknown) => err,
      );
      await lockWaiters(1);
      // Con la caja después de la clase, la llegada con venta tendría la clase tomada mientras espera al corte, y esta se trabaría.
      const sinVenta = recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { studentId: gina }, llegada: true }, llega);
      const trabada = new Promise<'trabada'>((res) => setTimeout(() => res('trabada'), 5_000));
      const r = await Promise.race([sinVenta, trabada]);
      expect(r).not.toBe('trabada');
      expect(r).toMatchObject({ studentId: gina, venta: null });
    } finally {
      soltar();
      await enCorte;
    }
    expect(await conVenta).toBe('ok');
  });

  it('reservarle sin venta no toma la caja: no espera al corte', async () => {
    const dana = await makeStudent(ctx.db, 'Dana Caja');
    await grantPackage(ctx.db, SISTEMA, { studentId: dana, typeKey: '12' }, NOW);
    const cls = await makeClass(ctx.db, studio, '2026-11-24', '08:00');
    let soltar!: () => void;
    const puerta = new Promise<void>((res) => (soltar = res));
    let tomado!: () => void;
    const tomada = new Promise<void>((res) => (tomado = res));
    const enCorte = ctx.newDb().transaction(async (tx) => {
      await corte(tx);
      tomado();
      await puerta;
    });
    await tomada;
    try {
      const r = await recibirAlumna(ctx.newDb(), recepcion, { classId: cls, alumna: { studentId: dana }, llegada: false }, NOW);
      expect(r.venta).toBeNull();
    } finally {
      soltar();
      await enCorte;
    }
  });
});

describe('el orden de los errores es el del 2 (revisión del dinero, 7)', () => {
  it('la muestra ya tomada se dice antes que «ya no se vende», aunque la oculten mientras la venta espera a la alumna', async () => {
    const eva = await makeStudent(ctx.db, 'Eva Caja');
    await grantPackage(ctx.db, SISTEMA, { studentId: eva, typeKey: 'muestra' }, NOW);
    const [m] = await ctx.db.select().from(packageType).where(eq(packageType.key, 'muestra'));
    const vio = await vioDe(ctx.db, 'muestra');
    try {
      const [r] = await conCambioEnMedio(
        holdStudent(eva),
        [() => venderPaquete(ctx.newDb(), recepcion, { studentId: eva, ventaId: randomUUID(), typeKey: 'muestra', vio, pago: efectivo(m.priceCents) }, NOW)],
        () => ctx.db.update(packageType).set({ visible: false }).where(eq(packageType.key, 'muestra')),
        [],
      );
      // En el 2, `grantPackageTx` revisaba la muestra antes de que la venta volviera a mirar si se vende.
      expect(reason(r)).toMatchObject({ message: MUESTRA_UNA_VEZ });
    } finally {
      await ctx.db.update(packageType).set({ visible: true }).where(eq(packageType.key, 'muestra'));
    }
  });
});
