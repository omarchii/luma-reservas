import { BASE_CONEKTA, VERSION_CONEKTA } from '@/lib/pagos/conekta';
import { pagosFromEnv } from '@/lib/pagos/entorno';

/**
 * ¿Un pago de prueba ya no puede traer dinero? Lo pregunta `base:limpia` antes de borrarlo, y solo vale una de dos: se cobró y
 * se devolvió COMPLETO, o nunca se cobró y ya no se puede cobrar. Solo lee (`GET /orders…`): nunca cancela ni devuelve. Va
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
 * - la búsqueda `GET /orders?external_reference=`: exacta y con `has_more` (/reference/getorders, 2026-12-15).
 *
 * No se sabe (no está escrito), y con eso se niega:
 * - si una devolución hecha desde el panel de Conekta se ve igual que una pedida por API;
 * - qué valores toma ese `status` además de `pending`, ni si `amount_refunded` ya cuenta una `pending`;
 * - si una orden `declined`, `canceled`, `voided` o `expired` se puede pagar después: /docs/order (2026-11-26) y
 *   /docs/cancelar-una-orden (2026-09-24) no lo dicen. Por eso el estado de la orden no basta: hace falta el checkout vencido;
 * - qué trae `charges` si nadie intentó pagar: sin la lista, no.
 */

/**
 * Los `status` de una devolución que quieren decir «ya se devolvió». Vacía a propósito: Conekta no publica la lista. Lo que
 * se vea el día de las llaves de prueba se anota aquí, con su fecha y su fuente.
 */
export const DEVOLUCION_HECHA: ReadonlySet<string> = new Set<string>();

/** `status`: el de aquí (`payment.status`). `providerRef` null: la respuesta al crear la orden nunca llegó. */
export type PagoPorConsultar = { id: string; provider: string; providerRef: string | null; amountCents: number; status: string };
export type RespuestaPago = { sePuede: 'devuelto' | 'nunca_cobrado' } | { sePuede: null; motivo: string };
/** Una respuesta por pago, en el mismo orden. */
export type ConsultarPagos = (pagos: readonly PagoPorConsultar[]) => Promise<RespuestaPago[]>;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const no = (motivo: string) => ({ sePuede: null, motivo }) as const;
/** Un estado de Conekta para enseñarlo: solo letras y guion bajo; cualquier otra cosa no se imprime. */
const palabra = (v: unknown) => (typeof v === 'string' && /^[a-z_]{1,40}$/i.test(v) ? `«${v}»` : 'algo que no se entiende');
/** Los cargos que no cobraron (los mismos de `conekta-traduce.ts`): un intento rechazado antes del bueno no estorba. */
const NO_COBRO = new Set(['declined', 'unsuccessfully_paid', 'canceled', 'expired', 'voided']);
/** Las órdenes que se quedaron sin pagar (/docs/order, 2026-11-26). No dice que ya no se puedan pagar: eso lo dice el checkout. */
const SIN_PAGAR = new Set(['declined', 'canceled', 'expired', 'voided']);
/** Una lista de Conekta, solo si se sabe entera (`has_more: false`). */
function listaEntera(v: unknown): Obj[] | null {
  const l = obj(v);
  if (!l || l.has_more !== false || !Array.isArray(l.data)) return null;
  const filas = l.data.map(obj);
  return filas.every((f): f is Obj => f !== null) ? filas : null;
}

/** Lee la orden de ese pago. Puro: sin red. `modoReal`, el de `CONEKTA_MODO`. */
export function revisarPago(orden: unknown, pago: PagoPorConsultar, modoReal: boolean, ahora: Date): RespuestaPago {
  const o = obj(orden);
  if (!o || o.id !== pago.providerRef) return no('Conekta contestó con otra orden.');
  if (o.livemode !== modoReal) return no('La orden de Conekta no es del modo (real o de prueba) que dice CONEKTA_MODO.');
  if (obj(o.metadata)?.pago_id !== pago.id) return no('La orden de Conekta no dice que sea de ese pago.');
  if (o.amount !== pago.amountCents || String(o.currency).toUpperCase() !== 'MXN') return no('El monto de Conekta no es el de ese pago.');
  if (o.payment_status === 'refunded') return revisarDevuelto(o, pago);
  if (SIN_PAGAR.has(String(o.payment_status))) return revisarNuncaCobrado(o, ahora);
  if (o.payment_status === 'pending_payment') return no('En Conekta sigue en «pending_payment»: todavía se podría pagar.');
  return no(`Conekta no dice que ese pago se devolvió completo ni que nunca se cobró: su estado es ${palabra(o.payment_status)}.`);
}

