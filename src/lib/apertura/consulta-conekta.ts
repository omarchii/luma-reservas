import { BASE_CONEKTA, VERSION_CONEKTA } from '@/lib/pagos/conekta';
import { pagosFromEnv } from '@/lib/pagos/entorno';

/**
 * ¿Un pago de prueba ya no puede traer dinero? Lo pregunta `base:limpia` antes de borrarlo, y solo vale una de dos: se cobró y
 * se devolvió COMPLETO, o nunca se cobró y ya no se puede cobrar. Solo lee (`GET` de órdenes, formularios y avisos): nunca cancela ni devuelve. Va
 * aparte del conductor (`consultarCobro`) porque este no dice lo devuelto. Ante cualquier duda la respuesta es no, con su
 * motivo: «Dinero: nunca suponer».
 *
 * Lo que sí está escrito (developers.conekta.com, leído el 2026-12-22):
 * - `order.refunded`: «Ocurre cada vez que el pago de una orden es reembolsado completamente»; la parcial es
 *   `order.partially_refunded` y deja el cargo en `paid` (/docs/order, 2026-11-26);
 * - `charge.refunded`: «…un cargo ha sido reembolsado en su totalidad al comprador»; el cargo queda en `refunded` y su
 *   devolución trae el monto en negativo (/docs/charge, 2026-09-24);
 * - la forma de una devolución: cada cargo con `refunds: { has_more: false, data: [{ amount: -N }] }`, sin `status` en ella.
 *   Es lo que contesta Conekta al pedirla, y su ejemplo está en la parte de la devolución **parcial** (/docs/reembolsar-orden,
 *   2026-07-21): no es la consulta de después ni la completa. De la completa solo está escrito lo de los dos puntos de arriba;
 *   que `amount_refunded` sea todo y que cada cargo sume se exige aquí por cuidado;
 * - `GET /orders/{id}` trae `amount_refunded`, `charges` y `refunds`, y ahí cada devolución puede traer un `status`
 *   («refund status», único ejemplo: `pending`) (/reference/getorderbyid, 2026-12-15);
 * - lo que ya no se puede cobrar: «Un checkout con `status: "Expired"` (pasado su `expires_at`) ya no puede aceptar pagos» y
 *   «No existe un endpoint para extender la expiración» (/docs/pagos-qr, 2026-12-03; habla de los checkouts en general, en
 *   la guía de pagos con QR). La orden trae ese dato en `checkout.status` y `checkout.expires_at` (/reference/getorderbyid);
 * - la búsqueda `GET /orders?external_reference=`: exacta y con `has_more` (/reference/getorders, 2026-12-15);
 * - un cargo trae `chargeback` solo si tiene un contracargo (schemas/charges/charge_response.yml de github.com/conekta/openapi,
 *   2026-12-22; /reference/getorderbyid, 2026-12-15): con él se niega, diga lo que diga la orden.
 *
 * Lo que se midió con la cuenta de prueba (Q4a, 2026-12-28; compra-3b-estado.md), que no está escrito:
 * - una orden que nadie intentó pagar trae `payment_status: null` y `charges: null`; `GET /orders/{id}/charges` sí da su lista;
 * - pasada su hora, el checkout que trae la orden **sigue «Issued»** (es una copia; visto casi 11 horas después), no «Expired»; cancelado dice «Cancelled», y
 *   `payment_status` se queda en null, o en `declined` si hubo un rechazo;
 * - se intentó pagar una vencida y una cancelada, las dos sin intentos, y una rechazada ya vencida: ninguna cobró. Una
 *   rechazada que **no** ha vencido sí cobra con otra tarjeta;
 * - una devolución, completa o en partes, no trae `status`, y las partes suman `amount_refunded`;
 * - con el reto del banco (3D Secure) la orden deja de traer `checkout`: queda su id en `channel.checkout_request_id` y su
 *   estado lo da `GET /checkouts/{id}`. Rechazada por el banco y sin vencer, cobró con otra tarjeta. Con el reto abierto o sin
 *   contestar, el cargo sale en la lista como `pending_payment`, y así seguía casi una hora después de vencida: se niega.
 *
 * No se sabe (no está escrito ni medido), y con eso se niega:
 * - si ese cargo `pending_payment` cambia algún día, y a qué: con uno `canceled`, `expired` o `voided`, no;
 * - si el reto cobra al terminarlo ya vencida o cancelada la orden: por eso, también con la cancelada, se espera `MARGEN_MS` después de su hora;
 * - si una devolución hecha desde el panel de Conekta se ve igual que una pedida por API;
 * - qué valores toma ese `status` además de `pending`, ni si `amount_refunded` ya cuenta una `pending`;
 * - si una orden `declined`, `canceled`, `voided` o `expired` se puede pagar después: /docs/order (2026-11-26) y
 *   /docs/cancelar-una-orden (2026-09-24) no lo dicen. Por eso el estado de la orden no basta: hace falta su checkout.
 *
 * Un **aviso de prueba** (`consultarAvisosEnConekta`, decidido por el usuario el 2026-12-22) pasa con la misma regla, o si su
 * orden no existe. Un 404 solo no lo prueba: «El objecto […] no existe. Ocurre normalmente cuando las llaves de la petición
 * corresponden a otra cuenta o no tienen permisos para buscar este objecto» (/reference/errores, 2026-07-27). Por eso se piden
 * además, con la misma llave: que encuentre ese mismo aviso en `GET /events/{id}` (/reference/getevent, 2026-04-22: `id`,
 * `type`, `livemode`, `data`), que solo es así si la llave es de su cuenta y de su ambiente; y que lea otra orden de la
 * cuenta, para saber que tiene permiso. No se sabe, y con eso se niega:
 * - si el `id` del aviso que llega es el que pide `/events/{id}` y cuánto tiempo se guarda: si no lo encuentra, no;
 * - qué contesta una llave de prueba al pedir algo de producción: por eso el `livemode` del aviso y el de esa otra orden.
 * Tampoco está escrito si una orden que existió puede dejar de aparecer: no se ha visto, y no hay forma de distinguirlo.
 */

