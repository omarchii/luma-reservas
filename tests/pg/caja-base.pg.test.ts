import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { cashMovement, cashMovementCheck, cortesiaVista, creditMovement, receipt, receiptEmail, ventaVista } from '@/db/schema';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { darDeAltaConPaquete, venderPaquete, type PaqueteAVender } from '@/lib/equipo/ventas';
import { at, makeClass, makeStudent, makeStudio } from '../helpers/booking';
import { ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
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

  it('el dinero de un día y la venta que otra reemplazó se buscan por su índice', async () => {
    const plan = (consulta: string) =>
      ctx.db.transaction(async (tx) => {
        // Con pocas filas siempre conviene leer la tabla entera: sin esa salida se ve si el índice sirve para la consulta.
        await tx.execute(sql`set local enable_seqscan = off`);
        return (await tx.execute<{ 'QUERY PLAN': string }>(sql.raw(`explain ${consulta}`))).rows.map((x) => x['QUERY PLAN']).join('\n');
      });
    // La forma de `movimientosDelDia` (caja/movimientos.ts) y la de «Estaba a nombre de…» (caja/dia.ts).
    expect(await plan(`select * from cash_movement where kind in ('cobro', 'cobro_anulado', 'devolucion') and created_at >= '2026-11-23' and created_at < '2026-11-24' order by created_at, id`)).toContain('cash_movement_created_idx');
    expect(await plan(`select id from sale where replaced_by = '${randomUUID()}'`)).toContain('sale_replaced_idx');
  });

  it('en el mismo lote, otra migración puede tocar sale después (I6: sin revisiones pendientes)', async () => {
    const con = carpetaHastaCon('caja-3c', ['ALTER TABLE "sale" ADD COLUMN "prueba_i6" text;']);
    carpetas.push(con);
    const db = await baseCon('lote_3c', con);
    const r = await db.execute<{ n: number }>(sql`select count(*)::int as n from information_schema.columns where table_name = 'sale' and column_name = 'prueba_i6'`);
    expect(r.rows[0].n).toBe(1);
  });
});

