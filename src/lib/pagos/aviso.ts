import { and, eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { PROVIDERS, gatewayEvent, payment, type Provider } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { getReglasDinero } from '@/lib/dinero/reglas';
import { aRevisarTx } from '@/lib/dinero/revisar';
import { CONCURRENT_CHANGE, UserFacingError } from '@/lib/errors';
import { aplicarAvisoTx, buscarPago, buscarReembolso, cargoSinReflejar, quedaEnProcesoTx } from '@/lib/pagos/aplicar';
import { cancelarVencido, type VencidoPorCancelar } from '@/lib/pagos/cobrar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import { NOTA_VARIOS_CARGOS } from '@/lib/pagos/notas-aviso';
import { FirmaInvalidaError, PasarelaLentaError, consultaGuardada, type AvisoNormalizado, type Conductor, type EstadoCobro } from '@/lib/pagos/tipos';

/*
 * El aviso de la pasarela (spec del dinero, §7, «Ruta»): se lee y se valida la firma; se guarda en una transacción
 * corta; lo que mete dinero se confirma con la pasarela fuera de toda transacción (I9); y se aplica en otra transacción
 * que empieza bloqueando su fila de `gateway_event`. Dos transacciones y no una (B4): si se aplicara al guardar, el
 * reintento de una falla a medias encontraría el `event_id` y lo daría por visto.
 */

/** Cuándo se vuelve a intentar un aviso en `error`: 5 min, 30 min, 2 h y luego cada 6 h (spec §7, paso 5). */
export const ESPERAS_ERROR_MIN = [5, 30, 120, 360] as const;
const MIN = 60_000;
const NOTA_MAX = 280;

/** La hora del siguiente intento de un aviso que ya falló `intentos` veces (1 = la primera). */
export function siguienteIntento(intentos: number, now: Date): Date {
  const i = Math.min(Math.max(intentos, 1), ESPERAS_ERROR_MIN.length) - 1;
  return new Date(now.getTime() + ESPERAS_ERROR_MIN[i] * MIN);
}

/** Códigos de una falla que se va sola: interbloqueo, serialización, candado, el servidor que se reinicia, la conexión. */
const PASAJERAS = new Set(['40P01', '40001', '55P03', '57P01', '57P02', '57P03', '53300', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE']);

/** Una falla pasajera (spec §7, paso 5: 500 para que la pasarela reintente): no es del programa ni del aviso. */
export function esPasajera(err: unknown): boolean {
  for (let e: unknown = err, n = 0; e && n < 10; e = (e as { cause?: unknown }).cause, n++) {
    if (e instanceof PasarelaLentaError) return true;
    if (e instanceof UserFacingError && e.message === CONCURRENT_CHANGE) return true; // inBookingTx ya lo intentó 3 veces
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && (PASAJERAS.has(code) || code.startsWith('08'))) return true;
  }
  return false;
}

/** Lo que mete dinero se confirma con la pasarela antes de aplicarse (I9). */
const CONFIRMA: ReadonlySet<AvisoNormalizado['tipo']> = new Set(['cobro.pagado', 'spei.recibido']);
const esProveedor = (p: string): p is Provider => (PROVIDERS as readonly string[]).includes(p);
/** Lo que de una tarjeta no se guarda en `raw` (spec 3 §2: de la pasarela solo la referencia, la marca y los últimos 4). */
const FUERA_DE_TARJETA = new Set(['name', 'exp_month', 'exp_year', 'bin']);

/**
 * (Q3) Una copia del aviso sin el nombre, el vencimiento ni el bin de ningún `payment_method`, a cualquier profundidad.
 * Conekta manda el nombre y el vencimiento en cada cargo (getcharges, consultada 2026-12-17); el bin no viene ahí según
 * esa página (solo en las tarjetas guardadas, `payment_sources`), pero se quita por si llega. No cambia lo que recibe.
 */
export function sinDatosDeTarjeta(v: unknown, enTarjeta = false): unknown {
  if (Array.isArray(v)) return v.map((x) => sinDatosDeTarjeta(x));
  if (v === null || typeof v !== 'object') return v;
  const copia: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (enTarjeta && FUERA_DE_TARJETA.has(k)) continue;
    copia[k] = sinDatosDeTarjeta(x, k === 'payment_method');
  }
  return copia;
}

/**
 * Quién pagó: no se guarda en `raw`. Para aplicar un aviso no hace falta: se sabe de quién es por el pago (`metadata.pago_id` y
 * la referencia). De uno sin pago ligado ya no se sabe aquí: `alumna:borrar` los lista para buscarlos en Conekta.
 */
const FUERA_DE_CLIENTA = new Set(['name', 'email', 'phone']);
const esClienta = (v: unknown) => v !== null && typeof v === 'object' && (v as Record<string, unknown>).object === 'customer';

/**
 * Una copia del aviso sin el nombre, el correo ni el celular de quien pagó: los de todo `customer_info` y, si el aviso es
 * de un `customer`, los suyos y los que tenía antes (`previous_attributes`). Así un aviso que llega después de borrar a una
 * alumna (`alumna:borrar`) no los trae de vuelta. Los ids, montos, referencias y metadatos se quedan. `customer_info` es el
 * de docs/order (2026-11-26); si Conekta nos manda avisos de un `customer`, y con qué campos, no se sabe: se quitan por si
 * llegan. No cambia lo que recibe.
 */
export function sinDatosDeClienta(v: unknown, deClienta = false): unknown {
  if (Array.isArray(v)) return v.map((x) => sinDatosDeClienta(x));
  if (v === null || typeof v !== 'object') return v;
  const copia: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if ((deClienta || esClienta(v)) && FUERA_DE_CLIENTA.has(k)) continue;
    copia[k] = k === 'metadata' ? x : sinDatosDeClienta(x, k === 'customer_info' || (k === 'previous_attributes' && esClienta((v as Record<string, unknown>).object)));
  }
  return copia;
}

