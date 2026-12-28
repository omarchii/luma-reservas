import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, payment, receipt, sale, studentPackage } from '@/db/schema';
import { BASE_CONEKTA, ConektaError, VERSION_CONEKTA, conductorConekta, type ConfigConekta } from '@/lib/pagos/conekta';
import { pagosFromEnv } from '@/lib/pagos/entorno';
import { recibirAviso } from '@/lib/pagos/aviso';
import { runPagosTick } from '@/lib/pagos/reloj';
import type { PedidoCobro } from '@/lib/pagos/tipos';
import { makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';

// Habla con la cuenta de PRUEBA de Conekta. Solo en la computadora del usuario, con CONEKTA_SANDBOX=1 y las llaves en
// .env.conekta-prueba (ignorado por git). Nunca en la CI: el repo es público.
const ACTIVA = process.env.CONEKTA_SANDBOX === '1';
if (ACTIVA) {
  if (process.env.CI) throw new Error('La prueba con la cuenta de prueba de Conekta nunca corre en la CI.');
  const archivo = join(process.cwd(), '.env.conekta-prueba');
  if (existsSync(archivo)) process.loadEnvFile(archivo);
}

function config(o: Partial<ConfigConekta> = {}): ConfigConekta {
  const c = pagosFromEnv({ ...process.env, PAYMENTS_PROVIDER: 'conekta', CONEKTA_PANTALLA: undefined }).conekta;
  if (!c || c.modo !== 'prueba') throw new Error('Solo corre con las llaves de prueba y CONEKTA_MODO=prueba.');
  return { ...c, ...o };
}
const pedido = (o: Partial<PedidoCobro> = {}): PedidoCobro => ({
  pagoId: randomUUID(),
  montoCents: 12345, // monto inventado: el modo de prueba no cobra
  alumna: { id: 'q4a', nombre: 'Prueba Q4a’ 🌸', correo: 'pruebas@example.com', telefono: '+525555555555' }, // inventados: van al aviso guardado (Paso 3b)
  descripcion: 'Prueba Q4a',
  vence: new Date(Date.now() + 30 * 60_000),
  forma: 'tarjeta',
  volverA: 'https://example.com/compra/q4',
  ...o,
});
/** La orden como la da Conekta, para anotar en el estado su forma real (sin llaves ni datos de nadie). */
async function ordenCruda(referencia: string) {
  const r = await fetch(`${BASE_CONEKTA}/orders/${referencia}`, { headers: { Accept: VERSION_CONEKTA, Authorization: `Bearer ${config().llavePrivada}` } });
  return (await r.json()) as Record<string, unknown>;
}

describe.skipIf(!ACTIVA)('Conekta, cuenta de prueba (Q4a)', () => {
  it('crea la orden embebida; la misma clave da la misma orden; la pieza se vuelve a pedir igual', async () => {
    const c = conductorConekta(config());
    const p = pedido();
    const a = await c.crearCobro(p);
    expect(a.referencia).toMatch(/^ord_/);
    expect(a.pantalla).toMatchObject({ tipo: 'embebido', datos: { locale: 'es' } });
    expect((await c.crearCobro(p)).referencia).toBe(a.referencia); // Idempotency-Key = id del pago
    expect(await c.pantallaDeCobro(a.referencia, p.volverA)).toEqual(a.pantalla);
    expect(await c.consultarCobro({ referencia: a.referencia, pagoId: p.pagoId })).toMatchObject({ estado: 'pendiente', montoCents: 12345, moneda: 'MXN' });
    const o = await ordenCruda(a.referencia);
    console.info('Q4 · orden recién creada:', { payment_status: o.payment_status, livemode: o.livemode, expires_at: o.expires_at, checkout: Object.keys((o.checkout ?? {}) as object) });
  }, 30_000);

  it('cancelar: true; queda fallido; cancelar otra vez: true, sin volver a cancelar', async () => {
    const c = conductorConekta(config());
    const p = pedido();
    const { referencia } = await c.crearCobro(p);
    expect(await c.cancelarCobro(referencia)).toBe(true);
    expect(await c.consultarCobro({ referencia, pagoId: p.pagoId })).toMatchObject({ estado: 'fallido' });
    expect(await c.cancelarCobro(referencia)).toBe(true);
    const o = await ordenCruda(referencia);
    console.info('Q4 · orden cancelada:', { payment_status: o.payment_status, checkout: (o.checkout as { status?: unknown } | null)?.status });
  }, 30_000);

  it('redirigido: la dirección es de Conekta', async () => {
    const { pantalla } = await conductorConekta(config({ pantalla: 'redirigido' })).crearCobro(pedido());
    expect(pantalla.tipo).toBe('redirigir');
    if (pantalla.tipo === 'redirigir') expect(new URL(pantalla.url).hostname).toMatch(/(^|\.)conekta\.com$/);
  }, 30_000);

  it('un vencimiento a menos de 5 minutos lo rechaza Conekta (investigación, renglón 11)', async () => {
    // Con el reloj del conductor atrasado: si no, su propia guardia de los 5 minutos no deja llegar a Conekta.
    await expect(conductorConekta(config(), { ahora: () => new Date(Date.now() - 3_600_000) }).crearCobro(pedido({ vence: new Date(Date.now() + 2 * 60_000) }))).rejects.toBeInstanceOf(ConektaError);
  }, 30_000);

  it('una orden que no existe: lanza (un 404 no es «no pagada»)', async () => {
    // Con referencia, un 404 lanza y cuenta como sin respuesta (revisión «Dinero: nunca suponer», hallazgo 5): se anota su código.
    await expect(conductorConekta(config()).consultarCobro({ referencia: 'ord_NoExiste000000000' })).rejects.toThrow();
  }, 30_000);

  it('GET /orders/{id} de una sin intentos trae charges en null, y su lista aparte viene vacía y completa', async () => {
    const { referencia } = await conductorConekta(config()).crearCobro(pedido());
    const o = await ordenCruda(referencia);
    console.info('Q4a · ¿la orden trae charges?', { tieneCharges: 'charges' in o, forma: Object.keys((o.charges ?? {}) as object) });
    // Medido el 2026-12-28. Si cambia, se revisa `conCargos` (conekta.ts).
    expect(o.charges).toBeNull();
    expect(await ordenCruda(`${referencia}/charges`)).toMatchObject({ has_more: false, data: [] });
  }, 30_000);

  // Punto 4 de la lista: con el reto del banco abierto en la pieza, CONEKTA_ORDEN=<ord_…> y CONEKTA_ESPERA=en_proceso.
  it.skipIf(!process.env.CONEKTA_ORDEN)('consulta la orden que se le dé y la compara con lo esperado', async () => {
    const ref = process.env.CONEKTA_ORDEN!;
    const estado = await conductorConekta(config()).consultarCobro({ referencia: ref });
    const o = await ordenCruda(ref);
    const cargos = ((o.charges as { data?: { status?: unknown }[] } | undefined)?.data ?? []).map((x) => x.status);
    console.info('Q4a · orden dada:', { payment_status: o.payment_status, cargos, traducida: estado.estado, cobradoEn: estado.cobradoEn });
    if (process.env.CONEKTA_ESPERA) expect(estado.estado).toBe(process.env.CONEKTA_ESPERA);
  }, 30_000);

  // LEEME 12: con CONEKTA_DEVUELTAS=<ord_…,ord_…>, órdenes ya devueltas del todo, completas o en partes.
  it.skipIf(!process.env.CONEKTA_DEVUELTAS)('una orden devuelta: su devolución se da por hecha, y las partes suman lo cobrado', async () => {
    for (const referencia of process.env.CONEKTA_DEVUELTAS!.split(',')) {
      const e = await conductorConekta(config()).consultarCobro({ referencia });
      expect(e).toMatchObject({ estado: 'pagado', yaSalio: true, devolucion: { devueltoCents: e.montoCents, pendiente: false } });
      expect(e.devolucion!.partes.reduce((s, p) => s + p.montoCents, 0)).toBe(e.montoCents);
      console.info('Q4a · devuelta:', { partes: e.devolucion!.partes.map((p) => p.montoCents) });
    }
  }, 30_000);

  // Punto 8: con CONEKTA_PAGO y CONEKTA_VENCE fijos, se corre al empezar y a los 61 minutos; las dos veces debe salir la misma orden.
  it.skipIf(!process.env.CONEKTA_PAGO || !process.env.CONEKTA_VENCE)('misma clave: el mismo pago da la misma orden (se corre dos veces)', async () => {
    const { referencia } = await conductorConekta(config()).crearCobro(pedido({ pagoId: process.env.CONEKTA_PAGO!, vence: new Date(process.env.CONEKTA_VENCE!) }));
    console.info('Q4a · misma clave:', { hora: new Date().toISOString(), referencia });
  }, 30_000);
});

/*
 * Un pago marcado `sin_respuesta` se entrega con la Conekta de prueba (a pedido del usuario, 2026-12-28). La base es la de
 * memoria; la pasarela, la de verdad. Con una orden ya pagada: CONEKTA_PAGADA=<ord_…> y CONEKTA_PAGADA_PAGO=<id del pago>; con
 * CONEKTA_AVISO=<archivo de captura.mjs>, además su `order.paid` firmado (el archivo no va a git).
 */
describe.skipIf(!ACTIVA || !process.env.CONEKTA_PAGADA || !process.env.CONEKTA_PAGADA_PAGO)('un pago «sin_respuesta», con la cuenta de prueba (Q4a)', () => {
  const MIN = 60_000;
  const ref = process.env.CONEKTA_PAGADA!;
  const pagoId = process.env.CONEKTA_PAGADA_PAGO!;
  let db: Db;
  let ana: string;
  beforeEach(async () => {
    vi.stubEnv('PAYMENTS_PROVIDER', 'conekta');
    vi.stubEnv('CONEKTA_PANTALLA', undefined);
    config(); // se niega si no es de prueba
    db = await createTestDb();
    await makeStudio(db);
    ana = await makeStudent(db, 'Ana');
  });
  afterEach(() => vi.unstubAllEnvs());

  /** La compra como la deja la app: su pago con el id que lleva la orden, marcado `sin_respuesta`; ya pasó su hora. */
  async function marcada(o: { id: string; ref: string | null; monto: number; creada: Date; status: 'pendiente' | 'vencido' }) {
    await db.update(packageType).set({ priceCents: o.monto }).where(eq(packageType.key, '12'));
    const c = await compraDePrueba(db, { studentId: ana, now: o.creada, pendiente: null });
    const cierre = o.status === 'vencido' ? c.expiresAt : null;
    await db.insert(payment).values({ id: o.id, saleId: c.saleId, method: 'en_linea', amountCents: o.monto, status: o.status, provider: 'conekta', providerRef: o.ref, excess: false, registeredBy: null, createdAt: o.creada, closedAt: cierre, gatewayState: 'sin_respuesta', checkedAt: c.expiresAt });
    if (cierre) await db.update(sale).set({ status: 'vencida', closedAt: cierre }).where(eq(sale.id, c.saleId));
    return c;
  }
  async function pagada(status: 'pendiente' | 'vencido', conRef = true) {
    const o = (await ordenCruda(ref)) as { amount: number; created_at: number; payment_status: string };
    expect(o.payment_status).toBe('paid');
    return marcada({ id: pagoId, ref: conRef ? ref : null, monto: o.amount, creada: new Date(o.created_at * 1000), status });
  }
  const quedo = async (id = pagoId) => ({
    pago: (await db.select({ status: payment.status, ref: payment.providerRef }).from(payment).where(eq(payment.id, id)))[0],
    venta: (await db.select({ status: sale.status }).from(sale))[0].status,
    paquetes: (await db.select({ id: studentPackage.id }).from(studentPackage)).length,
    recibos: (await db.select({ kind: receipt.kind }).from(receipt)).map((r) => r.kind),
  });
  const ENTREGADO = { pago: { status: 'pagado', ref }, venta: 'pagada', paquetes: 1, recibos: ['pago'] };
  const avisar = () => {
    const a = JSON.parse(readFileSync(process.env.CONEKTA_AVISO!, 'utf8')) as { cuerpo: string; digest: string };
    return recibirAviso(db, { proveedor: 'conekta', cuerpo: a.cuerpo, encabezados: new Headers({ digest: a.digest }) }, new Date());
  };

  it.each([
    ['vencido', true],
    ['vencido', false],
    ['pendiente', true],
  ] as const)('%s (con referencia: %s): la vuelta del reloj lo entrega, y otra vuelta no lo repite', async (status, conRef) => {
    await pagada(status, conRef);
    const ahora = new Date();
    await runPagosTick(db, ahora);
    expect(await quedo()).toEqual(ENTREGADO);
    await runPagosTick(db, new Date(ahora.getTime() + 11 * MIN));
    expect(await quedo()).toEqual(ENTREGADO);
  }, 60_000);

  it.skipIf(!process.env.CONEKTA_AVISO).each(['vencido', 'pendiente'] as const)('%s: su aviso firmado lo entrega; el mismo aviso otra vez y el reloj no lo repiten', async (status) => {
    await pagada(status);
    expect(await avisar()).toEqual({ status: 200 });
    expect(await quedo()).toEqual(ENTREGADO);
    expect(await avisar()).toEqual({ status: 200 });
    await runPagosTick(db, new Date());
    expect(await quedo()).toEqual(ENTREGADO);
  }, 60_000);

  it.skipIf(!process.env.CONEKTA_AVISO)('primero el reloj y después su aviso: una sola entrega', async () => {
    await pagada('vencido');
    await runPagosTick(db, new Date());
    expect(await avisar()).toEqual({ status: 200 });
    expect(await quedo()).toEqual(ENTREGADO);
  }, 60_000);

  it('sin pagar, con su orden todavía sin vencer allá: no se entrega nada, y su cobro queda cancelado', async () => {
    const p = pedido();
    const c = conductorConekta(config());
    const { referencia } = await c.crearCobro(p);
    await marcada({ id: p.pagoId, ref: referencia, monto: p.montoCents, creada: new Date(Date.now() - 45 * MIN), status: 'vencido' });
    await runPagosTick(db, new Date());
    expect(await quedo(p.pagoId)).toEqual({ pago: { status: 'vencido', ref: referencia }, venta: 'vencida', paquetes: 0, recibos: [] });
    expect((await db.select({ g: payment.gatewayState }).from(payment).where(eq(payment.id, p.pagoId)))[0].g).toBe('no_pagado');
    expect(await c.consultarCobro({ referencia, pagoId: p.pagoId })).toMatchObject({ estado: 'fallido' });
  }, 60_000);
});
