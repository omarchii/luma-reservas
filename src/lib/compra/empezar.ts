import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, packageType, payment, reformer, sale, saleLine, waitlistEntry, type GatewayState } from '@/db/schema';
import { ClassFullError, PlaceTakenError, chooseReformer, freeReformers, inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { HOLDING, bookingWindow } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { expireDueOffers, heldReformer } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { getReglasDinero } from '@/lib/dinero/reglas';
import { UserFacingError } from '@/lib/errors';
import { getLegalTexts } from '@/lib/legal/texts';
import { CobroNoValeError, cancelarVencido, marcaAlVencer, nuevoPagoPendienteTx, pedirCobro } from '@/lib/pagos/cobrar';
import { conductorParaCobrar } from '@/lib/pagos/conductores';
import { direccionDeCompra, enElBanco } from '@/lib/pagos/reloj';
import type { Conductor } from '@/lib/pagos/tipos';
import { isUuid } from '@/lib/validation';
import { consultarPago, consultarVencido } from './consultar';
import { cobrarEnLineaActivo } from './encender';
import { TOPE_COMPRAS_HORA, TOPE_RECHAZOS_HORA } from './estado';
import { apartarLugarTx, cerrarLugarTx, lugarApartadoDe, lugarDeVenta, pasarLugarTx, type LugarApartado } from './lugar';
import { opcionParaTipo, type OpcionCompra } from './opciones';
import { comprasUltimaHora, rechazosUltimaHora } from './topes';

/*
 * Empezar una compra (spec 3b §3, sin el código). Tres pasos: mirar sin candados (y preguntar a la pasarela por la compra
 * anterior), guardar en una transacción con los candados en orden, y llamar a la pasarela fuera.
 * Ninguna compra se cancela sin haber preguntado; nada llama a la pasarela a media transacción; el precio sale de la base.
 */

const MIN = 60_000;
const id = z.string().refine(isUuid);
const instante = z.string().refine((s) => !Number.isNaN(Date.parse(s)));

/** `startsAt`: la hora (ISO) de la clase que vio; obligatoria con `classId` (spec 3b §5.7; revisión, hallazgo 17). */
export type Vio = { priceCents: number; classes: number | null; validityDays: number; startsAt?: string };
export type PedidoCompra = { ventaId: string; typeId: string; vio: Vio; classId?: string; reformerId?: string };
export type MotivoNoEmpieza =
  | 'cobros_apagados'
  | 'muestra_en_estudio'
  | 'no_se_vende'
  | 'muchas_compras'
  | 'confirmando'
  | 'ya_pagada'
  | 'lugar_tomado'
  | 'clase_llena'
  | 'clase_cerrada'
  | 'algo_cambio';
export type CompraEmpezada =
  | { ok: true; saleId: string; abierta: boolean }
  | { ok: false; motivo: 'paquete_cambio'; nuevo: OpcionCompra }
  | { ok: false; motivo: MotivoNoEmpieza; saleId?: string };

/** Lo que manda la pantalla. Lo demás que traiga (una alumna, un total) se descarta: z.object no lo deja pasar (caso 39). */
export const pedidoCompraSchema = z
  .object({
    ventaId: id,
    typeId: id,
    vio: z.object({
      priceCents: z.number().int().nonnegative(),
      classes: z.number().int().positive().nullable(),
      validityDays: z.number().int().positive(),
      startsAt: instante.optional(),
    }),
    classId: id.optional(),
    reformerId: id.optional(),
  })
  .refine((p) => !p.reformerId || p.classId !== undefined)
  .refine((p) => !p.classId || p.vio.startsAt !== undefined);

type Opciones = { conductor?: Conductor };
/**
 * `vencidosConsultados`: sus pagos vencidos sin confirmar que el paso 1 resolvió con `consultarVencido` (su cobro, cancelado
 * con la pasarela confirmándolo, o ya muerto allá). `cerradasConsultadas`: lo mismo, de los pagos en seguimiento de sus
 * compras ya cerradas (Fable 3). `refConsultada`: la referencia que tenía el pendiente consultado al leerlo en el paso 1,
 * antes de preguntar (hallazgo de Fable, F1, dos aparatos), o la que anotó su consulta si no tenía (revisión de F1, menor 2).
 */
type Previo = {
  abiertaId: string | null;
  pagoConsultado: string | null;
  refConsultada: string | null;
  vencidosConsultados: string[];
  cerradasConsultadas: string[];
  lugar: LugarApartado | null;
};
/** `porCancelar`: los pagos de la anterior que se vencieron marcados, con lo que tenían anotado antes (`desmarcarVencido`). */
type Creada = { tipo: 'creada'; saleId: string; porCancelar: { id: string; antes: GatewayState | null }[] } | { tipo: 'misma'; saleId: string };

/** Algo cambió entre el paso 1 y la transacción: se repite una vez desde el paso 1 (spec 3b §3). */
class Repetir extends Error {}
/** Una respuesta que deshace la transacción (antes de escribir no hay nada que deshacer, pero sale igual). */
class NoEmpieza extends Error {
  constructor(readonly resultado: CompraEmpezada) {
    super('La compra no empieza');
  }
}
function no(resultado: CompraEmpezada): never {
  throw new NoEmpieza(resultado);
}

const COMPRA = { id: sale.id, studentId: sale.studentId, channel: sale.channel, status: sale.status, expiresAt: sale.expiresAt, classId: sale.classId, reformerId: sale.reformerId, typeId: saleLine.packageTypeId };
const conRenglon = and(eq(saleLine.saleId, sale.id), eq(saleLine.position, 1));
type Compra = { id: string; studentId: string | null; channel: string; status: string; expiresAt: Date | null; classId: string | null; reformerId: string | null; typeId: string | null };

/**
 * La misma compra: mismo paquete y, si los pidió, misma clase y mismo reformer (sin clase, se lleva la de su lugar). En el
 * paso 1, abierta y sin vencer, se devuelve esa aunque su lugar ya haya vencido o se haya soltado: sin lugar, y sin volver a
 * apartar, porque sus diez minutos cuentan desde el primer lugar en esa clase (spec 3b §3, paso 1, y §5.3; caso 17;
 * respuesta del usuario a la pregunta 9 del plan, 2026-12-19).
 */
const esLaMisma = (v: Pick<Compra, 'typeId' | 'classId' | 'reformerId'>, p: PedidoCompra) =>
  v.typeId === p.typeId && (p.classId === undefined || v.classId === p.classId) && (p.reformerId === undefined || v.reformerId === p.reformerId);

/**
 * También es la misma si pide el reformer que su lugar apartado tiene ahora: el estudio se lo cambió (el suyo salió de uso) y
 * «Regresar» y «Continuar» mandan el nuevo. Sin esto se cancelaría su cobro y nacería otra compra igual (Fable, menor).
 */
async function esLaMismaHoy(db: DbOrTx, v: Compra, p: PedidoCompra): Promise<boolean> {
  if (esLaMisma(v, p)) return true;
  if (p.reformerId === undefined || !esLaMisma(v, { ...p, reformerId: undefined })) return false;
  const lugar = await lugarDeVenta(db, v.id);
  return lugar?.status === 'apartado' && lugar.reformerId === p.reformerId;
}

/** `lockClass` lanza un texto («Esa clase ya no está en el horario.»); aquí sale como clave (revisión, hallazgo 39). */
async function bloquearClases(tx: Tx, ids: string[]) {
  try {
    return await lockClasses(tx, ids);
  } catch (e) {
    if (e instanceof UserFacingError) no({ ok: false, motivo: 'clase_cerrada' });
    throw e;
  }
}

/** `lockStudent` lanza un texto con la cuenta inactiva («No encontramos tu cuenta.»); aquí sale como clave (hallazgo 39). */
async function bloquearAlumna(tx: Tx, studentId: string) {
  try {
    return await lockStudent(tx, studentId);
  } catch (e) {
    if (e instanceof UserFacingError) no({ ok: false, motivo: 'algo_cambio' });
    throw e;
  }
}

/** El sugerido (`chooseReformer`); sus errores del 2 salen como clave. No llega a lanzar: `libres` ya se revisó bajo el candado. */
async function elegirReformer(tx: Tx, classId: string, studentId: string) {
  try {
    return await chooseReformer(tx, classId, studentId);
  } catch (e) {
    if (e instanceof ClassFullError) no({ ok: false, motivo: 'clase_llena' });
    if (e instanceof PlaceTakenError) no({ ok: false, motivo: 'lugar_tomado' });
    throw e;
  }
}

/** El `ventaId` ya existe: la misma compra si es suya y es lo mismo (doble toque, caso 1); si no, `algo_cambio`. */
async function porVentaId(db: DbOrTx, studentId: string, p: PedidoCompra): Promise<CompraEmpezada | null> {
  const [v] = await db.select(COMPRA).from(sale).innerJoin(saleLine, conRenglon).where(eq(sale.id, p.ventaId));
  if (!v) return null;
  if (v.studentId !== studentId || v.channel !== 'en_linea' || !(await esLaMismaHoy(db, v, p))) return { ok: false, motivo: 'algo_cambio' };
  // Ya pagada (caso 44): la lleva a ver cómo quedó y no abre otro cobro (revisión, hallazgo 44).
  if (v.status === 'pagada') return { ok: false, motivo: 'ya_pagada', saleId: v.id };
  // Cancelada o vencida: la misma compra, sin cobro abierto ni que abrir (revisión de K2); la página dice cómo quedó.
  return { ok: true, saleId: v.id, abierta: v.status === 'abierta' };
}

/** Su compra en línea `abierta` (a lo más una: al nacer otra, la anterior se cancela). */
async function compraAbiertaDe(db: DbOrTx, studentId: string): Promise<Compra | null> {
  const [v] = await db
    .select(COMPRA)
    .from(sale)
    .innerJoin(saleLine, conRenglon)
    .where(and(eq(sale.studentId, studentId), eq(sale.channel, 'en_linea'), eq(sale.status, 'abierta')))
    .orderBy(desc(sale.createdAt), desc(sale.id))
    .limit(1);
  return v ?? null;
}

/**
 * Un pago vencido cuya cancelación la pasarela no confirmó (`cancelarCobroDe` lo deja en `en_proceso` o `sin_respuesta`):
 * pudo cobrarse, así que cuenta como el pendiente (revisión de K2, decisión 14).
 */
const SIN_CONFIRMAR: readonly GatewayState[] = ['en_proceso', 'sin_respuesta'];
const sinConfirmar = (p: { status: string; gatewayState: GatewayState | null }) => p.status === 'vencido' && p.gatewayState !== null && SIN_CONFIRMAR.includes(p.gatewayState);

async function vencidosSinConfirmar(db: DbOrTx, saleId: string): Promise<string[]> {
  const filas = await db
    .select({ id: payment.id })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'vencido'), inArray(payment.gatewayState, [...SIN_CONFIRMAR])))
    .orderBy(payment.createdAt);
  return filas.map((f) => f.id);
}

