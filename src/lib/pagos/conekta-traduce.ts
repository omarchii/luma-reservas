import type { MotivoRechazo } from '@/db/schema';
import { FirmaInvalidaError, type AvisoNormalizado, type DetallePago, type DevolucionHecha, type EstadoCobro, type OrigenesPasarela, type RechazoDeCobro } from './tipos';

/**
 * Lo que dice Conekta, traducido a lo que entiende el 3a. Puro: sin red ni base.
 * Fuentes: research/tecnica/conekta-seccion-12.md, renglones 9 a 12 (developers.conekta.com, consultada 2026-12-17):
 * - motivos: developers.conekta.com/docs/pruebas-tarjetas (2026-08-03) y /reference/errores (2026-07-27);
 * - orden, cargos y sus estados: /docs/order (2026-11-26) y /reference/getcharges (horas en segundos Unix);
 *   `unsuccessfully_paid`: estado del cargo en el componente (investigación, renglón 4, [O]);
 * - avisos: /docs/order, /docs/charge y /docs/autenticación-webhooks (2026-08-05);
 * - dominios: no están publicados; salen del código del script oficial [C] (investigación, renglón 10).
 * Lo que Conekta no escribe se trata del lado seguro (nunca «no se cobró» sin saberlo) y lo confirma Q4a.
 */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const texto = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const entero = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Conekta da las horas en segundos Unix (getcharges). */
const hora = (v: unknown): Date | null => {
  const s = entero(v);
  return s === null || s === 0 ? null : new Date(s * 1000);
};

/** Letras con trazo que Unicode no separa en letra y marca. */
const SIN_DESCOMPONER: Readonly<Record<string, string>> = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', ı: 'i', Ħ: 'H', ħ: 'h', Œ: 'Oe', œ: 'oe' };

/**
 * El nombre de la alumna como lo acepta `customer_info.name`. No está escrito; medido en la cuenta de prueba (Q4a,
 * 2026-12-28): pasan las letras del español y de Europa occidental, espacio, apóstrofo recto, guion, punto y coma. Con
 * un número, un emoji, el apóstrofo curvo del iPhone, «ª» o un acento separado, `POST /orders` da 422 y no podría pagar.
 * Lo que tiene letra base se queda sin su marca (Ș → S); lo demás se quita. Solo cambia lo que va a Conekta.
 */