/**
 * Los `status` de una devolución que quieren decir «ya se devolvió». Vacía a propósito: Conekta no publica la lista y, medido
 * (Q4a, 2026-12-28), no manda `status` en ninguna. Con uno que no esté aquí, se niega.
 */
export const DEVOLUCION_HECHA: ReadonlySet<string> = new Set<string>();

/** `status`: el de aquí (`payment.status`). `providerRef` null: la respuesta al crear la orden nunca llegó. */
export type PagoPorConsultar = { id: string; provider: string; providerRef: string | null; amountCents: number; status: string };
export type RespuestaPago = { sePuede: 'devuelto' | 'nunca_cobrado' } | { sePuede: null; motivo: string };
/** Una respuesta por pago, en el mismo orden. */
export type ConsultarPagos = (pagos: readonly PagoPorConsultar[]) => Promise<RespuestaPago[]>;

/**
 * Un aviso de dinero que no es de ningún pago de la base. `id`: el que se nombra. `eventoId`: el de Conekta, o null si no se
 * puede buscar con él. `tipo`: el de Conekta. `pagoId`: el que dice el aviso, si lo dice. `livemode`: null si no lo dice claro.
 */
export type AvisoPorConsultar = { id: string; eventoId: string | null; tipo: string; orden: string; pagoId: string | null; livemode: boolean | null };
/** `pagoId`: el que dice la orden (o el aviso, si no hay orden). Quien pregunta revisa que no sea de un pago de la base. */
export type RespuestaAviso = { sePuede: 'no_existe' | 'devuelto' | 'nunca_cobrado'; pagoId: string | null } | { sePuede: null; motivo: string };
/** Una respuesta por aviso, en el mismo orden. */
export type ConsultarAvisos = (avisos: readonly AvisoPorConsultar[]) => Promise<RespuestaAviso[]>;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const no = (motivo: string) => ({ sePuede: null, motivo }) as const;
/** Un estado de Conekta para enseñarlo: solo letras y guion bajo; cualquier otra cosa no se imprime. */
const palabra = (v: unknown) => (typeof v === 'string' && /^[a-z_]{1,40}$/i.test(v) ? `«${v}»` : 'algo que no se entiende');
/** El único cargo sin dinero que se ha visto (Q4a, 2026-12-28). Los otros que no dicen haber cobrado no están medidos: se niega. */
const RECHAZADO = 'declined';
/** Lo que se espera después de la hora de la orden, por si quedó algo a medias. Es por cuidado: no sale de Conekta. */
const MARGEN_MS = 60 * 60_000;
/** Las órdenes que se quedaron sin pagar (/docs/order, 2026-11-26). No dice que ya no se puedan pagar: eso lo dice el checkout. */
const SIN_PAGAR = new Set(['declined', 'canceled', 'expired', 'voided']);
/** Una lista de Conekta, solo si se sabe entera (`has_more: false`). */
function listaEntera(v: unknown): Obj[] | null {
  const l = obj(v);
  if (!l || l.has_more !== false || !Array.isArray(l.data)) return null;
  const filas = l.data.map(obj);
  return filas.every((f): f is Obj => f !== null) ? filas : null;
}