/**
 * El cuerpo para `raw`: en JSON si lo es, sin datos de tarjeta (`sinDatosDeTarjeta`) ni de quien pagó (`sinDatosDeClienta`);
 * si no es JSON, el texto en `{ cuerpo }`.
 * La firma ya se revisó antes, sobre el cuerpo original (el conductor lo leyó con firma válida).
 */
function crudo(cuerpo: string): unknown {
  try {
    return sinDatosDeClienta(sinDatosDeTarjeta(JSON.parse(cuerpo)));
  } catch {
    return { cuerpo };
  }
}

/** Paso 2: se guarda una vez por (`provider`, `event_id`), en una transacción corta. */
async function guardarAviso(db: Db, proveedor: Provider, aviso: AvisoNormalizado, raw: unknown, now: Date): Promise<{ id: string; processedAt: Date | null }> {
  return db.transaction(async (tx) => {
    await tx
      .insert(gatewayEvent)
      .values({ provider: proveedor, eventId: aviso.eventoId, type: aviso.tipo, raw, receivedAt: now })
      .onConflictDoNothing({ target: [gatewayEvent.provider, gatewayEvent.eventId] });
    const [g] = await tx
      .select({ id: gatewayEvent.id, processedAt: gatewayEvent.processedAt })
      .from(gatewayEvent)
      .where(and(eq(gatewayEvent.provider, proveedor), eq(gatewayEvent.eventId, aviso.eventoId)));
    return g;
  });
}

/** ¿Hay que preguntar por este aviso? Los que meten dinero, y el de un cargo que cobró si su pago es nuestro (`cargoCobrado`). */
async function hayQueConfirmar(db: Db, proveedor: Provider, aviso: AvisoNormalizado): Promise<boolean> {
  if (CONFIRMA.has(aviso.tipo)) return true;
  if (aviso.cargoCobrado === undefined) return false;
  return (await buscarPago(db, proveedor, aviso.referencia, aviso.pagoId)) !== null;
}

/** Cómo terminó `procesar`: aplicado (o anotado en `error`), o sin tocar el aviso. */
type Salida = { tipo: 'hecho' } | { tipo: 'en_proceso' } | { tipo: 'sin_confirmar'; error: unknown } | { tipo: 'pasajera'; error: unknown };

