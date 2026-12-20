import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, classSession, payment, sale, saleLine, student, studentNotification } from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { cuadrar } from '@/lib/acuity/cuadre';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, correosDeLosDatos } from '@/lib/acuity/plan';
import { book } from '@/lib/booking/book';
import { ClassFullError } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity } from '../helpers/acuity';
import { SISTEMA, alumna, at, idDeAlumna } from '../helpers/booking';
import { tipoId } from '../helpers/dinero-filas';
import { startRealPostgres, type RealPostgres } from './helpers';

/*
 * La corrida real del importador con Postgres de verdad (plan, T9 paso 2; spec §10.2, paso 3): mientras `aplicarPlan`
 * tiene sus candados (clases, luego alumnas), dos reservas de la app llegan a clases del plan. Esperan y luego entran o
 * dan `ClassFullError`, según quede lugar, sin abrazo mortal (40P01) y con el cuadre en orden. Datos inventados.
 *
 * La de Eva llega con las clases ya bloqueadas y antes de que la corrida bloquee a las alumnas (`entreCandados`): la app
 * bloquea la clase y luego a la alumna, así que espera en la clase. Si la corrida bloqueara primero a las alumnas, Eva
 * tomaría la clase y esperaría a su alumna mientras la corrida espera la clase: abrazo mortal, y la prueba falla.
 */

let ctx: RealPostgres;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const deadlocks = async () => {
  await ctx.db.execute(sql`select pg_stat_clear_snapshot()`);
  const r = await ctx.db.execute(sql`select deadlocks::int as n from pg_stat_database where datname = current_database()`);
  return (r.rows[0] as { n: number }).n;
};
/** Espera a que haya al menos `n` conexiones detenidas por un candado. */
async function esperanCandado(n: number) {
  const hasta = Date.now() + 15_000;
  for (;;) {
    const r = await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
    if ((r.rows[0] as { n: number }).n >= n) return;
    if (Date.now() > hasta) throw new Error('Las reservas no llegaron a esperar el candado');
    await sleep(25);
  }
}

describe('aplicar con Postgres real', () => {
  it('una reserva que llega a una clase del plan espera los candados y luego entra o da ClassFullError, sin abrazo mortal', async () => {
    const escena = await escenaAcuity(ctx.db);
    const datos = datosDeEscena();
    const { corte, ahora } = ESCENA;
    const foto = await fotoDeLaBase(ctx.db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora);
    const plan = armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: true });

    // Rita (de LÜMA, no está en Acuity) quiere la clase de A-3, que tiene lugar; Eva (en el plan) quiere la de A-1, que
    // se queda sin lugar con la corrida.
    const rita = idDeAlumna();
    await ctx.db.insert(student).values({ id: rita, name: 'Rita', email: 'rita@ejemplo.mx' });
    await grantPackage(ctx.db, SISTEMA, { studentId: rita, typeKey: '12' }, ahora);
    const [claseA3] = await ctx.db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, at('2027-01-05', '08:00')));
    const antes = await deadlocks();

    type Resultado = { ok: unknown } | { err: unknown };
    let deEva: Promise<Resultado> | undefined;
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let conCandados!: () => void;
    const yaLosTiene = new Promise<void>((r) => (conCandados = r));
    const corrida = aplicarPlan(
      ctx.newDb(),
      datos,
      { corte, exportHora: EXPORTADO_EL, planHash: plan.hash, planSeco: plan },
      ahora,
      {
        // Con las clases bloqueadas y las alumnas todavía no: Eva (en el plan) quiere la clase de A-1.
        entreCandados: async () => {
          if (deEva) return; // un reintento de la transacción no la vuelve a mandar
          deEva = book(ctx.newDb(), alumna(escena.eva), { studentId: escena.eva, classId: escena.claseLlenaId }, ahora).then((v) => ({ ok: v }), (e: unknown) => ({ err: e }));
          await esperanCandado(1);
        },
        conLosCandados: async () => {
          conCandados();
          await puerta;
        },
      },
    );
    await yaLosTiene;
    const deRita = book(ctx.newDb(), alumna(rita), { studentId: rita, classId: claseA3.id }, ahora).then((v) => ({ ok: v }), (e: unknown) => ({ err: e }));
    await esperanCandado(2);
    soltar();

    const r = await corrida;
    const [rRita, rEva] = await Promise.all([deRita, deEva!]);
    expect(rRita).toHaveProperty('ok');
    expect(rEva).toHaveProperty('err');
    expect((rEva as { err: unknown }).err).toBeInstanceOf(ClassFullError);

    expect(await cuadrar(ctx.db, r.runId)).toEqual([]);
    const enA3 = await ctx.db.select({ studentId: booking.studentId }).from(booking).where(eq(booking.classId, claseA3.id));
    expect(enA3.map((b) => b.studentId).sort()).toEqual([escena.eva, rita].sort());
    // Las estadísticas de Postgres se escriben al rato: se le da un segundo y medio.
    await sleep(1_500);
    expect(await deadlocks()).toBe(antes);
  });

});