/**
 * Fable 3 (F1; respuesta del usuario del 2026-12-20; spec 3b §3, paso 1, y caso 4): los pagos de sus compras en línea ya
 * cerradas (vencidas o canceladas) que `seguimiento` todavía sigue: vencidos y marcados `en_proceso` o `sin_respuesta`
 * (el banco verifica o la pasarela calla), dentro de las 24 horas desde la hora de su venta (`enElBanco`: los del
 * reloj, sin los que nunca se le enseñaron). Pudieron cobrarse: mientras quede uno, no empieza otra compra.
 */
async function enSeguimientoDe(db: DbOrTx, studentId: string, now: Date): Promise<{ id: string; saleId: string }[]> {
  return db
    .select({ id: payment.id, saleId: payment.saleId })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(and(eq(sale.studentId, studentId), eq(sale.channel, 'en_linea'), inArray(sale.status, ['vencida', 'cancelada']), enElBanco(now)))
    .orderBy(payment.createdAt, payment.id);
}

/**
 * Cada vencido sin confirmar, con `consultarVencido` (decisiones 14 y 15): pagado, la lleva a su compra (`ya_pagada`, o
 * `confirmando` si no se pudo aplicar); en proceso, sin respuesta, la cancelación sin confirmar o sin poder preguntar, no se
 * sabe si se cobró: `confirmando` con su compra; también si algo truena al preguntar. null: todos quedaron cancelados
 * (confirmado) o ya muertos allá.
 */