/**
 * Una confirmación que todavía no dice «pagado» (en proceso, o la consulta de la pasarela aún no lo refleja) se espera
 * hasta 24 h desde que llegó el aviso; después, la pasarela no lo confirma y va a «Por revisar».
 */
const ESPERA_CONFIRMAR_MS = 24 * 60 * MIN;
async function enEspera(db: Db, id: string, now: Date): Promise<boolean> {
  const [g] = await db.select({ receivedAt: gatewayEvent.receivedAt }).from(gatewayEvent).where(eq(gatewayEvent.id, id));
  return !!g && now.getTime() - g.receivedAt.getTime() < ESPERA_CONFIRMAR_MS;
}

/** El pago o el reembolso de un aviso, sin candado y como los busca E2 (por referencia y por nuestro id; si no coinciden, ninguno). */
async function idsDelAviso(tx: Tx, proveedor: Provider, aviso: AvisoNormalizado): Promise<{ paymentId?: string; refundId?: string }> {
  if (aviso.tipo === 'reembolso.hecho' || aviso.tipo === 'reembolso.fallido' || aviso.tipo === 'reembolso.revertido') {
    const r = await buscarReembolso(tx, proveedor, aviso.referencia, aviso.reembolsoId);
    return r ? { refundId: r.id } : {};
  }
  const p = await buscarPago(tx, proveedor, aviso.referencia, aviso.pagoId);
  return p ? { paymentId: p.id } : {};
}

/**
 * Paso 5: una falla que no es pasajera se anota en otra transacción, sin `processed_at`: `result = error`, un intento
 * más, la hora del siguiente y la nota; sale en «Por revisar» (una vez: único parcial) y en la bitácora (el primer
 * intento). Con el aviso leído, anota también su pago o su reembolso si existen: así «Por revisar» dice de quién y de
 * cuánto, y E2 no vuelve a entregar lo que Gerencia cierre a mano. El reloj de pagos lo reintenta (E5); «Ya lo revisé»
 * lo cierra (E1b).
 */
async function anotarError(db: Db, id: string, err: unknown, now: Date, opts: { prefijo?: string; aviso?: AvisoNormalizado } = {}): Promise<void> {
  const mensaje = err instanceof Error ? err.message : String(err);
  console.error(`[pagos] el aviso ${id} queda en error`, err);
  await db.transaction(async (tx) => {
    const [g] = await tx.select().from(gatewayEvent).where(eq(gatewayEvent.id, id)).for('no key update');
    if (!g || g.processedAt) return;
    const intentos = g.attempts + 1;
    // El pago y el reembolso de un aviso se anotan una vez (A2): solo si todavía no tiene ninguno.
    const ids = opts.aviso && !g.paymentId && !g.refundId ? await idsDelAviso(tx, g.provider as Provider, opts.aviso) : {};
    const nota = [...`${opts.prefijo ?? 'Falla del programa'}: ${mensaje}`].slice(0, NOTA_MAX).join('');
    await tx
      .update(gatewayEvent)
      .set({ result: 'error', attempts: intentos, nextTryAt: siguienteIntento(intentos, now), note: nota, ...ids })
      .where(eq(gatewayEvent.id, id));
    await aRevisarTx(tx, { kind: 'aviso_error', gatewayEventId: id });
    if (intentos === 1) {
      await logAudit(tx, { actorId: null, action: 'pasarela.aviso_error', entity: 'aviso_pasarela', entityId: id, summary: 'Un aviso de la pasarela no se pudo aplicar: se vuelve a intentar solo' });
    }
  });
}

/**
 * El aviso dice que se pagó y no se pudo anotar: su pago pendiente queda en proceso (`quedaEnProcesoTx`), para que al volver a
 * entrar no salga «Pagar»: la página lee lo guardado, sin preguntar. De mejor esfuerzo, en otra transacción: el aviso se
 * vuelve a aplicar igual.
 */