const OTRA_ORDEN = 'Conekta contestó con otra orden.';
const OTRO_MODO = 'La orden de Conekta no es del modo (real o de prueba) que dice CONEKTA_MODO.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * De qué pago de la app dice ser una orden o un cargo: la app pone su id en `metadata.pago_id` y en `external_reference`. Null
 * si no dice; `duda` si trae un `pago_id` que no es un id, o si los dos dicen pagos distintos.
 */
export function pagoQueDice(o: Obj): { pagoId: string | null } | { duda: true } {
  const suyo = obj(o.metadata)?.pago_id ?? null;
  if (suyo !== null && !(typeof suyo === 'string' && UUID.test(suyo))) return { duda: true };
  const referencia = typeof o.external_reference === 'string' && UUID.test(o.external_reference) ? o.external_reference.toLowerCase() : null;
  const pagoId = suyo?.toLowerCase() ?? null;
  if (pagoId !== null && referencia !== null && pagoId !== referencia) return { duda: true };
  return { pagoId: pagoId ?? referencia };
}

/** El id de su formulario: en `checkout`, o en `channel` con 3D Secure. Null si no lo dice, no es un id o dice dos distintos. */
function suFormulario(o: Obj): string | null {
  const ids = [obj(o.checkout)?.id, obj(o.channel)?.checkout_request_id].filter((x) => x !== undefined && x !== null);
  const [id] = ids;
  return typeof id === 'string' && UUID.test(id) && ids.every((x) => x === id) ? id : null;
}

/** Lee la orden de ese pago. Puro: sin red. `modoReal`, el de `CONEKTA_MODO`. */
export function revisarPago(orden: unknown, pago: PagoPorConsultar, modoReal: boolean, ahora: Date): RespuestaPago {
  const o = obj(orden);
  if (!o || o.id !== pago.providerRef) return no(OTRA_ORDEN);
  if (o.livemode !== modoReal) return no(OTRO_MODO);
  if (obj(o.metadata)?.pago_id !== pago.id) return no('La orden de Conekta no dice que sea de ese pago.');
  if (o.amount !== pago.amountCents || String(o.currency).toUpperCase() !== 'MXN') return no('El monto de Conekta no es el de ese pago.');
  return revisarResuelta(o, pago.amountCents, ahora);
}

/** ¿Esa orden ya no puede traer dinero? La única regla: la usan los pagos y los avisos de prueba. `monto`, el de la orden, ya revisado. */
function revisarResuelta(o: Obj, monto: number, ahora: Date): RespuestaPago {
  if (listaEntera(o.charges)?.some((c) => c.chargeback !== undefined && c.chargeback !== null)) return no('Un cobro de esa orden trae un contracargo: es dinero en disputa.');
  if (o.payment_status === 'refunded') return revisarDevuelto(o, monto, ahora);
  if (o.payment_status === null || SIN_PAGAR.has(String(o.payment_status))) return revisarNuncaCobrado(o, ahora);
  if (o.payment_status === 'pending_payment') return no('En Conekta sigue en «pending_payment»: todavía se podría pagar.');
  return no(`Conekta no dice que ese pago se devolvió completo ni que nunca se cobró: su estado es ${palabra(o.payment_status)}.`);
}

