import { describe, expect, it } from 'vitest';
import { MOTIVOS_RECHAZO } from '@/db/schema';
import { DEVOLUCION_CONFIRMADA, MOTIVOS_CONEKTA, ORIGENES_CONEKTA, avisoDeConekta, estadoDeOrden, motivoDeConekta, nombreParaConekta, sinCargosVivos } from '@/lib/pagos/conekta-traduce';
import { FirmaInvalidaError } from '@/lib/pagos/tipos';

// Formas de Conekta: orden y cargos de developers.conekta.com/docs/order (2026-11-26) y reference/getcharges;
// evento del aviso de docs/autenticación-webhooks (2026-08-05). Horas en segundos Unix (getcharges).
const PAGO = '6f1c1d0e-8a4b-4c1e-9d2a-1b2c3d4e5f60';
const PAGADO_EN = 1797778800; // 2026-12-20T15:00:00Z
const PAGADO = new Date('2026-12-20T15:00:00Z');

// Medido en la cuenta de prueba (Q4a, 2026-12-28): con otra letra Conekta contesta 422 y esa alumna no podría pagar.
describe('nombreParaConekta', () => {
  it.each([
    ['María José Núñez', 'María José Núñez'],
    ["D'Angelo García-López, Ma. Zoë", "D'Angelo García-López, Ma. Zoë"],
    ['D’Angelo Pérez', "D'Angelo Pérez"], // el apóstrofo del iPhone
    ['Ana\u0301 Ruiz', 'Aná Ruiz'], // el acento separado
    ['Ana–Eva Ruiz', 'Ana-Eva Ruiz'],
    ['Ștefan Nguyễn Łucja İnci', 'Stefan Nguyen Lucja Inci'],
    ['Đorđe Aydın', 'Dorde Aydin'],
    ['Ana 🌸 Ruiz 2', 'Ana Ruiz'],
    ['Ana (Nena) "Ruiz"', 'Ana Nena Ruiz'],
    ['Ana Mª López', 'Ana M López'],
    ['  Ana\t Ruiz  ', 'Ana Ruiz'],
  ])('%s → %s', (de, a) => {
    expect(nombreParaConekta(de)).toBe(a);
  });

  it('sin ninguna letra que Conekta acepte: «Alumna», nunca vacío ni puros signos', () => {
    for (const n of ['', ' ', '🌸', '李娜', 'Анна', '.', "-'-", '123']) expect(nombreParaConekta(n)).toBe('Alumna');
  });
});

const cargo = (o: Record<string, unknown> = {}) => ({
  id: 'chr_1',
  object: 'charge',
  status: 'paid',
  amount: 210000,
  currency: 'MXN',
  paid_at: PAGADO_EN,
  failure_code: null,
  order_id: 'ord_1',
  payment_method: { object: 'card_payment', type: 'credit', brand: 'VISA', last4: '4242', name: 'Ana López', exp_month: '12', exp_year: '30' },
  ...o,
});
const orden = (o: Record<string, unknown> = {}, cargos: unknown[] = []) => ({
  id: 'ord_1',
  object: 'order',
  livemode: false,
  amount: 210000,
  currency: 'mxn',
  metadata: { pago_id: PAGO },
  charges: { object: 'list', has_more: false, data: cargos },
  ...o,
});
const evento = (type: string, object: unknown, previo: Record<string, unknown> = {}) => ({
  id: 'evt_1',
  object: 'event',
  type,
  livemode: false,
  created_at: PAGADO_EN,
  data: { object, previous_attributes: previo },
});
const TARJETA = { marca: 'visa', ultimos4: '4242' };

describe('motivoDeConekta (spec 3b §4; investigación, renglón 9)', () => {
  it('la tabla del renglón 9, y cada valor es uno de los seis', () => {
    expect(MOTIVOS_CONEKTA).toEqual({
      insufficient_funds: 'fondos',
      card_over_limit: 'fondos',
      invalid_cvc: 'datos',
      invalid_expiry_month: 'datos',
      invalid_expiry_year: 'datos',
      invalid_expiration_date: 'datos',
      expired_card: 'vencida',
      card_declined: 'banco',
      call_issuer: 'banco',
      stolen_card: 'banco',
      suspicious_behaviour: 'banco',
      suspected_fraud: 'banco',
      blocked_payment_source: 'banco',
      attempts_over_limit: 'banco',
      amount_over_limit: 'banco',
      processing_error: 'tecnico',
    });
    for (const m of Object.values(MOTIVOS_CONEKTA)) expect(MOTIVOS_RECHAZO).toContain(m);
  });

  it('el fraude se ve como banco (§11.10); lo desconocido, vacío o que no es texto, tecnico', () => {
    expect(motivoDeConekta('stolen_card')).toBe('banco');
    expect(motivoDeConekta('suspected_fraud')).toBe('banco');
    expect(motivoDeConekta('codigo_nuevo')).toBe('tecnico');
    expect(motivoDeConekta(undefined)).toBe('tecnico');
    expect(motivoDeConekta(402)).toBe('tecnico');
    expect(motivoDeConekta('toString')).toBe('tecnico'); // no se cuela lo que hereda un objeto
  });

  it('verificacion aún no tiene código de Conekta: lo saca Q4a con la tarjeta 4000000000002925', () => {
    expect(Object.values(MOTIVOS_CONEKTA)).not.toContain('verificacion');
  });
});