async function pagadoSinAnotar(db: Db, proveedor: Provider, aviso: AvisoNormalizado, confirmado: EstadoCobro | null): Promise<void> {
  try {
    const referencia = aviso.referencia ?? confirmado?.referencia ?? null;
    const pago = await buscarPago(db, proveedor, referencia, aviso.pagoId);
    if (pago) await inBookingTx(db, (tx) => quedaEnProcesoTx(tx, { saleId: pago.saleId, paymentId: pago.id, referencia, cobrado: confirmado?.estado === 'pagado' }));
  } catch (e) {
    console.error('[pagos] no se pudo anotar que un pago quedó sin saberse', e);
  }
}

/**
 * Pasos 3 y 4 sobre un aviso ya guardado: confirma con la pasarela lo que mete dinero (una llamada, fuera de transacción;
 * `confirmadoDado` si ya se sabe) y lo aplica en una transacción que empieza bloqueando su fila de `gateway_event`
 * (spec §9); `processed_at` y `result` se anotan en esa misma transacción. Una falla pasajera deja el aviso como estaba;
 * una del programa se anota (`error`, paso 5).
 */
async function procesar(db: Db, conductor: Conductor, id: string, aviso: AvisoNormalizado, now: Date, confirmadoDado?: EstadoCobro): Promise<Salida> {
  let confirmado: EstadoCobro | null = confirmadoDado ?? null;
  if (!confirmado) {
    try {
      if (await hayQueConfirmar(db, conductor.proveedor, aviso)) confirmado = await conTope(conductor.consultarCobro({ referencia: aviso.referencia ?? undefined, pagoId: aviso.pagoId ?? undefined }));
    } catch (error) {
      console.error('[pagos] la pasarela no confirmó el aviso', error);
      // El de un cargo no anota el pago: que la pasarela falle no es «un pago no se pudo anotar». Se espera igual, 24 h; una
      // falla pasajera sí corta la vuelta del reloj.
      if (aviso.cargoCobrado !== undefined && !esPasajera(error) && (await enEspera(db, id, now))) return { tipo: 'en_proceso' };
      // Llegó firmado y dice que se pagó: sin su confirmación no se aplica, pero tampoco se da por no pagado.
      if (CONFIRMA.has(aviso.tipo)) await pagadoSinAnotar(db, conductor.proveedor, aviso, null);
      return { tipo: 'sin_confirmar', error };
    }
    // Todavía no se sabe si se pagó (en proceso, o su consulta aún dice pendiente): ni se aplica ni se marca; la pasarela
    // lo reintenta y el reloj vuelve a preguntar. Pasadas 24 h desde que llegó, E2 lo deja `no_cuadra` («La pasarela no
    // confirma el pago.») y va a «Por revisar»: no se pregunta para siempre.
    // El de un cargo, lo mismo mientras la consulta no traiga ningún cargo cobrado.
    const falta = confirmado && (CONFIRMA.has(aviso.tipo) ? confirmado.estado === 'en_proceso' || confirmado.estado === 'pendiente' : cargoSinReflejar(aviso, confirmado));
    if (falta && (await enEspera(db, id, now))) {
      // El aviso firmado dice que se pagó y la consulta todavía no: lo aclara la siguiente consulta.
      if (CONFIRMA.has(aviso.tipo)) await pagadoSinAnotar(db, conductor.proveedor, aviso, null);
      return { tipo: 'en_proceso' };
    }
  }
  let porCancelar: VencidoPorCancelar[] = [];
  try {
    await inBookingTx(db, async (tx) => {
      const [g] = await tx.select().from(gatewayEvent).where(eq(gatewayEvent.id, id)).for('no key update');
      if (!g || g.processedAt) return;
      // Sin `cobradoEn` de la pasarela, `paid_at` es la hora del aviso (spec 3b §6.2): la de cuando llegó, no la de este
      // intento (un reintento del reloj o de la pasarela). E2 la toma de `aviso.cobradoEn` antes que de `now`.
      const r = await aplicarAvisoTx(tx, { proveedor: g.provider as Provider, aviso: { ...aviso, cobradoEn: aviso.cobradoEn ?? g.receivedAt }, confirmado, eventoGuardadoId: g.id }, now);
      // `result` solo pasa de `error` a `aplicado` o `no_cuadra` (spec §3.8): lo que otro aviso ya aplicó queda `aplicado`.
      // El pago y el reembolso se anotan una vez (A2): los que ya anotó `anotarError` se quedan.
      const result = g.result === 'error' && r.result === 'ignorado' ? 'aplicado' : r.result;
      await tx
        .update(gatewayEvent)
        .set({ processedAt: now, result, paymentId: g.paymentId ?? r.paymentId ?? null, refundId: g.refundId ?? r.refundId ?? null, note: r.note ?? null })
        .where(eq(gatewayEvent.id, id));
      if (r.result === 'no_cuadra' || r.aRevisar) {
        await aRevisarTx(tx, { kind: 'aviso_no_cuadra', gatewayEventId: id });
        // Con dos cargos cobrados, sin su motivo: ese texto en pantalla no tiene dibujo aprobado (2026-12-29).
        const porQue = r.note?.startsWith(NOTA_VARIOS_CARGOS) ? '' : `: ${r.note ?? aviso.tipo}`;
        await logAudit(tx, { actorId: null, action: 'pasarela.aviso_no_cuadra', entity: 'aviso_pasarela', entityId: id, summary: `Llegó un aviso de la pasarela que no cuadra${porQue}` });
      }
      porCancelar = r.porCancelar ?? [];
      if (r.result === 'no_cuadra' && confirmado?.estado === 'pagado' && r.paymentId) {
        const [p] = await tx.select({ saleId: payment.saleId }).from(payment).where(eq(payment.id, r.paymentId));
        if (p) await quedaEnProcesoTx(tx, { saleId: p.saleId, paymentId: r.paymentId, referencia: confirmado.referencia, cobrado: true });
      }
    });
  } catch (error) {
    if (confirmado?.estado === 'pagado') await pagadoSinAnotar(db, conductor.proveedor, aviso, confirmado);
    if (esPasajera(error)) return { tipo: 'pasajera', error };
    await anotarError(db, id, error, now, { aviso });
    return { tipo: 'hecho' };
  }
  // Después de la transacción y fuera de ella (E4): el cobro del reintento que este aviso venció, o el del quinto rechazo de
  // la hora. De mejor esfuerzo y sin cola: si falla, se anota y el aviso queda aplicado; si la alumna paga ese cobro, entra
  // como pago tardío o de más (§7). Cada uno quedó marcado en la transacción que lo venció: solo la cancelación confirmada
  // le quita la marca, por el mismo camino que todos (`cancelarVencido`, K2); sin confirmar o si lanza, se queda para
  // `seguimiento` (decisión 13).
  for (const v of porCancelar) {
    try {
      await cancelarVencido(db, v);
    } catch (e) {
      console.error('[pagos] no se pudo cancelar el cobro del pago que venció este aviso', e);
    }
  }
  return { tipo: 'hecho' };
}

