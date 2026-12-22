import { randomUUID } from 'node:crypto';
import { eq, notInArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { packageType, sale, studentPackage } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { TOPE_A_LA_VENTA, cambiarPaquete, crearPaquete, eliminarPaquete, leerPaquetes, ponerALaVenta } from '@/lib/equipo/paquetes';
import { venderEnTx, venderPaquete } from '@/lib/equipo/ventas';
import { VENDIDO_MIENTRAS } from '@/lib/panel/ajustes/paquetes';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/*
 * Crítica 1, F5: eliminar un paquete mientras alguien lo vende. Cada caso crea su paquete (nunca vendido) y su alumna. El
 * `hold` de cada caso es otra conexión que deja algo a medias: una venta sin terminar, la alumna tomada o un borrado sin
 * terminar. Lo que se pide: o se vende o se elimina, nunca las dos, y nunca «Algo salió mal» por la FK.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-12-09', '10:00');
const PRECIO = 100000;

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
// Lo que deja un caso ya no se vende: caben 10 a la venta (3c, F6) y aquí se crean más.
const DEL_ESTUDIO = ['muestra', '12', '3', 'ilimitado'];
const soloLosDelEstudio = () => ctx.db.update(packageType).set({ visible: false }).where(notInArray(packageType.key, DEL_ESTUDIO));
afterEach(async () => {
  await ctx?.closeExtras();
  await soloLosDelEstudio();
});
afterAll(async () => ctx?.stop());

const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });

/** Un paquete nuevo, que nunca se vendió, con su llave (la venta va por llave). */
async function paqueteNuevo(nombre: string) {
  const { id } = await crearPaquete(ctx.db, gerencia, { nombre, subtitulo: '', precioCents: PRECIO, clases: 5, vigenciaDias: 30, recomendado: false }, NOW);
  const [t] = await ctx.db.select({ key: packageType.key }).from(packageType).where(eq(packageType.id, id));
  return { id, key: t.key };
}
const existe = async (id: string) => (await ctx.db.select({ id: packageType.id }).from(packageType).where(eq(packageType.id, id))).length === 1;
const vendidos = async (studentId: string) => ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId));

describe('eliminar un paquete mientras se vende (crítica 1, F5)', () => {
  it('la venta va primero y no ha terminado: eliminar espera y luego no borra («Alguien acaba de comprarlo…»)', async () => {
    const p = await paqueteNuevo('Carrera venta primero');
    const studentId = await makeStudent(ctx.db, 'Valeria');
    const vio = await vioDe(ctx.db, p.key);
    const vendeSinTerminar = (tx: Tx) => venderEnTx(tx, recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
    const [r] = await overlap(vendeSinTerminar, [() => eliminarPaquete(ctx.newDb(), gerencia, { id: p.id }, NOW)]);
    expect(motivo(r)).toBe(VENDIDO_MIENTRAS);
    expect(await existe(p.id)).toBe(true);
    expect(await vendidos(studentId)).toHaveLength(1);
  });

  it('se elimina mientras la venta espera a la alumna: la venta ya no lo encuentra y no cobra nada', async () => {
    const p = await paqueteNuevo('Carrera alumna tomada');
    const studentId = await makeStudent(ctx.db, 'Renata');
    const ventaId = randomUUID();
    const vio = await vioDe(ctx.db, p.key);
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
    const eliminar = () => eliminarPaquete(ctx.db, gerencia, { id: p.id }, NOW);
    const [r] = await conCambioEnMedio<unknown>(holdStudent(studentId), [vender], eliminar, []);
    expect(motivo(r)).toBe('Ese paquete no existe.');
    expect(await existe(p.id)).toBe(false);
    expect(await vendidos(studentId)).toEqual([]);
    expect(await ctx.db.select().from(sale).where(eq(sale.id, ventaId))).toEqual([]);
  });

  it('el borrado va a medias cuando la venta lo lee: la venta espera y dice «Ese paquete no existe.», no choca con la FK', async () => {
    const p = await paqueteNuevo('Carrera borrado a medias');
    const studentId = await makeStudent(ctx.db, 'Julieta');
    const vio = await vioDe(ctx.db, p.key);
    const borraSinTerminar = (tx: Tx) => tx.delete(packageType).where(eq(packageType.id, p.id));
    const [r] = await overlap(borraSinTerminar, [() => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW)]);
    expect(motivo(r)).toBe('Ese paquete no existe.');
    expect(await existe(p.id)).toBe(false);
    expect(await vendidos(studentId)).toEqual([]);
  });

  it('en carrera libre: o se vende o se elimina, nunca las dos y nunca un error de la base', async () => {
    for (let i = 0; i < 8; i++) {
      const p = await paqueteNuevo(`Carrera libre ${i}`);
      const studentId = await makeStudent(ctx.db, `Libre ${i}`);
      const vio = await vioDe(ctx.db, p.key);
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId: randomUUID(), typeKey: p.key, vio, pago: efectivo(PRECIO) }, NOW);
      const eliminar = () => eliminarPaquete(ctx.newDb(), gerencia, { id: p.id }, NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, eliminar] : [eliminar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      const borrado = r[ops.indexOf(eliminar)];
      expect([venta.status, borrado.status].filter((s) => s === 'fulfilled')).toHaveLength(1);
      if (venta.status === 'fulfilled') {
        expect(motivo(borrado)).toBe(VENDIDO_MIENTRAS);
        expect(await existe(p.id)).toBe(true);
      } else {
        expect(motivo(venta)).toMatch(/^Ese paquete (no existe|ya no se vende)\.$/);
        expect(await existe(p.id)).toBe(false);
        expect(await vendidos(studentId)).toEqual([]);
      }
      await ctx.closeExtras();
      await soloLosDelEstudio();
    }
  });
});