/**
 * Nunca se cobró (ni la orden ni ninguno de sus cobros) y ya no se puede cobrar: su hora pasó hace rato (`MARGEN_MS`). Así
 * queda una que nadie intentó pagar: `payment_status` null y ningún cobro.
 */
function revisarNuncaCobrado(o: Obj, ahora: Date): RespuestaPago {
  if (o.amount_refunded !== 0) return no('Conekta dice que no se cobró, pero lo que dice que devolvió no es $0: no cuadra.');
  const cargos = listaEntera(o.charges);
  if (!cargos) return no('Conekta no mandó la lista completa de los cobros de esa orden: no se sabe si alguno pasó.');
  for (const c of cargos) {
    if (c.status !== RECHAZADO) return no(`Un cobro de esa orden está en ${palabra(c.status)}: no se sabe si se cobró o se puede cobrar.`);
    if (c.paid_at !== undefined && c.paid_at !== null) return no('Un cobro de esa orden trae hora de pago aunque dice que no se cobró.');
  }
  const sinIntentos = o.payment_status === null;
  if (sinIntentos && cargos.length > 0) return no('Conekta dice que nadie intentó pagar esa orden, pero trae un cobro rechazado: no cuadra.');
  if (o.payment_status === 'declined' && cargos.length === 0) return no('Conekta dice que esa orden se rechazó, pero no trae ningún cobro rechazado: no cuadra.');

  const formulario = obj(o.checkout);
  const estado = formulario?.status;
  const vence = formulario?.expires_at;
  // De las que no se cobraron, «Issued» y «Cancelled» solo se han visto con null o `declined`; con otro estado de la orden hace
  // falta el «Expired» escrito.
  const medido = (sinIntentos || o.payment_status === 'declined') && (estado === 'Issued' || estado === 'Cancelled');
  if (!(estado === 'Expired' || medido) || formulario?.can_not_expire === true || typeof vence !== 'number' || vence <= 0) {
    return no(`No se cobró, pero no queda claro que su formulario de pago ya venció (${formulario ? palabra(estado) : 'no viene'}): todavía se podría pagar.`);
  }
  if (vence * 1000 + MARGEN_MS > ahora.getTime()) {
    return no(`No se cobró, pero no ha pasado una hora desde la hora en que vence su formulario de pago (${palabra(estado)}): todavía se podría pagar. Espera y vuelve a intentarlo.`);
  }
  return { sePuede: 'nunca_cobrado' };
}

/**
 * Devuelto completo, cobro por cobro, y su formulario ya se cerró. No se sabe si Conekta acepta otro pago en una devuelta: por
 * eso se le pide lo mismo que a las que no se cobraron, su hora y el margen. «Finalized» es lo único que se ha visto en una
 * devuelta (Q4a, 2026-12-28: tres de tres), y lo dice el formulario; la copia de la orden sigue «Issued».
 */
