import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { payment, sale, saleLine, student, type GatewayState, type MotivoRechazo, type Provider } from '@/db/schema';
import { avisarCorreoNoAceptado } from '@/lib/compra/aviso-correo';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { normalizePhone } from '@/lib/phone';
import { isUuid } from '@/lib/validation';
import { conTope, conductorDe, conductorParaCobrar } from './conductores';
import { MARCA_CORREO, motivoGuardado, sinMarcaDeCorreo } from './correo-marca';
import { CobroEnProcesoError, PasarelaContestoError, type CobroCreado, type Conductor, type PedidoCobro } from './tipos';

/**
 * Cobrar en línea (spec §7, «Primero guardar, luego llamar»; §2, regla 8):
 * 1. `nuevoPagoPendienteTx`, en la transacción de quien abre o reintenta el pago: el pago `pendiente` (uno por venta).
 * 2. `pedirCobro`, después del commit y fuera de toda transacción: la pasarela, con el id del pago como clave; luego
 *    `provider_ref` en su propia transacción corta.
 * 3. `cancelarCobroDe`, fuera de transacción: el cobro de un pago que ya no espera.
 * Crear la venta en línea es del 3b.
 */

/**
 * Hallazgo de Fable (F1): lo que se anota al vencer un pago `pendiente` cuyo cobro se va a cancelar después de la
 * transacción. Con referencia, su cobro pudo enseñarse en la pieza (`leer.ts` la arma solo con `provider_ref`) y pagarse:
 * queda marcado (`en_proceso` si ya lo estaba; si no, `sin_respuesta`) **en la misma transacción que lo vence**, para que
 * nadie lea «vencido sin marca» como «cancelación confirmada» mientras esa cancelación tarda o si el proceso muere antes
 * (Fable 3, decisiones 14 y 17, `seguimiento`). La marca se va solo con el true de `cancelarCobroDe` (`desmarcarVencido`).
 * Sin referencia, nadie pudo pagar ese cobro (pregunta 7): vence sin marca y sin tocar lo que ya tuviera anotado.
 */
export function marcaAlVencer(p: { providerRef: string | null; gatewayState: GatewayState | null }): { gatewayState?: 'en_proceso' | 'sin_respuesta' } {
  if (p.providerRef === null) return {};
  return { gatewayState: p.gatewayState === 'en_proceso' ? 'en_proceso' : 'sin_respuesta' };
}

const MARCAS: GatewayState[] = ['en_proceso', 'sin_respuesta'];

/**
 * La pasarela confirmó la cancelación (true de `cancelarCobroDe`) del cobro de un pago que quien llama venció con
 * `marcaAlVencer`: se le quita esa marca y vuelve a lo que tenía anotado antes de vencer (`antes`), como lo dejaba el código
 * antes del hallazgo. Si ya estaba marcado antes de vencer (una consulta sin respuesta o en proceso), la marca se queda para
 * `seguimiento`, como antes. Un pago que ya no está `vencido` o ya no está marcado no se toca. Un UPDATE de una sola fila,
 * sin otro candado (como `anotarSinConfirmar`). Si falla, la marca se queda (el lado seguro: `seguimiento` lo consulta).
 */
export async function desmarcarVencido(db: Db, paymentId: string, antes: GatewayState | null): Promise<void> {
  if (antes !== null && MARCAS.includes(antes)) return;
  await db
    .update(payment)
    .set({ gatewayState: antes })
    .where(and(eq(payment.id, paymentId), eq(payment.status, 'vencido'), inArray(payment.gatewayState, MARCAS)))
    .catch((e: unknown) => console.error(`[pagos] no se pudo quitar la marca del pago ${paymentId} con su cobro ya cancelado`, e));
}

/**
 * Un pago que se venció marcado (`marcaAlVencer`, o `sin_respuesta` al quinto rechazo) y cuyo cobro hay que cancelar después
 * de esa transacción; `antes`, lo que tenía anotado antes de vencer, sin la marca (al quinto rechazo, `rechazado`).
 */
export type VencidoPorCancelar = { id: string; antes: GatewayState | null };