/** Nunca se cobró (ni la orden ni ninguno de sus cobros) y su checkout ya venció, que es lo único escrito como «ya no puede». */
function revisarNuncaCobrado(o: Obj, ahora: Date): RespuestaPago {
  if (o.amount_refunded !== 0) return no('Conekta dice que no se cobró, pero lo que dice que devolvió no es $0: no cuadra.');
  const cargos = listaEntera(o.charges);
  if (!cargos) return no('Conekta no mandó la lista completa de los cobros de esa orden: no se sabe si alguno pasó.');
  for (const c of cargos) {
    if (!NO_COBRO.has(String(c.status))) return no(`Un cobro de esa orden está en ${palabra(c.status)}: no se sabe si se cobró o se puede cobrar.`);
    if (c.paid_at !== undefined && c.paid_at !== null) return no('Un cobro de esa orden trae hora de pago aunque dice que no se cobró.');
  }
  const formulario = obj(o.checkout);
  const vence = formulario?.expires_at;
  if (formulario?.status !== 'Expired' || formulario.can_not_expire === true || typeof vence !== 'number' || vence * 1000 > ahora.getTime()) {
    return no(`No se cobró, pero Conekta no dice que su formulario de pago ya venció (${formulario ? palabra(formulario.status) : 'no viene'}): todavía se podría pagar.`);
  }
  return { sePuede: 'nunca_cobrado' };
}

