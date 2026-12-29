import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { payment, sale, setting, student, studentPackage } from '@/db/schema';
import { empezarCompra, reintentarCobro } from '@/lib/compra/empezar';
import { revisarCompra } from '@/lib/compra/revisar';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY } from '@/lib/dinero/reglas';
import { recibirAviso } from '@/lib/pagos/aviso';
import { makeStudent, makeStudio } from './helpers/booking';
import { tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';

/*
 * Una compra entera con el banco pidiendo su código (3D Secure), con el conductor de verdad y una Conekta falsa que guarda sus
 * órdenes como se midió en Q4a (2026-12-28): con el reto, la orden deja de traer `checkout` y solo queda su id en `channel`;
 * rechazada por el banco dice `declined` y el mismo formulario todavía cobra con otra tarjeta. La app la daba por muerta y
 * abría otro cobro sin cancelar el primero: dos cobros vivos a la vez. Aquí nunca hay más de uno.
 */
const MIN = 60_000;
const T0 = new Date('2026-12-28T18:00:00Z');
const llaves = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = llaves.publicKey.export({ type: 'spki', format: 'pem' }).toString();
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

type Cargo = { id: string; status: string; failure_code: string | null; paid_at: number | null; created_at: number; order_id: string; payment_method: object };
type Orden = { id: string; checkoutId: string; estado: string; con3ds: boolean; pago: string | null; monto: number; pagoId: string; cargos: Cargo[] };

async function escena() {
  const en = (m: number) => {
    const d = new Date(T0.getTime() + m * MIN);
    vi.setSystemTime(d);
    return d;
  };
  en(0);
  const db = await createTestDb();
  await makeStudio(db);
  const ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ email: 'ana@example.com', phone: '5555555555' }).where(eq(student.id, ana)); // Conekta los pide
  const reglas = { ...DEFAULT_REGLAS_DINERO, enLinea: { ...DEFAULT_REGLAS_DINERO.enLinea, activo: true } };
  await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
  const ordenes: Orden[] = [];
  let cancelar: 'bien' | 'falla' = 'bien';
  const vivas = () => ordenes.filter((o) => o.estado === 'Issued');
  const json = (o: Orden) => ({
    id: o.id, livemode: false, amount: o.monto, currency: 'MXN', metadata: { pago_id: o.pagoId }, payment_status: o.pago, amount_refunded: 0, created_at: 1,
    channel: { checkout_request_id: o.checkoutId },
    charges: o.cargos.length ? { object: 'list', has_more: false, data: o.cargos } : null,
    ...(!o.con3ds && { checkout: { id: o.checkoutId, type: 'Integration', status: o.estado } }),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const r = (s: number, j: unknown) => new Response(JSON.stringify(j), { status: s });
    const ruta = new URL(url).pathname;
    if (init.method === 'POST' && ruta === '/orders') {
      const c = JSON.parse(String(init.body));
      const o: Orden = { id: `ord_N${ordenes.length + 1}`, checkoutId: randomUUID(), estado: 'Issued', con3ds: false, pago: null, monto: c.line_items[0].unit_price, pagoId: c.metadata.pago_id, cargos: [] };
      ordenes.push(o);
      // Lo que se cuida: al nacer un cobro, el anterior ya no se puede pagar.
      expect(vivas()).toHaveLength(1);
      return r(200, json(o));
    }
    const [, tipo, id, que] = ruta.split('/');
    const o = ordenes.find((x) => (tipo === 'orders' ? x.id : x.checkoutId) === id);
    if (!o) return r(404, { type: 'resource_not_found_error' });
    if (tipo === 'orders') return r(200, que === 'charges' ? { object: 'list', has_more: false, data: o.cargos } : json(o));
    if (init.method === 'PUT') {
      if (cancelar === 'falla') return r(500, { type: 'api_error' });
      // Medido (Q4a, 2026-12-28): una pagada, vencida o ya cancelada contesta 402 y no cambia.
      if (o.estado !== 'Issued') return r(402, { type: 'processing_error' });
      o.estado = 'Cancelled';
    }
    return r(200, { id: o.checkoutId, livemode: false, type: 'Integration', status: o.estado });
  });
  const cargo = (o: Orden, status: string, failure_code: string | null, m: number): Cargo => ({ id: `chr_${o.id}_${o.cargos.length + 1}`, status, failure_code, paid_at: status === 'paid' ? en(m).getTime() / 1000 : null, created_at: en(m).getTime() / 1000, order_id: o.id, payment_method: { brand: 'visa', last4: '1091' } });
  const avisar = async (type: string, object: unknown, m: number) => {
    const cuerpo = JSON.stringify({ id: `evt_${randomUUID()}`, type, livemode: false, data: { object, previous_attributes: {} } });
    const digest = createSign('sha256').update(cuerpo).sign(llaves.privateKey, 'base64');
    expect((await recibirAviso(db, { proveedor: 'conekta', cuerpo, encabezados: new Headers({ digest }) }, en(m))).status).toBe(200);
  };
  const t = await tipoDe(db, '3');
  const empezada = await empezarCompra(db, ana, { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } }, en(0));
  if (!empezada.ok) throw new Error(empezada.motivo);
  const { saleId } = empezada;
  return {
    ordenes,
    vivas,
    sinCancelar: () => { cancelar = 'falla'; },
    /** Cerró la ventana del banco: `declined`, sin `checkout`, y el formulario sigue abierto. */
    async bancoDiceNo(m: number, opts: { avisa: boolean }) {
      const o = ordenes[0];
      Object.assign(o, { con3ds: true, pago: 'declined' });
      o.cargos.push(cargo(o, 'declined', 'declined_by_3ds', m));
      if (!opts.avisa) return;
      await avisar('charge.declined', o.cargos[0], m);
      await avisar('order.declined', json(o), m);
    },
    /** El mismo formulario, con otra tarjeta. */
    paga(m: number) {
      const o = ordenes[0];
      if (o.estado !== 'Issued') return false;
      o.cargos.unshift(cargo(o, 'paid', null, m));
      Object.assign(o, { pago: 'paid', estado: 'Finalized' });
      return true;
    },
    avisaPagada: (m: number) => avisar('order.paid', json(ordenes[0]), m),
    ve: async (m: number) => (await revisarCompra(db, ana, saleId, en(m)))?.vista?.estado,
    reintenta: (m: number) => reintentarCobro(db, ana, saleId, en(m)),
    pagos: () => db.select({ estado: payment.status, marca: payment.gatewayState }).from(payment).where(eq(payment.saleId, saleId)).orderBy(payment.createdAt),
    venta: async () => (await db.select({ s: sale.status }).from(sale).where(eq(sale.id, saleId)))[0].s,
    paquetes: async () => (await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ana))).length,
  };
}