/**
 * La única forma de cancelar el cobro de un pago que se venció marcado (K2: reloj, compra anterior, «Intentar otra vez»,
 * el reintento que vence un aviso pagado y el quinto rechazo por aviso o por consulta): `cancelarCobroDe`, fuera de toda
 * transacción, y solo con su true `desmarcarVencido`. Con false (sin confirmar), `cancelarCobroDe` ya lo dejó marcado
 * (decisión 13); si lanza, la marca sigue donde estaba. Dice si la pasarela confirmó la cancelación.
 */
export async function cancelarVencido(db: Db, v: VencidoPorCancelar, opts: Opciones = {}): Promise<boolean> {
  if (!(await cancelarCobroDe(db, v.id, opts))) return false;
  await desmarcarVencido(db, v.id, v.antes);
  return true;
}

export type MotivoCobroNoVale = 'no_existe' | 'no_espera' | 'sin_monto' | 'sin_pasarela' | 'forma';

/** Por qué no se puede cobrar en línea. No es un texto para la pantalla: lo traduce la 3b con su dibujo. */
export class CobroNoValeError extends Error {
  constructor(readonly motivo: MotivoCobroNoVale) {
    super(`No se puede cobrar en línea: ${motivo}`);
    this.name = 'CobroNoValeError';
  }
}

type Opciones = { conductor?: Conductor; topeMs?: number };
/** `volverA`: la dirección de la compra, a donde la pasarela la regresa (spec 3b §15, fila 4). La da quien llama. */
type OpcionesCobro = Opciones & { volverA: string };

/** Una venta espera pago si sigue abierta, no es de caja y no ha llegado su hora (spec §4; M5). */
const esperaPago = (v: { status: string; channel: string; expiresAt: Date | null }, now: Date) =>
  v.status === 'abierta' && v.channel !== 'caja' && v.expiresAt !== null && v.expiresAt.getTime() > now.getTime();

/**
 * El pago `pendiente` de una venta en línea o por link. Bloquea la venta y luego su pendiente (spec §9: 4 y 5; sin caja,
 * porque no crea movimientos de caja). Si ya había uno pendiente, pasa a `vencido` en esta misma transacción y sale en
 * `anterior` con su referencia: quien llama cancela ese cobro **después** del commit (`cancelarCobroDe`); vence marcado
 * (`marcaAlVencer`) hasta que la pasarela confirme esa cancelación. Si aun así se paga, entra como pago de más (spec §8.5,
 * B2). La pasarela no se llama aquí.
 */
export async function nuevoPagoPendienteTx(
  tx: Tx,
  input: { saleId: string; method: 'en_linea' | 'spei'; proveedor: Provider },
  now: Date,
): Promise<{ paymentId: string; anterior: { paymentId: string; referencia: string | null } | null }> {
  if (!isUuid(input.saleId)) throw new CobroNoValeError('no_existe');
  // Un pago nuevo es un cobro nuevo: solo con la pasarela de PAYMENTS_PROVIDER (spec §6). Con la llave sola, el simulado
  // consulta y reembolsa lo suyo (I10), pero no abre cobros.
  const conductor = conductorParaCobrar(tx);
  if (!conductor || conductor.proveedor !== input.proveedor) throw new CobroNoValeError('sin_pasarela');
  if (input.method === 'spei' && !conductor.capacidades().spei) throw new CobroNoValeError('forma');

  // El Map va por el id como lo guarda Postgres (en minúsculas).
  const venta = (await bloquearVentas(tx, [input.saleId])).get(input.saleId.toLowerCase());
  if (!venta) throw new CobroNoValeError('no_existe');
  if (!esperaPago(venta, now)) throw new CobroNoValeError('no_espera');
  const [{ cubierto }] = await tx
    .select({ cubierto: sql<number>`coalesce(sum(${payment.amountCents}), 0)`.mapWith(Number) })
    .from(payment)
    .where(and(eq(payment.saleId, venta.id), eq(payment.status, 'pagado'), eq(payment.excess, false)));
  const monto = venta.totalCents - cubierto;
  if (monto <= 0) throw new CobroNoValeError('sin_monto');

  let anterior: { paymentId: string; referencia: string | null } | null = null;
  const [pendiente] = await tx
    .select({ id: payment.id })
    .from(payment)
    .where(and(eq(payment.saleId, venta.id), eq(payment.status, 'pendiente')));
  if (pendiente) {
    // Con la venta bloqueada nadie más lo mueve; se bloquea igual y se vuelve a leer (leer primero, bloquear después).
    const fila = (await bloquearPagos(tx, [pendiente.id])).get(pendiente.id);
    if (fila?.status === 'pendiente') {
      await tx.update(payment).set({ status: 'vencido', closedAt: now, ...marcaAlVencer(fila) }).where(eq(payment.id, fila.id));
      anterior = { paymentId: fila.id, referencia: fila.providerRef };
    }
  }

  const [nuevo] = await tx
    .insert(payment)
    .values({ saleId: venta.id, method: input.method, amountCents: monto, status: 'pendiente', provider: input.proveedor, excess: false, createdAt: now })
    .returning({ id: payment.id });
  return { paymentId: nuevo.id, anterior };
}