describe('el tope de 10 a la venta, entre dos personas (3c, F6)', () => {
  const datos = (nombre: string) => ({ nombre, subtitulo: '', precioCents: PRECIO, clases: 5, vigenciaDias: 30, recomendado: false });
  const aLaVenta = async () => (await ctx.db.select({ id: packageType.id }).from(packageType).where(eq(packageType.visible, true))).length;
  const candado = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:paquetes'))`);
  const dejar = async (n: number, caso: string) => {
    for (let i = await aLaVenta(); i < n; i++) await crearPaquete(ctx.db, gerencia, datos(`${caso} ${i}`), NOW);
    expect(await aLaVenta()).toBe(n);
  };

  it('con nueve, dos crean a la vez: entra uno solo', async () => {
    await dejar(9, 'Nueve A');
    const r = await overlap(candado, [() => crearPaquete(ctx.newDb(), gerencia, datos('El diez'), NOW), () => crearPaquete(ctx.newDb(), gerencia, datos('El once'), NOW)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.map(motivo).filter(Boolean)).toEqual([TOPE_A_LA_VENTA]);
    expect(await aLaVenta()).toBe(10);
  });

  it('con nueve, los tres caminos a la vez: entra uno solo', async () => {
    const a = await paqueteNuevo('Camino vender');
    const b = await paqueteNuevo('Camino cambiar');
    await soloLosDelEstudio();
    await dejar(9, 'Nueve B');
    const { paquetes } = await leerPaquetes(ctx.db, gerencia, NOW);
    const marca = (id: string) => paquetes.find((p) => p.id === id)!.marca;
    const r = await overlap<unknown>(candado, [
      () => ponerALaVenta(ctx.newDb(), gerencia, { id: a.id, aLaVenta: true, marca: marca(a.id) }, NOW),
      () => cambiarPaquete(ctx.newDb(), gerencia, { ...datos('Camino cambiar'), id: b.id, marca: marca(b.id), aLaVenta: true }, NOW),
      () => crearPaquete(ctx.newDb(), gerencia, datos('Camino crear'), NOW),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.map(motivo).filter(Boolean)).toEqual([TOPE_A_LA_VENTA, TOPE_A_LA_VENTA]);
    expect(await aLaVenta()).toBe(10);
  });
});
