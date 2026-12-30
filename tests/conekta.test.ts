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
  it('el nombre va como lo acepta Conekta: el apóstrofo del iPhone o un emoji no dejan a nadie sin pagar', async () => {
    const { c, cuerpo } = conductor([{ status: 200, json: ordenCreada() }]);
    await c.crearCobro(pedido({ alumna: { id: 'a-1', nombre: 'Zoë D’Angelo 🌸', correo: 'ana@prueba.mx', telefono: '+525555555555' } }));
    expect(cuerpo(0).customer_info.name).toBe("Zoë D'Angelo");
  });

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

describe('crearCobro: el correo que Conekta no acepta (medido el 2026-12-29)', () => {
  const CORREO = 'conekta.errors.parameter_validation.customer_info.email.invalid';
  const CELULAR = 'conekta.errors.parameter_validation.customer_info.phone.invalid_phone_number';
  const conCodigos = (codigos: string[], type = 'parameter_validation_error') => ({ object: 'error', type, log_id: 'log_1', details: codigos.map((code) => ({ code, message: 'peña@prueba.mx no es válido', param: 'x' })) });
  const falla = async (r: Respuesta) => conductor([r]).c.crearCobro(pedido({ alumna: { id: 'a-1', nombre: 'Ana', correo: 'peña@prueba.mx', telefono: '+525555555555' } })).then(() => null, (e: unknown) => e as Error & { correo?: unknown });
  it.each([
    ['el código del correo', { status: 422, json: conCodigos([CORREO]) }, 'no_aceptado'],
    ['el del correo y el del celular', { status: 422, json: conCodigos([CELULAR, CORREO]) }, 'no_aceptado'],
    ['solo el del celular: el correo sí pasó', { status: 422, json: conCodigos([CELULAR]) }, 'aceptado'],
    ['otro dato suyo (no se midió qué dice del correo)', { status: 422, json: conCodigos(['conekta.errors.parameter_validation.customer_info.name.invalid']) }, null],
    ['el celular y otra cosa', { status: 422, json: conCodigos([CELULAR, 'conekta.errors.parameter_validation.line_items.invalid']) }, null],
    ['un 422 de otra cosa', { status: 422, json: errorConekta('parameter_validation_error') }, null],
    ['un 422 sin detalles', { status: 422, json: { object: 'error', type: 'processing_error', details: [] } }, null],
    ['un 422 que no se lee', { status: 422, json: null }, null],
    ['ese código sin ser un 422', { status: 500, json: conCodigos([CORREO], 'api_error') }, null],
    ['401', { status: 401, json: errorConekta('authentication_error') }, null],
  ] as [string, Respuesta, unknown][])('%s', async (_, r, correo) => {
    const e = (await falla(r))!;
    expect(e).toBeInstanceOf(ConektaError);
    expect(e.correo).toBe(correo);
    expect(`${e.stack} ${JSON.stringify(e)}`).not.toContain('peña');
  });
});

