import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, payment, reformer, refund, sale, saleLine, teamMember, waitlistEntry } from '@/db/schema';
import { HOLDING, freeReformers, loadPackages } from '@/lib/booking/core';
import { bookingWindow, ultimoDeLaFila } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import { direccionDeCompra, tieneVencidoEnElAire } from '@/lib/pagos/reloj';
import type { Conductor, PantallaCobro } from '@/lib/pagos/tipos';
import { isUuid } from '@/lib/validation';
import { estadoDeCompra, type EstadoCompra, type VistaCompra } from './estado';
import { lugarDeVenta } from './lugar';
import { otraSinEntregar, otrasComprasPagadas } from './otra-compra';
import { rechazosUltimaHora } from './topes';

/*
 * La compra como la ve su dueña (spec 3b §4). Junta lo que pide `estadoDeCompra` (G2: venta, último pago, último lugar
 * con su cierre, renglón, rechazos de la hora, si vuelve de pagar, si su clase tiene lugar, si tiene una oferta viva y si
 * ya tiene reserva en ella) y lo que enseña la pantalla. No escribe nada ni pregunta a la pasarela: eso es `revisarCompra`
 * (K3). Si vuelve de pagar no lo calcula aquí: lo dice quien llama (la pantalla, mientras dura su vuelta de 2 minutos).
 */

export type CompraParaAlumna = {
  saleId: string;
  vista: VistaCompra;
  paquete: { name: string; classes: number | null; validityDays: number };
  totalCents: number;
  /** Solo lo usa Pago: si el paquete va a esperar en fila detrás del que tiene. */
  empiezaEnFila: boolean;
  clase: { id: string; startsAt: Date; coach: string | null } | null;
  lugar: { reformerNumber: number; hasta: Date } | null;
  /** La pieza o la dirección de la pasarela, solo en `por_pagar_*` y en `no_paso` si la pasarela reintenta en el mismo cobro. */
  pantalla: PantallaCobro | null;
  /**
   * El pago que espera (`pendiente`), o null. La pieza que ya está en la página es de un pago: Pago la conserva entre dos
   * respuestas solo si este id es el mismo (spec 3b §4 y caso 16).
   */
  pagoId: string | null;
  /**
   * Hasta cuándo se le guarda su oferta viva de la lista de espera en esa clase (`offer_expires_at`): «Te lo guardamos hasta
   * las 9:20 AM» en Pago y en `tomar_mi_lugar` (T11). null sin oferta viva o sin clase.
   */
  ofertaHasta: Date | null;
  /**
   * El número del reformer que se le guarda con esa oferta (`waitlist_entry.reformer_id`): Pago dice «con Mary Tere ·
   * Reformer 4» con él (Fable, sesión 6, punto 2). null sin oferta viva, o si la oferta no trae reformer (no se inventa).
   */
  ofertaReformer: number | null;
  /**
   * El número del reformer que tenía su lugar antes de que el estudio se lo cambiara porque salió de uso (T13): O2 «Tu lugar
   * cambió: el Reformer 3 salió de uso.». Solo con el lugar todavía apartado (el último cambio, si se movió dos veces). Con
   * `cedido` (su reformer sigue en uso y lo tomó una reserva movida), el que tiene ahora: «Tu lugar cambió: ahora es el
   * Reformer 5.» (R36).
   */
  reformerCambio: { antes: number } | { ahora: number } | null;
  /** La hora en que vence la compra (`sale.expires_at`): Pago vuelve a revisar al llegar (R4 del plan de las pantallas). */
  vence: Date;
  /**
   * Lo que eligió para esta compra (M5 y R12 del plan de las pantallas), para «Regresar» y «Empezar otra vez»: el tipo de
   * paquete y el precio que vio (`sale_line`), y de su último lugar (`payment_hold`, en cualquier estado) el reformer y la
   * hora de la clase que vio al apartar (`class_starts_at`, la misma que compara `claseMovida`). Sin lugar, null.
   */
  eleccion: { typeId: string | null; precioVistoCents: number; reformerId: string | null; reformerNumber: number | null; claseVista: Date | null };
  /** La coach de su clase con su foto, para el boleto. null sin clase o sin coach. */
  coach: Pick<CoachView, 'short' | 'photo'> | null;
};