/**
 * ¿Falta el conductor de la pasarela con que se cobra? La ruta es pública, así que solo se pregunta por Conekta (la única de
 * verdad que tiene conductor) y solo si «Cobrar en línea» está encendido: sus llaves se quitaron y sus avisos se pierden.
 * Nunca lanza: es para el registro.
 */
async function faltaElConductor(db: Db, proveedor: Provider): Promise<boolean> {
  if (proveedor !== 'conekta') return false;
  try {
    return (await getReglasDinero(db)).enLinea.activo;
  } catch {
    return false;
  }
}

/**
 * `POST /api/pagos/aviso/[proveedor]` (spec §7, «Ruta»): 404 sin pasarela o sin conductor (y el simulado en producción,
 * I9); 400 con firma mala; 200 aunque lo ignore o no cuadre; 500 solo si hay que reintentarlo.
 */
export async function recibirAviso(db: Db, input: { proveedor: string; cuerpo: string; encabezados: Headers }, now: Date): Promise<{ status: 200 | 400 | 404 | 500 }> {
  if (!esProveedor(input.proveedor)) return { status: 404 };
  if (input.proveedor === 'simulado' && process.env.NODE_ENV === 'production') return { status: 404 };
  try {
    const conductor = conductorDe(db, input.proveedor);
    if (!conductor) {
      if (await faltaElConductor(db, input.proveedor)) console.error('[pagos] llegó un aviso y no hay pasarela que lo lea, con el cobro en línea encendido');
      return { status: 404 };
    }
    let aviso: AvisoNormalizado;
    try {
      aviso = conductor.leerAviso(input.cuerpo, input.encabezados);
    } catch (e) {
      if (e instanceof FirmaInvalidaError) {
        console.error('[pagos] llegó un aviso con firma que no vale');
        return { status: 400 };
      }
      throw e;
    }
    const guardado = await guardarAviso(db, input.proveedor, aviso, crudo(input.cuerpo), now);
    if (guardado.processedAt) return { status: 200 };
    const salida = await procesar(db, conductor, guardado.id, aviso, now);
    if (salida.tipo === 'pasajera') console.error('[pagos] un aviso no se aplicó por una falla pasajera: la pasarela lo vuelve a mandar');
    return { status: salida.tipo === 'hecho' ? 200 : 500 };
  } catch (e) {
    console.error('[pagos] no se pudo recibir el aviso', e);
    return { status: 500 };
  }
}