/**
 * Pide el cobro a la pasarela, fuera de toda transacción, y anota `provider_ref` en su propia transacción.
 * - Pago que ya no está `pendiente`, o venta que ya no espera: null, sin llamar (M5).
 * - Dentro de la ventana de la clave: `crearCobro` con el id del pago (la misma clave da el mismo cobro).
 * - Pasada la ventana: primero `consultarCobro` por el id del pago; solo si no existe se pide (spec §6, I10). Si ya
 *   existía, se anota su referencia y da null (no hay pantalla que enseñar: la 3b empieza otro pago si hace falta).
 *   Si el que existe ya no sirve (`fallido` o `vencido`), con la misma clave no se puede pedir otro: se anota y el pago
 *   se cierra igual que con su aviso (E2), en la misma transacción, sin cancelar nada.
 * - Si al anotar el pago ya venció (otro intento o el reloj), cancela ese cobro y da null; si ya está pagado, solo null.
 * - Pasada la ventana, un cobro `en_proceso` en la pasarela también existe: se anota y da null (el reloj espera su respuesta).
 * Si la pasarela falla o tarda (PasarelaLentaError), lanza: el pago queda `pendiente` sin referencia y el reloj de
 * pagos (E5) lo reintenta con la misma clave y la misma `volverA` (`direccionDeCompra`). Si lo que no aceptó es el correo de la
 * alumna, además queda anotado en el pago y se le avisa al estudio (`anotarCorreo`, Parte zk).
 */