async function resolverVencidos(db: Db, pagos: { id: string; saleId: string }[], now: Date, opts: Opciones): Promise<CompraEmpezada | null> {
  for (const p of pagos) {
    let c: Awaited<ReturnType<typeof consultarVencido>> = null;
    try {
      c = await consultarVencido(db, p.id, now, opts);
    } catch (e) {
      console.error(`[compra] no se pudo aclarar el pago vencido ${p.id}`, e);
    }
    if (c?.tipo === 'pagado') return { ok: false, motivo: c.aplicado ? 'ya_pagada' : 'confirmando', saleId: p.saleId };
    if (c?.tipo !== 'cancelado' && c?.tipo !== 'muerto') return { ok: false, motivo: 'confirmando', saleId: p.saleId };
  }
  return null;
}

/**
 * R34 (revisión de Fable de la rama de las pantallas): sus pagos vencidos y sin confirmar de cualquier compra en línea sin
 * pagar, también la abierta («Intentar otra vez» vence el anterior y su cancelación puede no confirmarse). Mientras quede
 * uno que la pasarela no aclare, no se pide otro cobro. null: ninguno, se puede pedir.
 */
async function sinAclarar(db: Db, studentId: string, now: Date, opts: Opciones): Promise<CompraEmpezada | null> {
  const pagos = await db
    .select({ id: payment.id, saleId: payment.saleId })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(and(eq(sale.studentId, studentId), eq(sale.channel, 'en_linea'), inArray(sale.status, ['abierta', 'vencida', 'cancelada']), enElBanco(now)))
    .orderBy(payment.createdAt, payment.id);
  return resolverVencidos(db, pagos, now, opts);
}

async function pendienteDe(db: DbOrTx, saleId: string) {
  const [p] = await db
    .select({ id: payment.id, providerRef: payment.providerRef, failureCode: payment.failureCode })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente')))
    .limit(1);
  return p ?? null;
}

/** Ya tiene lugar en esa clase: una reserva, o una oferta viva de la lista de espera (spec 3b §5.2; la oferta le guarda el lugar, §2). */
async function yaTieneLugar(tx: Tx, studentId: string, classId: string, now: Date): Promise<boolean> {
  const [b] = await tx.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), inArray(booking.status, HOLDING))).limit(1);
  if (b) return true;
  const [o] = await tx
    .select({ id: waitlistEntry.id })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now)))
    .limit(1);
  return !!o;
}

/**
 * Pide el cobro fuera de toda transacción, con el id del pago como clave. Si la pasarela no contesta: false (`sin_abrir`).
 * `pedirCobro` da null sin lanzar cuando el pago ya no espera, o cuando el cobro ya existía (pasada la ventana de la clave)
 * y solo anotó su referencia: entonces se vuelve a leer el pago y solo cuenta como abierto si sigue `pendiente` con su
 * referencia (revisión, hallazgo 3: antes daba true aunque no hubiera nada abierto).
 */
async function pedir(db: Db, pagoId: string, saleId: string, now: Date, opts: Opciones): Promise<boolean> {
  try {
    if (await pedirCobro(db, pagoId, now, { volverA: direccionDeCompra(saleId), conductor: opts.conductor })) return true;
  } catch (e) {
    console.error(`[compra] la pasarela no abrió el cobro del pago ${pagoId}`, e);
    return false;
  }
  const [p] = await db.select({ status: payment.status, providerRef: payment.providerRef }).from(payment).where(eq(payment.id, pagoId));
  return p?.status === 'pendiente' && p.providerRef !== null;
}

/**
 * Paso 3: si su pago pendiente no tiene cobro, lo pide (la misma clave da el mismo cobro: casos 1 y 6). Antes pregunta por
 * los vencidos sin confirmar (R34): con uno que pudo cobrarse no se abre otro cobro, y la lleva a esa compra.
 */