describe('una venta a medio guardar cuando empieza la migración caja-3c', () => {
  /** Espera a que haya `n` conexiones de `base` detenidas por un candado: ninguna prueba depende de cuánto tarda nada. */
  async function esperanCandado(base: string, n: number) {
    const hasta = Date.now() + 15_000;
    for (;;) {
      const r = await ctx.db.execute<{ n: number }>(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = ${base}`);
      if (r.rows[0].n >= n) return;
      if (Date.now() > hasta) throw new Error(`En ${base} no llegaron ${n} a esperar un candado`);
      await new Promise((listo) => setTimeout(listo, 25));
    }
  }
  const conexion = (base: string) => {
    const db = createDb(ctx.url.replace(/\/luma$/, `/${base}`));
    bases.push(db);
    return db;
  };
  /** Los candados de aviso que alguien espera en `base`. */
  const avisosEnEspera = async (base: string) =>
    (
      await ctx.db.execute<{ mode: string }>(sql`
        select l.mode from pg_locks l join pg_stat_activity a on a.pid = l.pid
         where a.datname = ${base} and not l.granted and l.locktype = 'advisory'`)
    ).rows.map((x) => x.mode);
  async function antesDeLa3c(nombre: string) {
    const antes = carpetaAntesDe('caja-3c');
    carpetas.push(antes);
    const db = await baseCon(nombre, antes);
    const studio = await makeStudio(db);
    const ana = await makeStudent(db, 'Ana Carrera');
    const e = await makeEquipo(db, 'recepcion');
    const [t] = (await db.execute<{ c: number; v: number; p: number }>(sql`select classes as c, validity_days as v, price_cents as p from package_type where key = '12'`)).rows;
    const paquete: PaqueteAVender = {
      ventaId: randomUUID(), typeKey: '12', vio: { clases: t.c, vigenciaDias: t.v },
      pago: { cortesia: false, precioVisto: t.p, pagos: [{ method: 'efectivo', amountCents: t.p }] },
    };
    return { db, studio, ana, e, paquete };
  }
  type Base = Awaited<ReturnType<typeof antesDeLa3c>>;
  const NUEVA = datosSchema.parse({ name: 'Nora', lastName: 'Paz', phone: '9981115530', email: 'nora@prueba.mx' });
  // Dónde se detiene cada venta: otra conexión le ocupa algo que la migración no toca.
  const YA_ESCRIBIO_SALE = sql`lock table payment in share mode`;
  const ANTES_DE_SALE = sql`select 1 from package_type where key = '12' for update`;

  it.each([
    ['vender, con sale ya escrita y sin llegar a credit_movement', 'carrera_vender', YA_ESCRIBIO_SALE, (b: Base, db: Db) => venderPaquete(db, b.e, { studentId: b.ana, ...b.paquete }, NOW)],
    ['alta con paquete, con la alumna ya dada de alta', 'carrera_alta', ANTES_DE_SALE, (b: Base, db: Db) => darDeAltaConPaquete(db, b.e, { datos: NUEVA, paquete: b.paquete }, NOW)],
    [
      '«Llegó sin reserva», que ya leyó credit_movement y no ha escrito sale', 'carrera_llego', ANTES_DE_SALE,
      async (b: Base, db: Db) => {
        // Con un paquete ya gastado: sin ninguno, no se lee credit_movement.
        const v = await ventaDeCajaDePrueba(b.db, { studentId: b.ana, typeKey: '3', now: NOW });
        await b.db.insert(creditMovement).values({ packageId: v.packageId, studentId: b.ana, delta: -3, reason: 'ajuste', actorKind: 'sistema' });
        return recibirAlumna(db, b.e, { classId: await makeClass(b.db, b.studio, '2026-11-23', '18:00'), alumna: { studentId: b.ana }, paquete: b.paquete, llegada: true }, NOW);
      },
    ],
  ])('%s: la migración la espera entera, sin abrazo mortal', async (_, nombre, ocupa, vender) => {
    const b = await antesDeLa3c(nombre);
    let soltar!: () => void;
    const suelta = new Promise<void>((listo) => (soltar = listo));
    let ocupado!: () => void;
    const yaOcupado = new Promise<void>((listo) => (ocupado = listo));
    const sostiene = conexion(nombre).transaction(async (tx) => {
      await tx.execute(ocupa);
      ocupado();
      await suelta;
    });
    await yaOcupado;
    const venta = error(vender(b, conexion(nombre)));
    let migrando!: Promise<string>;
    // Si algo no llega a esperar, se suelta igual: ninguna transacción se queda abierta y afterAll cierra.
    try {
      await esperanCandado(nombre, 1);
      migrando = error(migrate(b.db, { migrationsFolder: CARPETA_MIGRACIONES }));
      await esperanCandado(nombre, 2);
      // Espera en la caja, antes de tomar ninguna tabla: así no puede haber abrazo mortal con la venta.
      expect(await avisosEnEspera(nombre)).toEqual(['ExclusiveLock']);
    } finally {
      soltar();
    }
    await sostiene;
    const fin = { venta: await venta, migracion: await migrando };
    expect(fin).toEqual({ venta: 'pasó', migracion: 'pasó' });
    // La venta terminó antes que la migración: quedó marcada vista, como las de antes (D17).
    expect((await b.db.select({ id: ventaVista.saleId }).from(ventaVista)).map((x) => x.id)).toContain(b.paquete.ventaId);
  });

  it('un cobro en línea que ya escribió sale (no toma la caja): la migración lo espera en sale, sin tener credit_movement', async () => {
    const { db, ana } = await antesDeLa3c('carrera_linea');
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', now: NOW });
    let escribio!: () => void;
    const yaEscribio = new Promise<void>((listo) => (escribio = listo));
    let seguir!: () => void;
    const sigue = new Promise<void>((listo) => (seguir = listo));
    // El orden de `cobroPagadoTx` y su entrega: la alumna, el pago, la venta, y luego el movimiento de clases y el recibo.
    const cobro = error(
      conexion('carrera_linea').transaction(async (tx) => {
        await tx.execute(sql`select id from student where id = ${ana} for no key update`);
        await tx.execute(sql`update sale set status = status where id = ${v.saleId}`);
        escribio();
        await sigue;
        await tx.insert(creditMovement).values({ packageId: v.packageId, studentId: ana, delta: 0, reason: 'ajuste', actorKind: 'sistema' });
        await tx.execute(sql`lock table receipt in row exclusive mode`);
      }),
    );
    await yaEscribio;
    const migrando = error(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES }));
    try {
      await esperanCandado('carrera_linea', 1);
    } finally {
      seguir();
    }
    const fin = { cobro: await cobro, migracion: await migrando };
    expect(fin).toEqual({ cobro: 'pasó', migracion: 'pasó' });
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