export async function pedirCobro(db: Db, paymentId: string, now: Date, opts: OpcionesCobro): Promise<CobroCreado | null> {
  if (!isUuid(paymentId)) throw new CobroNoValeError('no_existe');
  const [fila] = await db
    .select({ pago: payment, venta: { status: sale.status, channel: sale.channel, expiresAt: sale.expiresAt, studentId: sale.studentId } })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(eq(payment.id, paymentId));
  if (!fila) throw new CobroNoValeError('no_existe');
  const { pago, venta } = fila;
  if (pago.status !== 'pendiente' || !esperaPago(venta, now) || !venta.expiresAt) return null;
  if ((pago.method !== 'en_linea' && pago.method !== 'spei') || !pago.provider) throw new CobroNoValeError('forma');
  const conductor = opts.conductor ?? conductorDe(db, pago.provider);
  if (!conductor) throw new CobroNoValeError('sin_pasarela');

  const pedido = await armarPedido(
    db,
    { id: pago.id, saleId: pago.saleId, amountCents: pago.amountCents, method: pago.method },
    { studentId: venta.studentId, expiresAt: venta.expiresAt },
    opts.volverA,
  );
  const dentroDeLaVentana = now.getTime() - pago.createdAt.getTime() < conductor.capacidades().ventanaClaveHoras * 3_600_000;
  const crear = async () => {
    try {
      return await conTope(conductor.crearCobro(pedido), opts.topeMs);
    } catch (err) {
      await anotarCorreo(db, { id: pago.id, createdAt: pago.createdAt, studentId: venta.studentId }, err, now);
      throw err;
    }
  };
  let creado: CobroCreado | null = null;
  let referencia: string;
  if (dentroDeLaVentana) {
    creado = await crear();
    referencia = creado.referencia;
  } else {
    // Con la referencia anotada, si la hay (como el reloj, E5): por el id del pago la pasarela puede dar otro cobro, como
    // el de más que se canceló en una carrera.
    const ya = await conTope(conductor.consultarCobro({ referencia: pago.providerRef ?? undefined, pagoId: pago.id }), opts.topeMs);
    if (ya.estado === 'no_existe') {
      creado = await crear();
      referencia = creado.referencia;
    } else if (!ya.referencia) {
      return null;
    } else if (ya.estado === 'fallido' || ya.estado === 'vencido') {
      // Un cobro muerto: si el pago se quedara `pendiente` con su referencia, «Pagos sin referencia» ya no lo vería y
      // nadie lo podría pagar hasta que venza la venta. Se cierra; la venta sigue esperando y la 3b abre otro pago.
      await anotarReferencia(db, pago.id, ya.referencia, { estado: ya.estado, codigoFallo: ya.codigoFallo, now });
      return null;
    } else {
      referencia = ya.referencia;
    }
  }

  let anotado: Anotado;
  try {
    anotado = await anotarReferencia(db, pago.id, referencia);
  } catch (err) {
    // Otro pedirCobro ya anotó otra referencia (dos a la vez pasada la ventana de la clave, cada uno con el suyo): el
    // cobro que pidió este no lo va a ver nadie y se cancela. Solo en ese caso: ante otra falla al anotar, el cobro es
    // el que el reintento con la misma clave (o la consulta por el id del pago) vuelve a encontrar, y no se toca.
    if (creado && err instanceof OtraReferenciaError) await cancelarCobroDeMas(conductor, creado.referencia, pago.id, opts.topeMs);
    throw err;
  }
  if (anotado.estado === 'pendiente') return creado;
  // Un pagado nunca se cancela (spec §4); uno que venció o falló mientras se pedía, sí: ya no espera. Si al anotar quedó
  // marcado (vencido sin referencia hasta ahora), la marca se va solo con la cancelación confirmada (hallazgo de Fable, F1).
  if (anotado.estado !== 'pagado' && (await cancelarCobroDe(db, pago.id, opts)) && anotado.marcado) await desmarcarVencido(db, pago.id, anotado.antes);
  return null;
}

/**
 * Lo que un error al pedir el cobro dice del correo de la alumna (Parte zk). No lo acepta: el pago, que sigue `pendiente` y sin
 * referencia, queda con su marca (`correo-marca.ts`) y se le avisa al estudio. Sí lo acepta (se quejó de otro dato): se quita. No dice
 * nada (no contestó, 500): se queda como estaba. Un solo UPDATE con sus condiciones: si otro intento ya le anotó su referencia, o un
 * rechazo, no lo toca ni avisa. Nunca lanza: quien llama ya tiene su error, y sin marca la compra queda en `sin_abrir`.
 */
async function anotarCorreo(db: Db, pago: { id: string; createdAt: Date; studentId: string | null }, err: unknown, now: Date): Promise<void> {
  const correo = err instanceof PasarelaContestoError ? err.correo : null;
  if (!correo) return;
  try {
    const marcados = await db
      .update(payment)
      .set(correo === 'no_aceptado' ? { failureCode: MARCA_CORREO, checkedAt: now } : { failureCode: null })
      .where(
        and(
          eq(payment.id, pago.id),
          eq(payment.status, 'pendiente'),
          isNull(payment.providerRef),
          or(isNull(payment.gatewayState), inArray(payment.gatewayState, ['no_pagado', 'sin_respuesta'])),
        ),
      )
      .returning({ id: payment.id });
    if (correo === 'no_aceptado' && marcados.length > 0 && pago.studentId) await avisarCorreoNoAceptado(db, { studentId: pago.studentId, createdAt: pago.createdAt }, now);
  } catch (e) {
    console.error(`[pagos] no se pudo anotar o avisar que no se aceptó el correo del pago ${pago.id}`, e);
  }
}

