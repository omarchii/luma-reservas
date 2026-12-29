import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { payment, sale, setting } from '@/db/schema';
import { empezarCompra } from '@/lib/compra/empezar';
import { revisarCompra } from '@/lib/compra/revisar';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY } from '@/lib/dinero/reglas';
import { runPagosTick } from '@/lib/pagos/reloj';
import { makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';

/*
 * Una compra que nadie pagó, abandonada hasta que vence, con el conductor de Conekta de verdad y su API falsa como se midió en
 * Q4a (2026-12-28): pasada su hora la orden sigue «Issued», pero su checkout pasa a «Expired» (a los 21 segundos, dos
 * veces) y cancelarlo da 402. Aquí también un 402 que llega antes de que el checkout lo diga. Con la tarjeta rechazada la orden dice `declined`,
 * no null, y la alumna quedaba en «Confirmando» y sin poder empezar otra compra en 24 horas (revisión aparte).
 */
const MIN = 60_000;
const T0 = new Date('2026-12-28T18:00:00Z');
const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' }).toString();
beforeEach(() => {
  for (const [k, v] of Object.entries({ PAYMENTS_PROVIDER: 'conekta', CONEKTA_LLAVE_PRIVADA: 'key_falsa', CONEKTA_LLAVE_PUBLICA: 'key_falsa2', CONEKTA_LLAVE_AVISO: pem, CONEKTA_MODO: 'prueba' })) vi.stubEnv(k, v);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function abandonada(payment_status: string | null, cargo: { status: string; failure_code: string | null } | null, expiraEn = 0) {
  const en = (m: number) => {
    const d = new Date(T0.getTime() + m * MIN);
    vi.setSystemTime(d);
    return d;
  };
  en(0);
  const db = await createTestDb();
  await makeStudio(db);
  const ana = await makeStudent(db, 'Ana');
  const c = await compraDePrueba(db, { studentId: ana, now: T0, pendiente: null });
  const id = randomUUID();
  const ref = 'ord_Abandonada1';
  await db.insert(payment).values({ id, saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'conekta', providerRef: ref, excess: false, registeredBy: null, createdAt: T0 });
  const reglas = { ...DEFAULT_REGLAS_DINERO, enLinea: { ...DEFAULT_REGLAS_DINERO.enLinea, activo: true } };
  await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
  const lista = { object: 'list', has_more: false, data: cargo ? [{ id: 'chr_1', order_id: ref, created_at: 1, paid_at: null, ...cargo }] : [] };
  const orden = { id: ref, livemode: false, amount: c.totalCents, currency: 'MXN', metadata: { pago_id: id }, payment_status, amount_refunded: 0, charges: cargo ? lista : null, checkout: { id: randomUUID(), type: 'Integration', status: 'Issued', expires_at: Math.floor(c.expiresAt.getTime() / 1000) } };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const r = (s: number, j: unknown) => new Response(JSON.stringify(j), { status: s });
    if (init.method === 'PUT') return r(402, { type: 'processing_error', details: [{ code: 'conekta.errors.processing.cancel_link_failure' }] });
    if (init.method === 'POST') return r(500, {});
    if (String(url).includes('/checkouts/')) return r(200, { ...orden.checkout, livemode: false, status: Date.now() >= T0.getTime() + expiraEn * MIN ? 'Expired' : 'Issued' });
    return r(200, String(url).endsWith('/charges') ? lista : orden);
  });
  const t = await tipoDe(db, '3');
  return {
    vuelta: (m: number) => runPagosTick(db, en(m)),
    quedo: async () => ({ ...(await db.select({ pago: payment.status, marca: payment.gatewayState }).from(payment).where(eq(payment.id, id)))[0], venta: (await db.select({ s: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].s }),
    ve: async (m: number) => (await revisarCompra(db, ana, c.saleId, en(m)))?.vista?.estado,
    otra: (m: number) => empezarCompra(db, ana, { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } }, en(m)),
  };
}

it.each([
  ['sin intentos', null, null],
  ['con la tarjeta rechazada', 'declined', { status: 'declined', failure_code: 'card_declined' }],
] as const)('abandonada %s: al vencer se cierra, no se queda «Confirmando» y puede empezar otra compra', async (_, estado, cargo) => {
  const a = await abandonada(estado, cargo);
  await a.vuelta(31);
  await a.vuelta(33);
  const q = await a.quedo();
  expect(q).toMatchObject({ pago: 'vencido', venta: 'vencida' });
  expect(q.marca).not.toBe('sin_respuesta');
  expect(await a.ve(34)).toBe('cerrada');
  expect(await a.otra(40)).not.toMatchObject({ ok: false, motivo: 'confirmando' });
});

it('402 con el checkout todavía abierto: no se da por cancelada, y se cierra en la siguiente vuelta en que lo diga', async () => {
  const a = await abandonada('declined', { status: 'declined', failure_code: 'card_declined' }, 40);
  await a.vuelta(31);
  await a.vuelta(33);
  expect(await a.quedo()).toMatchObject({ pago: 'vencido', marca: 'sin_respuesta' });
  await a.vuelta(44);
  expect((await a.quedo()).marca).not.toBe('sin_respuesta');
  expect(await a.ve(45)).toBe('cerrada');
});

// Lo que no se sabe sigue sin darse por muerto: un cargo que no está rechazado puede ser dinero en camino.
it('abandonada con un cargo que no está rechazado: no se da por cancelada', async () => {
  const a = await abandonada('declined', { status: 'pending_payment', failure_code: null });
  await a.vuelta(31);
  expect(await a.otra(40)).toMatchObject({ ok: false, motivo: 'confirmando' });
});