function revisarDevuelto(o: Obj, monto: number, ahora: Date): RespuestaPago {
  if (o.amount_refunded !== monto) return no('Lo que Conekta dice que devolvió no es todo lo cobrado.');

  const cargos = listaEntera(o.charges);
  if (!cargos) return no('Conekta no mandó la lista completa de los cobros de esa orden.');
  let cobrado = 0;
  for (const c of cargos) {
    if (c.status === RECHAZADO) {
      if (c.paid_at !== undefined && c.paid_at !== null) return no('Un cobro de esa orden trae hora de pago aunque dice que no se cobró.');
      continue;
    }
    if (c.status !== 'refunded') return no(`Un cobro de esa orden no está devuelto: su estado es ${palabra(c.status)}.`);
    const devoluciones = listaEntera(c.refunds);
    if (!devoluciones) return no('Conekta no mandó la lista completa de las devoluciones.');
    let deEste = 0;
    for (const r of devoluciones) {
      if (r.status !== undefined && r.status !== null && !DEVOLUCION_HECHA.has(String(r.status))) {
        return no(
          r.status === 'pending'
            ? 'Conekta dice que la devolución sigue pendiente. Espera y vuelve a intentarlo.'
            : `La devolución está en ${palabra(r.status)} y Conekta no explica qué quiere decir: no se sabe si ya se devolvió.`,
        );
      }
      // En sus ejemplos el monto va en negativo; si llega de otra forma, no se sabe qué quiere decir.
      if (typeof r.amount !== 'number' || !Number.isSafeInteger(r.amount) || r.amount >= 0) return no('Una devolución de Conekta trae un monto que no se entiende.');
      deEste -= r.amount;
    }
    if (typeof c.amount !== 'number') return no('Un cobro de Conekta trae un monto que no se entiende.');
    // Cobro por cobro: uno sin devolver y otro devuelto de más también sumarían el total.
    if (deEste !== c.amount) return no('Lo devuelto de un cobro de Conekta no es lo que se cobró en él: las devoluciones no suman.');
    cobrado += c.amount;
  }
  if (cobrado !== monto) return no('Los cobros de Conekta no suman lo de esa orden.');

  const formulario = obj(o.checkout);
  const vence = formulario?.expires_at;
  if (formulario?.status !== 'Finalized' || formulario.can_not_expire !== false || typeof vence !== 'number' || vence <= 0) {
    return no(`Se devolvió, pero no queda claro que su formulario de pago ya se cerró (${formulario ? palabra(formulario.status) : 'no viene'}): todavía se podría pagar.`);
  }
  if (vence * 1000 + MARGEN_MS > ahora.getTime()) return no('Se devolvió, pero no ha pasado una hora desde la hora en que vence su formulario de pago. Espera y vuelve a intentarlo.');
  return { sePuede: 'devuelto' };
}

const ORDEN_ID = /^ord_[A-Za-z0-9]+$/;
const TOPE_MS = 15_000;

/** Lo que encontró la búsqueda de un pago: `ordenes`, los ids de las suyas; `limpia`, si trajo solo eso y la lista entera. */
type Busqueda = { ordenes: string[]; limpia: boolean };
type Env = Record<string, string | undefined>;
/** `noExiste`: contestó su 404, con la forma de su documentación (/reference/getorderbyid, 2026-12-15). */
type Leido = { cuerpo: unknown } | { motivo: string; noExiste?: boolean };

