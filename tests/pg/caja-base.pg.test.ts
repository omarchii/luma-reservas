import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { cashMovement, cashMovementCheck, cortesiaVista, creditMovement, receipt, receiptEmail, ventaVista } from '@/db/schema';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { CARPETA_MIGRACIONES, carpetaAntesDe, carpetaHastaCon } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * La migración `caja-3c`: las marcas del cuadre, los correos del recibo y las ventas ya vistas. La base con datos parte de
 * justo antes de ella, por su nombre: el número cambia con lo que se una antes.
 */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-11-23', '10:00');
const carpetas: string[] = [];
const bases: Db[] = [];

beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => {
  await Promise.allSettled(bases.map((d) => closeDb(d)));
  await ctx?.stop();
  for (const c of carpetas) rmSync(c, { recursive: true, force: true });
});

const error = (p: Promise<unknown>) =>
  p.then(
    () => 'pasó',
    (e: { cause?: { message?: string }; message?: string }) => e.cause?.message ?? e.message ?? String(e),
  );

/** Otra base en el mismo Postgres, con las migraciones de `carpeta`. */
async function baseCon(nombre: string, carpeta: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database ${nombre}`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  bases.push(db);
  await migrate(db, { migrationsFolder: carpeta });
  return db;
}

describe('la migración caja-3c', () => {
  it('marca vistas las ventas de caja que ya existían, y solo esas', async () => {
    const antes = carpetaAntesDe('caja-3c');
    carpetas.push(antes);
    const db = await baseCon('antes_3c', antes);
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana Antes');
    const vieja = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', now: NOW });
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect((await db.select({ id: ventaVista.saleId }).from(ventaVista)).map((x) => x.id)).toEqual([vieja.saleId]);
    const nueva = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: NOW });
    expect(await db.select().from(ventaVista).where(eq(ventaVista.saleId, nueva.saleId))).toEqual([]);
  });

  it('las cortesías Ilimitadas de antes cuentan como vistas, sin tocar las que ya tenían marca ni las de clases (D17)', async () => {
    const antes = carpetaAntesDe('caja-3c');
    carpetas.push(antes);
    const db = await baseCon('cortesias_3c', antes);
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana Regalo');
    const regalo = async (typeKey: string) => (await ventaDeCajaDePrueba(db, { studentId: ana, typeKey, cortesia: true, now: NOW })).saleId;
    const [sinMarca, conMarca, deClases] = [await regalo('ilimitado'), await regalo('ilimitado'), await regalo('3')];
    await db.insert(cortesiaVista).values({ saleId: conMarca, studentId: ana, seenAt: NOW });
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    const marcas = new Map((await db.select().from(cortesiaVista)).map((x) => [x.saleId, x]));
    expect([...marcas.keys()].sort()).toEqual([sinMarca, conMarca].sort());
    expect(marcas.get(sinMarca)?.studentId).toBe(ana);
    expect(marcas.get(conMarca)?.seenAt).toEqual(NOW); // la que ya tenía marca se queda con su fecha
    expect(marcas.has(deClases)).toBe(false); // su hoja «Te regalamos» le sigue saliendo
    const nueva = await regalo('ilimitado');
    expect(await db.select().from(cortesiaVista).where(eq(cortesiaVista.saleId, nueva))).toEqual([]);
  });

  it('en el mismo lote, otra migración puede tocar sale después (I6: sin revisiones pendientes)', async () => {
    const con = carpetaHastaCon('caja-3c', ['ALTER TABLE "sale" ADD COLUMN "prueba_i6" text;']);
    carpetas.push(con);
    const db = await baseCon('lote_3c', con);
    const r = await db.execute<{ n: number }>(sql`select count(*)::int as n from information_schema.columns where table_name = 'sale' and column_name = 'prueba_i6'`);
    expect(r.rows[0].n).toBe(1);
  });
});

describe('lo que cuidan las tablas nuevas', () => {
  it('la marca del cuadre va una vez por movimiento y se puede quitar; el correo no cambia de destino; la venta vista no se quita', async () => {
    await makeStudio(ctx.db);
    const ana = await makeStudent(ctx.db, 'Ana Base');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    const [m] = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, v.saleId));
    await ctx.db.insert(cashMovementCheck).values({ movementId: m.id, checkedBy: 'gerencia', checkedAt: NOW });
    expect(await error(ctx.db.insert(cashMovementCheck).values({ movementId: m.id, checkedBy: 'otra', checkedAt: NOW }))).toContain('cash_movement_check_pkey');
    await ctx.db.delete(cashMovementCheck).where(eq(cashMovementCheck.movementId, m.id));

    const [r] = await ctx.db.select({ id: receipt.id }).from(receipt).where(eq(receipt.saleId, v.saleId));
    const envio = randomUUID();
    await ctx.db.insert(receiptEmail).values({ id: envio, receiptId: r.id, toEmail: 'ana@prueba.mx', sentBy: 'recepcion', createdAt: NOW });
    await ctx.db.update(receiptEmail).set({ sentAt: NOW }).where(eq(receiptEmail.id, envio));
    expect(await error(ctx.db.update(receiptEmail).set({ toEmail: 'otra@prueba.mx' }).where(eq(receiptEmail.id, envio)))).toBe('El correo de un recibo no se edita: solo se anota cómo salió.');
    expect(await error(ctx.db.delete(receiptEmail).where(eq(receiptEmail.id, envio)))).toBe('El dinero no se borra (receipt_email).');

    const bea = await makeStudent(ctx.db, 'Bea Base');
    expect(await error(ctx.db.insert(ventaVista).values({ saleId: v.saleId, studentId: bea, seenAt: NOW }))).toBe('Solo se marca vista una venta de caja, con su misma alumna');
    await ctx.db.insert(ventaVista).values({ saleId: v.saleId, studentId: ana, seenAt: NOW });
    expect(await error(ctx.db.delete(ventaVista).where(eq(ventaVista.saleId, v.saleId)))).toBe('Las ventas vistas no se editan ni se borran');
  });

  it('«cambio_paquete» es una razón de un movimiento de clases; una inventada, no', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Razón');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: NOW });
    const mov = (reason: string) => ctx.db.insert(creditMovement).values({ packageId: v.packageId, studentId: ana, delta: 0, reason, actorKind: 'sistema' });
    await mov('cambio_paquete');
    expect(await error(mov('otra_cosa'))).toContain('credit_movement_reason_check');
  });
});