describe('estadoDeOrden (investigación, renglón 11)', () => {
  it('pagada: monto, moneda en mayúsculas, la tarjeta sin el nombre y la hora del cargo', () => {
    expect(estadoDeOrden(orden({ payment_status: 'paid' }, [cargo()]))).toEqual({
      estado: 'pagado',
      referencia: 'ord_1',
      montoCents: 210000,
      moneda: 'MXN',
      detalle: TARJETA,
      cobradoEn: PAGADO,
      codigoFallo: null,
      cargosCobrados: ['chr_1'],
    });
  });

  it('devuelta o con contracargo: el cobro sí pasó', () => {
    for (const s of ['refunded', 'partially_refunded', 'charged_back']) {
      expect(estadoDeOrden(orden({ payment_status: s }, [cargo()]))).toMatchObject({ estado: 'pagado', cobradoEn: PAGADO });
    }
  });

  it('sin cargos: pending_payment es pendiente; vencida o cancelada, lo suyo; un estado desconocido o ausente, en_proceso', () => {
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }))).toMatchObject({ estado: 'pendiente', codigoFallo: null, detalle: null });
    // Revisión aparte de Q1: sin payment_status conocido no se sabe si nadie pagó; nunca «no se cobró» sin saberlo.
    expect(estadoDeOrden(orden())).toMatchObject({ estado: 'en_proceso' });
    expect(estadoDeOrden(orden({ payment_status: 'algo_nuevo' }))).toMatchObject({ estado: 'en_proceso' });
    expect(estadoDeOrden(orden({ payment_status: 'expired' }))).toMatchObject({ estado: 'vencido', codigoFallo: null });
    expect(estadoDeOrden(orden({ payment_status: 'canceled' }))).toMatchObject({ estado: 'fallido', codigoFallo: null });
    expect(estadoDeOrden(orden({ payment_status: 'voided' }))).toMatchObject({ estado: 'fallido', codigoFallo: null });
  });

  it('en proceso con un cargo pendiente; con el último rechazado, pendiente con su motivo (el checkout sigue vivo)', () => {
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [cargo({ status: 'pending_payment', paid_at: null })]))).toMatchObject({ estado: 'en_proceso', cobradoEn: null });
    const rechazado = cargo({ id: 'chr_2', status: 'declined', paid_at: null, failure_code: 'insufficient_funds', created_at: 20 });
    const viejo = cargo({ id: 'chr_0', status: 'declined', paid_at: null, failure_code: 'invalid_cvc', created_at: 10 });
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado, viejo]))).toMatchObject({ estado: 'pendiente', codigoFallo: 'fondos' });
  });

  it('rechazada y con el checkout cerrado: fallido con el motivo del último cargo (tecnico si no trae)', () => {
    expect(estadoDeOrden(orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [cargo({ status: 'declined', paid_at: null, failure_code: 'stolen_card' })]))).toMatchObject({ estado: 'fallido', codigoFallo: 'banco' });
    expect(estadoDeOrden(orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [cargo({ status: 'declined', paid_at: null, failure_code: null })]))).toMatchObject({ estado: 'fallido', codigoFallo: 'tecnico' });
  });

  it('un estado que no conoce, con cargos, es en_proceso: nunca «no se cobró» sin saberlo (3b §17, caso 11)', () => {
    expect(estadoDeOrden(orden({ payment_status: 'algo_nuevo' }, [cargo({ status: 'algo_nuevo', paid_at: null })]))).toMatchObject({ estado: 'en_proceso' });
  });

  // Revisión «Dinero: nunca suponer» del 2026-12-19, hallazgos 3 y 4: Conekta no publica la lista de estados.
  it('un cargo pagado o en curso con la orden sin pagar es en_proceso, aunque la orden diga vencida o cancelada', () => {
    const enCurso = cargo({ status: 'pending_confirmation', paid_at: null }); // el ejemplo de docs/order para order.pending_payment
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [enCurso]))).toMatchObject({ estado: 'en_proceso' });
    expect(estadoDeOrden(orden({ payment_status: 'expired' }, [enCurso]))).toMatchObject({ estado: 'en_proceso' });
    expect(estadoDeOrden(orden({ payment_status: 'canceled' }, [cargo()]))).toMatchObject({ estado: 'en_proceso' }); // `cargo()` viene pagado
    // Vivo = cobró o puede cobrar (revisión aparte de Q1, punto 4): también devuelto, desconocido o sin status.
    for (const s of ['refunded', 'charged_back', 'algo_nuevo', undefined]) {
      expect(estadoDeOrden(orden({ payment_status: 'expired' }, [cargo({ status: s, paid_at: null })]))).toMatchObject({ estado: 'en_proceso' });
    }
    const rechazado = cargo({ id: 'chr_2', status: 'declined', paid_at: null, failure_code: 'insufficient_funds', created_at: 20 });
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado, cargo({ id: 'chr_1', status: 'pending_confirmation', paid_at: null, created_at: 10 })]))).toMatchObject({ estado: 'en_proceso' });
  });

  it('sin orden o sin id: no_existe; datos raros no se copian', () => {
    const nada = { estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null };
    expect(estadoDeOrden(null)).toEqual(nada);
    expect(estadoDeOrden({ object: 'order' })).toEqual(nada);
    const raro = estadoDeOrden(orden({ payment_status: 'paid', amount: 12.5 }, [cargo({ payment_method: { brand: 'visa', last4: '42', name: 'Ana' }, paid_at: 'ayer' })]));
    expect(raro).toMatchObject({ montoCents: null, detalle: { marca: 'visa' }, cobradoEn: null });
  });

  // Decisión 9 de la sesión 2 (segunda revisión de Q1): ninguna fuente dice que la orden traiga `charges.data` completo
  // (plan, «No se sabe»: cuántos cargos trae como máximo). Sin lista, o con la lista cortada, no se sabe: cuenta como vivo.
  it('sin lista de cargos o con la lista cortada no se sabe: en_proceso, aunque la orden diga vencida, cancelada o rechazada', () => {
    const rechazado = cargo({ status: 'declined', paid_at: null, failure_code: 'card_declined' });
    const listas: [string, unknown][] = [
      ['sin charges', undefined],
      ['charges null', null],
      ['sin data', { object: 'list', has_more: false }],
      ['data que no es lista', { object: 'list', has_more: false, data: 'x' }],
      ['cortada', { object: 'list', has_more: true, data: [] }],
      ['cortada con un rechazado', { object: 'list', has_more: true, data: [rechazado] }],
      ['sin has_more', { object: 'list', data: [rechazado] }],
      ['un cargo que no se entiende', { object: 'list', has_more: false, data: [rechazado, 'raro'] }],
    ];
    for (const [nombre, charges] of listas) {
      for (const s of ['expired', 'canceled', 'voided', 'declined', 'pending_payment', undefined]) {
        expect(estadoDeOrden(orden({ payment_status: s, charges })), `${nombre}, ${s}`).toMatchObject({ estado: 'en_proceso', codigoFallo: null });
      }
    }
  });

  it('pagada sin lista de cargos: pagado, porque lo dice la orden, sin tarjeta ni hora', () => {
    expect(estadoDeOrden(orden({ payment_status: 'paid', charges: undefined }))).toMatchObject({ estado: 'pagado', detalle: null, cobradoEn: null });
  });

  it('rechazada con un cargo vivo en segundo lugar: en_proceso (no basta mirar el primero)', () => {
    const rechazado = cargo({ id: 'chr_0', status: 'declined', paid_at: null, failure_code: 'card_declined' });
    expect(estadoDeOrden(orden({ payment_status: 'declined' }, [rechazado, cargo({ status: 'pending_confirmation', paid_at: null })]))).toMatchObject({ estado: 'en_proceso' });
  });
});