/** Con qué se le pregunta a Conekta: solo lee (`GET`). Null si faltan las llaves. */
function lector(env: Env, f: typeof fetch, reloj: () => Date) {
  const cfg = pagosFromEnv(env).conekta;
  if (!cfg) return null;
  const pedir = async (ruta: string): Promise<Leido> => {
    let r: Response;
    try {
      r = await f(`${BASE_CONEKTA}${ruta}`, {
        method: 'GET',
        headers: { Accept: VERSION_CONEKTA, 'Accept-Language': 'es', Authorization: `Bearer ${cfg.llavePrivada}` },
        signal: AbortSignal.timeout(TOPE_MS),
        cache: 'no-store',
      });
      if (r.status === 200) return { cuerpo: await r.json() };
    } catch {
      return { motivo: 'Conekta no contestó. Vuelve a intentarlo.' };
    }
    const error = r.status === 404 ? obj(await r.json().catch(() => null)) : null;
    return { motivo: `Conekta contestó con un error (${r.status}).`, noExiste: error?.object === 'error' && error.type === 'resource_not_found_error' };
  };
  /**
   * Una orden, con su lista de cobros. Si nadie ha intentado pagarla llega en null y se pide aparte, después de la orden: un
   * cobro que nazca en medio sale en la lista. Que esa lista falle nunca cuenta como que la orden no existe.
   */
  const pedirOrden = async (id: string): Promise<Leido> => {
    const r = await pedirConCobros(id);
    // Devuelta, o rechazada y sin su formulario (3D Secure): se pide aparte, y la orden otra vez después, por si algo nació en
    // medio. En la devuelta, siempre: la copia que trae la orden se queda atrasada.
    const o = 'cuerpo' in r ? obj(r.cuerpo) : null;
    const devuelta = o?.payment_status === 'refunded';
    if (!o || !(devuelta || (o.payment_status === 'declined' && !obj(o.checkout)))) return r;
    const suyo = suFormulario(o);
    if (!suyo) return devuelta ? { motivo: 'Se devolvió, pero Conekta no dice cuál es su formulario de pago: no se sabe si ya se cerró.' } : r;
    const f = await pedir(`/checkouts/${suyo}`);
    if ('motivo' in f) return { motivo: f.motivo };
    const checkout = obj(f.cuerpo);
    if (checkout?.id !== suyo || checkout.livemode !== (cfg.modo === 'real')) return { motivo: 'Conekta contestó con otro formulario de pago, o de otro modo.' };
    // Aquí contesta el formulario mismo, no la copia de la orden: tiene que decir que se cerró.
    // El de una devuelta lo revisa `revisarDevuelto`.
    if (!devuelta && ((checkout.status !== 'Expired' && checkout.status !== 'Cancelled') || checkout.can_not_expire !== false)) {
      return { motivo: `No se cobró, pero su formulario de pago está en ${palabra(checkout.status)} o no dice que vence: todavía se podría pagar.` };
    }
    const d = await pedirConCobros(id);
    if ('motivo' in d) return { motivo: d.motivo };
    const despues = obj(d.cuerpo);
    if (!despues || (!devuelta && obj(despues.checkout)) || suFormulario(despues) !== suyo) return { motivo: 'La orden de Conekta cambió de formulario de pago mientras se preguntaba: no se sabe si se puede pagar.' };
    return { cuerpo: { ...despues, checkout } };
  };
  const pedirConCobros = async (id: string): Promise<Leido> => {
    const r = await pedir(`/orders/${id}`);
    const o = 'cuerpo' in r ? obj(r.cuerpo) : null;
    if (!o || o.payment_status !== null || o.charges !== null) return r;
    const lista = await pedir(`/orders/${id}/charges`);
    return 'motivo' in lista ? { motivo: lista.motivo } : { cuerpo: { ...o, charges: lista.cuerpo } };
  };
  const buscar = async (pagoId: string): Promise<Busqueda | { motivo: string }> => {
    const r = await pedir(`/orders?external_reference=${encodeURIComponent(pagoId)}`);
    if ('motivo' in r) return r;
    const lista = obj(r.cuerpo);
    const filas = Array.isArray(lista?.data) ? lista.data.map(obj) : [];
    const suyas = filas.filter((x): x is Obj => x !== null && ORDEN_ID.test(String(x.id)) && obj(x.metadata)?.pago_id === pagoId);
    return { ordenes: suyas.map((x) => String(x.id)), limpia: listaEntera(r.cuerpo) !== null && suyas.length === filas.length };
  };
  return { modoReal: cfg.modo === 'real', pedir, pedirOrden, buscar, reloj, laBusquedaSirve: false };
}
type Lector = NonNullable<ReturnType<typeof lector>>;