type Clase = { id: string; startsAt: Date; localDate: string; status: string; abiertaSolaAt: Date | null; coach: string | null; coachId: string | null };

async function claseDe(db: DbOrTx, classId: string): Promise<Clase | null> {
  const [c] = await db
    .select({
      id: classSession.id,
      startsAt: classSession.startsAt,
      localDate: classSession.localDate,
      status: classSession.status,
      abiertaSolaAt: classSession.abiertaSolaAt,
      coach: teamMember.name,
      coachId: classSession.coachId,
    })
    .from(classSession)
    .leftJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(eq(classSession.id, classId));
  return c ?? null;
}

/**
 * Si su clase todavía tiene lugar: sigue en pie, dentro de su ventana (su día o la clase abierta sola, crítica 1, F1) y con
 * algún reformer libre (los apartados cuentan, L1).
 */
async function claseConLugar(db: DbOrTx, c: Clase, now: Date): Promise<boolean> {
  if (c.status !== 'programada') return false;
  if (bookingWindow(c.startsAt, now, await getBookingRules(db), await diasAbiertos(db, c.localDate), c.abiertaSolaAt !== null) !== 'abierta') return false;
  return (await freeReformers(db, c.id)).length > 0;
}

/**
 * Una oferta de la lista de espera que sigue en pie en esa clase (2A §5): al pagar, «Tomar mi lugar». Su hora de vencimiento
 * y el número del reformer que se le guarda (null si la oferta no trae uno), o null sin oferta.
 */
async function ofertaViva(db: DbOrTx, studentId: string, classId: string, now: Date): Promise<{ hasta: Date; reformer: number | null } | null> {
  const [o] = await db
    .select({ hasta: waitlistEntry.offerExpiresAt, reformer: reformer.number })
    .from(waitlistEntry)
    .leftJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
    .where(and(eq(waitlistEntry.classId, classId), eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now)))
    .limit(1);
  return o?.hasta ? { hasta: o.hasta, reformer: o.reformer ?? null } : null;
}

/**
 * Una reserva en pie suya (`HOLDING`: reservada, tomada o falta) en la clase que pidió (revisión, hallazgo 6): pagó a tiempo
 * con el lugar ya `vencido` y `reservarAlPagarTx` (N1) sí reservó, o reservó esa clase por otro camino. Gana sobre «perdió
 * el lugar». Cuenta aunque su lugar haya vencido, y también después de la clase si no fue (al cerrarla queda en `falta`;
 * revisión de K1, hallazgo 1).
 */
async function tieneReserva(db: DbOrTx, studentId: string, classId: string): Promise<boolean> {
  const [b] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.classId, classId), inArray(booking.status, HOLDING)))
    .limit(1);
  return !!b;
}

/**
 * Lo cobrado de más en esta venta (R15 del plan de las pantallas): la suma de sus pagos `pagado` con `excess`. Solo lee la
 * marca que deja `cobroPagadoTx`; no pregunta a la pasarela ni supone nada.
 */
async function pagadoDeMas(db: DbOrTx, saleId: string): Promise<number> {
  const [r] = await db
    .select({ suma: sql<number>`coalesce(sum(${payment.amountCents}), 0)::int` })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pagado'), eq(payment.excess, true)));
  return Number(r?.suma ?? 0);
}

/**
 * De lo cobrado de más, lo ya devuelto: las devoluciones `hecho` de la venta, como la lista de recibos. Solo se usa con la
 * venta cerrada, donde todo lo pagado es de más. Una pedida o fallida todavía no cuenta.
 */
async function devueltoDeMas(db: DbOrTx, saleId: string): Promise<number> {
  const [r] = await db
    .select({ suma: sql<number>`coalesce(sum(${refund.amountCents}), 0)::int` })
    .from(refund)
    .where(and(eq(refund.saleId, saleId), eq(refund.status, 'hecho')));
  return Number(r?.suma ?? 0);
}