/**
 * El reloj de pagos (E5) vuelve a aplicar un aviso sin `processed_at` desde `raw` (spec §7, pasos 4 y 5): también lo
 * vuelve a confirmar con la pasarela (I9). `eventoId` es el id de la fila de `gateway_event`. Lanza la falla si es
 * pasajera (el reloj deja esa vuelta); un cobro que sigue en proceso no se marca; lo demás queda `error`.
 */
export async function reaplicarAviso(db: Db, eventoId: string, now: Date): Promise<void> {
  const [g] = await db.select().from(gatewayEvent).where(eq(gatewayEvent.id, eventoId));
  if (!g || g.processedAt) return;
  const conductor = conductorDe(db, g.provider as Provider);
  if (!conductor) return anotarError(db, g.id, new Error(`No hay conductor para ${g.provider}.`), now);
  let aviso: AvisoNormalizado;
  try {
    aviso = consultaGuardada(g.eventId, g.raw) ?? conductor.traducirAviso(g.raw);
  } catch (error) {
    return anotarError(db, g.id, error, now);
  }
  const salida = await procesar(db, conductor, g.id, aviso, now);
  if (salida.tipo === 'pasajera') throw salida.error;
  if (salida.tipo === 'sin_confirmar') {
    if (esPasajera(salida.error)) throw salida.error;
    await anotarError(db, g.id, salida.error, now, { prefijo: 'La pasarela no contestó', aviso });
  }
}

/**
 * Lo que respondió `consultarCobro` al reloj («sí se pagó»), aplicado como un aviso `cobro.pagado` con id
 * `consulta:<pagoId>` (spec §7, «Ventas abiertas vencidas»): ya es la confirmación. Una vez por pago; si falla, queda
 * guardado y el reloj lo reintenta como cualquier aviso.
 */
export async function aplicarConsulta(db: Db, input: { conductor: Conductor; pagoId: string; estado: EstadoCobro }, now: Date): Promise<{ status: 200 | 500 }> {
  const { estado } = input;
  const aviso: AvisoNormalizado = {
    eventoId: `consulta:${input.pagoId}`, tipo: 'cobro.pagado', referencia: estado.referencia, pagoId: input.pagoId, reembolsoId: null,
    montoCents: estado.montoCents, moneda: estado.moneda, detalle: estado.detalle, cobradoEn: estado.cobradoEn, codigoFallo: null, mueveDinero: true,
  };
  try {
    const guardado = await guardarAviso(db, input.conductor.proveedor, aviso, { lumaConsulta: aviso }, now);
    if (guardado.processedAt) return { status: 200 };
    const salida = await procesar(db, input.conductor, guardado.id, aviso, now, estado);
    return { status: salida.tipo === 'hecho' ? 200 : 500 };
  } catch (e) {
    console.error('[pagos] no se pudo aplicar la consulta', e);
    return { status: 500 };
  }
}