describe('el cuadre dentro de la corrida, con otra conexión', () => {
  // Su propia base: la escena no se puede armar dos veces, y las tablas del dinero no se vacían.
  let ctx: RealPostgres;
  beforeAll(async () => {
    ctx = await startRealPostgres();
  });
  afterAll(async () => ctx?.stop());

  it('puntos 6 y 7 del cuadre: un aviso, una venta y un pago que otra conexión confirma durante la corrida no la detienen', async () => {
    const escena = await escenaAcuity(ctx.db);
    const datos = datosDeEscena();
    const { corte, ahora } = ESCENA;
    const foto = await fotoDeLaBase(ctx.db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora);
    const plan = armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: true });
    const typeId = await tipoId(ctx.db, '12');

    // Otra conexión, con la corrida ya escrita y antes de su cuadre: a Eva (importada, ya en LÜMA) le llegan un aviso y
    // una venta con su pago, con la hora de la base (después del inicio de la corrida), y se confirman.
    const otra = ctx.newDb();
    const r = await aplicarPlan(
      ctx.newDb(),
      datos,
      { corte, exportHora: EXPORTADO_EL, planHash: plan.hash, planSeco: plan },
      ahora,
      {
        antesDelCuadre: async () => {
          await otra.insert(studentNotification).values({ studentId: escena.eva, ...notices.textosCambiaron('v2') });
          await otra.transaction(async (tx) => {
            const saleId = randomUUID();
            await tx.insert(sale).values({
              id: saleId, studentId: escena.eva, channel: 'en_linea', status: 'abierta', termsVersion: '2026-10', listTotalCents: 25000, discountCents: 0, totalCents: 25000,
              cortesia: false, expiresAt: new Date(Date.now() + 30 * 60_000), createdAt: sql`now()` as unknown as Date,
            });
            await tx.insert(saleLine).values({
              saleId, position: 1, kind: 'paquete', packageTypeId: typeId, name: '12 clases', classes: 12, validityDays: 30, isTrial: false,
              listPriceCents: 25000, discountCents: 0, totalCents: 25000, cortesia: false,
            });
            await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: 25000, status: 'pendiente', provider: 'simulado', createdAt: sql`now()` as unknown as Date });
          });
        },
      },
    );
    expect(r.entraron).toBeGreaterThan(0);
    // Suelto, el cuadre sí los ve: lo de después de la corrida cuenta, venga de donde venga.
    const suelto = await cuadrar(ctx.db, r.runId);
    expect(suelto).toContain('Alumna eva@ejemplo.mx: recibió 1 aviso en la corrida');
    expect(suelto).toContain('Alumna eva@ejemplo.mx: tiene una venta nueva');
    expect(suelto).toContain('Alumna eva@ejemplo.mx: tiene un pago nuevo');
  });
});
