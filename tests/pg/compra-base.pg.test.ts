import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { paymentHold } from '@/db/schema';
import { makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { codigoDe, intento, lugarDePrueba, mensajeDe, tipoId, ventaDePrueba } from '../helpers/dinero-filas';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/*
 * G1 del 3b con Postgres real: los dos únicos parciales de `payment_hold` frenan a dos a la vez aunque nadie haya bloqueado
 * la clase (la red de la base debajo de `src/lib/compra/lugar.ts`, carrera 12 de la spec 3b §17). Quien aparta primero
 * tiene su fila sin confirmar; las otras esperan en el índice y, al confirmar, fallan con 23505.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let clase: string;
let tipo: string;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  clase = await makeClass(ctx.db, studio, '2026-12-22', '09:00');
  tipo = await tipoId(ctx.db, '12');
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

/** Una alumna con su venta en línea abierta, ya guardada. */
async function compradora(nombre: string) {
  const studentId = await makeStudent(ctx.db, nombre);
  const { saleId } = await ctx.db.transaction((tx) => ventaDePrueba(tx, { studentId, typeId: tipo, status: 'abierta' }));
  return { studentId, saleId };
}

describe('los lugares apartados con dos a la vez (spec 3b §17, carrera 12)', () => {
  it('tres alumnas apartan el mismo reformer: solo queda la primera', async () => {
    const [a, b, c] = [await compradora('Ana'), await compradora('Bety'), await compradora('Cris')];
    const r1 = studio.reformers[0].id;
    const r = await overlap((tx) => lugarDePrueba(tx, { ...a, classId: clase, reformerId: r1 }), [
      () => ctx.newDb().transaction((tx) => lugarDePrueba(tx, { ...b, classId: clase, reformerId: r1 })),
      () => ctx.newDb().transaction((tx) => lugarDePrueba(tx, { ...c, classId: clase, reformerId: r1 })),
    ]);
    for (const x of r) {
      expect(codigoDe(reason(x))).toBe('23505');
      expect(mensajeDe(reason(x))).toContain('payment_hold_lugar_idx');
    }
    const filas = await ctx.db.select().from(paymentHold).where(eq(paymentHold.classId, clase));
    expect(filas.filter((f) => f.status === 'apartado').map((f) => f.studentId)).toEqual([a.studentId]);
  });

  it('la misma alumna aparta dos reformers a la vez: solo uno', async () => {
    const d = await compradora('Dani');
    const otra = await makeClass(ctx.db, studio, '2026-12-22', '19:00');
    const r = await overlap((tx) => lugarDePrueba(tx, { ...d, classId: otra, reformerId: studio.reformers[1].id }), [
      () => ctx.newDb().transaction((tx) => lugarDePrueba(tx, { ...d, classId: clase, reformerId: studio.reformers[2].id })),
    ]);
    expect(codigoDe(reason(r[0]))).toBe('23505');
    expect(mensajeDe(reason(r[0]))).toContain('payment_hold_alumna_idx');
  });
});

/*
 * TRUNCATE no pasa por los disparadores de cada fila (`*_no_borrar`): las dos tablas nuevas llevan el suyo por sentencia
 * (`payment_hold_no_vaciar`, `payment_attempt_no_vaciar`), como las del 3a en tests/pg/dinero-base.pg.test.ts. En `intento`,
 * que siempre se deshace: si la base lo dejara, la prueba falla sin vaciar nada.
 */
describe('las tablas de la compra tampoco se vacían con TRUNCATE (spec 3b §13)', () => {
  it.each(['payment_hold', 'payment_attempt'])('%s', async (tabla) => {
    const err = await intento(ctx.db, async () => null, (tx) => tx.execute(sql.raw(`truncate "${tabla}"`)));
    expect(err, 'Se esperaba que la base lo rechazara, y lo dejó').not.toBeNull();
    expect(codigoDe(err)).toBe('P0001');
    expect(mensajeDe(err)).toContain(`El dinero no se borra (${tabla}).`);
  });
});