/** Las órdenes de un pago: la suya y las que aparezcan al buscarlo. Todas tienen que estar resueltas. */
async function revisarLasDe(c: Lector, pago: PagoPorConsultar): Promise<RespuestaPago | 'no_aparece'> {
  if (pago.provider !== 'conekta') return no('Ese pago no es de Conekta: no hay forma de preguntar por él.');
  if (pago.providerRef !== null && !ORDEN_ID.test(pago.providerRef)) return no('Ese pago no trae una orden de Conekta que se pueda consultar.');
  const b = await c.buscar(pago.id);
  if ('motivo' in b) return no(b.motivo);
  if (!b.limpia) return no('La búsqueda de ese pago en Conekta no se entiende o viene cortada: no se sabe si tiene otra orden.');
  if (pago.providerRef === null && b.ordenes.length === 0) return 'no_aparece';
  if (pago.providerRef !== null) {
    if (!b.ordenes.includes(pago.providerRef)) return no('La búsqueda de Conekta no encontró ni la orden que ya se conoce de ese pago: no se sabe si tiene otra.');
    c.laBusquedaSirve = true;
  }

  // Todas sus órdenes tienen que estar resueltas: con dos, una puede estar devuelta y la otra cobrada.
  let sePuede: 'devuelto' | 'nunca_cobrado' = 'nunca_cobrado';
  for (const id of new Set([...(pago.providerRef === null ? [] : [pago.providerRef]), ...b.ordenes])) {
    const r = await c.pedirOrden(id);
    if ('motivo' in r) return no(r.motivo);
    const v = revisarPago(r.cuerpo, { ...pago, providerRef: id }, c.modoReal, c.reloj());
    if (v.sePuede === null) return v;
    if (v.sePuede === 'devuelto') sePuede = 'devuelto';
  }
  return { sePuede };
}

/**
 * La consulta de verdad, con las llaves de las variables de Conekta. Nunca lanza por lo que conteste Conekta ni imprime su
 * respuesta (trae el nombre, el correo y el celular de quien pagó).
 *
 * De cada pago se revisan su orden y las que aparezcan al buscar por `external_reference`, como la app (`consultarCobro`).
 * Esa búsqueda es lo único que dice que no hay otra orden cobrada: si no encuentra ni la que ya se conoce, no se sabe.
 * Un pago **sin referencia** depende de esa búsqueda, y `external_reference` es nuevo en Conekta: que no aparezca nada solo
 * cuenta si la misma búsqueda, ahora mismo, sí encuentra la orden que ya se conoce de otro de los pagos. Si no, no se sabe.
 */
export function consultarEnConekta(env: Env = process.env, f: typeof fetch = fetch, reloj: () => Date = () => new Date()): ConsultarPagos {
  return async (pagos) => {
    const c = lector(env, f, reloj);
    if (!c) return pagos.map(() => no('Faltan las llaves de Conekta (CONEKTA_…) para preguntar por ese pago.'));
    const respuestas: (RespuestaPago | 'no_aparece')[] = [];
    for (const p of pagos) respuestas.push(await revisarLasDe(c, p));
    return respuestas.map((r, i) => {
      if (r !== 'no_aparece') return r;
      if (pagos[i].status === 'pendiente') return no('En Conekta no aparece, pero aquí sigue pendiente y la app todavía podría crear el cobro: espera a que se venza.');
      if (pagos[i].status === 'pagado') return no('Aquí está pagado y en Conekta no aparece: no cuadra.');
      if (!c.laBusquedaSirve) return no('En Conekta no aparece ninguna orden de ese pago, y no hay otro pago nombrado con el que comprobar que la búsqueda sirve: no se sabe si existe.');
      return { sePuede: 'nunca_cobrado' };
    });
  };
}

/** La única orden que se menciona en algo de Conekta, a cualquier profundidad; null si no hay ninguna o hay más de una. */
export function unicaOrden(v: unknown): string | null {
  const ids = new Set(JSON.stringify(v ?? null).match(/\bord_[A-Za-z0-9]+/g));
  return ids.size === 1 ? [...ids][0] : null;
}

