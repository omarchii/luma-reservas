import { describe, expect, it, vi } from 'vitest';
import { BASE_CONEKTA, ConektaError, VERSION_CONEKTA, conductorConekta, type ConfigConekta } from '@/lib/pagos/conekta';
import { ORIGENES_CONEKTA } from '@/lib/pagos/conekta-traduce';
import { CobroEnProcesoError, FirmaInvalidaError, PasarelaLentaError, type PedidoCobro } from '@/lib/pagos/tipos';

// Inventadas aquí: las llaves de verdad viven en el .env y en Railway, nunca en el repo.
const CFG: ConfigConekta = { llavePrivada: 'key_privada_de_mentira', llavePublica: 'key_publica_de_mentira', llaveAviso: 'sin uso en esta prueba', modo: 'prueba', pantalla: 'embebido' };
const PAGO = '6f1c1d0e-8a4b-4c1e-9d2a-1b2c3d4e5f60';
const VENCE = new Date('2026-12-20T15:30:00Z'); // 1797780600 en segundos Unix
const ORD = 'ord_2tUigJ8DgBhbp6w5D';
const CHECKOUT = '42a4c95e-0db2-4ae8-9bb3-ea681acc8281';

const pedido = (o: Partial<PedidoCobro> = {}): PedidoCobro => ({
  pagoId: PAGO,
  montoCents: 210000,
  alumna: { id: 'a-1', nombre: 'Ana López', correo: 'ana@prueba.mx', telefono: '+525555555555' }, // inventados
  descripcion: '12 clases',
  vence: VENCE,
  forma: 'tarjeta',
  volverA: 'https://alumna.prueba/compra/v-1',
  ...o,
});
/** Orden recién creada con su checkout: reference/createorder (2026-12-15) y docs/componente-de-pago (2026-12-04). */
const ordenCreada = (o: Record<string, unknown> = {}) => ({
  id: ORD,
  object: 'order',
  livemode: false,
  amount: 210000,
  currency: 'MXN',
  metadata: { pago_id: PAGO },
  charges: { object: 'list', has_more: false, data: [] },
  checkout: { id: CHECKOUT, object: 'checkout', type: 'Integration', expires_at: 1797780600, allowed_payment_methods: ['card'] },
  ...o,
});
/** Cargo pagado: reference/getcharges. */
const cargoPagado = { id: 'chr_1', object: 'charge', status: 'paid', amount: 210000, currency: 'MXN', paid_at: 1797778800, order_id: ORD, payment_method: { object: 'card_payment', brand: 'visa', last4: '4242' } };
/** Error de Conekta: reference/errores (2026-07-27). */
const errorConekta = (type: string) => ({ object: 'error', type, log_id: 'log_1', details: [{ code: 'conekta.errors.parameter_validation', message: 'x', debug_message: 'x', param: 'x' }] });

type Respuesta = { status: number; json: unknown } | Error;
function fetchFalso(respuestas: Respuesta[]) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    llamadas.push({ url: String(url), init: init ?? {} });
    const r = respuestas.shift();
    if (!r) throw new Error('El fetch falso no tiene más respuestas');
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  const encabezado = (i: number, k: string) => new Headers(llamadas[i].init.headers).get(k);
  const cuerpo = (i: number) => JSON.parse(String(llamadas[i].init.body));
  return { f, llamadas, encabezado, cuerpo };
}
const conductor = (respuestas: Respuesta[], cfg: Partial<ConfigConekta> = {}) => {
  const falso = fetchFalso(respuestas);
  return { ...falso, c: conductorConekta({ ...CFG, ...cfg }, { fetch: falso.f, ahora: () => AHORA }) };
};
/** El reloj de la revisión de los 5 minutos: media hora antes del vencimiento del pedido de prueba. */
const AHORA = new Date(VENCE.getTime() - 30 * 60_000);