async function abrirCobro(db: Db, studentId: string, saleId: string, now: Date, opts: Opciones): Promise<CompraEmpezada> {
  const pago = await pendienteDe(db, saleId);
  if (!pago || pago.providerRef) return { ok: true, saleId, abierta: true };
  const enElAire = await sinAclarar(db, studentId, now, opts);
  if (enElAire) return enElAire;
  return { ok: true, saleId, abierta: await pedir(db, pago.id, saleId, now, opts) };
}

/** Paso 1: la compra anterior, preguntando a la pasarela antes de dejar que se cancele. `resultado` null: se puede seguir. */
async function preguntarPorLaAnterior(
  db: Db,
  saleId: string,
  now: Date,
  opts: Opciones,
): Promise<{ resultado: CompraEmpezada | null; pagoConsultado: string | null; refConsultada: string | null; vencidosConsultados: string[] }> {
  const pago = await pendienteDe(db, saleId);
  const vencidos = await vencidosSinConfirmar(db, saleId);
  const queda = (resultado: CompraEmpezada | null, pagoConsultado: string | null, refAnotada?: string) => ({
    resultado,
    pagoConsultado,
    refConsultada: pagoConsultado ? (pago?.providerRef ?? refAnotada ?? null) : null,
    vencidosConsultados: vencidos,
  });
  // Primero los vencidos sin confirmar (revisión de K2, decisiones 14 y 15), cada uno con `consultarVencido`, que cancela
  // su cobro si sigue vivo allá **antes** de que esta compra pueda salir por cualquier otro lado, para que la compra nueva
  // no conviva con un cobro viejo vivo. Su marca de «sin confirmar» se queda hasta una cancelación confirmada (decisión 16:
  // `consultarPago` no se la quita a un vencido vivo; solo `consultarVencido`, tras un true de `cancelarCobroDe`), así que
  // si aquí no se cancela, `seguimiento` lo sigue. Pagado, la lleva ahí; sin confirmar (en proceso, sin
  // respuesta, la cancelación sin confirmar, o sin poder preguntar), no se sabe si se cobró y no se cancela la compra.
  // Solo cancelado o ya muerto deja seguir.
  const sinResolver = await resolverVencidos(db, vencidos.map((id) => ({ id, saleId })), now, opts);
  if (sinResolver) return queda(sinResolver, null);
  if (!pago) return queda(null, null);
  const c = await consultarPago(db, pago.id, now, opts);
  if (c?.tipo === 'pagado') return queda({ ok: false, motivo: c.aplicado ? 'ya_pagada' : 'confirmando', saleId }, pago.id);
  // En proceso: no se sabe si se va a cobrar, así que no se cancela (spec 3b §3, paso 1).
  if (c?.tipo === 'en_proceso') return queda({ ok: false, motivo: 'confirmando', saleId }, pago.id);
  // Sin respuesta y con referencia (ya se le enseñó la pieza): pudo pagar, así que tampoco se cancela, y `estadoDeCompra`
  // la enseña `confirmando` (G2: abierta, con referencia y `gateway_state = 'sin_respuesta'`), lo mismo que dice la clave.
  // Sin referencia: `consultarPago` ya preguntó por nuestro id (Conekta: `external_reference`) y anotó la referencia si la
  // halló. Sin respuesta y sin referencia, el cobro nunca se le enseñó a nadie y no se pudo pagar: se cancela y sigue
  // (revisión, hallazgo 26; pregunta 7, resuelta el 2026-12-19).
  if (c?.tipo === 'sin_respuesta' && pago.providerRef) return queda({ ok: false, motivo: 'confirmando', saleId }, pago.id);
  // Sin referencia al leerlo, la que anotó la consulta (la halló por nuestro id) es la consultada: si no, `crearTx` vería
  // una distinta y repetiría el paso 1 en falso (revisión de F1, menor 2).
  return queda(null, pago.id, c?.referencia);
}