/** Conekta dijo 404 a la orden de ese aviso: ¿de verdad no existe, o la llave no es de esa cuenta o no la deja ver? */
async function revisarQueNoExiste(c: Lector, a: AvisoPorConsultar): Promise<RespuestaAviso> {
  const AJENO = 'Conekta dice que esa orden no existe, pero con esta llave tampoco se encuentra ese mismo aviso: puede ser de otra cuenta o de otro ambiente, y no se sabe.';
  if (a.eventoId === null || !/^[\w-]+$/.test(a.eventoId)) return no(AJENO);
  const e = await c.pedir(`/events/${a.eventoId}`);
  if ('motivo' in e) return no(e.noExiste ? AJENO : e.motivo);
  const evento = obj(e.cuerpo);
  if (evento?.id !== a.eventoId || evento.type !== a.tipo || evento.livemode !== c.modoReal || unicaOrden(evento.data) !== a.orden) return no(AJENO);

  const SIN_PERMISO = 'Conekta dice que esa orden no existe, pero no hay otra orden con la que comprobar que esta llave tiene permiso de verlas: no se sabe.';
  const lista = await c.pedir('/orders?limit=1');
  if ('motivo' in lista) return no(lista.motivo);
  const filas = obj(lista.cuerpo)?.data;
  const otra = Array.isArray(filas) ? obj(filas[0])?.id : null;
  if (typeof otra !== 'string' || !ORDEN_ID.test(otra) || otra === a.orden) return no(SIN_PERMISO);
  const leida = await c.pedir(`/orders/${otra}`);
  if ('motivo' in leida) return no(leida.noExiste ? SIN_PERMISO : leida.motivo);
  const o = obj(leida.cuerpo);
  if (o?.id !== otra || o.livemode !== c.modoReal) return no(SIN_PERMISO);

  if (a.pagoId !== null) {
    const b = await c.buscar(a.pagoId);
    if ('motivo' in b) return no(b.motivo);
    if (!b.limpia || b.ordenes.length > 0) return no('Conekta dice que esa orden no existe, pero el pago que nombra el aviso tiene otra orden, o no se sabe si la tiene.');
  }
  return { sePuede: 'no_existe', pagoId: a.pagoId };
}

/**
 * ¿La orden de ese aviso no existe, o ya se resolvió? Resuelta es la regla de los pagos (`revisarResuelta`), y si dice ser de un
 * pago de la app (de uno ya borrado), también con sus otras órdenes, como un pago. Ante cualquier duda, no.
 */
async function revisarAviso(c: Lector, a: AvisoPorConsultar): Promise<RespuestaAviso> {
  if (a.livemode !== c.modoReal) return no(a.livemode === null ? 'El aviso no dice claro de qué modo es (real o de prueba).' : 'El aviso no es del modo (real o de prueba) que dice CONEKTA_MODO.');
  if (!ORDEN_ID.test(a.orden)) return no('Ese aviso no trae una orden de Conekta que se pueda consultar.');
  const r = await c.pedirOrden(a.orden);
  if ('motivo' in r) return r.noExiste ? revisarQueNoExiste(c, a) : no(r.motivo);

  const o = obj(r.cuerpo);
  if (!o || o.id !== a.orden) return no(OTRA_ORDEN);
  if (o.livemode !== c.modoReal) return no(OTRO_MODO);
  // Aquí no hay un pago con que comparar el monto: se toma el de la orden, que tiene que entenderse.
  if (typeof o.amount !== 'number' || !Number.isSafeInteger(o.amount) || o.amount <= 0 || String(o.currency).toUpperCase() !== 'MXN') return no('El monto de la orden de Conekta no se entiende.');
  const suyo = pagoQueDice(o);
  if ('duda' in suyo || (a.pagoId !== null && suyo.pagoId !== a.pagoId)) return no('No queda claro de qué pago es esa orden.');
  const { pagoId } = suyo;
  const v = pagoId === null ? revisarResuelta(o, o.amount, c.reloj()) : await revisarLasDe(c, { id: pagoId, provider: 'conekta', providerRef: a.orden, amountCents: o.amount, status: '' });
  if (v === 'no_aparece') return no('No queda claro de qué pago es esa orden.');
  return v.sePuede === null ? v : { sePuede: v.sePuede, pagoId };
}

/** La consulta de los avisos de prueba, con las mismas llaves y los mismos cuidados que la de los pagos. */
export function consultarAvisosEnConekta(env: Env = process.env, f: typeof fetch = fetch, reloj: () => Date = () => new Date()): ConsultarAvisos {
  return async (avisos) => {
    const c = lector(env, f, reloj);
    if (!c) return avisos.map(() => no('Faltan las llaves de Conekta (CONEKTA_…) para preguntar por ese aviso.'));
    const respuestas: RespuestaAviso[] = [];
    for (const a of avisos) respuestas.push(await revisarAviso(c, a));
    return respuestas;
  };
}