describe('crearCobro', () => {
  it('embebido: una orden con la clave del pago, la versión de la API, solo tarjeta, sin 3D Secure ni reintentos', async () => {
    const { c, llamadas, encabezado, cuerpo } = conductor([{ status: 200, json: ordenCreada() }]);
    expect(await c.crearCobro(pedido())).toEqual({
      referencia: ORD,
      pantalla: { tipo: 'embebido', datos: { checkoutRequestId: CHECKOUT, llavePublica: 'key_publica_de_mentira', locale: 'es' } },
    });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].url).toBe(`${BASE_CONEKTA}/orders`);
    expect(llamadas[0].init.method).toBe('POST');
    expect(encabezado(0, 'idempotency-key')).toBe(PAGO);
    expect(encabezado(0, 'accept')).toBe(VERSION_CONEKTA);
    expect(encabezado(0, 'authorization')).toBe('Bearer key_privada_de_mentira');
    expect(encabezado(0, 'content-type')).toBe('application/json');
    expect(cuerpo(0)).toEqual({
      currency: 'MXN',
      customer_info: { name: 'Ana López', email: 'ana@prueba.mx', phone: '+525555555555' }, // el celular va siempre (pregunta 8)
      line_items: [{ name: '12 clases', unit_price: 210000, quantity: 1 }],
      checkout: { type: 'Integration', allowed_payment_methods: ['card'], expires_at: 1797780600 },
      metadata: { pago_id: PAGO },
      external_reference: PAGO, // pregunta 7
    });
  });

  it('redirigido: HostedPayment que vuelve a la compra; la dirección tiene que ser de Conekta', async () => {
    const hosted = { id: CHECKOUT, object: 'checkout', type: 'HostedPayment', url: 'https://pay.conekta.com/checkout/abc123' };
    const a = conductor([{ status: 200, json: ordenCreada({ checkout: hosted }) }], { pantalla: 'redirigido' });
    expect(await a.c.crearCobro(pedido())).toEqual({ referencia: ORD, pantalla: { tipo: 'redirigir', url: 'https://pay.conekta.com/checkout/abc123' } });
    expect(a.cuerpo(0).checkout).toEqual({ type: 'HostedPayment', allowed_payment_methods: ['card'], expires_at: 1797780600, success_url: 'https://alumna.prueba/compra/v-1', failure_url: 'https://alumna.prueba/compra/v-1' });
    const b = conductor([{ status: 200, json: ordenCreada({ checkout: { ...hosted, url: 'https://otro.mx/pagar' } }) }], { pantalla: 'redirigido' });
    await expect(b.c.crearCobro(pedido())).rejects.toThrow('La orden de Conekta no trae su checkout');
    // Una dirección mal formada: el mismo error, no un TypeError de `new URL` (revisión, hallazgo 49).
    const m = conductor([{ status: 200, json: ordenCreada({ checkout: { ...hosted, url: 'no es una dirección' } }) }], { pantalla: 'redirigido' });
    await expect(m.c.crearCobro(pedido())).rejects.toThrow('La orden de Conekta no trae su checkout');
  });

  it('no llama a Conekta con SPEI, ni sin el correo o sin el celular de la alumna (pregunta 8)', async () => {
    const { c, llamadas } = conductor([]);
    await expect(c.crearCobro(pedido({ forma: 'spei' }))).rejects.toThrow('solo con tarjeta');
    await expect(c.crearCobro(pedido({ alumna: { id: 'a-1', nombre: 'Ana', correo: null, telefono: '+525555555555' } }))).rejects.toThrow('el correo de la alumna');
    await expect(c.crearCobro(pedido({ alumna: null }))).rejects.toThrow('el correo de la alumna');
    await expect(c.crearCobro(pedido({ alumna: { id: 'a-1', nombre: 'Ana', correo: 'ana@prueba.mx', telefono: null } }))).rejects.toThrow('el celular de la alumna');
    // createorder (2026-12-15): `expires_at` desde 5 minutos (revisión «Dinero: nunca suponer», hallazgo 8).
    await expect(c.crearCobro(pedido({ vence: new Date(AHORA.getTime() + 5 * 60_000) }))).rejects.toThrow('menos de 5 minutos');
    expect(llamadas).toHaveLength(0);
  });

  it('una orden de otro pago, de otro monto o de otro modo no pasa', async () => {
    await expect(conductor([{ status: 200, json: ordenCreada({ metadata: { pago_id: 'otro' } }) }]).c.crearCobro(pedido())).rejects.toThrow('no es de este pago');
    await expect(conductor([{ status: 200, json: ordenCreada({ amount: 1 }) }]).c.crearCobro(pedido())).rejects.toThrow('no es de este pago');
    await expect(conductor([{ status: 200, json: ordenCreada({ livemode: true }) }]).c.crearCobro(pedido())).rejects.toThrow('CONEKTA_MODO');
    await expect(conductor([{ status: 200, json: ordenCreada({ livemode: false }) }], { modo: 'real' }).c.crearCobro(pedido())).rejects.toThrow('CONEKTA_MODO');
  });

  it('un error de Conekta lanza ConektaError sin la llave; una espera agotada es PasarelaLentaError', async () => {
    const e = await conductor([{ status: 422, json: errorConekta('parameter_validation_error') }]).c.crearCobro(pedido()).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ConektaError);
    expect(e).toMatchObject({ status: 422, tipo: 'parameter_validation_error' });
    expect(String((e as Error).message)).not.toContain('key_privada_de_mentira');
    const lenta = conductor([new DOMException('The operation was aborted due to timeout', 'TimeoutError')]);
    await expect(lenta.c.crearCobro(pedido())).rejects.toBeInstanceOf(PasarelaLentaError);
    const caida = conductor([Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } })]);
    await expect(caida.c.crearCobro(pedido())).rejects.toThrow('fetch failed');
  });
});