describe('consultarCobro', () => {
  it('pagada y con la lista de cargos cortada: pagada, y el registro dice que no se sabe si hay otro cargo', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cortada = { object: 'list', has_more: true, data: [{ ...cargoPagado, order_id: ORD }] };
    const { c } = conductor([{ status: 200, json: ordenCreada({ payment_status: 'paid', charges: cortada }) }, { status: 200, json: cortada }]);
    expect(await c.consultarCobro({ referencia: ORD, pagoId: PAGO })).toMatchObject({ estado: 'pagado' });
    expect(registro).toHaveBeenCalledWith(`[conekta] la orden ${ORD} está pagada y no se sabe si trae todos sus cargos`);
    registro.mockRestore();
  });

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
      cargosCobrados: [expect.any(String)],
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

/**
 * Medido en la cuenta de prueba (Q4a, 2026-12-28): una orden que nadie ha intentado pagar trae `payment_status: null` y
 * `charges: null`; `GET /orders/{id}/charges` sí da su lista. `POST /orders/{id}/cancel` le contesta 404: lo que cancela es
 * `PUT /checkouts/{id}/cancel`, y después solo cambia `checkout.status` («Issued» → «Cancelled»).
 */
const conCheckout = (status: string, o: Record<string, unknown> = {}) => ordenCreada({ payment_status: null, charges: null, checkout: { id: CHECKOUT, object: 'checkout', type: 'Integration', status }, ...o });
const sinCargos = { status: 200, json: { object: 'list', has_more: false, data: [] } };
const checkoutCancelado = { status: 200, json: { id: CHECKOUT, object: 'checkout', status: 'Cancelled', livemode: false } };

describe('como contesta Conekta de verdad (Q4a, 2026-12-28)', () => {
  const de = (status: string) => [{ status: 200, json: conCheckout(status) }, sinCargos];
  it('la orden sin su lista de cargos: se piden aparte, y el checkout dice si espera, se canceló o venció', async () => {
    const a = conductor(de('Issued'));
    expect(await a.c.consultarCobro({ referencia: ORD, pagoId: PAGO })).toMatchObject({ estado: 'pendiente', montoCents: 210000 });
    expect(a.llamadas.map((l) => [l.init.method, l.url])).toEqual([['GET', `${BASE_CONEKTA}/orders/${ORD}`], ['GET', `${BASE_CONEKTA}/orders/${ORD}/charges`]]);
    expect(await conductor(de('Cancelled')).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'fallido', codigoFallo: null });
    expect(await conductor(de('Expired')).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'vencido' });
    expect(await conductor(de('Otro')).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'en_proceso' });
  });

  it('un cargo que sale en la lista aparte manda, aunque el checkout diga vencido o cancelado', async () => {
    for (const status of ['Issued', 'Cancelled', 'Expired']) {
      const lista = { status: 200, json: { object: 'list', has_more: false, data: [{ ...cargoPagado, status: 'pending_payment', paid_at: null }] } };
      expect(await conductor([{ status: 200, json: conCheckout(status) }, lista]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'en_proceso' });
      await expect(conductor([{ status: 200, json: conCheckout(status) }, lista]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    }
  });

  it('si los cargos no contestan, no se supone nada: lanza', async () => {
    await expect(conductor([{ status: 200, json: conCheckout('Issued') }, { status: 500, json: errorConekta('api_error') }]).c.consultarCobro({ referencia: ORD })).rejects.toBeInstanceOf(ConektaError);
    await expect(conductor([{ status: 200, json: conCheckout('Issued') }, { status: 200, json: { object: 'list', has_more: true, data: [] } }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
  });

  it('buscada por nuestro id también trae sus cargos aparte', async () => {
    const a = conductor([{ status: 200, json: { object: 'list', has_more: false, data: [conCheckout('Issued')] } }, sinCargos]);
    expect(await a.c.consultarCobro({ pagoId: PAGO })).toMatchObject({ estado: 'pendiente', referencia: ORD });
    expect(a.llamadas).toHaveLength(2);
  });

  it('cancelar una que nadie intentó pagar: PUT del checkout, y cuenta solo si otra consulta lo confirma', async () => {
    const a = conductor([...de('Issued'), checkoutCancelado, ...de('Cancelled')]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => `${l.init.method} ${l.url.replace(BASE_CONEKTA, '')}`)).toEqual([`GET /orders/${ORD}`, `GET /orders/${ORD}/charges`, `PUT /checkouts/${CHECKOUT}/cancel`, `GET /orders/${ORD}`, `GET /orders/${ORD}/charges`]);
    // El 200 solo no basta, y ya cancelada o vencida no se vuelve a cancelar (repetirlo da 402).
    await expect(conductor([...de('Issued'), checkoutCancelado, ...de('Issued')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    for (const s of ['Cancelled', 'Expired']) {
      const ya = conductor(de(s));
      expect(await ya.c.cancelarCobro(ORD)).toBe(true);
      expect(ya.llamadas).toHaveLength(2);
    }
  });

  it('un rechazo con el checkout abierto espera otro intento: pendiente, y se cancela antes de abrir otro cobro', async () => {
    const rechazado = { ...cargoPagado, status: 'declined', paid_at: null, failure_code: 'insufficient_funds' };
    const orden = (status: string) => ({ status: 200, json: conCheckout(status, { payment_status: 'declined', charges: { object: 'list', has_more: false, data: [rechazado] } }) });
    expect(await conductor([orden('Issued')]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'pendiente', codigoFallo: 'fondos', intento: 'chr_1' });
    expect(await conductor([orden('Cancelled')]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'fallido', codigoFallo: 'fondos' });
    expect(await conductor([orden('Issued'), checkoutCancelado, orden('Cancelled')]).c.cancelarCobro(ORD)).toBe(true);
  });

  it('la lista de cargos pedida aparte tiene que ser de esa orden: con uno de otra, o sin decir de cuál, lanza', async () => {
    const con = (order_id?: string) => conductor([{ status: 200, json: ordenCreada({ payment_status: null, charges: null }) }, { status: 200, json: { object: 'list', has_more: false, data: [{ ...cargoPagado, order_id }] } }]).c;
    await expect(con('ord_Otra').consultarCobro({ referencia: ORD })).rejects.toThrow();
    await expect(con(undefined).consultarCobro({ referencia: ORD })).rejects.toThrow();
    expect(await con(ORD).consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'en_proceso' });
  });

  it('dos órdenes del mismo pago: la que todavía se puede pagar gana a una cancelada más nueva', async () => {
    const abierta = conCheckout('Issued', { id: 'ord_Abierta1', created_at: 10, charges: sinCargos.json });
    const cancelada = conCheckout('Cancelled', { id: 'ord_Cancelada1', created_at: 20, charges: sinCargos.json });
    const anotado = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await conductor([{ status: 200, json: { object: 'list', has_more: false, data: [cancelada, abierta] } }]).c.consultarCobro({ pagoId: PAGO })).toMatchObject({ estado: 'pendiente', referencia: 'ord_Abierta1' });
    anotado.mockRestore();
  });

  it('la misma clave con otros datos (cambió su nombre): se busca la orden que ya existía, y solo sirve si es de este pago y monto', async () => {
    const no = { status: 422, json: { object: 'error', type: 'parameter_validation_error', details: [{ code: 'conekta.errors.parameter_validation.idempotency_key.body_mismatch' }] } };
    const lista = (...data: unknown[]) => ({ status: 200, json: { object: 'list', has_more: false, data } });
    const a = conductor([no, lista(conCheckout('Issued'))]);
    expect(await a.c.crearCobro(pedido())).toMatchObject({ referencia: ORD, pantalla: { tipo: 'embebido', datos: { checkoutRequestId: CHECKOUT } } });
    expect(a.llamadas.map((l) => l.init.method)).toEqual(['POST', 'GET']);
    for (const r of [lista(), lista(conCheckout('Issued', { amount: 1 })), lista(conCheckout('Issued', { metadata: { pago_id: 'otro' } })), lista(conCheckout('Issued'), conCheckout('Issued', { id: 'ord_Otra1' }))]) {
      await expect(conductor([no, r]).c.crearCobro(pedido())).rejects.toThrow();
    }
  });

  // Medido (Q4a, 2026-12-28): el 402 llega en cuanto el checkout dice «Expired»; la copia de la orden puede seguir en «Issued».
  it('402 al cancelar: lo dice el checkout, no la hora ni la copia de la orden', async () => {
    const no = { status: 402, json: errorConekta('processing_error') };
    const ch = (status: string, o: Record<string, unknown> = {}) => ({ status: 200, json: { id: CHECKOUT, object: 'checkout', type: 'Integration', status, livemode: false, ...o } });
    const a = conductor([...de('Issued'), no, ch('Expired'), ...de('Issued')]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => `${l.init.method} ${l.url.replace(BASE_CONEKTA, '')}`).slice(2, 5)).toEqual([`PUT /checkouts/${CHECKOUT}/cancel`, `GET /checkouts/${CHECKOUT}`, `GET /orders/${ORD}`]);
    expect(await conductor([...de('Issued'), no, ch('Cancelled'), ...de('Cancelled')]).c.cancelarCobro(ORD)).toBe(true);
    // Sigue abierto, ya se pagó o dice algo que no se conoce: no está cancelada, aunque su hora ya haya pasado.
    for (const s of ['Issued', 'Finalized', 'Otro']) await expect(conductor([...de('Issued'), no, ch(s, { expires_at: 1 }), ...de('Issued')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    // El checkout no contesta, es de otro modo o contesta otro: no se supone nada. Sin eso, lo demás diría que sí.
    for (const r of [{ status: 500, json: errorConekta('api_error') }, ch('Expired', { livemode: true }), ch('Expired', { id: '01a20000-0000-7000-8000-0000000000f2' })]) await expect(conductor([...de('Issued'), no, r, ...de('Issued')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    // Un cargo pagado o en curso gana siempre: la orden se lee después del checkout.
    const con = (payment_status: string, ...data: unknown[]) => ({ status: 200, json: conCheckout('Issued', { payment_status, charges: { object: 'list', has_more: false, data } }) });
    const cargo = (status: string) => ({ ...cargoPagado, status, paid_at: null });
    for (const r of [con('paid', cargoPagado), con('pending_payment', cargo('pending_payment'))]) await expect(conductor([...de('Issued'), no, ch('Expired'), r]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    // Con la tarjeta rechazada, o con un reto que acabó sin cobrar, el checkout cerrado basta.
    for (const s of ['declined', 'canceled', 'expired']) expect(await conductor([con('declined', cargo(s)), no, ch('Expired'), con('declined', cargo(s))]).c.cancelarCobro(ORD)).toBe(true);
    // Un 200 que la consulta de después no confirma no es una cancelación.
    await expect(conductor([...de('Issued'), checkoutCancelado, ...de('Issued')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
  });
});

/**
 * Con 3D Secure (Q4a, 2026-12-28): la orden deja de traer `checkout` y solo queda su id en `channel.checkout_request_id`;
 * `GET /checkouts/{id}` sí dice cómo está. Rechazada por el banco, el mismo formulario cobró con otra tarjeta.
 */
describe('con 3D Secure la orden no trae su checkout', () => {
  const lista = (...data: unknown[]) => ({ object: 'list', has_more: false, data });
  const de3ds = { ...cargoPagado, status: 'declined', paid_at: null, failure_code: 'declined_by_3ds' };
  const reto = { ...cargoPagado, status: 'pending_payment', paid_at: null };
  const sin = (o: Record<string, unknown> = {}) => ({ status: 200, json: ordenCreada({ checkout: undefined, channel: { checkout_request_id: CHECKOUT }, payment_status: 'declined', charges: lista(de3ds), ...o }) });
  const ch = (status: string, o: Record<string, unknown> = {}) => ({ status: 200, json: { id: CHECKOUT, object: 'checkout', type: 'Integration', status, livemode: false, ...o } });
  const rutas = (l: { url: string; init: RequestInit }[]) => l.map((x) => `${x.init.method} ${x.url.replace(BASE_CONEKTA, '')}`);
  const pagada = sin({ payment_status: 'paid', charges: lista(cargoPagado, de3ds) });

  it('rechazada por el banco: se pregunta por su checkout, y mientras siga abierto el cobro sigue vivo', async () => {
    const a = conductor([sin(), ch('Issued'), sin()]);
    expect(await a.c.consultarCobro({ referencia: ORD, pagoId: PAGO })).toMatchObject({ estado: 'pendiente', intento: 'chr_1' });
    expect(rutas(a.llamadas)).toEqual([`GET /orders/${ORD}`, `GET /checkouts/${CHECKOUT}`, `GET /orders/${ORD}`]);
    for (const s of ['Cancelled', 'Expired']) expect(await conductor([sin(), ch(s), sin()]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'fallido' });
  });

  it('pagó con otra tarjeta mientras se preguntaba: manda la orden leída después', async () => {
    expect(await conductor([sin(), ch('Finalized'), pagada]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'pagado' });
    expect(await conductor([sin(), ch('Finalized'), sin()]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'en_proceso' });
    // Otro reto abierto en medio, aunque el checkout ya diga vencido (así quedó la orden del reto sin contestar).
    expect(await conductor([sin(), ch('Expired'), sin({ payment_status: 'pending_payment', charges: lista(reto, de3ds) })]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'en_proceso' });
  });

  it('con el reto abierto o ya pagada no hace falta el checkout: una sola llamada', async () => {
    for (const [r, estado] of [[sin({ payment_status: 'pending_payment', charges: lista(reto) }), 'en_proceso'], [pagada, 'pagado']] as const) {
      const a = conductor([r]);
      expect(await a.c.consultarCobro({ referencia: ORD })).toMatchObject({ estado });
      expect(a.llamadas).toHaveLength(1);
    }
  });

  it('si el checkout no contesta, es de otro modo o es otro, no se supone nada: lanza', async () => {
    for (const r of [{ status: 500, json: errorConekta('api_error') }, { status: 404, json: errorConekta('resource_not_found_error') }, ch('Expired', { livemode: true }), ch('Expired', { id: PAGO })]) {
      await expect(conductor([sin(), r]).c.consultarCobro({ referencia: ORD })).rejects.toThrow();
      await expect(conductor([sin(), r]).c.cancelarCobro(ORD)).rejects.toThrow();
    }
    // Ni el id: sigue viva para la consulta, y no se puede cancelar.
    const nada = sin({ channel: null });
    expect(await conductor([nada]).c.consultarCobro({ referencia: ORD })).toMatchObject({ estado: 'pendiente' });
    await expect(conductor([nada]).c.cancelarCobro(ORD)).rejects.toThrow('no trae su checkout');
  });

  it('cancelar una rechazada por el banco: PUT de ese checkout, y cuenta solo si después dice cancelado', async () => {
    const a = conductor([sin(), ch('Issued'), sin(), checkoutCancelado, sin(), ch('Cancelled'), sin()]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(rutas(a.llamadas)[3]).toBe(`PUT /checkouts/${CHECKOUT}/cancel`);
    await expect(conductor([sin(), ch('Issued'), sin(), checkoutCancelado, sin(), ch('Issued'), sin()]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    // Ya vencida, contesta 402: su checkout y, al final, la orden. Todavía abierto no basta.
    const no = { status: 402, json: errorConekta('processing_error') };
    const v = conductor([sin(), ch('Issued'), sin(), no, ch('Expired'), sin()]);
    expect(await v.c.cancelarCobro(ORD)).toBe(true);
    expect(rutas(v.llamadas).slice(4)).toEqual([`GET /checkouts/${CHECKOUT}`, `GET /orders/${ORD}`]);
    await expect(conductor([sin(), ch('Issued'), sin(), no, ch('Issued'), sin()]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    await expect(conductor([sin(), ch('Issued'), sin(), no, ch('Expired'), pagada]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    // Pagó en medio, o abrió otro reto: no se cancela nada.
    await expect(conductor([sin(), ch('Issued'), sin(), checkoutCancelado, pagada]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    const conReto = conductor([sin({ payment_status: 'pending_payment', charges: lista(reto) })]);
    await expect(conReto.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(conReto.llamadas).toHaveLength(1);
  });

  it('buscada por nuestro id: tampoco se da por muerta sin ver su checkout', async () => {
    const a = conductor([{ status: 200, json: lista(sin().json) }, ch('Issued'), sin()]);
    expect(await a.c.consultarCobro({ pagoId: PAGO })).toMatchObject({ estado: 'pendiente', referencia: ORD });
  });

  it('recargar: con el reto abierto no se da el formulario (hay un cobro en camino); rechazada, el mismo', async () => {
    await expect(conductor([sin({ payment_status: 'pending_payment', charges: lista(reto) }), sin({ payment_status: 'pending_payment', charges: lista(reto) })]).c.pantallaDeCobro(ORD, 'x')).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(await conductor([sin(), sin(), ch('Issued'), sin()]).c.pantallaDeCobro(ORD, 'x')).toMatchObject({ tipo: 'embebido', datos: { checkoutRequestId: CHECKOUT } });
  });
});

describe('cancelarCobro: consulta antes y después; solo una consulta que diga cancelada cuenta', () => {
  const limpia = () => ({ status: 200, json: ordenCreada() });

  it('limpia: GET, PUT del checkout y otro GET; canceled o voided da true', async () => {
    const a = conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'canceled' }) }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => [l.init.method, l.url])).toEqual([['GET', `${BASE_CONEKTA}/orders/${ORD}`], ['PUT', `${BASE_CONEKTA}/checkouts/${CHECKOUT}/cancel`], ['GET', `${BASE_CONEKTA}/orders/${ORD}`]]);
    expect(await conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'voided' }) }]).c.cancelarCobro(ORD)).toBe(true);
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

  it('el 428 es en curso; un 200 sin cancelar, un 404, un 503 o la consulta caída nunca cuentan como cancelada', async () => {
    await expect(conductor([limpia(), { status: 428, json: errorConekta('precondition_required_error') }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'pending_payment' }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
    for (const r of [{ status: 404, json: errorConekta('resource_not_found_error') }, { status: 503, json: errorConekta('api_error') }]) {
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
    const sinLista = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: undefined }) }, { status: 200, json: { object: 'list', data: [] } }]);
    await expect(sinLista.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(sinLista.llamadas).toHaveLength(2); // la orden y sus cargos
    const cortada = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: true, data: [] } }) }, { status: 200, json: { object: 'list', has_more: true, data: [] } }]);
    await expect(cortada.c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    expect(cortada.llamadas).toHaveLength(2);
    const sinHasMore = conductor([{ status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', data: [] } }) }, { status: 200, json: { object: 'list', data: [] } }]);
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
    const a = conductor([{ status: 200, json: viva }, checkoutCancelado, { status: 200, json: { ...viva, payment_status: 'voided' } }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => l.init.method)).toEqual(['GET', 'PUT', 'GET']);
    await expect(conductor([{ status: 200, json: viva }, new TypeError('fetch failed')]).c.cancelarCobro(ORD)).rejects.toThrow('fetch failed');
    await expect(conductor([{ status: 200, json: viva }, new DOMException('timeout', 'TimeoutError')]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(PasarelaLentaError);
  });

  it('una respuesta de otra orden, o sin decir su modo, no pasa en ninguna llamada', async () => {
    const otra = ordenCreada({ id: 'ord_Otra1' });
    await expect(conductor([{ status: 200, json: otra }]).c.consultarCobro({ referencia: ORD })).rejects.toThrow('otra orden');
    await expect(conductor([{ status: 200, json: otra }]).c.cancelarCobro(ORD)).rejects.toThrow('otra orden');
    await expect(conductor([{ status: 200, json: ordenCreada() }, checkoutCancelado, { status: 200, json: { ...otra, payment_status: 'canceled' } }]).c.cancelarCobro(ORD)).rejects.toThrow('otra orden');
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

describe('la consulta de después de cancelar se cree solo sin cargos vivos (revisión aparte de Q2, IMPORTANTE 1; investigación, renglón 373)', () => {
  const limpia = () => ({ status: 200, json: ordenCreada() });
  it('un 200 voided con un cargo en curso, o canceled con la lista sin has_more, es en proceso', async () => {
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'voided', charges: { object: 'list', has_more: false, data: [enCurso] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: { object: 'list', data: [] } }) }, { status: 200, json: { object: 'list', data: [] } }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: undefined }) }, { status: 200, json: { object: 'list', data: [] } }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'canceled', charges: { object: 'list', has_more: false, data: [cargoPagado] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
  });
  it('un 200 que sigue pending_payment con un cargo en curso es en proceso, no «sin respuesta» (revisión de Q2, segunda vuelta, MENOR 1)', async () => {
    const enCurso = { ...cargoPagado, status: 'pending_confirmation', paid_at: null };
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'pending_payment', charges: { object: 'list', has_more: false, data: [enCurso] } }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(CobroEnProcesoError);
    // Sin cargos vivos y sin decir cancelada, sigue sin confirmar nada: ConektaError, no en proceso ni true.
    await expect(conductor([limpia(), checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'pending_payment' }) }]).c.cancelarCobro(ORD)).rejects.toBeInstanceOf(ConektaError);
  });
  it('sin cargos y con estado desconocido se intenta cancelar (no se queda atorada)', async () => {
    const a = conductor([{ status: 200, json: ordenCreada({ payment_status: 'algo_nuevo' }) }, checkoutCancelado, { status: 200, json: ordenCreada({ payment_status: 'voided' }) }]);
    expect(await a.c.cancelarCobro(ORD)).toBe(true);
    expect(a.llamadas.map((l) => l.init.method)).toEqual(['GET', 'PUT', 'GET']);
  });
});