/**
 * Cancela en la pasarela el cobro de un pago que ya no espera (spec §4 y §8.5: después de la transacción que lo venció).
 * Nunca uno `pagado` ni uno `pendiente`. Sin referencia: false (nadie pudo pagar ese cobro). Confirmada (true), no anota
 * nada: la marca que le dejó quien lo venció (`marcaAlVencer`) la quita él (`desmarcarVencido`; hallazgo de Fable, F1), y
 * `consultarVencido` la suya (decisión 16). Si la pasarela no confirma, da
 * false y deja el pago vencido en `en_proceso` (`CobroEnProcesoError`) o `sin_respuesta` (otro error, el tope, un `false`
 * sin error: el simulado lo da con el cobro ya pagado, revisión de K2, decisión 13; o sin conductor para su pasarela, que
 * tampoco canceló nada: revisión de K2, segunda vuelta), que `seguimiento` consulta: si aun así se paga, entra como pago
 * tardío o pago de más (spec §7).
 */
export async function cancelarCobroDe(db: Db, paymentId: string, opts: Opciones = {}): Promise<boolean> {
  if (!isUuid(paymentId)) return false;
  const [pago] = await db.select({ status: payment.status, provider: payment.provider, providerRef: payment.providerRef }).from(payment).where(eq(payment.id, paymentId));
  if (!pago || pago.status === 'pagado' || pago.status === 'pendiente' || !pago.provider || !pago.providerRef) return false;
  const conductor = opts.conductor ?? conductorDe(db, pago.provider);
  if (!conductor) {
    console.error(`[pagos] sin conductor para cancelar el cobro del pago ${paymentId}`);
    await anotarSinConfirmar(db, paymentId, 'sin_respuesta');
    return false;
  }
  let gatewayState: 'en_proceso' | 'sin_respuesta';
  try {
    if (await conTope(conductor.cancelarCobro(pago.providerRef), opts.topeMs)) return true;
    // Contestó que no se pudo: tampoco está cancelado (revisión de K2, decisión 13).
    console.error(`[pagos] la pasarela no canceló el cobro del pago ${paymentId}`);
    gatewayState = 'sin_respuesta';
  } catch (err) {
    console.error(`[pagos] no se pudo cancelar el cobro del pago ${paymentId}`, err);
    gatewayState = err instanceof CobroEnProcesoError ? 'en_proceso' : 'sin_respuesta';
  }
  await anotarSinConfirmar(db, paymentId, gatewayState);
  return false;
}

/**
 * Nunca cuenta como cancelado sin que la pasarela lo confirme (pregunta 7 del plan del 3b): se anota en el pago, si sigue
 * `vencido`, para que `seguimiento` lo consulte 24 h y un pago tardío entre por la confirmación tardía (spec §7). Un
 * UPDATE de una sola fila, sin otro candado: no cruza el orden venta → pago (spec §9).
 */
async function anotarSinConfirmar(db: Db, paymentId: string, gatewayState: 'en_proceso' | 'sin_respuesta'): Promise<void> {
  await db
    .update(payment)
    .set({ gatewayState })
    .where(and(eq(payment.id, paymentId), eq(payment.status, 'vencido')))
    .catch((e: unknown) => console.error(`[pagos] no se pudo anotar ${gatewayState} en el pago ${paymentId}`, e));
}

/** De mejor esfuerzo: si la pasarela falla o tarda, se anota y no tapa el error de quien la llama. */
async function cancelarCobroDeMas(conductor: Conductor, referencia: string, paymentId: string, topeMs?: number): Promise<void> {
  try {
    await conTope(conductor.cancelarCobro(referencia), topeMs);
  } catch (err) {
    console.error(`[pagos] no se pudo cancelar el cobro de más ${referencia} del pago ${paymentId}`, err);
  }
}

/** El celular en E.164 («+529981115530»), como lo piden las pasarelas; sin celular, o uno que no se puede leer, null. */
function telefonoE164(phone: string | null): string | null {
  const n = phone ? normalizePhone(phone) : null;
  return n ? `+${n.digits}` : null;
}