describe('consultarCobro', () => {
  it('por su referencia: GET de la orden, traducida', async () => {
    const { c, llamadas, encabezado } = conductor([{ status: 200, json: ordenCreada({ payment_status: 'paid', charges: { object: 'list', has_more: false, data: [cargoPagado] } }) }]);
    expect(await c.consultarCobro({ referencia: ORD, pagoId: PAGO })).toEqual({
      estado: 'pagado',
      referencia: ORD,
      montoCents: 210000,
      moneda: 'MXN',
      detalle: { marca: 'visa', ultimos4: '4242' },
      cobradoEn: new Date('2026-12-20T15:00:00Z'),
      codigoFallo: null,
    });
    expect(llamadas[0].url).toBe(`${BASE_CONEKTA}/orders/${ORD}`);
    expect(llamadas[0].init.method).toBe('GET');
    expect(encabezado(0, 'accept')).toBe(VERSION_CONEKTA);
    expect(encabezado(0, 'idempotency-key')).toBeNull();
  });

  it('con una referencia que no es de Conekta, o un pagoId que no es uuid, no_existe sin llamar', async () => {
    const { c, llamadas } = conductor([]);
    expect((await c.consultarCobro({ referencia: 'sim-tarjeta-x' })).estado).toBe('no_existe');
    expect((await c.consultarCobro({ referencia: 'ord_../../webhooks' })).estado).toBe('no_existe');
    expect((await c.consultarCobro({ pagoId: 'no-es-uuid' })).estado).toBe('no_existe');
    expect(llamadas).toHaveLength(0);
  });

  it('sin referencia: una sola búsqueda por external_reference (pregunta 7; getorders); nada es no_existe; de varias, la pagada', async () => {
    const a = conductor([{ status: 200, json: { object: 'list', has_more: false, data: [] } }]);
    expect((await a.c.consultarCobro({ pagoId: PAGO })).estado).toBe('no_existe');
    expect(a.llamadas).toHaveLength(1);
    expect(a.llamadas[0].url).toBe(`${BASE_CONEKTA}/orders?external_reference=${PAGO}`);
    expect(a.llamadas[0].init.method).toBe('GET');
    // Con `pending_payment`: sin cargos y sin estado, Q1 la da en proceso (revisión aparte de Q1, punto 3).
    const limpia = ordenCreada({ id: 'ord_Nueva1', created_at: 20, payment_status: 'pending_payment' });
    const pagada = ordenCreada({ id: 'ord_Pagada1', created_at: 10, payment_status: 'paid', charges: { object: 'list', has_more: false, data: [cargoPagado] } });
    const ajena = ordenCreada({ id: 'ord_Ajena1', payment_status: 'paid', metadata: { pago_id: 'otro' }, charges: { object: 'list', has_more: false, data: [cargoPagado] } });
    const anotado = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await conductor([{ status: 200, json: { object: 'list', has_more: false, data: [ajena, limpia, pagada] } }]).c.consultarCobro({ pagoId: PAGO })).toMatchObject({ estado: 'pagado', referencia: 'ord_Pagada1' });
    expect(anotado).toHaveBeenCalledTimes(1); // dos órdenes con el mismo pago: se avisa
    anotado.mockRestore();
    expect(await conductor([{ status: 200, json: { object: 'list', has_more: false, data: [limpia] } }]).c.consultarCobro({ pagoId: PAGO })).toMatchObject({ estado: 'pendiente', referencia: 'ord_Nueva1' });
    await expect(conductor([{ status: 200, json: { object: 'list', has_more: true, data: [limpia] } }]).c.consultarCobro({ pagoId: PAGO })).rejects.toBeInstanceOf(ConektaError);
    await expect(conductor([{ status: 500, json: errorConekta('api_error') }]).c.consultarCobro({ pagoId: PAGO })).rejects.toBeInstanceOf(ConektaError);
  });

  it('con referencia: un 404 lanza (no es «no pagada»: hallazgo 5); una orden de otro pago lanza; un 500 lanza ConektaError', async () => {
    await expect(conductor([{ status: 404, json: errorConekta('resource_not_found_error') }]).c.consultarCobro({ referencia: ORD })).rejects.toBeInstanceOf(ConektaError);
    await expect(conductor([{ status: 200, json: ordenCreada({ metadata: { pago_id: 'otro' } }) }]).c.consultarCobro({ referencia: ORD, pagoId: PAGO })).rejects.toThrow('no es de ese pago');
    await expect(conductor([{ status: 500, json: errorConekta('api_error') }]).c.consultarCobro({ referencia: ORD })).rejects.toBeInstanceOf(ConektaError);
  });
});