/** Paso 2, con la clase y la alumna bloqueadas. Nada aquí llama a la pasarela. */
async function crearTx(tx: Tx, studentId: string, p: PedidoCompra, previo: Previo, now: Date): Promise<Creada> {
  // Spec 3 §9: clases (la pedida y la del lugar que suelta), alumna, ventas, pagos.
  const ids = [...new Set([p.classId, previo.lugar?.classId].filter((x): x is string => !!x))];
  const clases = await bloquearClases(tx, ids);
  await bloquearAlumna(tx, studentId);

  // Volver a leer bajo candado (spec 3b §3, paso 2).
  const repetida = await porVentaId(tx, studentId, p);
  if (repetida) return repetida.ok && repetida.abierta ? { tipo: 'misma', saleId: p.ventaId } : no(repetida);
  const lugar = await lugarApartadoDe(tx, studentId);
  if ((lugar?.id ?? null) !== (previo.lugar?.id ?? null)) throw new Repetir();
  const abierta = await compraAbiertaDe(tx, studentId);
  if ((abierta?.id ?? null) !== previo.abiertaId) {
    // Caso 10: la que consultó se pagó mientras tanto (otra pestaña, el aviso): no se cancela, se la lleva ahí.
    if (previo.abiertaId) {
      const [antes] = await tx.select({ status: sale.status }).from(sale).where(eq(sale.id, previo.abiertaId));
      if (antes?.status === 'pagada') no({ ok: false, motivo: 'ya_pagada', saleId: previo.abiertaId });
    }
    throw new Repetir();
  }
  // Fable 3, bajo el candado de la alumna (como la decisión 14): un pago de una compra cerrada que quedó en seguimiento
  // después del paso 1 (su `cancelarCobroDe` no se confirmó) se pregunta repitiendo; uno que el paso 1 ya resolvió y volvió
  // a quedar marcado: no se sabe si se cobró y no empieza otra.
  for (const x of await enSeguimientoDe(tx, studentId, now)) {
    if (!previo.cerradasConsultadas.includes(x.id)) throw new Repetir();
    no({ ok: false, motivo: 'confirmando', saleId: x.saleId });
  }

  // Antes de escribir nada.
  if (!(await cobrarEnLineaActivo(tx))) no({ ok: false, motivo: 'cobros_apagados' });
  if ((await comprasUltimaHora(tx, studentId, now)) >= TOPE_COMPRAS_HORA || (await rechazosUltimaHora(tx, studentId, now)) >= TOPE_RECHAZOS_HORA) {
    no({ ok: false, motivo: 'muchas_compras' });
  }
  // Con `for key share`, como `grantPackageTx`: si «Eliminar un paquete» ya lo tomó (`for update`) y lo borró sin terminar,
  // se espera a que termine y ya no se encuentra (`no_se_vende`), en vez de chocar después con la llave de `sale_line`
  // (23503). Eliminar no toma clases ni alumnas: no hay ciclo con las ya bloqueadas. Si llega después, espera a esta
  // compra y ve su renglón (`VENDIDO_MIENTRAS`). Cambiar `visible` o el precio no choca con este candado.
  const [tipo] = await tx.select().from(packageType).where(eq(packageType.id, p.typeId)).for('key share');
  if (tipo?.isTrial) no({ ok: false, motivo: 'muestra_en_estudio' });
  if (!tipo || !tipo.visible || tipo.priceCents <= 0) no({ ok: false, motivo: 'no_se_vende' });
  // Sin clase pedida, la de su lugar apartado (spec 3b §5.4: se la lleva si el paquete la cubre).
  const classId = p.classId ?? lugar?.classId;
  const opcion = await opcionParaTipo(tx, studentId, tipo.id, { classId }, now);
  if (!opcion) no({ ok: false, motivo: 'no_se_vende' });
  if (opcion.priceCents !== p.vio.priceCents || opcion.classes !== p.vio.classes || opcion.validityDays !== p.vio.validityDays) {
    no({ ok: false, motivo: 'paquete_cambio', nuevo: opcion });
  }
  // Spec 3b §5.7: nunca a una hora que no aceptó. Con la clase bloqueada, si ya no empieza a la hora que ella vio (la
  // movieron), `algo_cambio` sin crear nada (revisión, hallazgo 17). `bloquearClases` ya la encontró.
  if (p.classId && clases.get(p.classId)!.startsAt.getTime() !== Date.parse(p.vio.startsAt!)) no({ ok: false, motivo: 'algo_cambio' });
  // Un reformer que no existe: la venta lo guarda con su llave (`restrict`) y la base lanzaría 23503 sin traducir.
  if (p.reformerId) {
    const [existe] = await tx.select({ id: reformer.id }).from(reformer).where(eq(reformer.id, p.reformerId));
    if (!existe) no({ ok: false, motivo: 'algo_cambio' });
  }

  const rules = await getBookingRules(tx);
  let apartar: { classId: string; reformerId: string } | null = null;
  let pide: { classId: string | null; reformerId: string | null } = { classId: p.classId ?? null, reformerId: p.reformerId ?? null };
  if (classId) {
    const cls = clases.get(classId);
    // Su día, o la clase abierta sola (crítica 1, F1), como `assertBookable`.
    const abre = !!cls && cls.status === 'programada' && bookingWindow(cls.startsAt, now, rules, await diasAbiertos(tx, cls.localDate), cls.abiertaSolaAt !== null) === 'abierta';
    if (!abre && p.classId) no({ ok: false, motivo: 'clase_cerrada' });
    if (abre) {
      // Como `bookTx` y `apartarLugarTx`: una oferta que ya pasó de su hora no aparta su reformer, aunque el reloj aún no
      // haya pasado; se vence antes de contar (si la compra no empieza, se deshace con la transacción y la vence el reloj).
      await expireDueOffers(tx, cls, rules, now);
    }
    if (abre && opcion.sirveParaClase && !(await yaTieneLugar(tx, studentId, classId, now))) {
      // Su propio lugar en esa clase no cuenta como ocupado (spec 3b §5.4: pasa a la compra nueva). `heldReformer` (L1) es
      // la forma del 2 de dárselo a ella: su oferta viva o su lugar apartado, solo si el reformer sigue en uso (la oferta ya
      // la descartó `yaTieneLugar`).
      const mio = (await heldReformer(tx, studentId, classId, now))?.id ?? null;
      const libres = (await freeReformers(tx, classId)).map((x) => x.id);
      if (mio && !libres.includes(mio)) libres.push(mio);
      if (libres.length === 0) no({ ok: false, motivo: 'clase_llena' });
      const quiere = p.reformerId ?? mio ?? (await elegirReformer(tx, classId, studentId)).id;
      if (!libres.includes(quiere)) no({ ok: false, motivo: 'lugar_tomado' });
      apartar = { classId, reformerId: quiere };
      pide = { classId, reformerId: quiere };
    } else if (!p.classId) {
      // La clase de su lugar ya no le sirve con este paquete: la compra va sin clase y el lugar se suelta abajo.
      pide = { classId: null, reformerId: null };
    }
  }

  // A escribir, en el orden de la spec 3 §9 (revisión, hallazgo 42): primero el lugar que se cierra (su clase ya está
  // bloqueada), luego la venta nueva con su renglón y su pago (nadie más ve esa fila hasta el commit), el lugar que pasa o
  // se aparta (necesita la venta nueva), y al final la compra anterior: su venta y después sus pagos. Así ningún candado de
  // venta llega después de uno de pago (antes, `nuevoPagoPendienteTx` bloqueaba la venta nueva después de `bloquearPagos`
  // de la vieja). Si algo no va, la transacción entera se deshace: no queda nada creado ni nada cancelado.
  // Su lugar: pasa a la compra nueva (misma clase y con tiempo), o se cierra y se ofrece a la fila (spec 3b §5.4).
  const pasa = !!lugar && !!apartar && lugar.classId === apartar.classId && lugar.expiresAt > now;
  if (lugar && !pasa) {
    const vencio = lugar.expiresAt <= now;
    await cerrarLugarTx(tx, lugar.id, vencio ? { status: 'vencido', reason: 'tiempo', ofrecer: true } : { status: 'soltado', reason: 'otra_compra', ofrecer: true }, now);
  }

  const minutosCobro = (await getReglasDinero(tx)).enLinea.minutosCobro;
  await tx.insert(sale).values({
    id: p.ventaId,
    studentId,
    buyerName: null,
    channel: 'en_linea',
    status: 'abierta',
    listTotalCents: tipo.priceCents,
    discountCents: 0,
    totalCents: tipo.priceCents,
    cortesia: false,
    expiresAt: new Date(now.getTime() + minutosCobro * MIN),
    createdBy: null,
    createdAt: now,
    migrated: false,
    classId: pide.classId,
    reformerId: pide.reformerId,
    termsVersion: (await getLegalTexts(tx)).version,
  });
  await tx.insert(saleLine).values({
    saleId: p.ventaId,
    position: 1,
    kind: 'paquete',
    packageTypeId: tipo.id,
    name: tipo.name,
    classes: tipo.classes,
    validityDays: tipo.validityDays,
    isTrial: false,
    listPriceCents: tipo.priceCents,
    discountCents: 0,
    totalCents: tipo.priceCents,
    cortesia: false,
  });
  const proveedor = conductorParaCobrar(tx)?.proveedor;
  if (!proveedor) no({ ok: false, motivo: 'cobros_apagados' });
  await nuevoPagoPendienteTx(tx, { saleId: p.ventaId, method: 'en_linea', proveedor }, now);
  if (apartar && lugar && pasa) {
    try {
      await pasarLugarTx(tx, { holdId: lugar.id, saleId: p.ventaId, reformerId: apartar.reformerId }, now);
    } catch (e) {
      // El reformer nuevo ya no está libre (L1 lanza `PlaceTakenError`): su clave, nunca el texto (aviso de la revisión de L1).
      if (e instanceof PlaceTakenError) no({ ok: false, motivo: 'lugar_tomado' });
      throw e;
    }
  } else if (apartar) {
    // null si sus diez minutos en esa clase ya pasaron (spec 3b §5.3; caso 18, o volver con otro paquete: el caso 17, con el
    // mismo, devuelve la misma en el paso 1): la compra sigue sin lugar. `vistaA`: la hora que ella vio (ya revisada
    // arriba); sin clase pedida (la de su lugar), la de la clase bloqueada.
    const vistaA = p.classId ? new Date(Date.parse(p.vio.startsAt!)) : clases.get(apartar.classId)!.startsAt;
    await apartarLugarTx(tx, { saleId: p.ventaId, studentId, classId: apartar.classId, reformerId: apartar.reformerId, minutosApartado: rules.minutosApartado, vistaA }, now);
  }

  // La compra anterior, al final y solo con los pagos que se consultaron en el paso 1 (ninguna sin preguntar). Bajo el
  // candado de su venta y de todos sus pagos (venta, luego pagos: spec 3 §9), se vuelve a mirar cada uno.
  const porCancelar: { id: string; antes: GatewayState | null }[] = [];
  if (abierta) {
    const venta = (await bloquearVentas(tx, [abierta.id])).get(abierta.id.toLowerCase());
    if (venta?.status !== 'abierta') throw new Repetir();
    const suyos = await tx.select({ id: payment.id }).from(payment).where(eq(payment.saleId, abierta.id));
    const pagos = [...(await bloquearPagos(tx, suyos.map((x) => x.id))).values()];
    // Defensa (revisión de K2): con un pago pagado no se cancela; la lleva a ver cómo quedó.
    if (pagos.some((x) => x.status === 'pagado')) no({ ok: false, motivo: 'ya_pagada', saleId: abierta.id });
    const pendientes = pagos.filter((x) => x.status === 'pendiente');
    if (pendientes.some((x) => x.id !== previo.pagoConsultado)) throw new Repetir();
    // El que se consultó, como está ahora (hallazgo de Fable, F1, dos aparatos; spec 3b §3, paso 1, y caso 4): entre el paso
    // 1 y este candado, el otro aparato pudo dejarlo en proceso (su `cobro.en_proceso`, o su «revisar») o anotarle la
    // referencia y enseñar la pieza (`pedirCobro`). En proceso, o sin respuesta con referencia, es lo que el paso 1 no deja
    // cancelar: confirmando con ella. Con otra referencia que la que tenía al consultarlo, lo que contestó la pasarela no
    // era de ese cobro: se repite el paso 1 y se pregunta por él (si ya era la segunda vuelta, `algo_cambio`).
    for (const x of pendientes) {
      if (x.gatewayState === 'en_proceso' || (x.gatewayState === 'sin_respuesta' && x.providerRef !== null)) no({ ok: false, motivo: 'confirmando', saleId: abierta.id });
      if (x.providerRef !== previo.refConsultada) throw new Repetir();
    }
    // Un vencido sin confirmar que el paso 1 no preguntó (otro `cancelarCobroDe` lo anotó después): se repite y se pregunta.
    // Uno que el paso 1 ya resolvió y volvió a quedar sin confirmar: no se sabe si se cobró (revisión de K2, decisión 14).
    const dudosos = pagos.filter(sinConfirmar);
    if (dudosos.some((x) => !previo.vencidosConsultados.includes(x.id))) throw new Repetir();
    if (dudosos.length > 0) no({ ok: false, motivo: 'confirmando', saleId: abierta.id });
    // Marcado en esta misma transacción si su cobro pudo enseñarse (hallazgo de Fable, F1): mientras su cancelación tarda
    // (paso 3) o si el proceso muere antes, otro aparato lo ve en seguimiento (Fable 3) y no empieza otra sin preguntar.
    for (const pago of pendientes) {
      await tx.update(payment).set({ status: 'vencido', closedAt: now, ...marcaAlVencer(pago) }).where(eq(payment.id, pago.id));
      porCancelar.push({ id: pago.id, antes: pago.gatewayState });
    }
    await tx.update(sale).set({ status: 'cancelada', closedAt: now }).where(eq(sale.id, abierta.id));
  }
  return { tipo: 'creada', saleId: p.ventaId, porCancelar };
}