/** Lo que va a la pasarela, de la copia de la venta (el monto del pago, los nombres de sus renglones y su vencimiento). */
async function armarPedido(
  db: Db,
  pago: { id: string; saleId: string; amountCents: number; method: string },
  venta: { studentId: string | null; expiresAt: Date },
  volverA: string,
): Promise<PedidoCobro> {
  const renglones = await db.select({ name: saleLine.name }).from(saleLine).where(eq(saleLine.saleId, pago.saleId)).orderBy(asc(saleLine.position));
  const [alumna] = venta.studentId
    ? await db
        .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone })
        .from(student)
        .where(eq(student.id, venta.studentId))
    : [];
  return {
    pagoId: pago.id,
    montoCents: pago.amountCents,
    // El celular va siempre, con el nombre y el correo (respuesta del usuario a la pregunta 8 del plan del 3b, 2026-12-19).
    alumna: alumna ? { id: alumna.id, nombre: `${alumna.name} ${alumna.lastName}`.trim(), correo: alumna.email, telefono: telefonoE164(alumna.phone) } : null,
    descripcion: renglones.map((r) => r.name).join(', '),
    vence: venta.expiresAt,
    forma: pago.method === 'spei' ? 'spei' : 'tarjeta',
    volverA,
  };
}

/** El pago ya tiene otra referencia que la que dio la pasarela. De programa, nunca a la vista. */
class OtraReferenciaError extends Error {
  constructor(paymentId: string, anotada: string, nueva: string) {
    super(`El pago ${paymentId} ya tiene la referencia ${anotada} y la pasarela dio ${nueva}`);
    this.name = 'OtraReferenciaError';
  }
}

/** Lo que deja `anotarReferencia`: el estado del pago y, si lo marcó al anotar, lo que tenía antes. */
type Anotado = { estado: string; marcado: boolean; antes: GatewayState | null };

/** Cómo cerrar el pago al anotar, cuando la pasarela dice que su cobro ya no sirve: como lo deja su aviso (E2). */
type Cierre = { estado: 'fallido' | 'vencido'; codigoFallo: MotivoRechazo | null; now: Date };

/**
 * Anota la referencia en su propia transacción corta, con solo el candado del pago (spec §9: 5; nada después). Si el
 * aviso ya la anotó (lo encontró por `pagoId`), es la misma y no la vuelve a escribir. Con `cierre`, un pago que sigue
 * `pendiente` pasa además a `fallido` (con su motivo) o `vencido`, con `closed_at`, en la misma transacción; uno que
 * ya no está `pendiente` (lo movió su aviso o el reloj) no se toca. Sin `cierre`, un pago que ya venció sin referencia (lo
 * venció otro intento o el reloj mientras se pedía) recibe con ella su marca (`marcaAlVencer`): su cobro está vivo allá y
 * `pedirCobro` lo cancela enseguida (hallazgo de Fable, F1). Con la referencia se va la marca del correo (Parte zk). Devuelve el estado del pago al terminar y, si lo marcó, lo
 * que tenía anotado antes (para `desmarcarVencido`).
 */
async function anotarReferencia(db: Db, paymentId: string, referencia: string, cierre?: Cierre): Promise<Anotado> {
  return db.transaction(async (tx) => {
    const fila = (await bloquearPagos(tx, [paymentId])).get(paymentId);
    if (!fila) throw new Error(`El pago ${paymentId} ya no está`);
    if (fila.providerRef !== null && fila.providerRef !== referencia) throw new OtraReferenciaError(paymentId, fila.providerRef, referencia);
    const cerrar = cierre !== undefined && fila.status === 'pendiente';
    const marcar = cierre === undefined && fila.providerRef === null && fila.status === 'vencido';
    const cambios = {
      ...(fila.providerRef === null && { providerRef: referencia, ...sinMarcaDeCorreo(fila) }),
      ...(marcar && marcaAlVencer({ providerRef: referencia, gatewayState: fila.gatewayState })),
      ...(cerrar && { status: cierre.estado, closedAt: cierre.now }),
      ...(cerrar && cierre.estado === 'fallido' && { failureCode: cierre.codigoFallo ?? motivoGuardado(fila) }),
    };
    if (Object.keys(cambios).length > 0) await tx.update(payment).set(cambios).where(eq(payment.id, paymentId));
    return { estado: cerrar ? cierre.estado : fila.status, marcado: marcar, antes: fila.gatewayState };
  });
}