it.each([true, false])('el banco dice que no (llega su aviso: %s): «No pasó», y «Intentar otra vez» cancela ese cobro antes de abrir otro', async (avisa) => {
  const e = await escena();
  await e.bancoDiceNo(3, { avisa });
  expect(await e.pagos()).toMatchObject([{ estado: 'pendiente' }]); // el cobro sigue vivo: el pago no se cierra
  expect(await e.ve(4)).toBe('no_paso');
  expect(await e.reintenta(5)).toEqual({ abierta: true });
  expect(e.ordenes.map((o) => o.estado)).toEqual(['Cancelled', 'Issued']);
  expect(e.paga(6)).toBe(false); // la pieza vieja, en otra pestaña, ya no cobra
});

it('paga con otra tarjeta en el mismo formulario: un cobro, un paquete, y no se abre otro', async () => {
  const e = await escena();
  await e.bancoDiceNo(3, { avisa: true });
  expect(e.paga(4)).toBe(true);
  await e.reintenta(5); // antes de que llegue su aviso
  await e.avisaPagada(6);
  expect(e.ordenes).toHaveLength(1);
  expect(await e.venta()).toBe('pagada');
  expect(await e.paquetes()).toBe(1);
});

it('si Conekta no confirma la cancelación, no nace otro cobro', async () => {
  const e = await escena();
  await e.bancoDiceNo(3, { avisa: true });
  e.sinCancelar();
  await e.reintenta(5);
  expect(e.ordenes).toHaveLength(1);
  expect(await e.ve(6)).toBe('confirmando'); // nunca «No se te cobró nada»
});