const CON_PIEZA: ReadonlySet<EstadoCompra> = new Set(['por_pagar_con_lugar', 'por_pagar_sin_lugar', 'no_paso']);

/** La pieza otra vez (decisión 5 del plan): solo con un pago pendiente y su cobro abierto. Si la pasarela no la da: null, y la compra se enseña igual. */
async function pantallaPara(db: Db, estado: EstadoCompra, pago: typeof payment.$inferSelect | undefined, saleId: string, conductor?: Conductor): Promise<PantallaCobro | null> {
  if (!CON_PIEZA.has(estado) || !pago || pago.status !== 'pendiente' || !pago.providerRef || !pago.provider) return null;
  const c = conductor ?? conductorDe(db, pago.provider);
  if (!c) return null;
  // «No pasó»: la pieza vieja sirve solo si la pasarela reintenta en el mismo cobro; si no, «Intentar otra vez» abre otro (K2).
  if (estado === 'no_paso' && !c.capacidades().reintentoMismoCobro) return null;
  try {
    return await conTope(c.pantallaDeCobro(pago.providerRef, direccionDeCompra(saleId)));
  } catch (e) {
    console.error(`[compra] la pasarela no dio la pieza del pago ${pago.id}`, e);
    return null;
  }
}

/**
 * Solo su dueña: para otra, una venta que no es en línea o un id que no es uuid, null (la página da 404).
 * La pieza (`pantallaDeCobro`) solo con `conPieza` (la carga de la página); sin él, `pantalla` va `null` y no se llama a
 * la pasarela (revisión, hallazgo 10). `sinAnotar`: la pasarela acaba de decir que su pago pendiente se cobró y aquí no se pudo
 * guardar ni eso; se enseña como en proceso. `conductor`: el de las pruebas; sin él, el de la pasarela del pago.
 */
