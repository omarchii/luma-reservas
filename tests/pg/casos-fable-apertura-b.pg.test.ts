import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, booking, gatewayEvent, moneyReview, sale, student, studentHealth, waitlistEntry } from '@/db/schema';
import { saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { saveHealth } from '@/lib/alumna/health';
import { updateProfile } from '@/lib/alumna/profile';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { book } from '@/lib/booking/book';
import { inBookingTx } from '@/lib/booking/core';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { venderPaquete } from '@/lib/equipo/ventas';
import { CONCURRENT_CHANGE, UserFacingError } from '@/lib/errors';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { recibirAviso } from '@/lib/pagos/aviso';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { AHORA, ELLA, escenaCompleta, llenarY, rastros, type Escena } from '../helpers/borrar-alumna';
import { compraDePrueba } from '../helpers/compra';
import { entornoConekta, firmarComoConekta, llavesAvisoDePrueba } from '../helpers/conekta-falso';
import { pagoPendienteDePrueba } from '../helpers/dinero';
import { mensajeDe } from '../helpers/dinero-filas';
import { makeEquipo } from '../helpers/equipo';
import { vioDe } from '../helpers/vio';
import { startRealPostgres, type RealPostgres } from './helpers';

/*
 * Casos para romper `pnpm alumna:borrar` con Postgres de verdad (Fable, 2026-12-22): lo que pasa A LA VEZ. En todos, el
 * borrado ya tiene bloqueada a la alumna (sus clases, su fila, sus ventas y sus pagos) y está detenido antes de releer y
 * de escribir: un tercero le detiene sus devoluciones, que es lo último que bloquea. En ese momento llega lo demás.
 * Cada prueba dice lo que DEBE pasar; las que hoy fallan están en research/revisiones/apertura-casos-fable-b.md.
 */

let ctx: RealPostgres;
let studio: Studio;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
beforeEach(async () => {
  await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    await tx.execute(sql`truncate student, reformer, package_type, team_member, gateway_event, "user", student_rate_limit, student_verification, audit_log cascade`);
  });
  studio = await makeStudio(ctx.db);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await ctx.closeExtras();
});
afterAll(async () => ctx?.stop());

