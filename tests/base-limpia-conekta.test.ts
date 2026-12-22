import { describe, expect, it, vi } from 'vitest';
import { consultarEnConekta, revisarPago, type PagoPorConsultar } from '@/lib/apertura/consulta-conekta';
import { entornoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';

/* Un pago de prueba solo se borra si Conekta dice, sin dudas, que se cobró y se devolvió completo, o que nunca se cobró y ya no se puede cobrar. Sin red. */

const PAGO: PagoPorConsultar = { id: '4b1d6d0e-6f0c-4a3e-9d6a-0d8d1c9a7b11', provider: 'conekta', providerRef: 'ord_2tPrueba', amountCents: 15000, status: 'pagado' };
const AHORA = new Date('2026-12-28T21:00:00-05:00');
const VENCIO = Math.floor(AHORA.getTime() / 1000) - 60;
type Obj = Record<string, unknown>;
const cargo = (p: Obj = {}): Obj => ({ id: 'ch_1', status: 'refunded', amount: 15000, refunds: { object: 'list', has_more: false, total: 1, data: [{ object: 'refund', amount: -15000, id: 'r1', auth_code: '1' }] }, ...p });
const cargos = (...data: Obj[]): Obj => ({ charges: { object: 'list', has_more: false, data } });
/** La orden devuelta completa, como el ejemplo de /docs/reembolsar-orden (2026-07-21). */
const orden = (p: Obj = {}): Obj => ({
  id: PAGO.providerRef, livemode: false, currency: 'MXN', amount: 15000, amount_refunded: 15000, payment_status: 'refunded',
  metadata: { pago_id: PAGO.id }, customer_info: { name: 'Nombre Secreto', email: 'secreto@correo.mx' }, ...cargos(cargo()), ...p,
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
    ['pagada y sin devolver', orden({ payment_status: 'paid', amount_refunded: 0, ...cargos(cargo({ status: 'paid', refunds: null })) }), /«paid»/],
    ['devuelta en parte', orden({ payment_status: 'partially_refunded', amount_refunded: 5000 }), /«partially_refunded»/],
    ['con contracargo', orden({ payment_status: 'charged_back' }), /«charged_back»/],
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
    ['otro cobro que «no se cobró» y trae hora de pago', orden(cargos(cargo(), { id: 'ch_2', status: 'expired', amount: 15000, paid_at: 1766900000 })), /hora de pago/],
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
    ['cancelada por la app', vencida({ payment_status: 'voided', ...cargos({ status: 'voided', amount: 15000 }) })],
    ['varios intentos, ninguno cobró', vencida(cargos({ status: 'declined' }, { status: 'expired' }, { status: 'canceled' }))],
    ['nadie lo intentó y la lista de cobros llega vacía', vencida(cargos())],
  ])('%s: sí', (_n, o) => {
    expect(revisarPago(o, PAGO, false, AHORA)).toEqual({ sePuede: 'nunca_cobrado' });
  });
  it.each<[string, unknown, RegExp]>([
    ['sigue abierta', vencida({ payment_status: 'pending_payment' }, { status: 'Issued', expires_at: VENCIO + 3600 }), /«pending_payment».*todavía se podría pagar/],
    ['pendiente aunque el formulario ya venció', vencida({ payment_status: 'pending_payment' }), /todavía se podría pagar/],
    ['rechazada con el formulario abierto: se puede volver a intentar', vencida({ payment_status: 'declined' }, { status: 'Issued', expires_at: VENCIO + 3600 }), /«Issued».*todavía se podría pagar/],
    ['cancelada y el formulario no dice que venció', vencida({ payment_status: 'canceled' }, { status: 'Cancelled' }), /todavía se podría pagar/],
    ['sin formulario', vencida({ checkout: undefined }), /todavía se podría pagar/],
    ['dice vencido y su hora aún no pasa', vencida({}, { expires_at: VENCIO + 3600 }), /todavía se podría pagar/],
    ['dice vencido y no trae su hora', vencida({}, { expires_at: null }), /todavía se podría pagar/],
    ['no vence nunca', vencida({}, { can_not_expire: true }), /todavía se podría pagar/],
    ['preautorizada', vencida({ payment_status: 'pre_authorized' }), /«pre_authorized»/],
    ['sin estado', vencida({ payment_status: undefined }), /no se entiende/],
    ['un cobro en curso', vencida(cargos({ status: 'pending_payment' })), /«pending_payment»/],
    ['un cobro pagado', vencida(cargos({ status: 'declined' }, { status: 'paid' })), /«paid»/],
    ['un cobro con hora de pago', vencida(cargos({ status: 'expired', paid_at: 1735000000 })), /hora de pago/],
    ['sin lista de cobros', vencida({ charges: undefined }), /lista completa de los cobros/],
    ['lista de cobros cortada', vencida({ charges: { has_more: true, data: [] } }), /lista completa de los cobros/],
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

describe('consultarEnConekta', () => {
  const env = entornoConekta(llavesAvisoDePrueba().publica);
  const SIN_REF: PagoPorConsultar = { id: '9c0f7f55-2f0b-4f0c-8f7e-3c1f0a5b2d22', provider: 'conekta', providerRef: null, amountCents: 15000, status: 'vencido' };
  const deSinRef = (id: string, p: Obj = {}) => vencida({ id, metadata: { pago_id: SIN_REF.id }, ...p });
  /** Conekta de mentira: las órdenes por id y lo que contesta cada búsqueda. */
  function conekta(ordenes: Obj[], busquedas: Record<string, unknown> = {}) {
    return vi.fn<typeof fetch>(async (u) => {
      const url = new URL(String(u));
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
    expect(f.mock.calls.map(([u]) => String(u)).sort()).toEqual([`https://api.conekta.io/orders/ord_2tPrueba`, `https://api.conekta.io/orders?external_reference=${PAGO.id}`]);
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