export async function compraParaAlumna(
  db: Db,
  studentId: string,
  saleId: string,
  now: Date,
  opts: { vuelveDePagar?: boolean; escribiendo?: boolean; sinAnotar?: boolean; conductor?: Conductor; conPieza?: boolean } = {},
): Promise<CompraParaAlumna | null> {
  if (!isUuid(saleId)) return null;
  const [fila] = await db
    .select({ venta: sale, linea: saleLine })
    .from(sale)
    .innerJoin(saleLine, and(eq(saleLine.saleId, sale.id), eq(saleLine.position, 1)))
    .where(and(eq(sale.id, saleId), eq(sale.studentId, studentId)));
  if (!fila || fila.venta.channel !== 'en_linea') return null;
  const { venta, linea } = fila;
  const [pago] = await db.select().from(payment).where(eq(payment.saleId, venta.id)).orderBy(desc(payment.createdAt), desc(payment.id)).limit(1);
  const lugar = await lugarDeVenta(db, venta.id);
  const clase = venta.classId ? await claseDe(db, venta.classId) : null;
  const oferta = venta.classId ? await ofertaViva(db, studentId, venta.classId, now) : null;

  const [ultimo] = lugar ? await db.select({ number: reformer.number, enUso: reformer.inUse }).from(reformer).where(eq(reformer.id, lugar.reformerId)) : [];

  // Lo cobrado de más (R15): solo pesa con la venta cerrada. Y si lo hay, si su otra compra sí le entregó (DIBUJO-u).
  const cerrada = venta.status === 'vencida' || venta.status === 'cancelada';
  const pagadoDeMasCents = cerrada ? await pagadoDeMas(db, venta.id) : 0;

  const vista = estadoDeCompra(
    {
      venta: { status: venta.status, classId: venta.classId, paidAt: venta.paidAt },
      pago: pago ? { status: pago.status, providerRef: pago.providerRef, gatewayState: opts.sinAnotar && pago.status === 'pendiente' ? 'en_proceso' : pago.gatewayState, failureCode: pago.failureCode } : null,
      // `closedAt`: «perdió el lugar» es pagar con el lugar todavía apartado, hasta su cierre (decisión 3; spec §6.2).
      lugar: lugar ? { status: lugar.status, closeReason: lugar.closeReason, expiresAt: lugar.expiresAt, closedAt: lugar.closedAt, enUso: ultimo?.enUso } : null,
      deliveryIssue: linea.deliveryIssue,
      rechazosUltimaHora: await rechazosUltimaHora(db, studentId, now),
      vuelveDePagar: opts.vuelveDePagar ?? false,
      escribiendo: opts.escribiendo ?? false,
      claseConLugar: clase ? await claseConLugar(db, clase, now) : false,
      ofertaViva: oferta !== null,
      tieneReserva: venta.classId ? await tieneReserva(db, studentId, venta.classId) : false,
      // La hora de la clase contra la que ella vio al apartar (Fable 2 de F1; `reservarAlPagarTx` compara lo mismo).
      claseMovida: clase !== null && lugar !== null && clase.startsAt.getTime() !== lugar.classStartsAt.getTime(),
      // Cualquier pago suyo en el aire, no solo el último (Fable 3, IMPORTANTE 2 de F1), con la venta cerrada o abierta (R35).
      pagoEnElAire: ['abierta', 'vencida', 'cancelada'].includes(venta.status) && (await tieneVencidoEnElAire(db, venta.id)),
      pagadoDeMasCents,
      devueltoDeMasCents: cerrada ? await devueltoDeMas(db, venta.id) : 0,
      otraSinEntregar: pagadoDeMasCents > 0 && otraSinEntregar((await otrasComprasPagadas(db, [venta])).get(venta.id)),
    },
    now,
  );

  const coach = clase?.coachId ? ((await coachViews(db, [clase.coachId]))[0] ?? null) : null;

  let lugarVista: CompraParaAlumna['lugar'] = null;
  let reformerCambio: CompraParaAlumna['reformerCambio'] = null;
  if (lugar?.status === 'apartado') {
    lugarVista = { reformerNumber: ultimo.number, hasta: lugar.expiresAt };
    if (lugar.reformerCambio === 'fuera' && lugar.reformerAntesId) {
      const [antes] = await db.select({ number: reformer.number }).from(reformer).where(eq(reformer.id, lugar.reformerAntesId));
      reformerCambio = { antes: antes.number };
    } else if (lugar.reformerCambio === 'cedido') reformerCambio = { ahora: ultimo.number };
  }

  return {
    saleId: venta.id,
    vista,
    paquete: { name: linea.name, classes: linea.classes, validityDays: linea.validityDays },
    totalCents: venta.totalCents,
    // Solo una compra `abierta` (revisión de K1, hallazgo 2): ya pagada, el último de su fila es el paquete que se le entregó.
    empiezaEnFila: venta.status === 'abierta' && !linea.isTrial && ultimoDeLaFila(await loadPackages(db, studentId), studioDate(now)) !== null,
    clase: clase ? { id: clase.id, startsAt: clase.startsAt, coach: clase.coach } : null,
    lugar: lugarVista,
    pantalla: opts.conPieza ? await pantallaPara(db, vista.estado, pago, venta.id, opts.conductor) : null,
    pagoId: pago?.status === 'pendiente' ? pago.id : null,
    ofertaHasta: oferta?.hasta ?? null,
    ofertaReformer: oferta?.reformer ?? null,
    reformerCambio,
    // Una venta en línea siempre lo tiene (`sale_expires_check`: solo la de caja va sin él).
    vence: venta.expiresAt!,
    eleccion: {
      typeId: linea.packageTypeId,
      precioVistoCents: linea.listPriceCents,
      reformerId: lugar?.reformerId ?? null,
      reformerNumber: ultimo?.number ?? null,
      claseVista: lugar?.classStartsAt ?? null,
    },
    coach: coach ? { short: coach.short, photo: coach.photo } : null,
  };
}