export async function empezarCompra(db: Db, studentId: string, pedido: PedidoCompra, now: Date, opts: Opciones = {}): Promise<CompraEmpezada> {
  const leido = pedidoCompraSchema.safeParse(pedido);
  if (!leido.success) return { ok: false, motivo: 'algo_cambio' };
  const p: PedidoCompra = { ...leido.data, ventaId: leido.data.ventaId.toLowerCase() };
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    // Paso 1, sin candados.
    const repetida = await porVentaId(db, studentId, p);
    if (repetida) return repetida.ok && repetida.abierta ? abrirCobro(db, studentId, repetida.saleId, now, opts) : repetida;
    if (!(await cobrarEnLineaActivo(db))) return { ok: false, motivo: 'cobros_apagados' };
    const abierta = await compraAbiertaDe(db, studentId);
    // La misma, abierta y con tiempo: esa, aunque su lugar ya no esté; sin preguntar, sin cancelar y sin apartar otra vez.
    if (abierta && abierta.expiresAt && abierta.expiresAt > now && (await esLaMismaHoy(db, abierta, p))) return abrirCobro(db, studentId, abierta.id, now, opts);
    // Fable 3 (respuesta del usuario del 2026-12-20): con un pago de una compra ya cerrada todavía confirmándose, no empieza
    // otra; la lleva a la que se confirma (caso 4). Se pregunta antes, fuera de toda transacción: pagado, `ya_pagada`;
    // muerto, o cancelado con la pasarela confirmándolo, ya puede empezar otra.
    const enCurso = await enSeguimientoDe(db, studentId, now);
    const sinResolver = await resolverVencidos(db, enCurso, now, opts);
    if (sinResolver) return sinResolver;
    const cerradasConsultadas = enCurso.map((x) => x.id);
    let pagoConsultado: string | null = null;
    let refConsultada: string | null = null;
    let vencidosConsultados: string[] = [];
    if (abierta) {
      const anterior = await preguntarPorLaAnterior(db, abierta.id, now, opts);
      if (anterior.resultado) return anterior.resultado;
      ({ pagoConsultado, refConsultada, vencidosConsultados } = anterior);
    }
    const previo: Previo = { abiertaId: abierta?.id ?? null, pagoConsultado, refConsultada, vencidosConsultados, cerradasConsultadas, lugar: await lugarApartadoDe(db, studentId) };
    let hecho: Creada;
    try {
      hecho = await inBookingTx(db, (tx) => crearTx(tx, studentId, p, previo, now));
    } catch (e) {
      if (e instanceof NoEmpieza) return e.resultado;
      if (e instanceof Repetir) continue;
      throw e;
    }
    // Paso 3, después del commit (spec 3 §2, regla 8). De mejor esfuerzo, un pago a la vez (como `reloj.ts` y `aviso.ts`):
    // la compra nueva ya está guardada y no se pierde por una falla aquí. Cada pago ya quedó marcado al vencer: solo la
    // cancelación confirmada le quita la marca; lo demás lo sigue `seguimiento`.
    if (hecho.tipo === 'creada') {
      for (const { id: pagoId, antes } of hecho.porCancelar) {
        try {
          await cancelarVencido(db, { id: pagoId, antes }, { conductor: opts.conductor });
        } catch (e) {
          console.error(`[compra] no se pudo cancelar el cobro del pago ${pagoId} de la compra anterior`, e);
        }
      }
    }
    return abrirCobro(db, studentId, hecho.saleId, now, opts);
  }
  return { ok: false, motivo: 'algo_cambio' };
}