describe('avisoDeConekta (investigación, renglón 12)', () => {
  it('order.paid: cobro.pagado con todo lo del 3a', () => {
    expect(avisoDeConekta(evento('order.paid', orden({ payment_status: 'paid' }, [cargo()])))).toEqual({
      eventoId: 'evt_1',
      tipo: 'cobro.pagado',
      referencia: 'ord_1',
      pagoId: PAGO,
      reembolsoId: null,
      montoCents: 210000,
      moneda: 'MXN',
      detalle: TARJETA,
      cobradoEn: PAGADO,
      codigoFallo: null,
      mueveDinero: true,
    });
  });

  it('charge.declined: cobro.rechazado con la orden del cargo y su motivo', () => {
    expect(avisoDeConekta(evento('charge.declined', cargo({ status: 'declined', paid_at: null, failure_code: 'card_declined' })))).toMatchObject({
      tipo: 'cobro.rechazado',
      referencia: 'ord_1',
      pagoId: null,
      montoCents: 210000,
      codigoFallo: 'banco',
      cobradoEn: null,
      mueveDinero: true,
    });
  });

  it('declinada, cancelada o anulada: cobro.fallido; vencida: cobro.vencido', () => {
    const declinada = orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [cargo({ status: 'declined', paid_at: null, failure_code: 'insufficient_funds' })]);
    expect(avisoDeConekta(evento('order.declined', declinada))).toMatchObject({ tipo: 'cobro.fallido', pagoId: PAGO, codigoFallo: 'fondos' });
    expect(avisoDeConekta(evento('order.canceled', orden({ payment_status: 'canceled' })))).toMatchObject({ tipo: 'cobro.fallido', codigoFallo: null });
    expect(avisoDeConekta(evento('order.voided', orden({ payment_status: 'voided' })))).toMatchObject({ tipo: 'cobro.fallido' });
    expect(avisoDeConekta(evento('order.expired', orden({ payment_status: 'expired' })))).toMatchObject({ tipo: 'cobro.vencido', referencia: 'ord_1', pagoId: PAGO });
  });

  it('order.pending_payment: en proceso solo con un cargo pendiente; sin él, no mueve dinero', () => {
    expect(avisoDeConekta(evento('order.pending_payment', orden({ payment_status: 'pending_payment' }, [cargo({ status: 'pending_payment', paid_at: null })])))).toMatchObject({ tipo: 'cobro.en_proceso', pagoId: PAGO });
    expect(avisoDeConekta(evento('order.pending_payment', orden({ payment_status: 'pending_payment' })))).toMatchObject({ tipo: 'otro', mueveDinero: false });
  });

  // Revisión «Dinero: nunca suponer» del 2026-12-19, hallazgos 3 y 7, y pregunta 7.
  it('en curso con pending_confirmation; los order.* sin caso propio conservan su referencia; pagoId también de external_reference', () => {
    const enCurso = orden({ payment_status: 'pending_payment' }, [cargo({ status: 'pending_confirmation', paid_at: null })]);
    expect(avisoDeConekta(evento('order.pending_payment', enCurso))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1' });
    expect(avisoDeConekta(evento('order.under_fraud_review', enCurso))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1' });
    expect(avisoDeConekta(evento('order.fraudulent', orden({ payment_status: 'declined' })))).toMatchObject({ tipo: 'otro', mueveDinero: true, referencia: 'ord_1' });
    expect(avisoDeConekta(evento('order.paid', orden({ payment_status: 'paid', metadata: {}, external_reference: PAGO }, [cargo()])))).toMatchObject({ tipo: 'cobro.pagado', pagoId: PAGO });
  });

  it('devoluciones desde su panel: reembolso.externo por lo devuelto en ese aviso (decisión 2)', () => {
    expect(avisoDeConekta(evento('order.refunded', orden({ payment_status: 'refunded', amount_refunded: 210000 }, [cargo()]), { amount_refunded: 0 }))).toMatchObject({ tipo: 'reembolso.externo', referencia: 'ord_1', pagoId: PAGO, montoCents: 210000, reembolsoId: null });
    expect(avisoDeConekta(evento('order.partially_refunded', orden({ payment_status: 'partially_refunded', amount_refunded: 150000 }, [cargo()]), { amount_refunded: 100000 }))).toMatchObject({ tipo: 'reembolso.externo', montoCents: 50000 });
    expect(avisoDeConekta(evento('order.partially_refunded', orden({ payment_status: 'partially_refunded', amount_refunded: 50000 }, [cargo()])))).toMatchObject({ montoCents: 50000 });
  });

  it('contracargos, de la orden o del cargo', () => {
    expect(avisoDeConekta(evento('order.charged_back', orden({ payment_status: 'charged_back' }, [cargo()])))).toMatchObject({ tipo: 'contracargo', referencia: 'ord_1', montoCents: 210000 });
    expect(avisoDeConekta(evento('charge.chargeback', cargo({ status: 'charged_back' })))).toMatchObject({ tipo: 'contracargo', referencia: 'ord_1' });
  });

  it('charge.paid dice qué cargo cobró y de qué orden, sin mover dinero; sin su id, null', () => {
    expect(avisoDeConekta(evento('charge.paid', cargo({ id: 'chr_2' })))).toMatchObject({ tipo: 'otro', mueveDinero: false, referencia: 'ord_1', cargoCobrado: 'chr_2' });
    expect(avisoDeConekta(evento('charge.paid', cargo({ id: undefined })))).toMatchObject({ cargoCobrado: null });
    for (const t of ['charge.created', 'charge.pending', 'order.paid']) expect(avisoDeConekta(evento(t, cargo()))).not.toHaveProperty('cargoCobrado');
  });

  it('cargosCobrados: los que cobraron, también devueltos, en cualquier estado de la orden; sin ninguno, no viene', () => {
    const de = (payment_status: string, cargos: unknown[]) => estadoDeOrden(orden({ payment_status }, cargos)).cargosCobrados;
    const pendiente = cargo({ id: 'chr_0', status: 'pending_payment', paid_at: null });
    expect(de('paid', [cargo(), cargo({ id: 'chr_2' })])).toEqual(['chr_1', 'chr_2']);
    expect(de('partially_refunded', [cargo({ status: 'refunded' }), cargo({ id: 'chr_2' })])).toEqual(['chr_1', 'chr_2']);
    expect(de('paid', [pendiente, cargo({ id: undefined })])).toEqual([null]);
    expect(de('pending_payment', [cargo(), cargo({ id: 'chr_2' })])).toEqual(['chr_1', 'chr_2']);
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [pendiente]))).not.toHaveProperty('cargosCobrados');
  });

  it('los que repiten otro aviso no mueven dinero; uno desconocido sí, para que alguien lo revise', () => {
    for (const t of ['order.created', 'order.updated', 'charge.created', 'charge.paid', 'charge.pending', 'charge.refunded', 'charge.expired', 'charge.canceled']) {
      expect(avisoDeConekta(evento(t, cargo()))).toMatchObject({ tipo: 'otro', mueveDinero: false });
    }
    // charge.fraudulent conserva la orden de su cargo, para que «Por revisar» sepa de cuál es (como el hallazgo 7 con order.*).
    for (const t of ['charge.fraudulent', 'charge.reversed']) expect(avisoDeConekta(evento(t, cargo()))).toMatchObject({ tipo: 'otro', mueveDinero: true, referencia: 'ord_1' });
    expect(avisoDeConekta(evento('algo.nuevo', {}))).toMatchObject({ tipo: 'otro', mueveDinero: true, referencia: null });
  });

  // Revisión aparte de Q1 (hallazgo 4 de «Dinero: nunca suponer»): un cargo que cobró o puede cobrar gana a una orden que
  // dice vencida, cancelada, anulada o rechazada. El 3a aplica cobro.fallido y cobro.vencido sin consultar: cerraría el pago.
  it('expired, canceled, voided o declined con un cargo vivo: cobro.en_proceso con su referencia y pagoId', () => {
    const vivo = (s?: string) => (s === undefined ? cargo({ status: undefined, paid_at: null }) : cargo({ status: s, paid_at: null }));
    const casos: [string, unknown[]][] = [
      ['order.expired', [vivo('pending_confirmation')]],
      ['order.canceled', [cargo()]], // `cargo()` viene pagado
      ['order.voided', [vivo('pending_payment')]],
      ['order.declined', [vivo('pending_confirmation'), cargo({ id: 'chr_0', status: 'declined', paid_at: null, failure_code: 'card_declined' })]],
      ['order.expired', [vivo('algo_nuevo')]],
      ['order.expired', [vivo()]],
    ];
    for (const [t, cargos] of casos) {
      const estado = t.slice('order.'.length);
      expect(avisoDeConekta(evento(t, orden({ payment_status: estado }, cargos)))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1', pagoId: PAGO, mueveDinero: true });
    }
  });

  it('order.under_fraud_review: con un cargo vivo, en proceso; sin él, otro que mueve dinero y con su referencia', () => {
    expect(avisoDeConekta(evento('order.under_fraud_review', orden({ payment_status: 'pending_payment' }, [cargo()])))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1', pagoId: PAGO });
    const sinVivo = orden({ payment_status: 'pending_payment' }, [cargo({ status: 'declined', paid_at: null, failure_code: 'card_declined' })]);
    expect(avisoDeConekta(evento('order.under_fraud_review', sinVivo))).toMatchObject({ tipo: 'otro', mueveDinero: true, referencia: 'ord_1', pagoId: PAGO });
    expect(avisoDeConekta(evento('order.under_fraud_review', orden({ payment_status: 'pending_payment' })))).toMatchObject({ tipo: 'otro', mueveDinero: true, referencia: 'ord_1' });
  });

  it('order.pending_payment sigue como el plan: un cargo pagado o devuelto no es «en curso»; sin cargo en curso, otro sin dinero', () => {
    for (const s of ['paid', 'refunded', 'declined']) {
      expect(avisoDeConekta(evento('order.pending_payment', orden({ payment_status: 'pending_payment' }, [cargo({ status: s })])))).toMatchObject({ tipo: 'otro', mueveDinero: false });
    }
    expect(avisoDeConekta(evento('order.pending_payment', orden({ payment_status: 'pending_payment' }, [cargo({ status: undefined, paid_at: null })])))).toMatchObject({ tipo: 'cobro.en_proceso' });
  });

  it('sin id no se puede guardar; un pago_id que no es uuid no se usa', () => {
    expect(() => avisoDeConekta({ type: 'order.paid', data: { object: orden() } })).toThrow(FirmaInvalidaError);
    expect(() => avisoDeConekta('no es un objeto')).toThrow(FirmaInvalidaError);
    expect(avisoDeConekta(evento('order.paid', orden({ payment_status: 'paid', metadata: { pago_id: 'no-es-uuid' } }, [cargo()])))).toMatchObject({ pagoId: null, referencia: 'ord_1' });
  });

  // Decisión 9 de la sesión 2 (segunda revisión de Q1): ninguna fuente dice que la orden de un aviso order.* traiga
  // `charges.data` completo. Sin lista o con la lista cortada no se sabe si hay un cargo vivo: el 3a aplica cobro.fallido
  // y cobro.vencido sin consultar y cerraría el pago.
  it('expired, canceled, voided o declined sin lista de cargos o con la lista cortada: cobro.en_proceso', () => {
    const rechazado = cargo({ status: 'declined', paid_at: null, failure_code: 'card_declined' });
    const listas: unknown[] = [undefined, { object: 'list', has_more: true, data: [] }, { object: 'list', has_more: true, data: [rechazado] }, { object: 'list', data: [] }];
    for (const t of ['order.expired', 'order.canceled', 'order.voided', 'order.declined']) {
      for (const charges of listas) {
        expect(avisoDeConekta(evento(t, orden({ payment_status: t.slice('order.'.length), charges }))), `${t}, ${JSON.stringify(charges)}`).toMatchObject({
          tipo: 'cobro.en_proceso',
          referencia: 'ord_1',
          pagoId: PAGO,
          codigoFallo: null,
          mueveDinero: true,
        });
      }
    }
  });

  it('order.declined con el cargo vivo en segundo lugar: cobro.en_proceso (no basta mirar el primero)', () => {
    const rechazado = cargo({ id: 'chr_0', status: 'declined', paid_at: null, failure_code: 'card_declined' });
    const vivo = cargo({ status: 'pending_confirmation', paid_at: null });
    expect(avisoDeConekta(evento('order.declined', orden({ payment_status: 'declined' }, [rechazado, vivo])))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1' });
  });

  it('las demás ramas sin lista: fraude en proceso; pending_payment sigue sin dinero; order.paid es pagado por la orden', () => {
    expect(avisoDeConekta(evento('order.under_fraud_review', orden({ payment_status: 'pending_payment', charges: undefined })))).toMatchObject({ tipo: 'cobro.en_proceso', referencia: 'ord_1' });
    expect(avisoDeConekta(evento('order.under_fraud_review', orden({ payment_status: 'pending_payment', charges: { object: 'list', has_more: true, data: [] } })))).toMatchObject({ tipo: 'cobro.en_proceso' });
    expect(avisoDeConekta(evento('order.pending_payment', orden({ payment_status: 'pending_payment', charges: undefined })))).toMatchObject({ tipo: 'otro', mueveDinero: false });
    expect(avisoDeConekta(evento('order.paid', orden({ payment_status: 'paid', charges: undefined })))).toMatchObject({ tipo: 'cobro.pagado', pagoId: PAGO, detalle: null, cobradoEn: null });
  });
});

describe('ORIGENES_CONEKTA (investigación, renglón 10, [C])', () => {
  it('cinco directivas, solo https, sin terceros que no son la pasarela; img y form vacíos', () => {
    expect(ORIGENES_CONEKTA).toEqual({
      // Cardinal es el 3D Secure de la pieza de Conekta: [C], se confirma en Q4a (consola sin bloqueos con la tarjeta 3DS).
      script: ['https://pay.conekta.com', 'https://assets.conekta.com', 'https://songbird.cardinalcommerce.com'],
      frame: ['https://pay.conekta.com', 'https://3ds-pay.conekta.com'],
      connect: ['https://api.conekta.io', 'https://dc.conekta.com', 'https://map.conekta.com'],
      img: [],
      form: [],
    });
  });

  it('Google Pay no va el 30 (spec 3b §11.3): pay.google.com no se abre en ninguna directiva', () => {
    expect(Object.values(ORIGENES_CONEKTA).flat()).not.toContain('https://pay.google.com');
    expect(Object.values(ORIGENES_CONEKTA).flat().every((o) => o.startsWith('https://'))).toBe(true);
  });
});

describe('sinCargosVivos (la misma regla que hayVivo; la usa cancelarCobro de conekta.ts)', () => {
  const lista = (data: unknown[], has_more: unknown = false) => ({ object: 'list', has_more, data });
  it('true solo con la lista completa y ningún cargo que cobró o puede cobrar', () => {
    expect(sinCargosVivos({ id: 'ord_1', charges: lista([]) })).toBe(true);
    // Sin cargos y con estado desconocido o ausente: sin cargos vivos (se puede intentar cancelar; solo el 200 cancelado cuenta).
    expect(sinCargosVivos({ id: 'ord_1', payment_status: 'algo_nuevo', charges: lista([]) })).toBe(true);
    for (const status of ['declined', 'unsuccessfully_paid', 'canceled', 'expired', 'voided']) expect(sinCargosVivos({ charges: lista([{ status }]) })).toBe(true);
  });
  it('false con un cargo vivo, desconocido o ilegible, o con la lista desconocida o cortada', () => {
    for (const status of ['paid', 'pending_confirmation', 'refunded', 'algo_nuevo', undefined]) expect(sinCargosVivos({ charges: lista([{ status }]) })).toBe(false);
    expect(sinCargosVivos({ charges: lista([null]) })).toBe(false);
    expect(sinCargosVivos({ charges: lista([], true) })).toBe(false);
    expect(sinCargosVivos({ charges: { object: 'list', data: [] } })).toBe(false); // sin has_more
    expect(sinCargosVivos({ charges: { object: 'list', has_more: false } })).toBe(false);
    expect(sinCargosVivos({ id: 'ord_1' })).toBe(false);
    expect(sinCargosVivos(null)).toBe(false);
  });
});

describe('el intento rechazado: el id del cargo (caso 43; F1, Fable 1 y duda 6)', () => {
  const rechazado = (o: Record<string, unknown> = {}) => cargo({ id: 'chr_9', status: 'declined', paid_at: null, failure_code: 'insufficient_funds', created_at: 20, ...o });

  // Medido (Q4a, 2026-12-28): tras un rechazo la orden dice `declined`, el checkout sigue «Issued» y la misma pieza cobró otra tarjeta.
  it('order.declined con el checkout abierto es un rechazo, no un cobro muerto: quizá pague con otra tarjeta', () => {
    const con = (status: string) => orden({ payment_status: 'declined', checkout: { id: 'c-1', status } }, [rechazado()]);
    expect(avisoDeConekta(evento('order.declined', con('Issued')))).toMatchObject({ tipo: 'cobro.rechazado', intento: 'chr_9', referencia: 'ord_1' });
    expect(avisoDeConekta(evento('order.declined', con('Cancelled')))).toMatchObject({ tipo: 'cobro.fallido', intento: 'chr_9' });
  });

  // Medido (Q4a, 2026-12-28): cuando el banco pide su código, la orden deja de traer `checkout`. Rechazada así, el mismo
  // formulario cobró con otra tarjeta: darla por muerta dejaba abrir otro cobro con este todavía vivo (cobro doble).
  it('rechazada sin decir cómo está su checkout (3D Secure): sigue viva, nunca «fallido»', () => {
    const de3ds = rechazado({ failure_code: 'declined_by_3ds' });
    for (const checkout of [undefined, null, {}, { id: 'c-1' }, { id: 'c-1', status: 'Issued' }]) {
      const o = orden({ payment_status: 'declined', checkout }, [de3ds]);
      expect(avisoDeConekta(evento('order.declined', o))).toMatchObject({ tipo: 'cobro.rechazado', intento: 'chr_9', referencia: 'ord_1' });
      expect(estadoDeOrden(o)).toMatchObject({ estado: 'pendiente', codigoFallo: 'tecnico', intento: 'chr_9' });
    }
    expect(estadoDeOrden(orden({ payment_status: 'declined', checkout: { status: 'Expired' } }, [de3ds]))).toMatchObject({ estado: 'fallido', intento: 'chr_9' });
  });

  it('un checkout ya pagado («Finalized») o que no se conoce no se da por abierto ni por muerto: en proceso', () => {
    for (const status of ['Finalized', 'Otro']) {
      for (const payment_status of ['declined', 'pending_payment', null]) expect(estadoDeOrden(orden({ payment_status, checkout: { status } }, [rechazado()]))).toMatchObject({ estado: 'en_proceso' });
      expect(estadoDeOrden(orden({ payment_status: 'pending_payment', checkout: { status } }))).toMatchObject({ estado: 'en_proceso' });
      expect(avisoDeConekta(evento('order.declined', orden({ payment_status: 'declined', checkout: { status } }, [rechazado()])))).toMatchObject({ tipo: 'cobro.rechazado' });
    }
    // Rechazada sin ningún cargo a la vista se contradice: tampoco se da por muerta.
    expect(estadoDeOrden(orden({ payment_status: 'declined' }))).toMatchObject({ estado: 'en_proceso' });
  });

  it('los avisos que Conekta manda y no son de dinero no van a «Por revisar»; un contracargo, con cualquiera de sus nombres, sí', () => {
    for (const t of ['webhook_ping', 'webhook.created', 'customer.created']) expect(avisoDeConekta(evento(t, { id: 'x' }))).toMatchObject({ tipo: 'otro', mueveDinero: false });
    for (const t of ['created', 'updated', 'under_review', 'lost', 'won']) expect(avisoDeConekta(evento(`charge.chargeback.${t}`, cargo()))).toMatchObject({ tipo: 'contracargo', referencia: 'ord_1' });
    // Sin objeto (así puede llegar el ping) tampoco.
    expect(avisoDeConekta({ id: 'evt_1', type: 'webhook_ping', livemode: false, data: {} })).toMatchObject({ mueveDinero: false });
  });

  it('charge.declined y order.declined del mismo cargo traen el mismo intento', () => {
    expect(avisoDeConekta(evento('charge.declined', rechazado()))).toMatchObject({ tipo: 'cobro.rechazado', intento: 'chr_9' });
    const viejo = rechazado({ id: 'chr_0', created_at: 10 });
    expect(avisoDeConekta(evento('order.declined', orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [viejo, rechazado()])))).toMatchObject({ tipo: 'cobro.fallido', intento: 'chr_9' });
  });

  it('la consulta: el del último cargo rechazado, con la orden viva o muerta', () => {
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado(), rechazado({ id: 'chr_0', created_at: 10 })]))).toMatchObject({ estado: 'pendiente', intento: 'chr_9' });
    expect(estadoDeOrden(orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [rechazado()]))).toMatchObject({ estado: 'fallido', intento: 'chr_9' });
  });

  it('sin cargo rechazado o sin id: no trae intento (se cuenta con el respaldo de anotarRechazoTx)', () => {
    expect(avisoDeConekta(evento('order.canceled', orden({ payment_status: 'canceled' })))).not.toHaveProperty('intento');
    expect(avisoDeConekta(evento('charge.declined', rechazado({ id: undefined })))).not.toHaveProperty('intento');
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado({ id: '' })]))).not.toHaveProperty('intento');
  });
});