export function nombreParaConekta(nombre: string): string {
  const limpio = [...nombre.normalize('NFC')]
    .map((c) => {
      if (/[A-Za-zÀ-ÖØ-öø-ÿ ',.-]/.test(c)) return c;
      if (/[\u2018\u2019\u02BB\u02BC\u00B4\u0060]/.test(c)) return "'";
      if (/[\u2010-\u2015]/.test(c)) return '-';
      if (SIN_DESCOMPONER[c]) return SIN_DESCOMPONER[c];
      const base = c.normalize('NFD')[0];
      return /[A-Za-z]/.test(base) ? base : ' ';
    })
    .join('')
    .replace(/ +/g, ' ')
    .trim();
  return /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(limpio) ? limpio : 'Alumna';
}

/**
 * Investigación, renglón 9 (docs/pruebas-tarjetas, 2026-08-03; reference/errores, 2026-07-27). `verificacion` no tiene
 * código todavía: no se sabe qué da un 3D Secure fallido (lo saca Q4a con 4000000000002925). Lo que no está aquí es `tecnico`.
 */
export const MOTIVOS_CONEKTA: Readonly<Record<string, MotivoRechazo>> = Object.freeze({
  insufficient_funds: 'fondos',
  card_over_limit: 'fondos',
  invalid_cvc: 'datos',
  invalid_expiry_month: 'datos',
  invalid_expiry_year: 'datos',
  invalid_expiration_date: 'datos',
  expired_card: 'vencida',
  card_declined: 'banco',
  call_issuer: 'banco',
  stolen_card: 'banco', // la guía de Conekta pide no decirle a la clienta que es por eso: se ve como `banco` (spec 3b §11.10)
  suspicious_behaviour: 'banco',
  suspected_fraud: 'banco',
  blocked_payment_source: 'banco',
  attempts_over_limit: 'banco',
  amount_over_limit: 'banco',
  processing_error: 'tecnico',
});

export function motivoDeConekta(codigo: unknown): MotivoRechazo {
  return typeof codigo === 'string' && Object.hasOwn(MOTIVOS_CONEKTA, codigo) ? MOTIVOS_CONEKTA[codigo] : 'tecnico';
}

const RECHAZADOS = new Set(['declined', 'unsuccessfully_paid']);
/**
 * Estados del cargo que **no cobraron** y ya no van a cobrar. Conekta no publica la lista: `docs/order` (2026-11-26) solo
 * trae ejemplos, y el de `order.pending_payment` dice `pending_confirmation`, no `pending_payment`. Por eso se lista lo que
 * no cobró y no lo que sí: un cargo es **vivo** (cobró o puede cobrar) con cualquier otro estado, también `paid`, devuelto,
 * con contracargo, desconocido o sin `status`. Nunca se dice «no se cobró» sin saberlo (revisión «Dinero: nunca suponer»
 * del 2026-12-19, hallazgos 3 y 5; revisión aparte de Q1, punto 4). Q4a, punto 2, anota los estados reales, y la lista
 * oficial va al mensaje para Conekta.
 */
const NO_COBRARON = new Set(['declined', 'unsuccessfully_paid', 'canceled', 'expired', 'voided']);
/** Estados del cargo que ya cobraron (pagado, devuelto o con contracargo): vivos, pero no «en curso». */
const COBRADOS = new Set(['paid', 'refunded', 'partially_refunded', 'charged_back', 'chargeback']);
/** Cobró o puede cobrar. */
const cargoVivo = (c: Obj) => !NO_COBRARON.has(String(c.status));
/** Puede cobrar pero aún no lo hace: vivo y todavía sin cobrar (ni `paid` ni devuelto). */
const cargoEnCurso = (c: Obj) => cargoVivo(c) && !COBRADOS.has(String(c.status));
const YA_PAGADA = new Set(['paid', 'partially_refunded', 'refunded', 'charged_back']);
/** El banco reclamó el cobro: lo que salió no es una devolución del estudio (`devolucionDe`). */
const CONTRACARGO = new Set(['charged_back', 'chargeback']);
const MUERTA = new Set(['canceled', 'voided', 'declined']);
/**
 * El checkout de la orden, por si ya no se puede pagar. Medido (Q4a, 2026-12-28): al crearla dice «Issued»; al cancelarlo,
 * «Cancelled», y `payment_status` se queda en null, así que la orden sola no lo dice. «Expired» sale de /docs/pagos-qr; en
 * la cuenta de prueba, una vencida seguía «Issued» casi 11 horas después de su hora. Solo se lee sin cargos vivos.
 * Con 3D Secure la orden deja de traer `checkout` (mismo día): `conekta.ts` lo pide aparte (`GET /checkouts/{id}`). Sin él
 * no se sabe si se cerró, y una rechazada así cobró con otra tarjeta: nunca se da por muerta.
 */
const estadoDelCheckout = (o: Obj): string | null => texto(obj(o.checkout)?.status);
/** Los estados del checkout con los que ya no se paga ahí. */
const CHECKOUT_CERRADO = new Set<string | null>(['Cancelled', 'Expired']);
/** Ya no se puede pagar, si además no trae ningún cargo vivo (`sinCargosVivos`): lo dice la orden o su checkout. */
export function ordenMuerta(orden: unknown): boolean {
  const o = obj(orden);
  return o !== null && (['canceled', 'voided', 'expired'].includes(String(o.payment_status)) || CHECKOUT_CERRADO.has(estadoDelCheckout(o)));
}

/**
 * Los cargos de la orden y si la lista está **completa**. Ninguna fuente dice que la orden (en `GET /orders/{id}` o en un
 * aviso `order.*`) traiga `charges.data` completo, ni cuántos cargos trae como máximo (plan, «No se sabe»). Completa solo
 * con `data` como lista, `has_more: false` (como el ejemplo de docs/order, 2026-11-26) y todos sus cargos legibles; sin
 * lista, con `has_more: true` o sin él, **no se sabe** si hay un cargo vivo fuera de lo que vino, y eso cuenta como un
 * cargo vivo: nunca «no se cobró» con una lista que no se sabe entera (decisión 9 de la sesión 2, segunda revisión de Q1).
 * Medido (Q4a, 2026-12-28): una orden que nadie ha intentado pagar trae `charges: null`, y su lista sale de getcharges.
 */
function cargosDe(orden: Obj): { cargos: Obj[]; completa: boolean } {
  const lista = obj(orden.charges);
  const data = lista?.data;
  if (!Array.isArray(data)) return { cargos: [], completa: false };
  const cargos = data.map(obj).filter((c): c is Obj => c !== null);
  return { cargos, completa: lista?.has_more === false && cargos.length === data.length };
}
/** Si la orden trae su lista de cargos entera (`cargosDe`). Si no, `conekta.ts` la pide aparte antes de traducir. */
export const conListaDeCargos = (orden: unknown): boolean => {
  const o = obj(orden);
  return o !== null && cargosDe(o).completa;
};
/** Hay un cargo que cobró o puede cobrar, o no se sabe porque la lista no está completa. */
const hayVivo = ({ cargos, completa }: { cargos: Obj[]; completa: boolean }) => !completa || cargos.some(cargoVivo);
/**
 * Ningún cargo que cobró o puede cobrar, con la lista completa (`!hayVivo(cargosDe(orden))`). Lo usa `cancelarCobro` de
 * `conekta.ts` antes de cancelar y en el 200 de la cancelación: una sola lista de estados, la de aquí, que Q4a ajusta.
 * Sin cargos y con un `payment_status` desconocido da true: se intenta cancelar, y solo cuenta la consulta de después.
 */
export function sinCargosVivos(orden: unknown): boolean {
  const o = obj(orden);
  return o !== null && !hayVivo(cargosDe(o));
}
/**
 * El cargo más nuevo por `created_at`; sin horas, el primero de la lista. En qué orden da Conekta los cargos no se sabe
 * (no está escrito; se prueba en Q4a).
 */
function ultimoDe(cargos: Obj[]): Obj | null {
  return cargos.reduce<Obj | null>((a, c) => (a === null || (entero(c.created_at) ?? 0) > (entero(a.created_at) ?? 0) ? c : a), null);
}
/** La marca y los últimos 4. Nunca el nombre ni la fecha de la tarjeta (spec 3 §2; Conekta no da el número). */
function detalleDe(cargo: Obj | null): DetallePago | null {
  const pm = obj(cargo?.payment_method);
  if (!pm) return null;
  const d: DetallePago = {};
  const marca = texto(pm.brand);
  if (marca) d.marca = marca.toLowerCase();
  const ultimos = texto(pm.last4);
  if (ultimos && /^\d{4}$/.test(ultimos)) d.ultimos4 = ultimos;
  return Object.keys(d).length ? d : null;
}
const monedaDe = (v: unknown) => texto(v)?.toUpperCase() ?? null;
/** Nuestro id del pago: `metadata.pago_id` y, si falta, `external_reference`, que también lleva el id del pago (pregunta 7). */
const pagoIdDe = (o: Obj | null) => {
  for (const id of [texto(obj(o?.metadata)?.pago_id), texto(o?.external_reference)]) if (id && UUID.test(id)) return id;
  return null;
};
/**
 * El intento rechazado que cuenta para el tope (caso 43): el `id` del cargo. Que el cargo traiga `id` no lo dice la
 * investigación (no se sabe; Q4a lo mira en el aviso y en la consulta): sin él, nada (el rechazo se cuenta con el
 * respaldo de `anotarRechazoTx`, del lado seguro). Solo se pone si hay uno, para no cambiar los avisos sin cargo.
 */
const conIntento = (cargo: Obj | null) => {
  const id = texto(cargo?.id);
  return id ? { intento: id } : {};
};
/** El último cargo, si es el rechazado (el mismo que da el motivo en `motivoDeOrden`). */
const rechazadoDe = (cargos: Obj[]) => {
  const ultimo = ultimoDe(cargos);
  return ultimo && RECHAZADOS.has(String(ultimo.status)) ? ultimo : null;
};
/**
 * Todos los cargos rechazados de la orden, del más viejo al más nuevo, cada uno con su id y su motivo (caso 43; F1,
 * segunda vuelta, hallazgo 3): con dos rechazos en la misma orden, la consulta que llega después del segundo los cuenta
 * los dos, y no solo el último. Solo con la lista de cargos entera (`cargosDe`) y con el id de cada rechazado: si la lista
 * viene cortada o falta, o un rechazado no trae id, **no se sabe** si hubo otros y no se da (cuenta solo `intento`, el del
 * último, como antes). Ni que la orden traiga todos sus cargos ni que cada cargo traiga `id` está escrito (investigación,
 * renglones 4 y 12): Q4a lo mira con dos tarjetas rechazadas en la misma orden.
 */
function rechazosDe({ cargos, completa }: { cargos: Obj[]; completa: boolean }): { rechazos?: RechazoDeCobro[] } {
  if (!completa) return {};
  const rechazados = cargos.filter((c) => RECHAZADOS.has(String(c.status)));
  if (rechazados.length === 0 || rechazados.some((c) => !texto(c.id))) return {};
  const enOrden = [...rechazados].sort((a, b) => (entero(a.created_at) ?? 0) - (entero(b.created_at) ?? 0));
  return { rechazos: enOrden.map((c) => ({ intento: texto(c.id)!, codigoFallo: motivoDeConekta(c.failure_code) })) };
}
function motivoDeOrden(cargos: Obj[], status: unknown): MotivoRechazo | null {
  const ultimo = ultimoDe(cargos);
  if (ultimo && RECHAZADOS.has(String(ultimo.status))) return motivoDeConekta(ultimo.failure_code);
  return status === 'declined' ? 'tecnico' : null;
}

/**
 * Los `status` de una devolución que **confirman** que el dinero se devolvió. **Vacía a propósito**: Conekta no publica la
 * lista (el esquema solo trae el ejemplo «pending») y, medido (Q4a, 2026-12-28), no manda `status` en ninguna. Una que lo
 * traiga sale `pendiente` (si dice «pending») o `desconocida` (cualquier otro), y `anotarDevueltoFuera` no anota nada: del lado
 * seguro. La que no lo trae, como las de hoy, la decide `devolucionDe`.
 */
export const DEVOLUCION_CONFIRMADA: ReadonlySet<string> = new Set<string>();
/** El único `status` de una devolución con fuente: el ejemplo del esquema (arriba). Solo con él se dice que sigue en camino. */
const DEVOLUCION_EN_CAMINO = 'pending';
/** La orden o el cargo dicen que se devolvió, todo o una parte. */
const DEVUELTO = new Set(['refunded', 'partially_refunded']);

/**
 * Lo que la orden dice que ya se devolvió (`EstadoCobro.devolucion`). Fuente: github.com/conekta/openapi, leído el
 * 2026-12-22: `amount_refunded` («The total amount refunded in cents», schemas/orders/order_response.yml) y, en cada cargo,
 * `refunds` (null, o `{ data, has_more }`; cada una con `id`, `amount` —el ejemplo es negativo— y `created_at`, y `status` no
 * obligatorio) y `chargeback` («Present only when the charge has a chargeback»; schemas/charges/charge_response.yml).
 * **No está escrito** si `amount_refunded` cuenta una devolución sin acabar: con una que no confirma, `pendiente` o
 * `desconocida`, y nada más.
 * No se da (y nada se anota) si:
 * - la orden o un cargo dicen contracargo, o un cargo trae `chargeback`, con el estado que sea;
 * - la lista de cargos o la de devoluciones no se sabe entera, o una devolución no trae su `id` o su monto;
 * - una devolución no trae `status` y su monto no es negativo, la orden o su cargo no se dicen devueltos, o dicen «entera» y
 *   falta dinero, o «en parte» y es todo. Con los dos y la suma justa, se da por hecha (decisión del usuario, 2026-12-28; así salieron la
 *   completa y las parciales de Q4a). **No se sabe** si una puede regresarse después: pregunta 19 a Conekta;
 * - las devoluciones hechas no suman justo `amount_refunded` (también si hay dinero devuelto y ninguna a la vista);
 * - la orden o un cargo se dicen devueltos y no hay ninguna devolución suya a la vista, aunque `amount_refunded` diga 0: se
 *   contradicen, y no se puede decir que no ha devuelto nada.
 */
function devolucionDe(o: Obj, { cargos, completa }: { cargos: Obj[]; completa: boolean }, confirman: ReadonlySet<string>): Pick<EstadoCobro, 'devolucion'> {
  const devueltoCents = entero(o.amount_refunded);
  if (devueltoCents === null || !completa) return {};
  if (CONTRACARGO.has(String(o.payment_status))) return {};
  const partes: DevolucionHecha[] = [];
  let pendiente = false;
  let desconocida = false;
  const total = entero(o.amount);
  const ordenDevuelta = total !== null && ((o.payment_status === 'refunded' && devueltoCents === total) || (o.payment_status === 'partially_refunded' && devueltoCents > 0 && devueltoCents < total));
  for (const c of cargos) {
    if (CONTRACARGO.has(String(c.status)) || (c.chargeback !== null && c.chargeback !== undefined)) return {};
    const sinLista = c.refunds === null || c.refunds === undefined;
    const lista = sinLista ? { data: [], has_more: false } : obj(c.refunds);
    if (!Array.isArray(lista?.data) || lista.has_more !== false) return {};
    if (lista.data.length === 0 && DEVUELTO.has(String(c.status))) return {};
    // Lo que dice el cargo tiene que cuadrar con sus propias devoluciones.
    const delCargo = lista.data.reduce<number>((s, x) => s + Math.abs(Number(obj(x)?.amount) || 0), 0);
    const montoCargo = entero(c.amount);
    const cargoDevuelto = montoCargo !== null && ((c.status === 'refunded' && delCargo === montoCargo) || (c.status === 'partially_refunded' && delCargo < montoCargo));
    for (const x of lista.data) {
      const r = obj(x);
      const id = texto(r?.id);
      const status = texto(r?.status);
      const montoCents = typeof r?.amount === 'number' ? entero(Math.abs(r.amount)) : null;
      if (!id || !montoCents) return {};
      // Sin `status`, solo con la forma medida: monto negativo (uno positivo podría ser un regreso) y los dos devueltos.
      const sinStatus = (r?.status === undefined || r.status === null) && Number(r?.amount) < 0;
      if (!status && !(sinStatus && ordenDevuelta && cargoDevuelto)) return {};
      if (!status || confirman.has(status)) partes.push({ id, montoCents, creadaEn: hora(r?.created_at) });
      else if (status === DEVOLUCION_EN_CAMINO) pendiente = true;
      else desconocida = true;
    }
  }
  if (pendiente || desconocida) return { devolucion: { devueltoCents, pendiente, ...(desconocida && { desconocida }), partes } };
  if (partes.length === 0 && DEVUELTO.has(String(o.payment_status))) return {};
  if (partes.reduce((s, r) => s + r.montoCents, 0) !== devueltoCents) return {};
  return { devolucion: { devueltoCents, pendiente, partes } };
}

/**
 * ¿La orden pagada dice que ese dinero ya salió, o puede haber salido (`EstadoCobro.yaSalio`)? Basta **una** señal, de la
 * orden o de cualquiera de sus cargos: el estado (devuelta, en parte o con contracargo), `amount_refunded` distinto de cero,
 * una devolución en la lista de un cargo, con el `status` que sea (o la lista cortada, `has_more`), o su `chargeback`. Mismas fuentes que `devolucionDe`; aquí
 * no hace falta que cuadren entre sí ni que la lista venga entera: con una duda no se entrega y lo ve una persona.
 * Vacío no es señal: qué trae un cobro normal en `refunds`, `chargeback` y `amount_refunded` (nada, null, 0 o vacío) no está
 * escrito, y tomarlo por devuelto dejaría sin entregar todas las compras. Q4a lo mira (q4a-lista-dia-de-llaves.md, §E).
 */
function yaSalioDe(o: Obj, cargos: Obj[]): Pick<EstadoCobro, 'yaSalio'> {
  const salio = (estado: unknown) => DEVUELTO.has(String(estado)) || CONTRACARGO.has(String(estado));
  const conDevuelto = (v: unknown) => v !== null && v !== undefined && v !== 0;
  const conAlgo = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== null && typeof v === 'object' ? Object.keys(v).length > 0 : !!v);
  const deCargo = (c: Obj) => salio(c.status) || conDevuelto(c.amount_refunded) || conAlgo(c.chargeback) || conAlgo(Array.isArray(c.refunds) ? c.refunds : obj(c.refunds)?.data) || obj(c.refunds)?.has_more === true;
  return salio(o.payment_status) || conDevuelto(o.amount_refunded) || cargos.some(deCargo) ? { yaSalio: true } : {};
}

/**
 * Los cargos que cobraron (`EstadoCobro.cargosCobrados`), también los que luego se devolvieron. Con 3D Secure, Conekta deja hacer un
 * segundo cargo con el primero pendiente (medido en su entorno de prueba, 2026-12-28 y 29: N y U; esas dos veces cobró uno solo). Que
 * nunca cobre los dos no está escrito. Cuenta los que se ven: con la lista cortada puede haber otro, y `conekta.ts` lo registra.
 */
function cargosCobradosDe(cargos: Obj[]): Pick<EstadoCobro, 'cargosCobrados'> {
  const cobrados = cargos.filter((c) => COBRADOS.has(String(c.status)));
  return cobrados.length ? { cargosCobrados: cobrados.map((c) => texto(c.id)) } : {};
}

const NO_EXISTE: EstadoCobro = { estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null };

/**
 * Una orden de Conekta (`GET /orders/{id}`), como la entiende el 3a. En orden, gana el primero que se cumple:
 * pagada (también devuelta o con contracargo: el cobro sí pasó, con `yaSalio` para que no se entregue) → **un cargo pagado o en curso con la orden sin pagar, o
 * una lista de cargos que no se sabe entera (`cargosDe`): en proceso, aunque la orden diga vencida o cancelada** (si una
 * orden así recibe una autorización tardía, no se sabe: investigación, renglón 339; revisión «Dinero: nunca suponer»,
 * hallazgo 4) → vencida → cancelada o anulada, o rechazada con su checkout cerrado → con un checkout ya pagado o desconocido, en proceso → sin cargos
 * (pendiente con `pending_payment`, o con null y el checkout «Issued»: nadie ha intentado pagar; con otro estado o sin él, en proceso) → con el último cargo rechazado (pendiente con su motivo: el checkout sigue vivo)
 * → cualquier otra cosa con cargos (en proceso: nunca se dice «no se cobró» sin saberlo).
 * **Todo depende de la lista de cargos.** `GET /orders/{id}` la trae en null si nadie ha intentado pagar (Q4a, 2026-12-28):
 * `conekta.ts` la pide aparte (getcharges) antes de traducir. Sin ella, como en un aviso, toda orden sin pagar sale
 * `en_proceso` (del lado seguro) y la aclara la consulta.
 * `confirman`: los `status` que dan por hecha una devolución; solo las pruebas pasan otros.
 */
export function estadoDeOrden(orden: unknown, confirman: ReadonlySet<string> = DEVOLUCION_CONFIRMADA): EstadoCobro {
  const o = obj(orden);
  const referencia = texto(o?.id);
  if (!o || !referencia) return { ...NO_EXISTE };
  const lista = cargosDe(o);
  const { cargos } = lista;
  const status = o.payment_status;
  const pagado = cargos.find((c) => c.status === 'paid') ?? null;
  const ultimo = ultimoDe(cargos);
  const base = { referencia, montoCents: entero(o.amount), moneda: monedaDe(o.currency), detalle: null, cobradoEn: null, codigoFallo: null, ...cargosCobradosDe(cargos) };
  // Pagada lo dice la orden, no la lista: sin lista sale pagado sin tarjeta ni hora (no mueve dinero de más).
  if (YA_PAGADA.has(String(status))) return { ...base, estado: 'pagado', detalle: detalleDe(pagado ?? ultimo), cobradoEn: hora(pagado?.paid_at), ...yaSalioDe(o, cargos), ...devolucionDe(o, lista, confirman) };
  // Sin lista completa, no se sabe si hay un cargo vivo: en proceso (nunca vencido, fallido ni pendiente; `cargosDe`).
  if (hayVivo(lista)) return { ...base, estado: 'en_proceso', detalle: detalleDe(cargos.find(cargoVivo) ?? null) };
  const checkout = estadoDelCheckout(o);
  if (status === 'expired' || (checkout === 'Expired' && !MUERTA.has(String(status)))) return { ...base, estado: 'vencido' };
  // Rechazada, muere solo con el checkout cerrado: con él abierto, o sin saberlo (3D Secure), la misma pieza cobra con otra
  // tarjeta (medido en Q4a). Sale pendiente, abajo, y así se cancela antes de abrir otro cobro (casos de Fable del 2026-12-28, 3).
  if ((MUERTA.has(String(status)) && status !== 'declined') || CHECKOUT_CERRADO.has(checkout)) return { ...base, estado: 'fallido', detalle: detalleDe(ultimo), codigoFallo: motivoDeOrden(cargos, status), ...conIntento(rechazadoDe(cargos)), ...rechazosDe(lista) };
  // Ya pagado («Finalized», así quedó una pagada en Q4a) con una orden que no lo dice, o un estado que no se conoce: no se vio
  // nunca, pero se contradicen. Ni abierto ni muerto.
  if (checkout !== null && checkout !== 'Issued') return { ...base, estado: 'en_proceso', detalle: detalleDe(ultimo) };
  // Sin cargos, dicen que nadie ha intentado pagar `pending_payment`, o `null` con el checkout «Issued» (así nace la orden:
  // Q4a, 2026-12-28). Un estado desconocido o ausente no lo dice: en proceso, para que se consulte y no se cierre
  // (revisión aparte de Q1, punto 3).
  if (cargos.length === 0) return { ...base, estado: status === 'pending_payment' || (status === null && checkout === 'Issued') ? 'pendiente' : 'en_proceso' };
  if (ultimo && RECHAZADOS.has(String(ultimo.status))) return { ...base, estado: 'pendiente', detalle: detalleDe(ultimo), codigoFallo: motivoDeConekta(ultimo.failure_code), ...conIntento(ultimo), ...rechazosDe(lista) };
  return { ...base, estado: 'en_proceso', detalle: detalleDe(ultimo) };
}

/**
 * Avisos que repiten lo que ya dice otro (el de la orden) y no mueven dinero por sí mismos. Los nombres de los eventos
 * salen de docs/order y docs/charge (investigación, renglón 12); su orden de llegada no está escrito, así que cada uno
 * se traduce solo, sin depender de otro.
 */
const SIN_DINERO = new Set(['order.created', 'order.updated', 'charge.created', 'charge.paid', 'charge.pending', 'charge.refunded', 'charge.expired', 'charge.canceled']);
/** Avisos del webhook mismo y de los clientes que Conekta crea al cobrar: no son de dinero (vistos en Q4a, 2026-12-28). */
const AJENOS = /^(webhook|customer)\./;

/**
 * Un evento del aviso de Conekta (`{ id, type, livemode, data: { object, previous_attributes } }`), como un aviso del 3a.
 * Sin `id` no se puede guardar ni reconocer repetido: FirmaInvalidaError (400), como el simulado.
 */
export function avisoDeConekta(evento: unknown): AvisoNormalizado {
  const e = obj(evento);
  const eventoId = texto(e?.id);
  if (!e || !eventoId) throw new FirmaInvalidaError('El aviso de Conekta no trae id');
  const tipo = texto(e.type) ?? '';
  const data = obj(e.data);
  const dato = obj(data?.object);
  const previo = obj(data?.previous_attributes);
  const aviso: AvisoNormalizado = { eventoId, tipo: 'otro', referencia: null, pagoId: null, reembolsoId: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null, mueveDinero: true };
  if (AJENOS.test(tipo) || tipo === 'webhook_ping') return { ...aviso, mueveDinero: false };
  if (!dato) return aviso;

  if (tipo.startsWith('order.')) {
    const lista = cargosDe(dato);
    const { cargos } = lista;
    const deOrden = { ...aviso, referencia: texto(dato.id), pagoId: pagoIdDe(dato), montoCents: entero(dato.amount), moneda: monedaDe(dato.currency) };
    switch (tipo) {
      case 'order.paid': {
        // Pagada lo dice la orden: sin lista, cobro.pagado sin tarjeta ni hora (la lista solo da esos detalles).
        const pagado = cargos.find((c) => c.status === 'paid') ?? ultimoDe(cargos);
        return { ...deOrden, tipo: 'cobro.pagado', detalle: detalleDe(pagado), cobradoEn: hora(pagado?.paid_at) };
      }
      case 'order.pending_payment':
        // Así nace toda orden: sin un cargo en curso, nadie ha pagado todavía y no mueve dinero (si diera «en proceso», la
        // pantalla saldría «Confirmando» sin que ella haya pagado; plan, Cambios al contrato, 4). Sin lista completa también:
        // no mover dinero no cierra nada, y el cargo que no vino llega por su propio aviso o por la consulta.
        return cargos.some(cargoEnCurso) ? { ...deOrden, tipo: 'cobro.en_proceso' } : { ...deOrden, mueveDinero: false };
      case 'order.under_fraud_review': {
        // docs/order (2026-11-26) lo nombra; la investigación no (hallazgo 7). Con un cargo vivo, en proceso; sin él, `otro`
        // que mueve dinero y va a «Por revisar»: nunca se ignora en silencio (revisión aparte de Q1, punto 2). Sin lista
        // completa, como con un cargo vivo (`cargosDe`).
        return hayVivo(lista) ? { ...deOrden, tipo: 'cobro.en_proceso', detalle: detalleDe(cargos.find(cargoVivo) ?? null) } : deOrden;
      }
      case 'order.declined':
      case 'order.canceled':
      case 'order.voided':
      case 'order.expired': {
        // Un cargo que cobró o puede cobrar gana a una orden que dice muerta (hallazgo 4, como `estadoDeOrden`): el 3a aplica
        // cobro.fallido y cobro.vencido sin consultar y cerraría el pago (revisión aparte de Q1, punto 1). Sin lista
        // completa no se sabe si hay uno: cuenta como vivo (`cargosDe`; decisión 9 de la sesión 2).
        if (hayVivo(lista)) return { ...deOrden, tipo: 'cobro.en_proceso', detalle: detalleDe(cargos.find(cargoVivo) ?? null) };
        if (tipo === 'order.expired') return { ...deOrden, tipo: 'cobro.vencido' };
        // Su intento es el del último cargo rechazado: el mismo que el `charge.declined` de ese cargo, si Conekta manda los
        // dos (duda 6, no se sabe): así cuentan 1 en cualquier orden (`anotarRechazoTx`).
        // Rechazada, la misma pieza cobra con otra tarjeta (medido en Q4a, 2026-12-28): solo murió si el aviso dice que su
        // checkout se cerró. Con 3D Secure el aviso no lo trae: es un rechazo, y lo demás lo dice la consulta.
        const abierta = tipo === 'order.declined' && !CHECKOUT_CERRADO.has(estadoDelCheckout(dato));
        return { ...deOrden, tipo: abierta ? 'cobro.rechazado' : 'cobro.fallido', detalle: detalleDe(ultimoDe(cargos)), codigoFallo: motivoDeOrden(cargos, dato.payment_status), ...conIntento(rechazadoDe(cargos)), ...rechazosDe(lista) };
      }
      case 'order.refunded':
      case 'order.partially_refunded': {
        // Lo devuelto en ESTE aviso = el total devuelto menos el de antes. `previous_attributes.amount_refunded` no lo
        // menciona la investigación (revisión, hallazgo 46): Q4a lo mira con dos devoluciones parciales (punto 10). Si no
        // viene, cada aviso cuenta el total y queda «no cuadra» en «Por revisar» (`aplicar.ts:81-84`): daño bajo, nada
        // se mueve solo.
        const total = entero(dato.amount_refunded);
        const antes = entero(previo?.amount_refunded) ?? 0;
        return { ...deOrden, tipo: 'reembolso.externo', montoCents: total === null || total < antes ? null : total - antes };
      }
      case 'order.charged_back':
        return { ...deOrden, tipo: 'contracargo' };
    }
    // Todo otro `order.*` (`order.fraudulent`, `order.pre_authorized` u otro nuevo) conserva su referencia: «Por revisar» sabe
    // de qué orden es (hallazgo 7). Los que solo repiten otro aviso no mueven dinero.
    return SIN_DINERO.has(tipo) ? { ...deOrden, mueveDinero: false } : deOrden;
  }
  const deCargo = { ...aviso, referencia: texto(dato.order_id), pagoId: pagoIdDe(dato), montoCents: entero(dato.amount), moneda: monedaDe(dato.currency) };
  // No mueve dinero por sí mismo: el pago lo aplica `order.paid`. Dice qué cargo cobró, por si es el segundo de su orden.
  if (tipo === 'charge.paid') return { ...deCargo, cargoCobrado: texto(dato.id), mueveDinero: false };
  if (tipo === 'charge.declined') return { ...deCargo, tipo: 'cobro.rechazado', detalle: detalleDe(dato), codigoFallo: motivoDeConekta(dato.failure_code), ...conIntento(dato) };
  if (tipo === 'charge.chargeback' || tipo.startsWith('charge.chargeback.')) return { ...deCargo, tipo: 'contracargo' };
  // Conserva la orden de su cargo para «Por revisar», como los `order.*` sin caso propio (hallazgo 7; revisión aparte de Q1, punto 6).
  if (tipo === 'charge.fraudulent' || tipo === 'charge.reversed') return deCargo;
  if (SIN_DINERO.has(tipo)) return { ...aviso, mueveDinero: false };
  return aviso;
}

/**
 * Los dominios que carga la pieza embebida, por directiva (spec 3b §11.4). Salen del código del script oficial
 * (investigación, renglón 10, [C]): no hay lista publicada. Q4a los ajusta con la consola del navegador. Los terceros que
 * el script también llama (Datadog, Statsig, openfpcdn, fonts.gstatic.com) se suman aquí, cada uno en su directiva, si la
 * pieza los necesita para cobrar: respuesta del usuario a la pregunta 4 (2026-12-19); Q4a y Q4b anotan cuáles. Solo
 * valen en `/compra/*`: N4 abre la CSP solo ahí. Tampoco `pay.google.com`: Google
 * Pay no va el 30 (revisión, hallazgo 21). `songbird.cardinalcommerce.com` es el 3D Secure de la pieza: [C], Q4a lo
 * confirma con la tarjeta de 3D Secure.
 */
export const ORIGENES_CONEKTA: OrigenesPasarela = {
  script: ['https://pay.conekta.com', 'https://assets.conekta.com', 'https://songbird.cardinalcommerce.com'],
  frame: ['https://pay.conekta.com', 'https://3ds-pay.conekta.com'],
  connect: ['https://api.conekta.io', 'https://dc.conekta.com', 'https://map.conekta.com'],
  img: [],
  form: [],
};