/**
 * «Intentar otra vez» (spec 3b §3, paso 3, y §4 «No pasó»). Sin cobro abierto: el mismo pago y la misma clave. Con un
 * rechazo y una pasarela que no reintenta en el mismo cobro: un pago nuevo (el anterior pasa a `vencido` y su cobro se
 * cancela después, E4). null si no es suya, ya no está abierta o llegó al tope de rechazos de la hora.
 * Decide sin candado con el pago pendiente que vio y, bajo candado (alumna, venta, pagos), lo vuelve a leer: si ya no es
 * ese, o ya no trae su rechazo, otro toque abrió el pago nuevo y no se abre otro (revisión, hallazgo 3: un doble toque
 * vencía el pago 2, sano y quizá a medio pagar en la pieza, y el pago 3 podía acabar en un cobro de más).
 * R34: un rechazo anotado no dice cómo está el cobro ahora (otro aparato pudo volver a pagar en la misma pieza). Antes de
 * vencerlo se le pregunta a la pasarela, y bajo candado se vuelve a mirar: pagado, en proceso o sin respuesta, no se vence ni
 * se abre otro. Vencido el anterior, el cobro nuevo solo se pide cuando la pasarela confirma que el anterior se canceló o ya
 * había muerto; si no, `{ abierta: false }`, la compra dice «Confirmando» (R35) y otro toque, o el reloj, lo pide después.
 */
