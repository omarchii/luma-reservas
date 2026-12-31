import { verify } from 'node:crypto';
import { TOPE_RECHAZOS_HORA } from '@/lib/compra/estado';
import { ORIGENES_CONEKTA, avisoDeConekta, conListaDeCargos, estadoDeOrden, nombreParaConekta, ordenMuerta, sinCargosVivos } from './conekta-traduce';
import { CobroEnProcesoError, FirmaInvalidaError, PasarelaContestoError, PasarelaLentaError, sinOrigenes, type Capacidades, type CobroCreado, type Conductor, type EstadoCobro, type OrigenesPasarela, type PantallaCobro, type PedidoCobro } from './tipos';

/**
 * El conductor de Conekta (spec 3b §12; research/tecnica/conekta-seccion-12.md). Con `fetch`, sin su paquete de npm
 * (decisión 3). La tarjeta la escribe la alumna en la pieza o en la página de Conekta: nunca pasa por aquí (spec 3b §11.3).
 * No pide 3D Secure (decisión 8: sin `three_ds_mode`) y no reembolsa (decisión 2).
 *
 * Fuentes (developers.conekta.com, con la fecha de cada página):
 * - `POST /orders`, su respuesta, `bearerAuth`, `customer_info` (`name`, `email`, `phone` obligatorios), centavos y
 *   `checkout.expires_at` «from 5 minutes to 365 days»: /reference/createorder (2026-12-15);
 * - `checkout.id` como `checkoutRequestId` de la pieza: /docs/componente-de-pago (2026-12-04);
 * - la orden por su id, sus `charges` y el 404 «not found entity»: /reference/getorderbyid (2026-12-15);
 * - buscar por `external_reference` (exacta, no única; `data` con `has_more`, 20 por omisión, sin orden escrito):
 *   /reference/getorders (2026-12-15);
 * - los cargos de una orden: /reference/getcharges;
 * - cancelar: `PUT /checkouts/{id}/cancel`, /reference/cancelcheckout (2026-12-16) y medido en la cuenta de prueba (Q4a,
 *   2026-12-28): 200 «Cancelled»; repetido, o con la orden vencida, 402. `POST /orders/{id}/cancel` (/reference/cancelorder, 2026-12-15) da 404 si nadie ha intentado pagar;
 * - el checkout por su id, `GET /checkouts/{id}`: medido en la cuenta de prueba (Q4a, 2026-12-28). Con 3D Secure la orden deja
 *   de traer `checkout` y su id queda en `channel.checkout_request_id`;
 * - el error `{ object: 'error', type, log_id, details[] }`: /reference/errores (2026-07-27);
 * - la versión: /changelog/version-230.
 * Lo que no está escrito se trata del lado seguro y lo confirma Q4a (plan del 3b, Tarea Q2, «Lo que no está documentado»).
 */
export type ConfigConekta = {
  llavePrivada: string;
  llavePublica: string;
  /** La llave pública del aviso, en PEM (la da `POST /webhook_keys`). */
  llaveAviso: string;
  /** El de las llaves. Se revisa contra `livemode` de cada orden que contesta (plan, Cambios al contrato Q1 a F2, 7). */
  modo: 'prueba' | 'real';
  /** `embebido`: la pieza dentro de Pago (`Integration`). `redirigido`: la página de Conekta (`HostedPayment`), el plan B. */
  pantalla: 'embebido' | 'redirigido';
};

export const BASE_CONEKTA = 'https://api.conekta.io';
export const VERSION_CONEKTA = 'application/vnd.conekta-v2.3.0+json';
export const SIN_REEMBOLSOS = 'Los reembolsos se hacen en el panel de Conekta hasta el 3d.';
/**
 * Cuánto se cree que Conekta guarda la clave contra repetidos. No está publicado (investigación, renglón 11): corta a
 * propósito, porque pasada la ventana `pedirCobro` consulta la orden antes de pedir otra. Q4a la prueba a los 61 minutos
 * (punto 8): si da la misma orden, 1 hora está bien; si da otra, se baja esta ventana. Y la pregunta 12 a Conekta.
 */