describe('todos los cargos rechazados de la orden, con su id (caso 43; F1, segunda vuelta, hallazgo 3)', () => {
  const rechazado = (o: Record<string, unknown> = {}) => cargo({ id: 'chr_9', status: 'declined', paid_at: null, failure_code: 'insufficient_funds', created_at: 20, ...o });
  const viejo = rechazado({ id: 'chr_0', failure_code: 'card_declined', created_at: 10 });
  const ambos = [
    { intento: 'chr_0', codigoFallo: 'banco' },
    { intento: 'chr_9', codigoFallo: 'fondos' },
  ];

  it('la consulta con la orden viva o muerta: los dos, del más viejo al más nuevo, cada uno con su motivo', () => {
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado(), viejo]))).toMatchObject({ estado: 'pendiente', intento: 'chr_9', rechazos: ambos });
    expect(estadoDeOrden(orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [viejo, rechazado()]))).toMatchObject({ estado: 'fallido', intento: 'chr_9', rechazos: ambos });
  });

  it('el order.declined también los trae', () => {
    expect(avisoDeConekta(evento('order.declined', orden({ payment_status: 'declined', checkout: { id: 'c-1', status: 'Cancelled' } }, [viejo, rechazado()])))).toMatchObject({ tipo: 'cobro.fallido', intento: 'chr_9', rechazos: ambos });
  });

  it('un cargo rechazado sin id (no se sabe si lo trae): sin lista, solo el último como antes', () => {
    const r = estadoDeOrden(orden({ payment_status: 'pending_payment' }, [rechazado(), rechazado({ id: undefined, created_at: 10 })]));
    expect(r).toMatchObject({ estado: 'pendiente', intento: 'chr_9' });
    expect(r).not.toHaveProperty('rechazos');
  });

  it('un cargo pagado o cancelado no entra en la lista; sin cargos rechazados no hay lista', () => {
    const cancelado = cargo({ id: 'chr_5', status: 'canceled', paid_at: null, created_at: 30 });
    expect(avisoDeConekta(evento('order.canceled', orden({ payment_status: 'canceled' }, [viejo, cancelado])))).toMatchObject({ tipo: 'cobro.fallido', rechazos: [{ intento: 'chr_0', codigoFallo: 'banco' }] });
    expect(avisoDeConekta(evento('order.canceled', orden({ payment_status: 'canceled' }, [cancelado])))).not.toHaveProperty('rechazos');
  });

  it('el charge.declined es de un solo cargo: sin lista', () => {
    expect(avisoDeConekta(evento('charge.declined', rechazado()))).not.toHaveProperty('rechazos');
  });
});