export async function reintentarCobro(db: Db, studentId: string, saleId: string, now: Date, opts: Opciones = {}): Promise<{ abierta: boolean } | null> {
  if (!isUuid(saleId)) return null;
  const [v] = await db.select({ status: sale.status, channel: sale.channel, expiresAt: sale.expiresAt }).from(sale).where(and(eq(sale.id, saleId), eq(sale.studentId, studentId)));
  if (!v || v.channel !== 'en_linea' || v.status !== 'abierta' || !v.expiresAt || v.expiresAt <= now) return null;
  if (await sinAclarar(db, studentId, now, opts)) return { abierta: false };
  const pendiente = await pendienteDe(db, saleId);
  if (pendiente && !pendiente.providerRef) return { abierta: await pedir(db, pendiente.id, saleId, now, opts) };
  const conductor = opts.conductor ?? conductorParaCobrar(db);
  if (!conductor) return null;
  if (pendiente && (!pendiente.failureCode || conductor.capacidades().reintentoMismoCobro)) return { abierta: true };
  // Cómo está ese cobro ahora: vivo (se cancela al vencerlo) o ya muerto allá.
  let vivo = false;
  if (pendiente) {
    const c = await consultarPago(db, pendiente.id, now, opts);
    if (c && c.tipo !== 'no_pagado') return { abierta: false };
    vivo = c?.tipo === 'no_pagado' && c.vivo;
  }
  const visto = pendiente?.id ?? null;
  // `antes`: lo que tenía anotado el pago que vence (`desmarcarVencido`).
  let nuevo: (Awaited<ReturnType<typeof nuevoPagoPendienteTx>> & { antes: GatewayState | null }) | 'ya_abierto' | 'en_el_aire' | null;
  try {
    nuevo = await inBookingTx(db, async (tx) => {
      await lockStudent(tx, studentId);
      if ((await rechazosUltimaHora(tx, studentId, now)) >= TOPE_RECHAZOS_HORA) return null;
      const venta = (await bloquearVentas(tx, [saleId])).get(saleId.toLowerCase());
      if (!venta || venta.status !== 'abierta') return null;
      const [ahora] = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.saleId, venta.id), eq(payment.status, 'pendiente')));
      const fila = ahora ? (await bloquearPagos(tx, [ahora.id])).get(ahora.id) : undefined;
      // Otro toque ya lo abrió (o el pendiente ya no trae rechazo): no se vence un pago sano ni se abre otro.
      if ((fila?.id ?? null) !== visto || (fila && (fila.status !== 'pendiente' || !fila.failureCode))) return 'ya_abierto' as const;
      // Lo que cambió después de la consulta (un `cobro.en_proceso`, u otra consulta sin respuesta): puede estar en el banco.
      if (fila && fila.gatewayState !== null && SIN_CONFIRMAR.includes(fila.gatewayState)) return 'en_el_aire' as const;
      if ((await vencidosSinConfirmar(tx, venta.id)).length > 0) return 'en_el_aire' as const;
      return { ...(await nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: conductor.proveedor }, now)), antes: fila?.gatewayState ?? null };
    });
  } catch (e) {
    // La venta dejó de esperar mientras tanto (la pagaron, la cerró el reloj): la pantalla vuelve a leer la compra.
    if (e instanceof CobroNoValeError) return null;
    throw e;
  }
  if (nuevo === 'ya_abierto') return { abierta: true };
  if (nuevo === 'en_el_aire') return { abierta: false };
  if (!nuevo) return null;
  // Después del commit: el pago nuevo ya está guardado y no se pierde por una falla aquí. El anterior ya quedó marcado al
  // vencer (`nuevoPagoPendienteTx`): solo la cancelación confirmada, o una consulta que diga que ya murió, le quita la marca.
  if (nuevo.anterior) {
    let aclarado = false;
    try {
      // Uno que ya había muerto no se cancela (`consultarVencido`): se vuelve a preguntar y eso le quita la marca.
      if (vivo) aclarado = await cancelarVencido(db, { id: nuevo.anterior.paymentId, antes: nuevo.antes }, { conductor: opts.conductor });
      else aclarado = (await resolverVencidos(db, [{ id: nuevo.anterior.paymentId, saleId }], now, opts)) === null;
    } catch (e) {
      console.error(`[compra] no se pudo cancelar el cobro del pago ${nuevo.anterior.paymentId} al intentar otra vez`, e);
    }
    // Sin esa confirmación (R34), el cobro nuevo no se pide todavía.
    if (!aclarado) return { abierta: false };
  }
  return { abierta: await pedir(db, nuevo.paymentId, saleId, now, opts) };
}
