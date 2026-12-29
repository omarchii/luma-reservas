import { describe, expect, it, vi } from 'vitest';
import { consultarAvisosEnConekta, consultarEnConekta, revisarPago, type AvisoPorConsultar, type PagoPorConsultar } from '@/lib/apertura/consulta-conekta';
import { entornoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';

/* Un pago de prueba solo se borra si Conekta dice, sin dudas, que se cobró y se devolvió completo, o que nunca se cobró y ya no se puede cobrar. Sin red. */

const PAGO: PagoPorConsultar = { id: '4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11', provider: 'conekta', providerRef: 'ord_2tPrueba', amountCents: 15000, status: 'pagado' };
const AHORA = new Date('2026-12-28T21:00:00-05:00');
const HORA = 3600;
/** Venció hace una hora y un minuto. */
const VENCIO = Math.floor(AHORA.getTime() / 1000) - HORA - 60;
const AUN_NO = Math.floor(AHORA.getTime() / 1000) + HORA;
type Obj = Record<string, unknown>;
/** El formulario de una que se pagó: así lo dice `GET /checkouts/{id}` (Q4a, 2026-12-28); la copia de la orden sigue «Issued». */
const FORM = '01a20000-0000-7000-8000-0000000000d1';
const pagado = (p: Obj = {}): Obj => ({ id: FORM, livemode: false, type: 'Integration', status: 'Finalized', can_not_expire: false, expires_at: VENCIO, ...p });
const cargo = (p: Obj = {}): Obj => ({ id: 'ch_1', status: 'refunded', amount: 15000, refunds: { object: 'list', has_more: false, total: 1, data: [{ object: 'refund', amount: -15000, id: 'r1', auth_code: '1' }] }, ...p });
const cargos = (...data: Obj[]): Obj => ({ charges: { object: 'list', has_more: false, data } });
/** La orden devuelta completa, como el ejemplo de /docs/reembolsar-orden (2026-07-21). */
const orden = (p: Obj = {}): Obj => ({
  id: PAGO.providerRef, livemode: false, currency: 'MXN', amount: 15000, amount_refunded: 15000, payment_status: 'refunded',
  metadata: { pago_id: PAGO.id }, customer_info: { name: 'Nombre Secreto', email: 'secreto@correo.mx' }, checkout: pagado(), ...cargos(cargo()), ...p,
});
const devolucion = (r: Obj) => cargos(cargo({ refunds: { has_more: false, data: [{ object: 'refund', amount: -15000, ...r }] } }));

describe('revisarPago: devuelto completo', () => {
  it('devuelta completa, como en su ejemplo: sí', () => {
    expect(revisarPago(orden(), PAGO, false, AHORA)).toEqual({ sePuede: 'devuelto' });
  });
  it('un intento rechazado antes del bueno no estorba', () => {
    expect(revisarPago(orden(cargos(cargo({ id: 'ch_0', status: 'declined', refunds: null }), cargo())), PAGO, false, AHORA)).toEqual({ sePuede: 'devuelto' });
  });
  it('devuelta en dos partes que suman todo: sí', () => {
    const c = cargo({ refunds: { has_more: false, data: [{ amount: -5000 }, { amount: -10000 }] } });
    expect(revisarPago(orden(cargos(c)), PAGO, false, AHORA)).toEqual({ sePuede: 'devuelto' });
  });

  it.each<[string, unknown, RegExp]>([
    ['sin orden', null, /otra orden/],
    ['otra orden', orden({ id: 'ord_otra' }), /otra orden/],
    ['del otro modo', orden({ livemode: true }), /modo/],
    ['sin decir su modo', orden({ livemode: undefined }), /modo/],
    ['de otro pago', orden({ metadata: { pago_id: 'otro' } }), /de ese pago/],
    ['otro monto', orden({ amount: 14000 }), /monto/],
    ['otra moneda', orden({ currency: 'USD' }), /monto/],
    ['devuelta, con el formulario abierto', orden({ checkout: pagado({ status: 'Issued' }) }), /«Issued».*todavía se podría pagar/],
    ['devuelta, con el formulario en un estado que no se ha visto en una devuelta', orden({ checkout: pagado({ status: 'Expired' }) }), /«Expired».*todavía se podría pagar/],
    ['devuelta, sin formulario', orden({ checkout: undefined }), /no viene.*todavía se podría pagar/],
    ['devuelta, y su formulario no vence', orden({ checkout: pagado({ can_not_expire: true }) }), /todavía se podría pagar/],
    ['devuelta, y su formulario no dice si vence', orden({ checkout: pagado({ can_not_expire: undefined }) }), /todavía se podría pagar/],
    ['devuelta, y su formulario no trae su hora', orden({ checkout: pagado({ expires_at: null }) }), /todavía se podría pagar/],
    ['devuelta, y no ha pasado una hora desde que venció', orden({ checkout: pagado({ expires_at: AHORA.getTime() / 1000 - HORA + 1 }) }), /no ha pasado una hora/],
    ['pagada y sin devolver', orden({ payment_status: 'paid', amount_refunded: 0, ...cargos(cargo({ status: 'paid', refunds: null })) }), /«paid»/],
    ['devuelta en parte', orden({ payment_status: 'partially_refunded', amount_refunded: 5000 }), /«partially_refunded»/],
    ['con contracargo', orden({ payment_status: 'charged_back' }), /«charged_back»/],
    ['devuelta, y un cobro con contracargo', orden(cargos(cargo({ chargeback: { id: 'cb_1' } }))), /contracargo/],
    ['devuelta, y un intento rechazado con contracargo', orden(cargos(cargo(), { id: 'ch_2', status: 'declined', chargeback: {} })), /contracargo/],
    ['un estado raro no se imprime', orden({ payment_status: 'correo@x.mx' }), /algo que no se entiende/],
    ['dice devuelta y el monto no es todo', orden({ amount_refunded: 14999 }), /todo lo cobrado/],
    ['sin monto devuelto', orden({ amount_refunded: undefined }), /todo lo cobrado/],
    ['sin lista de cobros', orden({ charges: undefined }), /lista completa de los cobros/],
    ['lista de cobros cortada', orden({ charges: { has_more: true, data: [cargo()] } }), /lista completa de los cobros/],
    ['lista de cobros sin decir si hay más', orden({ charges: { data: [cargo()] } }), /lista completa de los cobros/],
    ['ningún cobro', orden(cargos()), /no suman/],
    ['otro cobro pagado y sin devolver', orden(cargos(cargo(), cargo({ id: 'ch_2', status: 'paid', refunds: null }))), /«paid»/],
    ['sin lista de devoluciones', orden(cargos(cargo({ refunds: null }))), /lista completa de las devoluciones/],
    ['lista de devoluciones cortada', orden(cargos(cargo({ refunds: { has_more: true, data: [{ amount: -15000 }] } }))), /lista completa de las devoluciones/],
    ['devolución pendiente', orden(devolucion({ status: 'pending' })), /sigue pendiente/],
    ['devolución en un estado que Conekta no explica', orden(devolucion({ status: 'succeeded' })), /«succeeded».*no se sabe/],
    ['devolución con el monto en positivo', orden(devolucion({ amount: 15000 })), /no se entiende/],
    ['devoluciones que no suman', orden(devolucion({ amount: -14000 })), /no suman/],
    ['un cobro sin devolver y otro devuelto de más', orden(cargos(cargo({ amount: 5000, refunds: { has_more: false, data: [] } }), cargo({ id: 'ch_2', amount: 10000 }))), /no suman/],
    ['otro cobro que «no se cobró» y trae hora de pago', orden(cargos(cargo(), { id: 'ch_2', status: 'declined', amount: 15000, paid_at: 1766900000 })), /hora de pago/],
    ...['canceled', 'expired', 'voided', 'unsuccessfully_paid'].map((status): [string, unknown, RegExp] => [`otro cobro «${status}» (no está medido)`, orden(cargos(cargo(), { id: 'ch_2', status, amount: 15000 })), new RegExp(`«${status}»`)]),
  ])('%s: no', (_n, o, motivo) => {
    const r = revisarPago(o, PAGO, false, AHORA);
    expect(r.sePuede).toBeNull();
    expect((r as { motivo: string }).motivo).toMatch(motivo);
  });
});

/** Una orden que nadie pagó, con su formulario ya vencido (`checkout` y `charges`, como en /reference/getorderbyid y /docs/order). */
const vencida = (p: Obj = {}, checkout: Obj = {}): Obj =>
  orden({
    payment_status: 'expired', amount_refunded: 0, checkout: { type: 'Integration', status: 'Expired', can_not_expire: false, expires_at: VENCIO, ...checkout },
    ...cargos({ id: 'ch_1', status: 'declined', amount: 15000, paid_at: null }), ...p,
  });

describe('revisarPago: nunca se cobró y ya no se puede cobrar', () => {
  it.each<[string, unknown]>([
    ['un intento rechazado y el formulario vencido', vencida()],
    ['la orden se quedó en rechazada', vencida({ payment_status: 'declined' })],
    ['varios intentos, todos rechazados', vencida(cargos({ status: 'declined' }, { status: 'declined' }))],
    ['nadie lo intentó y la lista de cobros llega vacía', vencida(cargos())],
  ])('%s: sí', (_n, o) => {
    expect(revisarPago(o, PAGO, false, AHORA)).toEqual({ sePuede: 'nunca_cobrado' });
  });
  it.each<[string, unknown, RegExp]>([
    ['sigue abierta', vencida({ payment_status: 'pending_payment' }, { status: 'Issued', expires_at: AUN_NO }), /«pending_payment».*todavía se podría pagar/],
    ['pendiente aunque el formulario ya venció', vencida({ payment_status: 'pending_payment' }), /todavía se podría pagar/],
    ['rechazada con el formulario abierto: se puede volver a intentar', vencida({ payment_status: 'declined' }, { status: 'Issued', expires_at: AUN_NO }), /«Issued».*todavía se podría pagar/],
    ['cancelada y el formulario no dice que venció', vencida({ payment_status: 'canceled' }, { status: 'Cancelled' }), /todavía se podría pagar/],
    ['sin formulario', vencida({ checkout: undefined }), /todavía se podría pagar/],
    ['dice vencido y su hora aún no pasa', vencida({}, { expires_at: AUN_NO }), /todavía se podría pagar/],
    ['dice vencido y no trae su hora', vencida({}, { expires_at: null }), /todavía se podría pagar/],
    ['no vence nunca', vencida({}, { can_not_expire: true }), /todavía se podría pagar/],
    ['preautorizada', vencida({ payment_status: 'pre_authorized' }), /«pre_authorized»/],
    ['sin estado', vencida({ payment_status: undefined }), /no se entiende/],
    ['un cobro en curso', vencida(cargos({ status: 'pending_payment' })), /«pending_payment»/],
    ['un cobro pagado', vencida(cargos({ status: 'declined' }, { status: 'paid' })), /«paid»/],
    ['un cobro con hora de pago', vencida(cargos({ status: 'declined', paid_at: 1735000000 })), /hora de pago/],
    ['sin lista de cobros', vencida({ charges: undefined }), /lista completa de los cobros/],
    ['lista de cobros cortada', vencida({ charges: { has_more: true, data: [] } }), /lista completa de los cobros/],
    ['un cobro con contracargo', vencida(cargos({ status: 'declined', chargeback: {} })), /contracargo/],
    ['un reto del banco sin terminar, «canceled» (no está medido)', vencida(cargos({ status: 'declined' }, { status: 'canceled' })), /«canceled».*no se sabe/],
    ['un reto del banco sin terminar, «expired» (no está medido)', vencida(cargos({ status: 'expired' })), /«expired».*no se sabe/],
    ['un cobro anulado (no está medido)', vencida({ payment_status: 'voided', ...cargos({ status: 'voided' }) }), /«voided».*no se sabe/],
    ['devolvió algo', vencida({ amount_refunded: 100 }), /devolvió/],
    ['no dice cuánto devolvió', vencida({ amount_refunded: undefined }), /devolvió/],
    ['de otro pago', vencida({ metadata: { pago_id: 'otro' } }), /de ese pago/],
    ['del otro modo', vencida({ livemode: true }), /modo/],
  ])('%s: no', (_n, o, motivo) => {
    const r = revisarPago(o, PAGO, false, AHORA);
    expect(r.sePuede).toBeNull();
    expect((r as { motivo: string }).motivo).toMatch(motivo);
  });
});

/* Lo que de verdad contesta Conekta en modo de prueba (Q4a, 2026-12-28): una vencida sigue «Issued», una cancelada dice «Cancelled», y sin intentos `payment_status` es null. */
const ABIERTO = { status: 'Issued', expires_at: AUN_NO };
/** Nadie intentó pagarla. Con la lista de `/orders/{id}/charges` ya puesta. */
const sinIntentos = (p: Obj = {}, checkout: Obj = {}) => vencida({ payment_status: null, ...cargos(), ...p }, { status: 'Issued', ...checkout });
/** La tarjeta no pasó y ahí quedó. */
const rechazada = (p: Obj = {}, checkout: Obj = {}) => vencida({ payment_status: 'declined', ...p }, { status: 'Issued', ...checkout });

describe('revisarPago: nunca se cobró, como lo contesta Conekta', () => {
  it.each<[string, unknown]>([
    ['abandonada sin intentar, con su hora pasada', sinIntentos()],
    ['abandonada, si un día dice «Expired»', sinIntentos({}, { status: 'Expired' })],
    ['cancelada sin intentar, con su hora pasada', sinIntentos({}, { status: 'Cancelled' })],
    ['rechazada y vencida', rechazada()],
    ['rechazada dos veces y vencida', rechazada(cargos({ status: 'declined' }, { status: 'declined' }))],
    ['rechazada, cancelada y con su hora pasada', rechazada({}, { status: 'Cancelled' })],
  ])('%s: sí', (_n, o) => {
    expect(revisarPago(o, PAGO, false, AHORA)).toEqual({ sePuede: 'nunca_cobrado' });
  });
  it.each<[string, unknown, RegExp]>([
    ['sin intentar y abierta', sinIntentos({}, ABIERTO), /«Issued».*todavía se podría pagar/],
    ['vencida hace menos de una hora', sinIntentos({}, { expires_at: AHORA.getTime() / 1000 - HORA + 1 }), /no ha pasado una hora/],
    ['«Expired» hace menos de una hora', sinIntentos({}, { status: 'Expired', expires_at: AHORA.getTime() / 1000 - HORA + 1 }), /no ha pasado una hora/],
    ['rechazada y vencida hace menos de una hora', rechazada({}, { expires_at: AHORA.getTime() / 1000 - HORA + 1 }), /no ha pasado una hora/],
    ['cancelada sin intentar, y su hora no ha pasado', sinIntentos({}, { ...ABIERTO, status: 'Cancelled' }), /no ha pasado una hora.*«Cancelled»/],
    ['rechazada y abierta', rechazada({}, ABIERTO), /«Issued».*todavía se podría pagar/],
    ['rechazada y cancelada, y su hora no ha pasado', rechazada({}, { ...ABIERTO, status: 'Cancelled' }), /«Cancelled».*todavía se podría pagar/],
    ['sin su hora', sinIntentos({}, { expires_at: undefined }), /todavía se podría pagar/],
    ['con su hora en texto', sinIntentos({}, { expires_at: String(VENCIO) }), /todavía se podría pagar/],
    ['con su hora en cero', sinIntentos({}, { expires_at: 0 }), /todavía se podría pagar/],
    ['no vence nunca', sinIntentos({}, { can_not_expire: true }), /todavía se podría pagar/],
    ['cancelada y dice que no vence nunca', sinIntentos({}, { status: 'Cancelled', can_not_expire: true }), /todavía se podría pagar/],
    ['sin formulario', sinIntentos({ checkout: null }), /todavía se podría pagar/],
    ['con el formulario en otro estado', sinIntentos({}, { status: 'Paid' }), /«Paid».*todavía se podría pagar/],
    ['sin la lista de cobros', sinIntentos({ charges: null }), /lista completa de los cobros/],
    ['dice que nadie lo intentó y trae un rechazo', sinIntentos(cargos({ status: 'declined' })), /no cuadra/],
    ['dice que nadie lo intentó y trae un cobro pagado', sinIntentos(cargos({ status: 'paid' })), /«paid»/],
    ['dice que nadie lo intentó y trae un cobro en curso', sinIntentos(cargos({ status: 'pending_payment' })), /«pending_payment»/],
    ['dice rechazada y no trae ningún rechazo', rechazada(cargos()), /no cuadra/],
    ['rechazada con otro cobro pagado', rechazada(cargos({ status: 'declined' }, { status: 'paid' })), /«paid»/],
    ['rechazada con otro cobro en curso', rechazada(cargos({ status: 'declined' }, { status: 'pending_confirmation' })), /«pending_confirmation»/],
    ['rechazada con un reto del banco «canceled»', rechazada(cargos({ status: 'canceled' })), /«canceled».*no se sabe/],
    ['rechazada con un reto del banco «expired»', rechazada(cargos({ status: 'declined' }, { status: 'expired' })), /«expired».*no se sabe/],
    ['rechazada con contracargo', rechazada(cargos({ status: 'declined', chargeback: {} })), /contracargo/],
    ['rechazada con hora de pago', rechazada(cargos({ status: 'declined', paid_at: 1766900000 })), /hora de pago/],
    ['la orden dice «canceled» y el formulario «Cancelled»: no se ha visto', rechazada({ payment_status: 'canceled' }, { status: 'Cancelled' }), /todavía se podría pagar/],
    ['la orden dice «expired» y el formulario «Issued»: no se ha visto', rechazada({ payment_status: 'expired' }), /todavía se podría pagar/],
    ['sin intentar y dice que devolvió algo', sinIntentos({ amount_refunded: 100 }), /devolvió/],
  ])('%s: no', (_n, o, motivo) => {
    const r = revisarPago(o, PAGO, false, AHORA);
    expect(r.sePuede).toBeNull();
    expect((r as { motivo: string }).motivo).toMatch(motivo);
  });
});

describe('consultarEnConekta', () => {
  const env = entornoConekta(llavesAvisoDePrueba().publica);
  const SIN_REF: PagoPorConsultar = { id: '9c0f7f55-2f0b-4f0c-8f7e-3c1f0a5b2d22', provider: 'conekta', providerRef: null, amountCents: 15000, status: 'vencido' };
  const deSinRef = (id: string, p: Obj = {}) => vencida({ id, metadata: { pago_id: SIN_REF.id }, ...p });
  /** Conekta de mentira: las órdenes por id y lo que contesta cada búsqueda. */
  function conekta(ordenes: Obj[], busquedas: Record<string, unknown> = {}, listas: Record<string, unknown> = {}) {
    return vi.fn<typeof fetch>(async (u) => {
      const url = new URL(String(u));
      const lista = /^\/orders\/(\w+)\/charges$/.exec(url.pathname)?.[1];
      if (lista) return lista in listas ? Response.json(listas[lista]) : Response.json({}, { status: 500 });
      if (url.pathname === `/checkouts/${FORM}`) return Response.json(pagado());
      const ref = url.searchParams.get('external_reference');
      if (ref) return Response.json(busquedas[ref] ?? { has_more: false, data: ordenes.filter((o) => (o.metadata as Obj).pago_id === ref) });
      const o = ordenes.find((x) => url.pathname === `/orders/${String(x.id)}`);
      return o ? Response.json(o) : Response.json({}, { status: 404 });
    });
  }
  const preguntar = (f: typeof fetch, ...pagos: PagoPorConsultar[]) => consultarEnConekta(env, f, () => AHORA)(pagos);
  const motivo = async (r: Promise<unknown[]>, i = 0) => ((await r)[i] as { motivo?: string }).motivo;

  it('solo lee, y solo la orden de ese pago y la búsqueda por su id', async () => {
    const f = conekta([orden()]);
    expect(await preguntar(f, PAGO)).toEqual([{ sePuede: 'devuelto' }]);
    expect(f.mock.calls.map(([u]) => String(u)).sort()).toEqual([
      `https://api.conekta.io/checkouts/${FORM}`, `https://api.conekta.io/orders/ord_2tPrueba`, `https://api.conekta.io/orders/ord_2tPrueba`, `https://api.conekta.io/orders?external_reference=${PAGO.id}`,
    ]);
    for (const [, init] of f.mock.calls) expect([init?.method, init?.body]).toEqual(['GET', undefined]);
  });
  it('varios: cada uno con su respuesta, en el mismo orden', async () => {
    const otro = { ...PAGO, id: SIN_REF.id, providerRef: 'ord_abierta', status: 'pendiente' };
    const r = await preguntar(conekta([orden(), deSinRef('ord_abierta', { payment_status: 'pending_payment' })]), otro, PAGO);
    expect(r).toEqual([{ sePuede: null, motivo: expect.stringMatching(/todavía se podría pagar/) }, { sePuede: 'devuelto' }]);
  });
  it.each([[404], [401], [500], [402]])('un %i es no', async (status) => {
    const f = vi.fn<typeof fetch>(async () => Response.json(orden(), { status }));
    expect(await preguntar(f, PAGO)).toEqual([{ sePuede: null, motivo: `Conekta contestó con un error (${status}).` }]);
  });
  it('sin respuesta, o con una que no es JSON, es no y no enseña el error', async () => {
    const caida = vi.fn<typeof fetch>(async () => Promise.reject(new Error('secreto@correo.mx')));
    const html = vi.fn<typeof fetch>(async () => new Response('<html>', { status: 200 }));
    for (const f of [caida, html]) for (const p of [PAGO, SIN_REF]) expect(await motivo(preguntar(f, p))).toBe('Conekta no contestó. Vuelve a intentarlo.');
  });
  it('sin llaves, de otra pasarela o con una referencia que no es una orden, ni siquiera pregunta', async () => {
    const f = conekta([orden()]);
    expect((await consultarEnConekta({}, f)([PAGO]))[0].sePuede).toBeNull();
    expect((await preguntar(f, { ...PAGO, provider: 'stripe' }))[0].sePuede).toBeNull();
    expect((await preguntar(f, { ...PAGO, providerRef: '../customers' }))[0].sePuede).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it('otra orden del mismo pago que sí se cobró: no, aunque la suya esté devuelta', async () => {
    const doble = orden({ id: 'ord_doble', payment_status: 'paid', amount_refunded: 0 });
    expect(await motivo(preguntar(conekta([orden(), doble]), PAGO))).toMatch(/«paid»/);
  });
  it('con referencia, si la búsqueda viene cortada podría haber otra orden: no', async () => {
    expect(await motivo(preguntar(conekta([orden()], { [PAGO.id]: { has_more: true, data: [orden()] } }), PAGO))).toMatch(/búsqueda/);
  });

  describe('sin intentos la orden trae `charges: null`: su lista se pide aparte', () => {
    const ID = PAGO.providerRef!;
    const nadie = sinIntentos({ charges: null });
    const VACIA = { object: 'list', has_more: false, data: [] };
    it('vacía y completa: sí, y solo lee', async () => {
      const f = conekta([nadie], {}, { [ID]: VACIA });
      expect(await preguntar(f, PAGO)).toEqual([{ sePuede: 'nunca_cobrado' }]);
      expect(f.mock.calls.map(([u]) => String(u))).toContain(`https://api.conekta.io/orders/${ID}/charges`);
      for (const [, init] of f.mock.calls) expect([init?.method, init?.body]).toEqual(['GET', undefined]);
    });
    it.each<[string, unknown, RegExp]>([
      ['cortada', { has_more: true, data: [] }, /lista completa de los cobros/],
      ['sin decir si hay más', { data: [] }, /lista completa de los cobros/],
      ['sin lista', {}, /lista completa de los cobros/],
      ['null', null, /lista completa de los cobros/],
      ['con un cobro pagado que nació en medio', { has_more: false, data: [{ status: 'paid' }] }, /«paid»/],
      ['con un cobro en curso', { has_more: false, data: [{ status: 'pending_payment' }] }, /«pending_payment»/],
      ['con un rechazo', { has_more: false, data: [{ status: 'declined' }] }, /no cuadra/],
    ])('%s: no', async (_n, lista, dice) => {
      expect(await motivo(preguntar(conekta([nadie], {}, { [ID]: lista }), PAGO))).toMatch(dice);
    });
    it('si esa lista no contesta: no', async () => {
      expect(await motivo(preguntar(conekta([nadie]), PAGO))).toBe('Conekta contestó con un error (500).');
    });
    it('si la orden ya trae un cobro, manda ese: no se cambia por la lista de aparte', async () => {
      const f = conekta([sinIntentos(cargos({ status: 'paid' }))], {}, { [ID]: VACIA });
      expect(await motivo(preguntar(f, PAGO))).toMatch(/«paid»/);
      expect(f.mock.calls.map(([u]) => String(u)).some((u) => u.endsWith('/charges'))).toBe(false);
    });
    it('una rechazada que no trae su lista no se completa: no', async () => {
      const f = conekta([rechazada({ charges: null })], {}, { [ID]: { has_more: false, data: [{ status: 'declined' }] } });
      expect(await motivo(preguntar(f, PAGO))).toMatch(/lista completa de los cobros/);
    });
    it('con dos órdenes, una abandonada y otra pagada: no', async () => {
      const otra = orden({ id: 'ord_doble', payment_status: 'paid', amount_refunded: 0 });
      expect(await motivo(preguntar(conekta([nadie, otra], {}, { [ID]: VACIA }), PAGO))).toMatch(/«paid»/);
    });
  });

  // Medido (Q4a, 2026-12-28): en las tres devueltas de la cuenta de prueba la copia de la orden dice «Issued», y su formulario, «Finalized».
  describe('devuelta: lo que cuenta es su formulario, no la copia de la orden', () => {
    const copia = (p: Obj = {}) => orden({ checkout: pagado({ status: 'Issued' }), ...p });
    /** La orden (la segunda lectura puede ser otra) y su formulario. */
    const con = (o: Obj, f: unknown, status = 200, despues: Obj = o) => {
      let lecturas = 0;
      return vi.fn<typeof fetch>(async (u) => {
        const { pathname, search } = new URL(String(u));
        if (search) return Response.json({ has_more: false, data: [o] });
        if (pathname.startsWith('/checkouts/')) return Response.json(f, { status });
        return Response.json(lecturas++ === 0 ? o : despues);
      });
    };
    it.each<[string, Obj]>([
      ['la copia dice «Issued»', copia()],
      ['la copia trae otra hora: manda la del formulario', copia({ checkout: { id: FORM, status: 'Issued', expires_at: AUN_NO } })],
      ['pagada con 3D Secure: sin copia, con su id en `channel`', orden({ checkout: undefined, channel: { checkout_request_id: FORM } })],
    ])('%s: sí', async (_n, o) => {
      expect(await preguntar(con(o, pagado()), PAGO)).toEqual([{ sePuede: 'devuelto' }]);
    });
    it.each<[string, Parameters<typeof con>, RegExp]>([
      ['el formulario sigue abierto', [copia(), pagado({ status: 'Issued' })], /«Issued».*todavía se podría pagar/],
      ['no ha pasado una hora desde que venció', [copia(), pagado({ expires_at: AHORA.getTime() / 1000 - HORA + 1 })], /no ha pasado una hora/],
      ['la copia dice cerrado y el formulario no', [orden(), pagado({ status: 'Issued' })], /«Issued»/],
      ['el formulario no contesta', [copia(), {}, 500], /error \(500\)/],
      ['el formulario no existe', [copia(), { object: 'error', type: 'resource_not_found_error' }, 404], /error \(404\)/],
      ['contesta otro formulario', [copia(), pagado({ id: PAGO.id })], /otro formulario/],
      ['es del otro modo', [copia(), pagado({ livemode: true })], /otro formulario/],
      ['no dice cuál es su formulario', [copia({ checkout: { status: 'Finalized', can_not_expire: false, expires_at: VENCIO } }), pagado()], /cuál es su formulario/],
      ['dice dos formularios distintos', [copia({ channel: { checkout_request_id: PAGO.id } }), pagado()], /cuál es su formulario/],
      ['cambió de formulario mientras se preguntaba', [copia(), pagado(), 200, copia({ checkout: pagado({ id: PAGO.id }) })], /cambió de formulario/],
      ['nació otro cobro mientras se preguntaba', [copia(), pagado(), 200, copia(cargos(cargo(), cargo({ id: 'ch_2', status: 'paid', refunds: null })))], /«paid»/],
    ])('%s: no', async (_n, x, dice) => {
      expect(await motivo(preguntar(con(...x), PAGO))).toMatch(dice);
    });
  });

  // Medido (Q4a, 2026-12-28): con 3D Secure la orden deja de traer `checkout`; queda su id en `channel` y lo dice `GET /checkouts/{id}`.
  describe('con 3D Secure, la orden no trae su formulario', () => {
    const CH = '01a20000-0000-7000-8000-0000000000f1';
    const de3ds = (p: Obj = {}) => rechazada({ checkout: undefined, channel: { checkout_request_id: CH }, ...p });
    const formulario = (p: Obj = {}) => ({ id: CH, livemode: false, type: 'Integration', status: 'Expired', can_not_expire: false, expires_at: VENCIO, ...p });
    /** La orden (la segunda lectura puede ser otra) y su formulario; `rutas`, lo que se pidió. */
    const con = (o: Obj, f: unknown, status = 200, despues: Obj = o) => {
      const rutas: string[] = [];
      const falso = vi.fn<typeof fetch>(async (u) => {
        const { pathname, search } = new URL(String(u));
        rutas.push(pathname);
        if (search) return Response.json({ has_more: false, data: [o] });
        if (pathname.startsWith('/checkouts/')) return Response.json(f, { status });
        return Response.json(rutas.filter((x) => x === pathname).length > 1 ? despues : o);
      });
      return { falso, rutas };
    };
    const dice = async (...x: Parameters<typeof con>) => (await preguntar(con(...x).falso, PAGO))[0];

    it('cancelada, y su hora ya pasó: sí', async () => {
      expect(await dice(de3ds(), formulario({ status: 'Cancelled' }))).toEqual({ sePuede: 'nunca_cobrado' });
    });
    it('rechazada y con el formulario vencido: sí, y la orden se vuelve a leer después de él', async () => {
      const { falso, rutas } = con(de3ds(), formulario());
      expect(await preguntar(falso, PAGO)).toEqual([{ sePuede: 'nunca_cobrado' }]);
      expect(rutas.slice(1)).toEqual([`/orders/${PAGO.providerRef}`, `/checkouts/${CH}`, `/orders/${PAGO.providerRef}`]);
      expect(falso.mock.calls.every(([, i]) => i?.method === 'GET')).toBe(true);
    });
    it.each<[string, Parameters<typeof con>, RegExp]>([
      ['el formulario sigue abierto: todavía cobra con otra tarjeta', [de3ds(), formulario({ status: 'Issued', expires_at: AUN_NO })], /todavía se podría pagar/],
      ['venció hace menos de una hora', [de3ds(), formulario({ expires_at: AHORA.getTime() / 1000 - HORA + 1 })], /no ha pasado una hora/],
      ['el formulario dice que sigue abierto, aunque su hora pasó', [de3ds(), formulario({ status: 'Issued' })], /«Issued».*todavía se podría pagar/],
      ['el formulario no vence nunca', [de3ds(), formulario({ can_not_expire: true })], /todavía se podría pagar/],
      ['el formulario no dice si vence', [de3ds(), formulario({ can_not_expire: undefined })], /todavía se podría pagar/],
      ['la orden, leída después, trae su propio formulario', [de3ds(), formulario(), 200, de3ds({ checkout: { status: 'Issued', expires_at: AUN_NO } })], /cambió de formulario/],
      ['la orden, leída después, ya es de otro formulario', [de3ds(), formulario(), 200, de3ds({ channel: { checkout_request_id: PAGO.id } })], /cambió de formulario/],
      ['el formulario dice que ya se pagó', [de3ds(), formulario({ status: 'Finalized' })], /«Finalized»/],
      ['se pagó mientras se preguntaba', [de3ds(), formulario(), 200, de3ds({ payment_status: 'paid', ...cargos({ status: 'paid' }) })], /«paid»/],
      ['abrió otro reto mientras se preguntaba', [de3ds(), formulario(), 200, de3ds(cargos({ status: 'declined' }, { status: 'pending_payment' }))], /«pending_payment»/],
      ['el reto se quedó sin contestar', [de3ds({ payment_status: 'pending_payment', ...cargos({ status: 'pending_payment' }) }), formulario()], /todavía se podría pagar/],
      ['el formulario no contesta', [de3ds(), {}, 500], /error \(500\)/],
      ['el formulario no existe', [de3ds(), { object: 'error', type: 'resource_not_found_error' }, 404], /error \(404\)/],
      ['contesta otro formulario', [de3ds(), formulario({ id: PAGO.id })], /otro formulario/],
      ['es del otro modo', [de3ds(), formulario({ livemode: true })], /otro formulario/],
      ['no dice cuál es su formulario', [de3ds({ channel: null }), formulario()], /no viene/],
    ])('%s: no', async (_n, x, motivo) => {
      expect(await dice(...x)).toMatchObject({ sePuede: null, motivo: expect.stringMatching(motivo) });
    });
  });

  describe('sin referencia: se busca por el id del pago, como la app', () => {
    it('aparece y ya no se puede cobrar: sí', async () => {
      expect(await preguntar(conekta([deSinRef('ord_perdida')]), SIN_REF)).toEqual([{ sePuede: 'nunca_cobrado' }]);
    });
    it('aparece y se puede pagar, o una de varias: no', async () => {
      const abierta = deSinRef('ord_b', { payment_status: 'pending_payment' });
      expect(await motivo(preguntar(conekta([abierta]), SIN_REF))).toMatch(/todavía se podría pagar/);
      expect(await motivo(preguntar(conekta([deSinRef('ord_a'), abierta]), SIN_REF))).toMatch(/todavía se podría pagar/);
    });
    it.each<[string, unknown]>([
      ['cortada', { has_more: true, data: [] }],
      ['sin decir si hay más', { data: [] }],
      ['sin lista', { has_more: false }],
      ['con órdenes de otro pago', { has_more: false, data: [{ id: 'ord_x', metadata: { pago_id: 'otro' } }] }],
      ['con algo sin id de orden', { has_more: false, data: [{ id: 'x', metadata: { pago_id: SIN_REF.id } }] }],
    ])('una búsqueda %s no sirve: no', async (_n, lista) => {
      const r = preguntar(conekta([orden()], { [SIN_REF.id]: lista }), SIN_REF, PAGO);
      expect(await motivo(r)).toMatch(/búsqueda/);
    });
    it('no aparece, y no hay con qué comprobar que la búsqueda sirve: no', async () => {
      expect(await motivo(preguntar(conekta([]), SIN_REF))).toMatch(/no se sabe/);
      // La búsqueda tampoco encuentra la orden que sí existe: no sirve para ninguno de los dos. Antes, el que sí trae su
      // orden salía «devuelto»: la suya lo está, pero solo esta búsqueda dice que no hay otra cobrada (Fable, F2).
      const rota = conekta([orden()], { [PAGO.id]: { has_more: false, data: [] } });
      const nada = { sePuede: null, motivo: expect.stringMatching(/no se sabe/) };
      expect(await preguntar(rota, SIN_REF, PAGO)).toEqual([nada, nada]);
    });
    it('no aparece, y la misma búsqueda sí encuentra la orden de otro pago nombrado: nunca hubo cobro', async () => {
      expect(await preguntar(conekta([orden()]), SIN_REF, PAGO)).toEqual([{ sePuede: 'nunca_cobrado' }, { sePuede: 'devuelto' }]);
    });
    it.each([['pendiente'], ['pagado']])('no aparece y aquí está %s: no', async (status) => {
      expect(await motivo(preguntar(conekta([orden()]), { ...SIN_REF, status }, PAGO))).toMatch(/no aparece/);
    });
  });
});

/* Un aviso de dinero que no es de ningún pago de la base solo pasa si su orden no existe o ya se resolvió. Sin red. */
describe('consultarAvisosEnConekta', () => {
  const env = entornoConekta(llavesAvisoDePrueba().publica);
  const AVISO: AvisoPorConsultar = { id: '637306fb5eeaad00015eeb6f', eventoId: '637306fb5eeaad00015eeb6f', tipo: 'order.paid', orden: 'ord_2tAjena', pagoId: null, livemode: false };
  const OTRA = 'ord_2tDeLaCuenta';
  const PAGO_ID = '9c0f7f55-2f0b-4f0c-8f7e-3c1f0a5b2d22';
  /** La orden de otro sistema: devuelta completa y sin `pago_id`. */
  const ajena = (p: Obj = {}) => orden({ id: AVISO.orden, metadata: {}, ...p });
  /** El mismo aviso, como lo devuelve `GET /events/{id}`. */
  const evento = (p: Obj = {}): Obj => ({ id: AVISO.eventoId, object: 'event', type: 'order.paid', livemode: false, data: { object: { id: AVISO.orden, object: 'order' } }, ...p });
  const NO_EXISTE = { details: [{ message: 'The resource was not found.', code: 'conekta.errors.resource_not_found.entity' }], log_id: '1', object: 'error', type: 'resource_not_found_error' };
  type Contesta = { status?: number; cuerpo?: unknown };
  const nada: Contesta = { status: 404, cuerpo: NO_EXISTE };
  /** Conekta de mentira, por ruta. Lo que no está contesta el 404 de su documentación. */
  const conekta = (rutas: Record<string, Contesta | undefined>) =>
    vi.fn<typeof fetch>(async (u) => {
      const url = new URL(String(u));
      const r = rutas[url.pathname + url.search] ?? (url.pathname === `/checkouts/${FORM}` ? { cuerpo: pagado() } : nada);
      return Response.json(r.cuerpo ?? {}, { status: r.status ?? 200 });
    });
  /** La orden no existe, y todo lo que hace falta para creerlo. */
  const noExiste = (cambios: Record<string, Contesta | undefined> = {}) =>
    conekta({
      [`/events/${AVISO.eventoId}`]: { cuerpo: evento() },
      '/orders?limit=1': { cuerpo: { has_more: true, data: [{ id: OTRA }] } },
      [`/orders/${OTRA}`]: { cuerpo: orden({ id: OTRA }) },
      [`/orders?external_reference=${PAGO_ID}`]: { cuerpo: { has_more: false, data: [] } },
      ...cambios,
    });
  const con = (o: Obj) => conekta({ [`/orders/${AVISO.orden}`]: { cuerpo: o } });
  const preguntar = async (f: typeof fetch, a: Partial<AvisoPorConsultar> = {}) => (await consultarAvisosEnConekta(env, f, () => AHORA)([{ ...AVISO, ...a }]))[0];
  const seNiega = async (f: typeof fetch, motivo: RegExp, a: Partial<AvisoPorConsultar> = {}) => {
    const r = await preguntar(f, a);
    expect(r.sePuede).toBeNull();
    expect((r as { motivo: string }).motivo).toMatch(motivo);
    expect((r as { motivo: string }).motivo).not.toMatch(/secreto/i);
  };

  describe('su orden ya se resolvió: la misma regla que un pago de prueba', () => {
    it('se devolvió completa, o nunca se cobró y su formulario venció: sí, y solo lee', async () => {
      const f = con(ajena());
      expect(await preguntar(f)).toEqual({ sePuede: 'devuelto', pagoId: null });
      expect(f.mock.calls.map(([u, i]) => [String(u), i?.method, i?.body])).toEqual([`orders/${AVISO.orden}`, `checkouts/${FORM}`, `orders/${AVISO.orden}`].map((r) => [`https://api.conekta.io/${r}`, 'GET', undefined]));
      expect(await preguntar(con(vencida({ id: AVISO.orden, metadata: {} })), { tipo: 'order.expired' })).toEqual({ sePuede: 'nunca_cobrado', pagoId: null });
    });
    // Un 404 del formulario, o de la orden al releerla, no es «la orden no existe», aunque todo lo demás lo haría creer.
    it('con 3D Secure, un 404 a medio camino nunca cuenta como que la orden no existe', async () => {
      const CH = '01a20000-0000-7000-8000-0000000000f1';
      const suya = rechazada({ id: AVISO.orden, metadata: {}, checkout: undefined, channel: { checkout_request_id: CH } });
      const formulario = { id: CH, livemode: false, status: 'Expired', can_not_expire: false, expires_at: VENCIO };
      await seNiega(noExiste({ [`/orders/${AVISO.orden}`]: { cuerpo: suya } }), /error \(404\)/);
      let lecturas = 0;
      const base = noExiste({ [`/checkouts/${CH}`]: { cuerpo: formulario } });
      const seBorra = vi.fn<typeof fetch>(async (u, i) => (new URL(String(u)).pathname === `/orders/${AVISO.orden}` && lecturas++ === 0 ? Response.json(suya) : base(u, i)));
      await seNiega(seBorra, /error \(404\)/);
      expect(lecturas).toBe(2);
      // Con las dos lecturas y su formulario vencido, sí.
      expect(await preguntar(noExiste({ [`/orders/${AVISO.orden}`]: { cuerpo: suya }, [`/checkouts/${CH}`]: { cuerpo: formulario } }))).toEqual({ sePuede: 'nunca_cobrado', pagoId: null });
    });
    it('nadie intentó pagarla y ya venció: se pide su lista de cobros, y sin ella no', async () => {
      const suya = { [`/orders/${AVISO.orden}`]: { cuerpo: sinIntentos({ id: AVISO.orden, metadata: {}, charges: null }) } };
      const lista = `/orders/${AVISO.orden}/charges`;
      expect(await preguntar(conekta({ ...suya, [lista]: { cuerpo: { has_more: false, data: [] } } }), { tipo: 'order.created' })).toEqual({ sePuede: 'nunca_cobrado', pagoId: null });
      // La orden sí existe: que falte su lista no la vuelve una orden que no existe.
      const f = conekta({ ...suya, [`/events/${AVISO.eventoId}`]: { cuerpo: evento() }, '/orders?limit=1': { cuerpo: { data: [{ id: OTRA }] } }, [`/orders/${OTRA}`]: { cuerpo: orden({ id: OTRA }) } });
      await seNiega(f, /error \(404\)/);
    });
    it.each<[string, Obj, RegExp]>([
      ['abierta', vencida({ id: AVISO.orden, metadata: {}, payment_status: 'pending_payment' }), /todavía se podría pagar/],
      ['rechazada con el formulario abierto', vencida({ id: AVISO.orden, metadata: {}, payment_status: 'declined' }, { status: 'Issued', expires_at: AUN_NO }), /todavía se podría pagar/],
      ['pagada y sin devolver', ajena({ payment_status: 'paid', amount_refunded: 0, ...cargos(cargo({ status: 'paid', refunds: null })) }), /«paid»/],
      ['devuelta en parte', ajena({ payment_status: 'partially_refunded', amount_refunded: 5000 }), /«partially_refunded»/],
      ['con la devolución pendiente', ajena(devolucion({ status: 'pending' })), /sigue pendiente/],
      ['con la devolución en un estado que Conekta no explica', ajena(devolucion({ status: 'succeeded' })), /«succeeded».*no se sabe/],
      ['con contracargo', ajena({ payment_status: 'charged_back' }), /«charged_back»/],
      ['devuelta, y un cobro con contracargo', ajena(cargos(cargo({ chargeback: { id: 'cb_1' } }))), /contracargo/],
      ['de producción, con llaves de prueba', ajena({ livemode: true }), /modo/],
      ['sin decir su modo', ajena({ livemode: undefined }), /modo/],
      ['otra orden', ajena({ id: 'ord_otra' }), /otra orden/],
      ['en otra moneda', ajena({ currency: 'USD' }), /monto/],
      ['sin monto', ajena({ amount: undefined }), /monto/],
      ['con monto cero', ajena({ amount: 0, amount_refunded: 0 }), /monto/],
      ['con un pago_id que no se entiende', ajena({ metadata: { pago_id: 7 } }), /de qué pago/],
      ['que dice ser de dos pagos', ajena({ metadata: { pago_id: PAGO_ID }, external_reference: PAGO.id }), /de qué pago/],
      ['que no es del pago que dice el aviso', ajena({ metadata: { pago_id: PAGO_ID } }), /de qué pago/],
    ])('%s: no', async (_n, o, motivo) => {
      await seNiega(con(o), motivo, _n.startsWith('que no es del') ? { pagoId: PAGO.id } : {});
    });
    it('un cuerpo vacío o que no es una orden: no', async () => {
      for (const cuerpo of [null, [], 'hola', {}]) await seNiega(conekta({ [`/orders/${AVISO.orden}`]: { cuerpo } }), /otra orden/);
    });

    describe('la orden dice ser de un pago de la app (uno ya borrado): también se buscan las otras de ese pago', () => {
      const suya = ajena({ metadata: { pago_id: PAGO_ID }, external_reference: PAGO_ID });
      const busca = (...ordenes: Obj[]) => conekta({ ...Object.fromEntries(ordenes.map((o) => [`/orders/${String(o.id)}`, { cuerpo: o }])), [`/orders?external_reference=${PAGO_ID}`]: { cuerpo: { has_more: false, data: ordenes } } });
      it('es la única: sí, y dice de qué pago es', async () => {
        expect(await preguntar(busca(suya))).toEqual({ sePuede: 'devuelto', pagoId: PAGO_ID });
        expect(await preguntar(busca(suya), { pagoId: PAGO_ID })).toEqual({ sePuede: 'devuelto', pagoId: PAGO_ID });
      });
      it('hay otra cobrada, o la búsqueda no sirve: no', async () => {
        await seNiega(busca(suya, orden({ id: 'ord_doble', metadata: { pago_id: PAGO_ID }, payment_status: 'paid' })), /«paid»/);
        await seNiega(con(suya), /error \(404\)/);
      });
    });
  });

  describe('su orden no existe', () => {
    it('la misma llave encuentra ese aviso y lee otra orden de la cuenta: sí', async () => {
      const f = noExiste();
      expect(await preguntar(f)).toEqual({ sePuede: 'no_existe', pagoId: null });
      for (const [, i] of f.mock.calls) expect([i?.method, i?.body]).toEqual(['GET', undefined]);
      expect(await preguntar(noExiste(), { pagoId: PAGO_ID })).toEqual({ sePuede: 'no_existe', pagoId: PAGO_ID });
    });
    const EVENTO = `/events/${AVISO.eventoId}`;
    it.each<[string, Record<string, Contesta | undefined>, RegExp]>([
      ['la llave tampoco encuentra el aviso (es de otra cuenta o de otro ambiente)', { [EVENTO]: undefined }, /otra cuenta/],
      ['al buscar el aviso, un 401', { [EVENTO]: { status: 401 } }, /error \(401\)/],
      ['al buscar el aviso, un 500', { [EVENTO]: { status: 500 } }, /error \(500\)/],
      ['contesta con otro aviso', { [EVENTO]: { cuerpo: evento({ id: 'otro' }) } }, /otra cuenta/],
      ['el aviso es de otro tipo', { [EVENTO]: { cuerpo: evento({ type: 'order.created' }) } }, /otra cuenta/],
      ['el aviso es de producción', { [EVENTO]: { cuerpo: evento({ livemode: true }) } }, /otra cuenta/],
      ['el aviso no dice su modo', { [EVENTO]: { cuerpo: evento({ livemode: undefined }) } }, /otra cuenta/],
      ['el aviso habla de otra orden', { [EVENTO]: { cuerpo: evento({ data: { object: { id: 'ord_otra' } } }) } }, /otra cuenta/],
      ['el aviso no habla de ninguna orden', { [EVENTO]: { cuerpo: evento({ data: {} }) } }, /otra cuenta/],
      ['la cuenta no tiene ninguna orden con que comprobar', { '/orders?limit=1': { cuerpo: { has_more: false, data: [] } } }, /permiso/],
      ['no deja ver la lista de órdenes', { '/orders?limit=1': { status: 401 } }, /error \(401\)/],
      ['la lista trae esa misma orden', { '/orders?limit=1': { cuerpo: { data: [{ id: AVISO.orden }] } } }, /permiso/],
      ['no puede leer la otra orden', { [`/orders/${OTRA}`]: undefined }, /permiso/],
      ['la otra orden es de otro modo', { [`/orders/${OTRA}`]: { cuerpo: orden({ id: OTRA, livemode: true }) } }, /permiso/],
      ['un 404 que no es el de Conekta', { [`/orders/${AVISO.orden}`]: { status: 404, cuerpo: { message: 'no Route matched' } } }, /error \(404\)/],
      ['un 404 que dice otro error', { [`/orders/${AVISO.orden}`]: { status: 404, cuerpo: { ...NO_EXISTE, type: 'authentication_error' } } }, /error \(404\)/],
    ])('%s: no', async (_n, cambios, motivo) => {
      await seNiega(noExiste(cambios), motivo);
    });
    it('y el pago que dice el aviso tiene otra orden, o no se pudo buscar: no', async () => {
      const lista = (cuerpo: unknown, status = 200) => noExiste({ [`/orders?external_reference=${PAGO_ID}`]: { cuerpo, status } });
      await seNiega(lista({ has_more: false, data: [orden({ metadata: { pago_id: PAGO_ID } })] }), /otra orden/, { pagoId: PAGO_ID });
      await seNiega(lista({ has_more: true, data: [] }), /otra orden/, { pagoId: PAGO_ID });
      await seNiega(lista({}, 500), /error \(500\)/, { pagoId: PAGO_ID });
    });
    it('dijo que no existe y su propia lista la trae: no, aunque al volver a pedirla ya aparezca', async () => {
      const f = noExiste({ '/orders?limit=1': { cuerpo: { data: [{ id: AVISO.orden }] } }, [`/orders/${AVISO.orden}`]: { cuerpo: ajena({ payment_status: 'paid' }) } });
      f.mockImplementationOnce(async () => Response.json(NO_EXISTE, { status: 404 }));
      await seNiega(f, /permiso/);
    });
    it('un aviso cuyo id no se puede buscar en Conekta: no', async () => {
      await seNiega(noExiste(), /otra cuenta/, { eventoId: null });
    });
  });

  it.each([[401], [402], [429], [500], [503]])('un %i al pedir la orden: no', async (status) => {
    await seNiega(noExiste({ [`/orders/${AVISO.orden}`]: { status, cuerpo: NO_EXISTE } }), new RegExp(`error \\(${status}\\)`));
  });
  it('sin red, o con una respuesta que no es JSON: no, y no enseña el error', async () => {
    await seNiega(vi.fn<typeof fetch>(async () => Promise.reject(new Error('secreto@correo.mx'))), /no contestó/);
    await seNiega(vi.fn<typeof fetch>(async () => new Response('<html>', { status: 200 })), /no contestó/);
    await seNiega(vi.fn<typeof fetch>(async () => new Response('<html>', { status: 404 })), /error \(404\)/);
  });
  it('sin llaves, de otro ambiente, sin decir su ambiente o sin una orden que se pueda consultar: ni siquiera pregunta', async () => {
    const f = noExiste();
    expect((await consultarAvisosEnConekta({}, f)([AVISO]))[0]).toEqual({ sePuede: null, motivo: expect.stringMatching(/Faltan las llaves/) });
    await seNiega(f, /modo/, { livemode: true });
    await seNiega(f, /modo/, { livemode: null });
    await seNiega(f, /orden/, { orden: '../customers' });
    expect(f).not.toHaveBeenCalled();
  });
  it('varios: cada uno con su respuesta, en el mismo orden', async () => {
    const f = noExiste({ '/orders/ord_devuelta': { cuerpo: ajena({ id: 'ord_devuelta' }) } });
    const r = await consultarAvisosEnConekta(env, f, () => AHORA)([AVISO, { ...AVISO, id: 'b', orden: 'ord_devuelta' }, { ...AVISO, id: 'c', livemode: true }]);
    expect(r.map((x) => x.sePuede)).toEqual(['no_existe', 'devuelto', null]);
  });
});