const SOLO_RECIBO = ['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esperando = async () => ((await ctx.db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`)).rows[0] as { n: number }).n;
async function esperanCandado(n: number) {
  const hasta = Date.now() + 15_000;
  while ((await esperando()) < n) {
    if (Date.now() > hasta) throw new Error(`No llegaron ${n} a esperar el candado`);
    await sleep(25);
  }
}
type Resultado = { ok: unknown } | { err: unknown };
const pronto = (p: Promise<unknown>): Promise<Resultado> => p.then((ok) => ({ ok }), (err: unknown) => ({ err }));
const codigo = async () => (await planBorrarAlumna(ctx.db, ELLA.email, AHORA, { renuncia: true }))!.codigo;
const borrar = (c: string) => pronto(borrarAlumna(ctx.newDb(), { correo: ELLA.email, codigo: c, renuncia: true }, AHORA));
const apagados = async () => (await ctx.db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`)).rows;
const suFila = async (id: string) => (await ctx.db.select().from(student).where(eq(student.id, id)))[0];

/** Un tercero toma un candado en su propia transacción y lo tiene hasta que se suelta. */
async function detener(tomar: (tx: Tx) => Promise<unknown>) {
  let soltar!: () => void;
  const puerta = new Promise<void>((r) => (soltar = r));
  let listo!: () => void;
  const yaLoTiene = new Promise<void>((r) => (listo = r));
  const fin = ctx.newDb().transaction(async (tx) => {
    await tomar(tx);
    listo();
    await puerta;
  });
  await yaLoTiene;
  return async () => {
    soltar();
    await fin;
  };
}

/**
 * El borrado a medias: ya bloqueó sus clases, su fila, sus ventas y sus pagos, y espera sus devoluciones. Entonces corre
 * `mientras`; se espera a que termine o a que se quede esperando un candado, se suelta al borrado y terminan los dos.
 */
async function conElBorradoAMedias(e: Escena, mientras: () => Promise<unknown>): Promise<{ borrada: Resultado; lo: Resultado }> {
  const c = await codigo();
  const soltar = await detener((tx) => tx.execute(sql`select id from refund where sale_id in (select id from sale where student_id = ${e.id}) for update`));
  const borrada = borrar(c);
  await esperanCandado(1);
  let termino = false;
  const lo = pronto(mientras()).finally(() => (termino = true));
  const hasta = Date.now() + 8_000;
  while (!termino && (await esperando()) < 2 && Date.now() < hasta) await sleep(25);
  await soltar();
  return { borrada: await borrada, lo: await lo };
}

describe('mientras se borra, ella guarda algo en la app', () => {
  it.each([
    {
      que: 'sus datos en Mis datos',
      hacer: (id: string) => updateProfile(ctx.newDb(), id, { name: ELLA.name, lastName: ELLA.lastName, phone: ELLA.phone }, AHORA),
    },
    {
      que: 'su contacto de emergencia',
      hacer: (id: string) => saveEmergencyContact(ctx.newDb(), id, { emergencyName: 'Tránsito Quiroz', emergencyPhone: '998 123 0099' }, AHORA),
    },
    {
      que: 'su salud',
      hacer: (id: string) => saveHealth(ctx.newDb(), id, { hasInjury: true, injury: 'SECRETOLESION de rodilla', pregnant: false, consent: true }, AHORA),
    },
  ])('$que: o no se borra nada, o queda borrada sin que eso vuelva', async ({ hacer }) => {
    const e = await escenaCompleta(ctx.db, studio);
    const { borrada, lo } = await conElBorradoAMedias(e, () => hacer(e.id));
    for (const x of [borrada, lo]) if ('err' in x) expect(mensajeDe(x.err)).not.toMatch(/lock timeout|La app está ocupada/i);
    const fila = await suFila(e.id);
    if ('err' in borrada) {
      // Si lo suyo entró antes, el borrado no sigue: hay que volver a hacer el seco.
      expect(mensajeDe(borrada.err)).toMatch(/Algo cambió/);
      expect(fila.name).toBe(ELLA.name);
      return;
    }
    expect({
      nombre: `${fila.name} ${fila.lastName}`.trim(), celular: fila.phone, contacto: `${fila.emergencyName} ${fila.emergencyPhone}`.trim(), activa: fila.active,
      salud: (await ctx.db.select().from(studentHealth).where(eq(studentHealth.studentId, e.id))).map((h) => h.injury),
    }).toEqual({ nombre: 'Alumna borrada', celular: null, contacto: '', activa: false, salud: [] });
    expect(await rastros(ctx.db)).toEqual(SOLO_RECIBO);
    expect(await apagados()).toEqual([]);
  });
});

describe('mientras se borra, llega algo que necesita su cuenta', () => {
  it.each([
    {
      que: 'ella reserva otra clase',
      hacer: async (e: Escena) => {
        const nueva = await makeClass(ctx.db, studio, '2026-12-23', '07:00');
        return () => book(ctx.newDb(), alumna(e.id), { studentId: e.id, classId: nueva }, AHORA);
      },
    },
    {
      que: 'ella se apunta a una lista de espera',
      hacer: async (e: Escena) => {
        const llena = await makeClass(ctx.db, studio, '2026-12-23', '18:00');
        await llenarY(ctx.db, llena, 5, AHORA);
        return () => joinWaitlist(ctx.newDb(), alumna(e.id), { studentId: e.id, classId: llena }, AHORA);
      },
    },
    {
      que: 'Recepción le vende un paquete',
      hacer: async (e: Escena) => {
        const duena = await makeEquipo(ctx.db, 'duena');
        const vio = await vioDe(ctx.db, '3');
        return () => venderPaquete(ctx.newDb(), duena, { studentId: e.id, ventaId: randomUUID(), typeKey: '3', vio, pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, AHORA);
      },
    },
  ])('$que: se le dice que no y no queda nada a medias', async ({ hacer }) => {
    const e = await escenaCompleta(ctx.db, studio);
    const accion = await hacer(e);
    const ventasAntes = (await ctx.db.select({ id: sale.id }).from(sale)).length;
    const { borrada, lo } = await conElBorradoAMedias(e, accion);
    expect(borrada).toMatchObject({ ok: { studentId: e.id } });
    // Un «no» de la app, no un error de la base.
    expect('err' in lo ? mensajeDe(lo.err) : 'sí se hizo').toMatch(/No encontramos/);
    expect((await suFila(e.id)).name).toBe('Alumna borrada');
    expect(await ctx.db.select().from(booking).where(and(eq(booking.studentId, e.id), eq(booking.status, 'reservada')))).toEqual([]);
    expect(await ctx.db.select().from(waitlistEntry).where(and(eq(waitlistEntry.studentId, e.id), eq(waitlistEntry.status, 'esperando')))).toEqual([]);
    expect((await ctx.db.select({ id: sale.id }).from(sale)).length).toBe(ventasAntes);
    expect(await rastros(ctx.db)).toEqual(SOLO_RECIBO);
    expect(await apagados()).toEqual([]);
  });
});

describe('mientras se borra, llega un aviso de Conekta de un pago suyo', () => {
  it('no se borra nada: el seco se vuelve a hacer y dice que hay algo en «Por revisar»', async () => {
    const { publica, privada } = llavesAvisoDePrueba();
    for (const [k, v] of Object.entries(entornoConekta(publica))) vi.stubEnv(k, v);
    const e = await escenaCompleta(ctx.db, studio);
    // Otra compra suya, pagada por Conekta.
    const pagada = at('2026-12-17', '09:05');
    const c = await compraDePrueba(ctx.db, { studentId: e.id, now: at('2026-12-17', '09:00'), typeKey: '3', pendiente: null });
    const orden = 'ord_2alavez7Hq';
    const paymentId = await pagoPendienteDePrueba(ctx.db, { saleId: c.saleId, amountCents: c.totalCents, proveedor: 'conekta', referencia: orden, now: at('2026-12-17', '09:00') });
    await inBookingTx(ctx.db, (tx) =>
      aplicarAvisoTx(tx, { proveedor: 'conekta', aviso: avisoDe({ tipo: 'cobro.pagado', referencia: orden, pagoId: paymentId, montoCents: c.totalCents, cobradoEn: pagada }), confirmado: cobroEs({ estado: 'pagado', referencia: orden, montoCents: c.totalCents, cobradoEn: pagada }) }, pagada),
    );
    const cuerpo = JSON.stringify({
      id: 'evt_a_la_vez_1', type: 'order.charged_back', livemode: false, object: 'event',
      data: { object: { id: orden, object: 'order', amount: c.totalCents, currency: 'MXN', payment_status: 'charged_back', customer_info: { customer_id: 'cus_2x', name: `${ELLA.name} ${ELLA.lastName}`, email: ELLA.email, phone: '+529987654321' }, metadata: { pago_id: paymentId } } },
    });
    const { borrada, lo } = await conElBorradoAMedias(e, () => recibirAviso(ctx.newDb(), { proveedor: 'conekta', cuerpo, encabezados: new Headers({ digest: firmarComoConekta(cuerpo, privada) }) }, AHORA));
    expect(lo).toEqual({ ok: { status: 200 } });
    expect('err' in borrada ? mensajeDe(borrada.err) : 'sí se borró').toMatch(/Algo cambió|No se borró nada/);
    expect((await suFila(e.id)).name).toBe(ELLA.name);
    const [g] = await ctx.db.select().from(gatewayEvent).where(eq(gatewayEvent.eventId, 'evt_a_la_vez_1'));
    expect(await ctx.db.select().from(moneyReview).where(and(eq(moneyReview.gatewayEventId, g.id), isNull(moneyReview.reviewedAt)))).toHaveLength(1);
    const seco = await planBorrarAlumna(ctx.db, ELLA.email, AHORA, { renuncia: true });
    expect(seco!.detiene.join('\n')).toMatch(/Por revisar/);
    expect(await apagados()).toEqual([]);
  });
});

/**
 * Con su nombre en una nota de caja y en una venta, el borrado quita primero el candado de `cash_movement` y después el
 * de `sale`: al revés de como los toca una venta (primero la venta, después la caja).
 */
async function suNombreEnCajaYEnVenta(studentId: string) {
  const tocadas = await ctx.db.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    const caja = await tx.execute(sql`update cash_movement set note = ${`Pagó ${ELLA.name} ${ELLA.lastName} en efectivo`} where sale_id in (select id from sale where student_id = ${studentId}) returning id`);
    const venta = await tx.execute(sql`update sale set buyer_name = ${`${ELLA.name} ${ELLA.lastName}`} where student_id = ${studentId} returning id`);
    return [caja.rows.length, venta.rows.length];
  });
  expect(Math.min(...tocadas)).toBeGreaterThan(0);
}
const pagoEnEfectivo = { cortesia: false as const, precioVisto: 60000, pagos: [{ method: 'efectivo' as const, amountCents: 60000 }] };

describe('mientras se borra, Recepción sigue vendiendo a las demás', () => {
  it('cada venta entra o pide intentar de nuevo, nunca un error de la base; el comando la borra o dice que no borró nada, y los candados quedan puestos', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    const duena = await makeEquipo(ctx.db, 'duena');
    const vio = await vioDe(ctx.db, '3');
    const otras = await Promise.all(['Amaranta', 'Brígida', 'Casilda', 'Dorotea'].map((n) => makeStudent(ctx.db, n)));
    const cajas = otras.map(() => ctx.newDb());
    const vender = (i: number) =>
      pronto(venderPaquete(cajas[i], duena, { studentId: otras[i], ventaId: randomUUID(), typeKey: '3', vio, pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, AHORA));
    await suNombreEnCajaYEnVenta(e.id);
    const ventasAntes = (await ctx.db.select({ id: sale.id }).from(sale)).length;
    const c = await codigo();
    // Cuatro cajas, una venta tras otra, desde antes de que empiece el borrado y hasta que termine.
    let termino = false;
    const cajeras = otras.map(async (_, i) => {
      const mias: Resultado[] = [];
      while (!termino && mias.length < 60) mias.push(await vender(i));
      mias.push(await vender(i)); // y una más, ya terminado
      return mias;
    });
    await sleep(40);
    const borrada = await borrar(c).finally(() => (termino = true));
    const ventas = (await Promise.all(cajeras)).flat();

    const amable = (x: Resultado) => 'ok' in x || (x.err instanceof UserFacingError && [CONCURRENT_CHANGE].includes(mensajeDe(x.err)));
    expect(ventas.filter((x) => !amable(x)).map((x) => ('err' in x ? mensajeDe(x.err).slice(0, 160) : ''))).toEqual([]);
    expect((await ctx.db.select({ id: sale.id }).from(sale)).length).toBe(ventasAntes + ventas.filter((x) => 'ok' in x).length);
    expect(ventas.filter((x) => 'ok' in x).length).toBeGreaterThanOrEqual(otras.length); // la de después siempre entra
    if ('err' in borrada) {
      expect(borrada.err).toBeInstanceOf(UserFacingError);
      expect((await suFila(e.id)).name).toBe(ELLA.name);
    } else {
      expect((await suFila(e.id)).name).toBe('Alumna borrada');
      expect(await rastros(ctx.db)).toEqual(SOLO_RECIBO);
    }
    expect(await apagados()).toEqual([]);
  });
});

describe('una venta a otra alumna y el borrado se quedan esperándose uno al otro', () => {
  it('la base corta a uno, se repite solo y los dos terminan bien: la venta entra y ella queda borrada', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    await suNombreEnCajaYEnVenta(e.id);
    const duena = await makeEquipo(ctx.db, 'duena');
    const vio = await vioDe(ctx.db, '3');
    const otra = await makeStudent(ctx.db, 'Amaranta');
    const ventasAntes = (await ctx.db.select({ id: sale.id }).from(sale)).length;
    const c = await codigo();
    // Un tercero detiene la tabla de caja. El borrado llega primero a esperarla (para quitarle el candado); la venta ya
    // escribió su venta y espera detrás para escribir su movimiento de caja. Al soltar, el borrado toma la caja y pide la
    // tabla de ventas, que tiene la venta: cada uno espera lo que tiene el otro.
    const soltar = await detener((tx) => tx.execute(sql`lock table cash_movement in share row exclusive mode`));
    const borrada = borrar(c);
    await esperanCandado(1);
    const venta = pronto(venderPaquete(ctx.newDb(), duena, { studentId: otra, ventaId: randomUUID(), typeKey: '3', vio, pago: pagoEnEfectivo }, AHORA));
    await esperanCandado(2);
    await soltar();
    const [b, v] = await Promise.all([borrada, venta]);
    expect('err' in v ? mensajeDe(v.err) : 'entró').toBe('entró');
    expect('err' in b ? mensajeDe(b.err) : 'borrada').toBe('borrada');
    expect((await ctx.db.select({ id: sale.id }).from(sale)).length).toBe(ventasAntes + 1);
    expect((await suFila(e.id)).name).toBe('Alumna borrada');
    expect(await rastros(ctx.db)).toEqual(SOLO_RECIBO);
    expect(await apagados()).toEqual([]);
  });
});

describe('el comando dos veces a la vez (dos terminales)', () => {
  it('una la borra y la otra no hace nada más: una sola anotación en la bitácora y la fila no cambia otra vez', async () => {
    const e = await escenaCompleta(ctx.db, studio);
    const c = await codigo();
    const [uno, dos] = await Promise.all([borrar(c), borrar(c)]);
    const buenas = [uno, dos].filter((x) => 'ok' in x && x.ok !== null);
    expect(buenas).toHaveLength(1);
    for (const x of [uno, dos]) {
      if ('err' in x) expect(mensajeDe(x.err)).toMatch(/Algo cambió|ya se borró/);
    }
    expect(await ctx.db.select().from(auditLog).where(eq(auditLog.action, 'alumna.borrar'))).toHaveLength(1);
    expect((await suFila(e.id)).name).toBe('Alumna borrada');
    expect(await rastros(ctx.db)).toEqual(SOLO_RECIBO);
    expect(await apagados()).toEqual([]);
  });
});
