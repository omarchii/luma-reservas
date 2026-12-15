import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { packageSale, packageType, studentPackage } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { crearPaquete, eliminarPaquete } from '@/lib/equipo/paquetes';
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
afterEach(async () => ctx?.closeExtras());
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
    expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toEqual([]);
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
    }
  });
});