describe('cancelarCobro (docs/cancelar-una-orden y reference/cancelorder): consulta antes; solo un 200 cancelado cuenta', () => {
  const limpia = () => ({ status: 200, json: ordenCreada() });

  it('limpia: GET y luego POST cancel; un 200 con canceled o voided da true', async () => {
    const a = conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'canceled' }) }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => [l.init.method, l.url])).toEqual([['GET', `${BASE_CONEKTA}/orders/${ORD}`], ['POST', `${BASE_CONEKTA}/orders/${ORD}/cancel`]]);
    expect(await conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'voided' }) }]).c.cancelarCobro(ORD)).toBe(true);
  });

  it('con un cargo pagado o en curso no cancela (CobroEnProcesoError); ya cancelada o vencida, true sin cancelar', async () => {
    const pagada = conductor([{ status: 200, json: ordenCreada({ payment_status: 'paid', charges: { object: 'list', has_more: false, data: [cargoPagado] } }) }]);
    await expect(pagada.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(pagada.llamadas).toHaveLength(1);
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    await expect(conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: false, data: [enCurso] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    const yaCancelada = conductor([{ status: 200, json: ordenCreada({ payment_status: 'canceled' }) }]);
    expect(await yaCancelada.c.cancelarCobro(ORD)).toBe(true);
    expect(yaCancelada.llamadas).toHaveLength(1);
    expect(await conductor([{ status: 200, json: ordenCreada({ payment_status: 'expired' }) }]).c.cancelarCobro(ORD)).toBe(true);
  });

  it('el 428 es en curso; un 200 sin cancelar, un 404, un 402, un 503 o la consulta caída nunca cuentan como cancelada', async () => {
    await expect(conductor([limpia(), { status: 428, json: errorConekta('precondition_required_error') }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    for (const r of [{ status: 200, json: ordenCreada({ payment_status: 'pending_payment' }) }, { status: 404, json: errorConekta('resource_not_found_error') }, { status: 402, json: errorConekta('processing_error') }, { status: 503, json: errorConekta('api_error') }]) {
      await expect(conductor([limpia(), r]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    }
    const caida = conductor([{ status: 500, json: errorConekta('api_error') }]);
    await expect(caida.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    expect(caida.llamadas).toHaveLength(1); // no llegó a cancelar
    expect(await conductor([]).c.cancelarCobro('sim-tarjeta-x')).toBe(false);
  });
});

describe('pantallaDeCobro', () => {
  it('la pieza otra vez, de la orden guardada en Conekta (la página se carga entera, decisión 5)', async () => {
    expect(await conductor([{ status: 200, json: ordenCreada() }]).c.pantallaDeCobro(ORD, 'https://alumna.prueba/compra/v-1')).toEqual({
      tipo: 'embebido',
      datos: { checkoutRequestId: CHECKOUT, llavePublica: 'key_publica_de_mentira', locale: 'es' },
    });
    const hosted = ordenCreada({ checkout: { id: CHECKOUT, type: 'HostedPayment', url: 'https://pay.conekta.com/checkout/abc123' } });
    // Manda el tipo de la orden, no la variable de hoy: una orden creada redirigida sigue redirigida.
    expect(await conductor([{ status: 200, json: hosted }]).c.pantallaDeCobro(ORD, 'x')).toEqual({ tipo: 'redirigir', url: 'https://pay.conekta.com/checkout/abc123' });
    await expect(conductor([{ status: 404, json: errorConekta('resource_not_found_error') }]).c.pantallaDeCobro(ORD, 'x')).rejects.toThrow('no existe');
  });
});

describe('lo demás', () => {
  it('capacidades: solo tarjeta, sin huella, ventana corta, sin reintento hasta Q4a; orígenes solo embebido', () => {
    expect(conductorConekta(CFG).proveedor).toBe('conekta');
    expect(conductorConekta(CFG).capacidades()).toEqual({
      embebido: true,
      applePay: false,
      googlePay: false,
      meses: false,
      spei: false,
      link: false,
      huellaTarjeta: false,
      reembolsoParcial: false,
      ventanaClaveHoras: 1,
      reintentoMismoCobro: false,
      origenes: ORIGENES_CONEKTA,
      modo: 'prueba',
    });
    expect(conductorConekta({ ...CFG, pantalla: 'redirigido', modo: 'real' }).capacidades()).toMatchObject({
      embebido: false,
      origenes: { script: [], frame: [], connect: [], img: [], form: [] },
      modo: 'real',
    });
  });

  it('no reembolsa hasta el 3d (decisión 2) y no llama a Conekta por eso', async () => {
    const { c, llamadas } = conductor([]);
    await expect(c.reembolsar({ referenciaPago: ORD, montoCents: 100, reembolsoId: PAGO })).rejects.toThrow('Los reembolsos se hacen en el panel de Conekta hasta el 3d.');
    await expect(c.consultarReembolso({ reembolsoId: PAGO })).rejects.toThrow('Los reembolsos se hacen en el panel de Conekta hasta el 3d.');
    expect(llamadas).toHaveLength(0);
  });

  it('un aviso sin firma buena no pasa; traducirAviso traduce', () => {
    const cuerpo = JSON.stringify({ id: 'evt_1', type: 'order.paid', data: { object: ordenCreada({ payment_status: 'paid' }) } });
    expect(() => conductorConekta(CFG).leerAviso(cuerpo, new Headers({ digest: 'x' }))).toThrow(FirmaInvalidaError);
    expect(conductorConekta(CFG).traducirAviso(JSON.parse(cuerpo))).toMatchObject({ tipo: 'cobro.pagado', referencia: ORD, pagoId: PAGO });
  });
});

describe('lo que no se sabe, del lado seguro (decisiones 5 a 9 de la sesión 2; brief de Q2)', () => {
  it('cancelarCobro: con la lista de cargos desconocida o cortada no cancela (CobroEnProcesoError), sin llamar a cancelar', async () => {
    const sinLista = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: undefined }) }]);
    await expect(sinLista.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(sinLista.llamadas).toHaveLength(1);
    const cortada = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: true, data: [] } }) }]);
    await expect(cortada.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(cortada.llamadas).toHaveLength(1);
    const sinHasMore = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', data: [] } }) }]);
    await expect(sinHasMore.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
  });

  it('cancelarCobro: una orden que dice cancelada o vencida pero con un cargo vivo no da true', async () => {
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    for (const payment_status of ['canceled', 'voided', 'expired']) {
      const a = conductor([{ status: 200, json: ordenCreada({ payment_status, charges: { object: 'list', has_more: false, data: [enCurso] } }) }]);
      await expect(a.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
      expect(a.llamadas).toHaveLength(1);
    }
    // Con cargos que ya no cobran (rechazado, vencido), la orden cancelada sí está muerta.
    const rechazado = { ...cargoPagado, status: 'declined', paid_at: null };
    expect(await conductor([{ status: 200, json: ordenCreada({ payment_status: 'canceled', charges: { object: 'list', has_more: false, data: [rechazado] } }) }]).c.cancelarCobro(ORD)).toBe(true);
  });

  it('cancelarCobro: con el último cargo rechazado y el checkout vivo, intenta cancelar y solo el 200 cancelado cuenta', async () => {
    const rechazado = { ...cargoPagado, status: 'declined', paid_at: null, failure_code: 'insufficient_funds' };
    const viva = ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: false, data: [rechazado] } });
    const a = conductor([{ status: 200, json: viva }, { status: 200, json: { ...viva, payment_status: 'voided' } }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => l.init.method)).toEqual(['GET', 'POST']);
    await expect(conductor([{ status: 200, json: viva }, new TypeError('fetch failed')]).c.cancelarCobro(ORD)).rejects.toThrow('fetch failed');
    await expect(conductor([{ status: 200, json: viva }, new DOMException('timeout', 'TimeoutError')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(PasarelaLentaError);
  });

  it('una respuesta de otra orden, o sin decir su modo, no pasa en ninguna llamada', async () => {
    const otra = ordenCreada({ id: 'ord_Otra1' });
    await expect(conductor([{ status: 200, json: otra }]).c.consultarCobro({ referencia: ORD })).rejects.toThrow('otra orden');
    await expect(conductor([{ status: 200, json: otra }]).c.cancelarCobro(ORD)).rejects.toThrow('otra orden');
    await expect(conductor([{ status: 200, json: ordenCreada() }, { status: 200, json: { ...otra, payment_status: 'canceled' } }]).c.cancelarCobro(ORD)).rejects.toThrow('otra orden');
    await expect(conductor([{ status: 200, json: otra }]).c.pantallaDeCobro(ORD, 'x')).rejects.toThrow('otra orden');
    const sinModo = ordenCreada({ livemode: undefined });
    await expect(conductor([{ status: 200, json: sinModo }]).c.crearCobro(pedido())).rejects.toThrow('CONEKTA_MODO');
    await expect(conductor([{ status: 200, json: sinModo }]).c.consultarCobro({ referencia: ORD })).rejects.toThrow('CONEKTA_MODO');
    await expect(conductor([{ status: 200, json: { object: 'list', has_more: false, data: [ordenCreada({ livemode: true })] } }]).c.consultarCobro({ pagoId: PAGO })).rejects.toThrow('CONEKTA_MODO');
    await expect(conductor([{ status: 200, json: ordenCreada({ currency: 'USD' }) }]).c.crearCobro(pedido())).rejects.toThrow('no es de este pago');
  });

  it('ningún error lleva la llave privada', async () => {
    const errores: unknown[] = [];
    for (const r of [{ status: 401, json: errorConekta('authentication_error') }, { status: 200, json: ordenCreada({ livemode: true }) }, { status: 200, json: 'no es json de orden' }]) {
      errores.push(await conductor([r]).c.crearCobro(pedido()).catch((x: unknown) => x));
      errores.push(await conductor([r]).c.consultarCobro({ referencia: ORD }).catch((x: unknown) => x));
      errores.push(await conductor([r]).c.cancelarCobro(ORD).catch((x: unknown) => x));
    }
    for (const e of errores) {
      expect(e).toBeInstanceOf(Error);
      expect(`${(e as Error).message} ${JSON.stringify(e)}`).not.toContain('key_privada_de_mentira');
    }
  });

  it('la orden embebida sin su checkout no da una pieza', async () => {
    await expect(conductor([{ status: 200, json: ordenCreada({ checkout: null }) }]).c.crearCobro(pedido())).rejects.toThrow('La orden de Conekta no trae su checkout');
    await expect(conductor([{ status: 200, json: ordenCreada({ checkout: { type: 'Integration' } }) }]).c.pantallaDeCobro(ORD, 'x')).rejects.toThrow('La orden de Conekta no trae su checkout');
  });
});