export const VENTANA_CLAVE_CONEKTA_HORAS = 1;
/** Si tras un rechazo se paga otra vez en el mismo checkout (renglón 4). La pieza sí cobra con otra tarjeta (medido en Q4a, 2026-12-28), pero sigue en false hasta que un `rechazado` del intento anterior no conteste por el nuevo (por el id del cargo): hoy liberaría «Pagar». */
export const REINTENTO_MISMO_COBRO = false;
/** Más que `TOPE_PASARELA_MS` (10 s, que corta antes con `conTope`): esto solo libera la conexión. */
const ESPERA_FETCH_MS = 15_000;
/** `checkout.expires_at` va «from 5 minutes to 365 days» (createorder, 2026-12-15): con menos, no se llama (revisión, hallazgo 8). 30 s de holgura por el reloj. */
const VENCE_MINIMO_MS = 5 * 60_000 + 30_000;
/** Sale de los ejemplos de su referencia, no de una regla escrita: Q4a, punto 7, la prueba entera con ids reales (revisión, hallazgo 10). */
const ORDEN_ID = /^ord_[A-Za-z0-9]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_EXISTE: EstadoCobro = { estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null };

/** Conekta contestó con un error. El mensaje lleva el estado y el tipo, nunca la llave ni datos de la alumna. */
export class ConektaError extends PasarelaContestoError {
  constructor(
    readonly status: number,
    readonly tipo: string | null,
    correo: PasarelaContestoError['correo'] = null,
  ) {
    super(`Conekta respondió ${status}${tipo ? ` (${tipo})` : ''}`, correo);
    this.name = 'ConektaError';
  }
}

/**
 * Qué dice un error de `POST /orders` del correo. Medido en la cuenta de prueba (2026-12-29): con ñ, apóstrofo, acento o sin arroba,
 * 422 `parameter_validation_error` con este código en `details`; con el celular también malo, trae los dos. Por eso un 422
 * que solo se queja del celular dice que el correo sí pasó; de cualquier otro dato no se midió, y no dice nada. No se sabe qué otros
 * caracteres rechaza.
 */