/*
 * Lo devuelto de una orden: github.com/conekta/openapi (leído el 2026-12-22), `amount_refunded` en order_response.yml y
 * `refunds` (null o lista; `status` no obligatorio, ejemplo «pending») y `chargeback` («Present only when the charge has a
 * chargeback») en charge_response.yml. Qué `status` confirma una devolución no está escrito: aquí es uno inventado
 * (`estado_bueno`), pasado como parámetro.
 */
describe('estadoDeOrden: lo que ya se devolvió', () => {
  const BUENO = 'estado_bueno';
  type Dev = { status?: string; amount?: unknown; id?: unknown; created_at?: unknown };
  const refunds = (devs: Dev[], o: Record<string, unknown> = {}) => ({
    object: 'list', has_more: false, data: devs.map((d, i) => ({ id: `ref_${i}`, object: 'refund', amount: -50000, created_at: PAGADO_EN, ...d })), ...o,
  });
  const una = (d: Dev = {}) => refunds([{ status: BUENO, ...d }]);
  const de = (o: Record<string, unknown>, c: Record<string, unknown> = {}, confirman: ReadonlySet<string> | null = new Set([BUENO])) => {
    const ord = orden({ payment_status: 'paid', ...o }, [cargo(c)]);
    return confirman ? estadoDeOrden(ord, confirman) : estadoDeOrden(ord);
  };

  it('nada, una parte o todo, cada una con su id, su monto sin signo y su hora', () => {
    expect(de({ amount_refunded: 0 }).devolucion).toEqual({ devueltoCents: 0, pendiente: false, partes: [] });
    expect(de({ amount_refunded: 0 }, { refunds: null, chargeback: null }).devolucion).toEqual({ devueltoCents: 0, pendiente: false, partes: [] });
    expect(de({ payment_status: 'partially_refunded', amount_refunded: 50000 }, { refunds: una() })).toMatchObject({
      estado: 'pagado', montoCents: 210000, devolucion: { devueltoCents: 50000, pendiente: false, partes: [{ id: 'ref_0', montoCents: 50000, creadaEn: PAGADO }] },
    });
    // El signo no está escrito (el ejemplo es negativo) y la hora puede faltar.
    expect(de({ payment_status: 'refunded', amount_refunded: 210000 }, { refunds: refunds([{ status: BUENO }, { status: BUENO, amount: 160000, created_at: null }]) }).devolucion).toEqual({
      devueltoCents: 210000, pendiente: false, partes: [{ id: 'ref_0', montoCents: 50000, creadaEn: PAGADO }, { id: 'ref_1', montoCents: 160000, creadaEn: null }],
    });
  });

  it('ningún `status` confirma: Conekta no manda ninguno (Q4a) y la lista sigue vacía', () => {
    expect([...DEVOLUCION_CONFIRMADA]).toEqual([]);
    for (const status of ['refunded', 'succeeded', 'paid', 'completed', BUENO]) {
      expect(de({ amount_refunded: 50000 }, { refunds: una({ status }) }, null).devolucion).toEqual({ devueltoCents: 50000, pendiente: false, desconocida: true, partes: [] });
    }
  });

  // Medido (Q4a, 2026-12-28): Conekta no manda `status` en ninguna devolución, completa o en partes. Se da por hecha con tres
  // cosas (decisión del usuario, 2026-12-28): la orden y su cargo se dicen devueltos, y las partes suman justo lo devuelto.
  const sinStatus = (devs: Dev[]) => refunds(devs.map((d) => ({ ...d })));
  it('sin `status`, como las manda Conekta: hecha si la orden y el cargo se dicen devueltos y la suma es justa', () => {
    expect(de({ payment_status: 'refunded', amount_refunded: 210000 }, { status: 'refunded', refunds: sinStatus([{ amount: -210000 }]) }, null).devolucion).toEqual({
      devueltoCents: 210000, pendiente: false, partes: [{ id: 'ref_0', montoCents: 210000, creadaEn: PAGADO }],
    });
    expect(de({ payment_status: 'partially_refunded', amount_refunded: 80000 }, { status: 'partially_refunded', refunds: sinStatus([{ amount: -30000 }, {}]) }, null).devolucion).toEqual({
      devueltoCents: 80000, pendiente: false, partes: [{ id: 'ref_0', montoCents: 30000, creadaEn: PAGADO }, { id: 'ref_1', montoCents: 50000, creadaEn: PAGADO }],
    });
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['la orden sigue pagada', { payment_status: 'paid', amount_refunded: 50000 }, { status: 'partially_refunded', refunds: sinStatus([{}]) }],
    ['el cargo sigue pagado', { payment_status: 'partially_refunded', amount_refunded: 50000 }, { status: 'paid', refunds: sinStatus([{}]) }],
    ['suman menos', { payment_status: 'partially_refunded', amount_refunded: 60000 }, { status: 'partially_refunded', refunds: sinStatus([{}]) }],
    ['suman más', { payment_status: 'partially_refunded', amount_refunded: 40000 }, { status: 'partially_refunded', refunds: sinStatus([{}]) }],
    ['devuelta entera, y falta dinero', { payment_status: 'refunded', amount_refunded: 50000 }, { status: 'refunded', refunds: sinStatus([{}]) }],
    ['devuelta en parte, y es todo', { payment_status: 'partially_refunded', amount_refunded: 210000 }, { status: 'partially_refunded', refunds: sinStatus([{ amount: -210000 }]) }],
    ['un monto positivo (siempre llegó negativo)', { payment_status: 'partially_refunded', amount_refunded: 50000 }, { status: 'partially_refunded', refunds: sinStatus([{ amount: 50000 }]) }],
    ['una que sale y otra que quizá regresa', { payment_status: 'partially_refunded', amount_refunded: 100000 }, { status: 'partially_refunded', refunds: sinStatus([{}, { amount: 50000 }]) }],
    ['la orden devuelta entera y el cargo en parte', { payment_status: 'refunded', amount_refunded: 210000 }, { status: 'partially_refunded', refunds: sinStatus([{ amount: -210000 }]) }],
    ['la orden devuelta en parte y el cargo entero', { payment_status: 'partially_refunded', amount_refunded: 50000 }, { status: 'refunded', refunds: sinStatus([{}]) }],
    ['un `status` que no es texto', { payment_status: 'partially_refunded', amount_refunded: 50000 }, { status: 'partially_refunded', refunds: refunds([{ status: 7 as unknown as string }]) }],
    ['con un contracargo', { payment_status: 'refunded', amount_refunded: 210000 }, { status: 'refunded', refunds: sinStatus([{ amount: -210000 }]), chargeback: { id: 'cb_1' } }],
  ])('sin `status` y %s: no lo dice', (_caso, o, c) => {
    expect(de(o, c, null)).not.toHaveProperty('devolucion');
  });

  it('una sin `status` junto a una pendiente: pendiente', () => {
    expect(de({ payment_status: 'partially_refunded', amount_refunded: 50000 }, { status: 'partially_refunded', refunds: refunds([{}, { status: 'pending' }]) }, null).devolucion).toMatchObject({ pendiente: true });
  });

  it('`pending`, el único con fuente, es pendiente, aunque otra sí esté hecha', () => {
    for (const [amount_refunded, devs] of [[100000, [{ status: BUENO }, { status: 'pending' }]], [0, [{ status: 'pending' }]]] as const) {
      const { devolucion } = de({ amount_refunded }, { refunds: refunds([...devs]) });
      expect(devolucion).toMatchObject({ devueltoCents: amount_refunded, pendiente: true });
      expect(devolucion).not.toHaveProperty('desconocida');
    }
  });

  it.each(['PENDING', 'failed', 'canceled', 'in_process', 'expired', 'otro'])('«%s» no se sabe qué dice: desconocida, no pendiente, aunque otra sí esté hecha', (status) => {
    expect(de({ amount_refunded: 100000 }, { refunds: refunds([{ status: BUENO }, { status }]) }).devolucion).toMatchObject({ devueltoCents: 100000, pendiente: false, desconocida: true });
    expect(de({ amount_refunded: 0 }, { refunds: refunds([{ status }]) }).devolucion).toMatchObject({ devueltoCents: 0, pendiente: false, desconocida: true });
    expect(de({ amount_refunded: 0 }, { refunds: refunds([{ status: 'pending' }, { status }]) }).devolucion).toMatchObject({ pendiente: true, desconocida: true });
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>]>([
    ['sin `amount_refunded`', {}, {}],
    ['`amount_refunded` que no es un entero', { amount_refunded: '50000' }, { refunds: una() }],
    ['negativo', { amount_refunded: -50000 }, { refunds: una() }],
    ['la orden con contracargo', { payment_status: 'charged_back', amount_refunded: 50000 }, { refunds: una() }],
    ['el cargo con estado de contracargo', { amount_refunded: 50000 }, { status: 'chargeback', refunds: una() }],
    ['el cargo trae `chargeback`, con el estado que sea', { amount_refunded: 50000 }, { refunds: una(), chargeback: { id: 'cb_1', status: 'won' } }],
    ['trae `chargeback` y nada devuelto', { amount_refunded: 0 }, { chargeback: { status: 'otro' } }],
    ['la lista de cargos cortada', { amount_refunded: 50000, charges: { has_more: true, data: [cargo({ refunds: una() })] } }, {}],
    ['la lista de devoluciones cortada', { amount_refunded: 50000 }, { refunds: refunds([{ status: BUENO }], { has_more: true }) }],
    ['una devolución sin `status`, con la orden todavía pagada', { amount_refunded: 50000 }, { refunds: refunds([{}]) }],
    ['una devolución sin `id`', { amount_refunded: 50000 }, { refunds: una({ id: null }) }],
    ['una devolución sin monto', { amount_refunded: 50000 }, { refunds: una({ amount: null }) }],
    ['las devoluciones suman menos', { amount_refunded: 60000 }, { refunds: una() }],
    ['las devoluciones suman más', { amount_refunded: 40000 }, { refunds: una() }],
    ['una devolución y `amount_refunded` en cero', { amount_refunded: 0 }, { refunds: una() }],
    ['dinero devuelto y ninguna devolución a la vista', { amount_refunded: 50000 }, { refunds: null }],
    ['la orden devuelta, con `amount_refunded` en cero y sin devoluciones', { payment_status: 'refunded', amount_refunded: 0 }, { refunds: null }],
    ['devuelta en parte, igual, con la lista vacía', { payment_status: 'partially_refunded', amount_refunded: 0 }, { refunds: refunds([]) }],
    ['la orden devuelta y sin `amount_refunded`', { payment_status: 'refunded' }, {}],
    ['el cargo devuelto y la orden en cero', { amount_refunded: 0 }, { status: 'refunded' }],
    ['el cargo devuelto en parte y la orden en cero', { amount_refunded: 0 }, { status: 'partially_refunded', refunds: refunds([]) }],
  ])('no lo dice: %s', (_caso, o, c) => {
    const e = de(o, c);
    expect(e.estado).toBe('pagado');
    expect(e).not.toHaveProperty('devolucion');
  });

  it('sin pagar, tampoco', () => {
    expect(estadoDeOrden(orden({ payment_status: 'pending_payment', amount_refunded: 0 }))).not.toHaveProperty('devolucion');
  });
});