describe('el 200 de cancelar se cree solo sin cargos vivos (revisión aparte de Q2, IMPORTANTE 1; investigación, renglón 373)', () => {
  const limpia = () => ({ status: 200, json: ordenCreada() });
  it('un 200 voided con un cargo en curso, o canceled con la lista sin has_more, es en proceso', async () => {
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'voided', charges: { object: 'list', has_more: false, data: [enCurso] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: { object: 'list', data: [] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: undefined }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: { object: 'list', has_more: false, data: [cargoPagado] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
  });
  it('un 200 que sigue pending_payment con un cargo en curso es en proceso, no «sin respuesta» (revisión de Q2, segunda vuelta, MENOR 1)', async () => {
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: false, data: [enCurso] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    // Sin cargos vivos y sin decir cancelada, sigue sin confirmar nada: ConektaError, no en proceso ni true.
    await expect(conductor([limpia(), { status: 200, json: ordenCreada({ payment_status: 'pending_payment' }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
  });
  it('sin cargos y con estado desconocido se intenta cancelar (no se queda atorada)', async () => {
    const a = conductor([{ status: 200, json: ordenCreada({ payment_status: 'algo_nuevo' }) }, { status: 200, json: ordenCreada({ payment_status: 'voided' }) }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => l.init.method)).toEqual(['GET', 'POST']);
  });
});