const VALIDACION = 'conekta.errors.parameter_validation.';
const CORREO_NO_VALIDO = `${VALIDACION}customer_info.email.invalid`;
const DEL_CELULAR = `${VALIDACION}customer_info.phone.`;
function correoSegun(r: { status: number; o: Obj | null }): PasarelaContestoError['correo'] {
  if (r.status !== 422 || !Array.isArray(r.o?.details)) return null;
  const codigos = r.o.details.map((d) => String(obj(d)?.code));
  if (codigos.includes(CORREO_NO_VALIDO)) return 'no_aceptado';
  return codigos.length > 0 && codigos.every((c) => c.startsWith(DEL_CELULAR)) ? 'aceptado' : null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const texto = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const copiaOrigenes = (o: OrigenesPasarela): OrigenesPasarela => ({ script: [...o.script], frame: [...o.frame], connect: [...o.connect], img: [...o.img], form: [...o.form] });

/**
 * Pagada, con un cargo que cobró o puede cobrar, o con la lista de cargos desconocida o cortada (`sinCargosVivos` de
 * `conekta-traduce.ts`, decisiones 5 a 9 de la sesión 2): no se da por cancelada. Gana aunque la orden diga cancelada,
 * anulada o vencida (hallazgo 4).
 */
const cobroVivo = (o: Obj) => estadoDeOrden(o).estado === 'pagado' || !sinCargosVivos(o);

/** El id del checkout de la orden: el suyo o, si ya no lo trae (3D Secure), el de su canal. */
const idDelCheckout = (o: Obj): string | null => [texto(obj(o.checkout)?.id), texto(obj(o.channel)?.checkout_request_id)].find((id) => id && UUID.test(id)) ?? null;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * La firma del aviso: Conekta firma con su llave privada el SHA-256 del cuerpo tal como llega y manda la firma en base64 en
 * el encabezado DIGEST; se revisa con la llave pública (SHA256withRSA; docs/autenticación-webhooks, 2026-08-05). La firma
 * es la única guardia del aviso (decisión del plan 10: no se filtra por IP). Nunca lanza: cualquier cosa rara es false.
 */
export function verificarFirmaConekta(cuerpo: string, digest: string | null, llavePem: string): boolean {
  const firma = digest?.trim();
  if (!firma || !BASE64.test(firma)) return false;
  try {
    return verify('sha256', Buffer.from(cuerpo, 'utf8'), llavePem, Buffer.from(firma, 'base64'));
  } catch {
    return false;
  }
}

export function conductorConekta(cfg: ConfigConekta, opts: { fetch?: typeof fetch; base?: string; ahora?: () => Date } = {}): Conductor {
  const base = opts.base ?? BASE_CONEKTA;
  const ahora = opts.ahora ?? (() => new Date());
  const f: typeof fetch = opts.fetch ?? ((entrada, init) => fetch(entrada, init));

  async function llamar(metodo: 'GET' | 'POST' | 'PUT', ruta: string, cuerpo?: unknown, clave?: string): Promise<{ status: number; o: Obj | null }> {
    const headers: Record<string, string> = { Accept: VERSION_CONEKTA, 'Accept-Language': 'es', Authorization: `Bearer ${cfg.llavePrivada}` };
    if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
    if (clave) headers['Idempotency-Key'] = clave;
    let r: Response;
    try {
      r = await f(`${base}${ruta}`, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(ESPERA_FETCH_MS), cache: 'no-store' });
    } catch (e) {
      const nombre = (e as { name?: unknown } | null)?.name;
      if (nombre === 'TimeoutError' || nombre === 'AbortError') throw new PasarelaLentaError(ESPERA_FETCH_MS);
      throw e;
    }
    // El cuerpo nunca se registra: una orden trae el nombre, el correo y el celular de la alumna.
    return { status: r.status, o: obj(await r.json().catch(() => null)) };
  }

  function exigirOk(r: { status: number; o: Obj | null }, correo: PasarelaContestoError['correo'] = null): Obj {
    if (r.status < 200 || r.status >= 300 || !r.o) throw new ConektaError(r.status, texto(r.o?.type), correo);
    return r.o;
  }

  /**
   * Una orden que se puede creer: del modo de `CONEKTA_MODO` y, si se pidió una, esa misma. Sin `livemode` no se sabe de
   * qué modo es y no se fía (createorder y getorderbyid lo traen en la orden; Conekta usa el prefijo `key_` en los dos modos).
   */
  function revisarOrden(o: Obj, referencia?: string): Obj {
    if (o.livemode !== (cfg.modo === 'real')) throw new Error('La orden de Conekta no es del modo que dice CONEKTA_MODO');
    if (referencia !== undefined && o.id !== referencia) throw new Error('Conekta contestó con otra orden');
    return o;
  }

  async function orden(referencia: string): Promise<Obj> {
    return conCheckout(await ordenConCargos(referencia));
  }
  const ordenConCargos = async (referencia: string) => conCargos(revisarOrden(exigirOk(await llamar('GET', `/orders/${referencia}`)), referencia));

  /**
   * La orden con su checkout. Con 3D Secure deja de traerlo, y rechazada así todavía cobra con otra tarjeta (Q4a, 2026-12-28): se
   * pide aparte, y la orden otra vez después, para que un pago nacido en medio se vea. Con un cargo vivo o ya pagada no hace
   * falta. Si algo no contesta, lanza; si no hay ni su id, se queda sin él (`estadoDeOrden` no la da por muerta).
   */
  async function conCheckout(o: Obj): Promise<Obj> {
    const id = idDelCheckout(o);
    if (obj(o.checkout) || !id || cobroVivo(o)) return o;
    const checkout = await leerCheckout(id);
    return { ...(await ordenConCargos(String(o.id))), checkout };
  }

  async function leerCheckout(id: string): Promise<Obj> {
    const c = exigirOk(await llamar('GET', `/checkouts/${id}`));
    if (c.id !== id || c.livemode !== (cfg.modo === 'real')) throw new ConektaError(200, 'otro_checkout');
    return c;
  }

  /**
   * La orden con su lista de cargos. Conekta la manda en null si nadie ha intentado pagar (Q4a, 2026-12-28): se pide aparte.
   * Se pide después de la orden, así que un cargo que nazca en medio sale en la lista y cuenta como vivo. Si no contesta,
   * lanza: no se supone que no hay cargos.
   */
  async function conCargos(o: Obj): Promise<Obj> {
    if (conListaDeCargos(o)) return o;
    const lista = exigirOk(await llamar('GET', `/orders/${String(o.id)}/charges`));
    // Cada cargo dice de qué orden es (Q4a, 2026-12-28): con uno que no sea de esta, no se sabe nada y lanza.
    if (Array.isArray(lista.data) && lista.data.some((c) => obj(c)?.order_id !== o.id)) throw new ConektaError(200, 'cargos_de_otra_orden');
    return { ...o, charges: lista };
  }

  /** Lo que dice la orden. Pagada y con la lista de cargos cortada, no se sabe si otro cargo también cobró: queda en el registro. */
  function estadoDe(o: Obj): EstadoCobro {
    const e = estadoDeOrden(o);
    if (e.estado === 'pagado' && !conListaDeCargos(o)) console.error(`[conekta] la orden ${e.referencia} está pagada y no se sabe si trae todos sus cargos`);
    return e;
  }

  /** 422: la clave ya se usó con otro cuerpo (Q4a, 2026-12-28). Pasa si ella cambió su nombre o su celular entre dos intentos. */
  const claveConOtrosDatos = (r: { status: number; o: Obj | null }) =>
    r.status === 422 && Array.isArray(r.o?.details) && r.o.details.some((d) => String(obj(d)?.code).endsWith('idempotency_key.body_mismatch'));

  /** La orden que ya existe con ese pago, si hay una y solo una; si no, null. El monto y el pago los revisa `crearCobro`. */
  async function laDeEstePago(pagoId: string): Promise<Obj | null> {
    const l = exigirOk(await llamar('GET', `/orders?external_reference=${encodeURIComponent(pagoId)}`));
    const una = l.has_more === false && Array.isArray(l.data) && l.data.length === 1 ? obj(l.data[0]) : null;
    return una && texto(obj(una.metadata)?.pago_id) === pagoId ? una : null;
  }

  function pantallaDe(o: Obj): PantallaCobro {
    const ch = obj(o.checkout);
    const id = texto(ch?.id);
    if (ch?.type === 'Integration' && id) return { tipo: 'embebido', datos: { checkoutRequestId: id, llavePublica: cfg.llavePublica, locale: 'es' } };
    const url = texto(ch?.url);
    if (ch?.type === 'HostedPayment' && url) {
      // Una dirección mal formada no debe salir como `TypeError` (revisión, hallazgo 49): es una orden sin checkout.
      let u: URL | null = null;
      try {
        u = new URL(url);
      } catch {
        u = null;
      }
      // Solo a Conekta: una respuesta alterada no debe mandar a la alumna a otra página.
      if (u && u.protocol === 'https:' && (u.hostname === 'conekta.com' || u.hostname.endsWith('.conekta.com'))) return { tipo: 'redirigir', url };
    }
    throw new Error('La orden de Conekta no trae su checkout');
  }

  return {
    proveedor: 'conekta',

    capacidades(): Capacidades {
      const embebido = cfg.pantalla === 'embebido';
      return {
        embebido,
        applePay: false,
        googlePay: false,
        meses: false,
        spei: false,
        link: false,
        // Conekta no da huella de la tarjeta (conekta-seccion-12.md, renglón 8; getcharges, consultada 2026-12-17). El bin no
        // viene en el cargo según esa página, pero si llega se quita de `raw` y no se usa como huella; Q4a ve si llega.
        huellaTarjeta: false,
        reembolsoParcial: false, // no reembolsa hasta el 3d (decisión 2)
        ventanaClaveHoras: VENTANA_CLAVE_CONEKTA_HORAS,
        reintentoMismoCobro: REINTENTO_MISMO_COBRO,
        // Redirigido: la página de Conekta se abre con una navegación completa y la de la compra no carga nada suyo (Cambios al contrato, 6).
        origenes: embebido ? copiaOrigenes(ORIGENES_CONEKTA) : sinOrigenes(),
        modo: cfg.modo,
      };
    },

    async crearCobro(p: PedidoCobro): Promise<CobroCreado> {
      if (p.forma !== 'tarjeta') throw new Error('Conekta, el 30, cobra solo con tarjeta');
      if (!p.alumna?.correo) throw new Error('Conekta pide el nombre y el correo de la alumna');
      // El celular va siempre, con el nombre y el correo (pregunta 8 del plan del 3b): sin él no se crea la orden.
      if (!p.alumna.telefono) throw new Error('Conekta pide el celular de la alumna');
      if (p.vence.getTime() - ahora().getTime() < VENCE_MINIMO_MS) throw new Error('A la compra le quedan menos de 5 minutos: Conekta no abre la orden');
      const embebido = cfg.pantalla === 'embebido';
      const checkout: Obj = { type: embebido ? 'Integration' : 'HostedPayment', allowed_payment_methods: ['card'], expires_at: Math.floor(p.vence.getTime() / 1000) };
      if (!embebido) {
        checkout.success_url = p.volverA;
        checkout.failure_url = p.volverA;
      }
      if (REINTENTO_MISMO_COBRO) checkout.max_failed_retries = TOPE_RECHAZOS_HORA;
      const r = await llamar(
        'POST',
        '/orders',
        {
          currency: 'MXN',
          customer_info: { name: nombreParaConekta(p.alumna.nombre), email: p.alumna.correo, phone: p.alumna.telefono },
          line_items: [{ name: p.descripcion.slice(0, 250), unit_price: p.montoCents, quantity: 1 }],
          checkout,
          metadata: { pago_id: p.pagoId },
          external_reference: p.pagoId, // pregunta 7: así se encuentra la orden si la respuesta no llega
        },
        p.pagoId, // la clave contra repetidos es el id del pago (spec 3 §6): la misma clave, la misma orden
      );
      const o = revisarOrden((claveConOtrosDatos(r) && (await laDeEstePago(p.pagoId))) || exigirOk(r, correoSegun(r)));
      const referencia = texto(o.id);
      if (!referencia || !ORDEN_ID.test(referencia) || texto(obj(o.metadata)?.pago_id) !== p.pagoId || o.amount !== p.montoCents || texto(o.currency)?.toUpperCase() !== 'MXN') {
        throw new Error('Conekta devolvió una orden que no es de este pago');
      }
      return { referencia, pantalla: pantallaDe(o) };
    },

    async consultarCobro(q): Promise<EstadoCobro> {
      if (q.referencia) {
        if (!ORDEN_ID.test(q.referencia)) return { ...NO_EXISTE }; // no es de Conekta
        // Un 404 de una orden que creamos no dice «no pagada» (llaves del otro modo, por ejemplo): lanza y cuenta como sin
        // respuesta (getorderbyid, 2026-12-15, no dice cuándo da 404; revisión «Dinero: nunca suponer», hallazgo 5).
        const o = await orden(q.referencia);
        if (q.pagoId && texto(obj(o.metadata)?.pago_id) !== q.pagoId) throw new Error('La orden de Conekta no es de ese pago');
        return estadoDe(o);
      }
      if (!q.pagoId || !UUID.test(q.pagoId)) return { ...NO_EXISTE };
      // Sin referencia (la respuesta de POST /orders no llegó): una sola búsqueda por nuestro id (pregunta 7; getorders,
      // 2026-12-15). Nunca se reintenta POST /orders para buscarla: si no existía, la crearía.
      const r = exigirOk(await llamar('GET', `/orders?external_reference=${encodeURIComponent(q.pagoId)}`));
      if (r.has_more !== false || !Array.isArray(r.data)) throw new ConektaError(200, 'lista_que_no_se_entiende');
      const ordenes = r.data.map(obj).filter((o): o is Obj => o !== null && ORDEN_ID.test(String(o.id)) && texto(obj(o.metadata)?.pago_id) === q.pagoId);
      if (ordenes.length === 0) return { ...NO_EXISTE };
      const enteras = await Promise.all(ordenes.map(async (o) => conCheckout(await conCargos(revisarOrden(o)))));
      // Varias (la referencia no es única: un reintento pasada la clave): manda una pagada, luego una en curso, luego una que se pueda pagar, luego la más
      // nueva. Una segunda pagada llega por su aviso y el 3a la manda a «Por revisar» (otra referencia, `aplicar.ts:145`).
      const estados = enteras.map((o) => ({ e: estadoDe(o), creada: Number(o.created_at) || 0 }));
      if (estados.length > 1) console.error(`[conekta] ${estados.length} órdenes con el pago ${q.pagoId}`);
      const una = estados.find((x) => x.e.estado === 'pagado') ?? estados.find((x) => x.e.estado === 'en_proceso') ?? estados.find((x) => x.e.estado === 'pendiente') ?? [...estados].sort((x, y) => y.creada - x.creada)[0];
      return una.e;
    },

    async cancelarCobro(referencia: string): Promise<boolean> {
      if (!ORDEN_ID.test(referencia)) return false; // no es de Conekta
      // Nunca se cancela sin consultar antes (pregunta 7; `CLAUDE.md`, «Dinero: nunca suponer»). Un error aquí lanza: no cancela.
      const antes = await orden(referencia);
      if (cobroVivo(antes)) throw new CobroEnProcesoError(referencia);
      if (ordenMuerta(antes)) return true; // ya no se puede pagar: nada que cancelar
      const checkout = idDelCheckout(antes);
      if (!checkout) throw new Error('La orden de Conekta no trae su checkout');
      const r = await llamar('PUT', `/checkouts/${checkout}/cancel`);
      // 428: «already a charge which is pending payment». Escrito para cancelorder (2026-12-15), no para esta ruta.
      if (r.status === 428) throw new CobroEnProcesoError(referencia);
      // 402: ya no se puede cancelar (medido con una cancelada y con una vencida): lo dice la consulta. Otro código no
      // confirma nada: lanza, y `cancelarCobroDe` lo deja en seguimiento (revisión «Dinero: nunca suponer», hallazgo 2).
      if (r.status !== 402) exigirOk(r);
      // Vencida: la copia del checkout dentro de la orden puede seguir en «Issued» por horas. Medido (Q4a, 2026-12-28): con dos
      // órdenes, `GET /checkouts/{id}` dijo «Expired» a los 21 s de su hora y ahí cancelar dio 402; con otras, cancelar dio 200
      // hasta los 2 minutos. No se sabe cuánto tarda siempre. Con el 402 se le pregunta a él, no a la hora; si todavía no dice
      // cerrado, no se confirma y se vuelve a preguntar después. Así acaba toda compra que nadie pagó, también con la tarjeta rechazada.
      const cerrado = r.status === 402 ? await leerCheckout(checkout) : null;
      // Su 200 trae el checkout, no la orden ni sus cargos: solo cuenta lo que diga otra consulta, leída al final. Primero la
      // misma revisión que antes de cancelar: si el banco autorizó en medio, o si un 3D Secure no da el 428, no se sabe qué
      // contesta Conekta (investigación, renglón 373). Pagada, con un cargo vivo o con la lista que no se sabe entera, en
      // proceso: nunca «cancelada» sin verlo (revisión aparte de Q2, IMPORTANTE 1; segunda vuelta, MENOR 1).
      const despues = await (cerrado ? ordenConCargos(referencia) : orden(referencia));
      const o = cerrado ? { ...despues, checkout: cerrado } : despues;
      if (cobroVivo(o)) throw new CobroEnProcesoError(referencia);
      if (!ordenMuerta(o)) throw new ConektaError(r.status, 'cancelacion_sin_confirmar');
      return true;
    },

    async pantallaDeCobro(referencia: string): Promise<PantallaCobro> {
      // Manda el tipo de checkout de la orden, no `cfg.pantalla` de hoy: una orden creada redirigida sigue redirigida.
      if (!ORDEN_ID.test(referencia)) throw new Error('La orden de Conekta no existe');
      const r = await llamar('GET', `/orders/${referencia}`);
      if (r.status === 404) throw new Error('La orden de Conekta no existe');
      const o = revisarOrden(exigirOk(r), referencia);
      if (obj(o.checkout)) return pantallaDe(o);
      // Sin su checkout (3D Secure): con el banco preguntando, o ya pagada, no se enseña otra vez el formulario.
      const entera = await orden(referencia);
      if (cobroVivo(entera)) throw new CobroEnProcesoError(referencia);
      return pantallaDe(entera);
    },

    async reembolsar() {
      throw new Error(SIN_REEMBOLSOS);
    },
    async consultarReembolso() {
      throw new Error(SIN_REEMBOLSOS);
    },

    /**
     * Firma buena, JSON y del modo de CONEKTA_MODO; si no, FirmaInvalidaError (la ruta da 400 y no guarda nada, 3a E3).
     * Sin `livemode` tampoco pasa: no se sabe de qué modo es (como las órdenes, Cambios al contrato Q1 a F2, 7).
     */
    leerAviso(cuerpo: string, encabezados: Headers) {
      if (!verificarFirmaConekta(cuerpo, encabezados.get('digest'), cfg.llaveAviso)) throw new FirmaInvalidaError();
      let raw: unknown;
      try {
        raw = JSON.parse(cuerpo);
      } catch {
        throw new FirmaInvalidaError('El aviso de Conekta no es JSON');
      }
      if (obj(raw)?.livemode !== (cfg.modo === 'real')) throw new FirmaInvalidaError('El aviso no es del modo que dice CONEKTA_MODO');
      return avisoDeConekta(raw);
    },
    traducirAviso: (raw: unknown) => avisoDeConekta(raw),
  };
}