function revisarDevuelto(o: Obj, pago: PagoPorConsultar): RespuestaPago {
  if (o.amount_refunded !== pago.amountCents) return no('Lo que Conekta dice que devolvió no es todo lo cobrado.');

  const cargos = listaEntera(o.charges);
  if (!cargos) return no('Conekta no mandó la lista completa de los cobros de esa orden.');
  let cobrado = 0;
  for (const c of cargos) {
    if (NO_COBRO.has(String(c.status))) {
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
  if (cobrado !== pago.amountCents) return no('Los cobros de Conekta no suman lo de ese pago.');
  return { sePuede: 'devuelto' };
}

const ORDEN_ID = /^ord_[A-Za-z0-9]+$/;
const TOPE_MS = 15_000;

/** Lo que encontró la búsqueda de un pago: `ordenes`, los ids de las suyas; `limpia`, si trajo solo eso y la lista entera. */
type Busqueda = { ordenes: string[]; limpia: boolean };

/**
 * La consulta de verdad, con las llaves de las variables de Conekta. Nunca lanza por lo que conteste Conekta ni imprime su
 * respuesta (trae el nombre, el correo y el celular de quien pagó).
 *
 * De cada pago se revisan su orden y las que aparezcan al buscar por `external_reference`, como la app (`consultarCobro`).
 * Esa búsqueda es lo único que dice que no hay otra orden cobrada: si no encuentra ni la que ya se conoce, no se sabe.
 * Un pago **sin referencia** depende de esa búsqueda, y `external_reference` es nuevo en Conekta: que no aparezca nada solo
 * cuenta si la misma búsqueda, ahora mismo, sí encuentra la orden que ya se conoce de otro de los pagos. Si no, no se sabe.
 */
export function consultarEnConekta(env: Record<string, string | undefined> = process.env, f: typeof fetch = fetch, reloj: () => Date = () => new Date()): ConsultarPagos {
  return async (pagos) => {
    const cfg = pagosFromEnv(env).conekta;
    if (!cfg) return pagos.map(() => no('Faltan las llaves de Conekta (CONEKTA_…) para preguntar por ese pago.'));

    const pedir = async (ruta: string): Promise<{ cuerpo: unknown } | { motivo: string }> => {
      try {
        const r = await f(`${BASE_CONEKTA}${ruta}`, {
          method: 'GET',
          headers: { Accept: VERSION_CONEKTA, 'Accept-Language': 'es', Authorization: `Bearer ${cfg.llavePrivada}` },
          signal: AbortSignal.timeout(TOPE_MS),
          cache: 'no-store',
        });
        return r.status === 200 ? { cuerpo: await r.json() } : { motivo: `Conekta contestó con un error (${r.status}).` };
      } catch {
        return { motivo: 'Conekta no contestó. Vuelve a intentarlo.' };
      }
    };
    const buscar = async (pago: PagoPorConsultar): Promise<Busqueda | { motivo: string }> => {
      const r = await pedir(`/orders?external_reference=${encodeURIComponent(pago.id)}`);
      if ('motivo' in r) return r;
      const lista = obj(r.cuerpo);
      const filas = Array.isArray(lista?.data) ? lista.data.map(obj) : [];
      const suyas = filas.filter((x): x is Obj => x !== null && ORDEN_ID.test(String(x.id)) && obj(x.metadata)?.pago_id === pago.id);
      return { ordenes: suyas.map((x) => String(x.id)), limpia: listaEntera(r.cuerpo) !== null && suyas.length === filas.length };
    };

    let laBusquedaSirve = false;
    const uno = async (pago: PagoPorConsultar): Promise<RespuestaPago | 'no_aparece'> => {
      if (pago.provider !== 'conekta') return no('Ese pago no es de Conekta: no hay forma de preguntar por él.');
      if (pago.providerRef !== null && !ORDEN_ID.test(pago.providerRef)) return no('Ese pago no trae una orden de Conekta que se pueda consultar.');
      const b = await buscar(pago);
      if ('motivo' in b) return no(b.motivo);
      if (!b.limpia) return no('La búsqueda de ese pago en Conekta no se entiende o viene cortada: no se sabe si tiene otra orden.');
      if (pago.providerRef === null && b.ordenes.length === 0) return 'no_aparece';
      if (pago.providerRef !== null) {
        if (!b.ordenes.includes(pago.providerRef)) return no('La búsqueda de Conekta no encontró ni la orden que ya se conoce de ese pago: no se sabe si tiene otra.');
        laBusquedaSirve = true;
      }

      // Todas sus órdenes tienen que estar resueltas: con dos, una puede estar devuelta y la otra cobrada.
      let sePuede: 'devuelto' | 'nunca_cobrado' = 'nunca_cobrado';
      for (const id of new Set([...(pago.providerRef === null ? [] : [pago.providerRef]), ...b.ordenes])) {
        const r = await pedir(`/orders/${id}`);
        if ('motivo' in r) return no(r.motivo);
        const v = revisarPago(r.cuerpo, { ...pago, providerRef: id }, cfg.modo === 'real', reloj());
        if (v.sePuede === null) return v;
        if (v.sePuede === 'devuelto') sePuede = 'devuelto';
      }
      return { sePuede };
    };

    const respuestas: (RespuestaPago | 'no_aparece')[] = [];
    for (const p of pagos) respuestas.push(await uno(p));
    return respuestas.map((r, i) => {
      if (r !== 'no_aparece') return r;
      if (pagos[i].status === 'pendiente') return no('En Conekta no aparece, pero aquí sigue pendiente y la app todavía podría crear el cobro: espera a que se venza.');
      if (pagos[i].status === 'pagado') return no('Aquí está pagado y en Conekta no aparece: no cuadra.');
      if (!laBusquedaSirve) return no('En Conekta no aparece ninguna orden de ese pago, y no hay otro pago nombrado con el que comprobar que la búsqueda sirve: no se sabe si existe.');
      return { sePuede: 'nunca_cobrado' };
    });
  };
}
