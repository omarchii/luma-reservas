import { randomUUID } from 'node:crypto';
import { conductorConekta } from '@/lib/pagos/conekta';

/*
 * Una Conekta de mentira detrás del conductor de verdad, con lo que se midió en su entorno de prueba el 2026-12-29: un correo con ñ,
 * apóstrofo o acento, o sin arroba, da 422 `parameter_validation_error` con el código de abajo; con el celular también malo, `details`
 * trae los dos; y con la misma clave (el id del pago) el correo corregido da 200. Todo lo demás está inventado.
 */
export const CODIGO_CORREO = 'conekta.errors.parameter_validation.customer_info.email.invalid';
/** Inventado: solo se midió que el celular malo trae otro código. */
export const CODIGO_CELULAR = 'conekta.errors.parameter_validation.customer_info.phone.invalid';
export const correoMalo = (correo: string) => /[ñ'áéíóú]/i.test(correo) || !correo.includes('@');
/** Un 422 de Conekta con esos códigos. El mensaje lleva el correo, para probar que nadie lo copia. */
export const errorDeDatos = (codigos: string[], correo = 'peña@prueba.mx') => ({
  object: 'error',
  type: 'parameter_validation_error',
  log_id: 'log_inventado',
  details: codigos.map((code) => ({ code, param: code.includes('email') ? 'customer_info.email' : 'customer_info.phone', message: `${correo} no es válido`, debug_message: correo })),
});

type Orden = Record<string, unknown> & { id: string };

export function conektaDeMentira(ahora: () => Date) {
  const ordenes = new Map<string, Orden>();
  const porClave = new Map<string, string>();
  /** Los POST /orders que llegaron, con el correo que traían y lo que se contestó. */
  const pedidos: { clave: string; correo: string; status: number }[] = [];
  const s = {
    ordenes,
    pedidos,
    celularMalo: false,
    /** Lo siguiente que contesta POST /orders, una vez: un estado sin más, o una falla de la red. */
    falla: null as null | number | Error,
    /** Se espera antes de contestar cada POST /orders. */
    antesDeContestar: null as null | (() => Promise<void>),
  };
  const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
  const f = (async (entrada: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(entrada));
    const metodo = init?.method ?? 'GET';
    if (metodo === 'POST' && url.pathname === '/orders') {
      const cuerpo = JSON.parse(String(init!.body)) as { customer_info: { email: string }; metadata: unknown; external_reference: string; line_items: { unit_price: number }[] };
      const clave = new Headers(init!.headers).get('idempotency-key')!;
      const correo = cuerpo.customer_info.email;
      await s.antesDeContestar?.();
      const contesta = (status: number, c: unknown) => {
        pedidos.push({ clave, correo, status });
        return json(status, c);
      };
      if (s.falla !== null) {
        const falla = s.falla;
        s.falla = null;
        if (falla instanceof Error) throw falla;
        return contesta(falla, { object: 'error', type: 'api_error', details: [] });
      }
      const codigos = [...(correoMalo(correo) ? [CODIGO_CORREO] : []), ...(s.celularMalo ? [CODIGO_CELULAR] : [])];
      if (codigos.length) return contesta(422, errorDeDatos(codigos, correo));
      const ya = porClave.get(clave);
      if (ya) return contesta(200, ordenes.get(ya));
      const orden: Orden = {
        id: `ord_${randomUUID().replaceAll('-', '').slice(0, 17)}`,
        object: 'order',
        livemode: false,
        amount: cuerpo.line_items[0].unit_price,
        currency: 'MXN',
        payment_status: null,
        metadata: cuerpo.metadata,
        external_reference: cuerpo.external_reference,
        created_at: Math.floor(ahora().getTime() / 1000),
        charges: { object: 'list', has_more: false, data: [] },
        checkout: { id: randomUUID(), object: 'checkout', type: 'Integration', status: 'Issued' },
      };
      ordenes.set(orden.id, orden);
      porClave.set(clave, orden.id);
      return contesta(200, orden);
    }
    if (metodo === 'GET' && url.pathname === '/orders') {
      return json(200, { object: 'list', has_more: false, data: [...ordenes.values()].filter((o) => o.external_reference === url.searchParams.get('external_reference')) });
    }
    const una = ordenes.get(url.pathname.split('/')[2] ?? '');
    if (metodo === 'GET' && una && url.pathname === `/orders/${una.id}`) return json(200, una);
    throw new Error(`La Conekta de mentira no contesta ${metodo} ${url.pathname}`);
  }) as typeof fetch;
  const conductor = conductorConekta({ llavePrivada: 'key_de_mentira', llavePublica: 'key_publica_de_mentira', llaveAviso: 'sin uso', modo: 'prueba', pantalla: 'embebido' }, { fetch: f, ahora });
  return Object.assign(s, { conductor });
}
