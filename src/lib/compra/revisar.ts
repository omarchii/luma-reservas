import { and, desc, eq, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { payment, sale } from '@/db/schema';
import { inBookingTx, lockClasses, lockStudentRow } from '@/lib/booking/core';
import { fueraDeSeguimiento, tieneVencidoEnElAire, vencidoEnElAire } from '@/lib/pagos/reloj';
import type { Conductor } from '@/lib/pagos/tipos';
import { isUuid } from '@/lib/validation';
import { consultarPago, consultarVencido, type ConsultaPago } from './consultar';
import { compraParaAlumna, type CompraParaAlumna } from './leer';
import { cerrarLugarTx, lugarDeVenta } from './lugar';
import { ESPERA_LUGAR_MS } from './lugar-puro';

/*
 * «Revisar» (spec 3b §4): el navegador nunca dice «pagado», solo pide revisar, al terminar la pieza, al volver del
 * banco, al recuperar la señal y cada tantos segundos mientras confirma. Aquí se pregunta a la pasarela si toca (como
 * mucho una vez cada 10 s por compra: el turno de `tomarTurnoDeConsulta`), lo pagado se aplica por el camino de un aviso,
 * y el lugar en cero se cierra si no se pagó (spec 3b §5.6). Gana el primero que llega, este o el aviso; el otro no hace nada.
 */

export const CONSULTA_CADA_MS = 10_000;

type Pago = typeof payment.$inferSelect;
const SIN_RESOLVER: ReadonlySet<string> = new Set(['en_proceso', 'sin_respuesta']);

/**
 * Se pregunta con un cobro abierto: si la compra espera, o si se cerró con una respuesta sin resolver. Los 10 s los cuida el
 * turno. Sin referencia, solo un vencido en el aire ya fuera del seguimiento (T10).
 */
function tocaPreguntar(ventaStatus: string, pago: Pago, sinSeguimiento: boolean): boolean {
  // Abierta: el pendiente con su cobro, o uno anterior sin confirmar (R35), también sin referencia (se busca por su id).
  if (ventaStatus === 'abierta') return pago.status === 'pendiente' ? !!pago.providerRef : pago.status === 'vencido' && SIN_RESOLVER.has(pago.gatewayState ?? '');
  if (ventaStatus === 'vencida' || ventaStatus === 'cancelada') {
    return pago.status === 'vencido' && SIN_RESOLVER.has(pago.gatewayState ?? '') && (!!pago.providerRef || sinSeguimiento);
  }
  return false;
}

/**
 * El pago por el que se pregunta. Abierta: el que lleva más sin consultarse entre el pendiente con su cobro y los vencidos en
 * el aire (R35: con uno dice «Confirmando», y sin preguntar por él se quedaría así); sin ninguno, el último. Cerrada: uno suyo `vencido` en el aire con su cobro (cualquiera, no
 * solo el último; Fable 3, IMPORTANTE 2 de F1), el que lleva más sin consultarse (el nunca consultado primero, como
 * `seguimiento`); si no hay ninguno, el último, que entonces no toca preguntar. Con un solo pago, el de siempre. Pasado el
 * seguimiento, también uno sin referencia (T10).
 */
async function pagoPorRevisar(db: Db, saleId: string, ventaStatus: string, sinSeguimiento: boolean): Promise<Pago | undefined> {
  if (ventaStatus === 'abierta') {
    const [toca] = await db
      .select()
      .from(payment)
      .where(and(eq(payment.saleId, saleId), isNotNull(payment.provider), or(vencidoEnElAire(), and(eq(payment.status, 'pendiente'), isNotNull(payment.providerRef)))))
      .orderBy(sql`${payment.checkedAt} asc nulls first`, sql`(${payment.status} = 'pendiente') desc`, desc(payment.createdAt), desc(payment.id))
      .limit(1);
    if (toca) return toca;
  }
  if (ventaStatus === 'vencida' || ventaStatus === 'cancelada') {
    const [enElAire] = await db
      .select()
      .from(payment)
      .where(and(eq(payment.saleId, saleId), vencidoEnElAire(), sinSeguimiento ? isNotNull(payment.provider) : isNotNull(payment.providerRef)))
      .orderBy(sql`${payment.checkedAt} asc nulls first`, desc(payment.createdAt), desc(payment.id))
      .limit(1);
    if (enElAire) return enElAire;
  }
  const [ultimo] = await db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(desc(payment.createdAt), desc(payment.id)).limit(1);
  return ultimo;
}

async function pendienteConCobro(db: Db, saleId: string): Promise<boolean> {
  const [p] = await db
    .select({ id: payment.id })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente'), isNotNull(payment.providerRef)))
    .limit(1);
  return !!p;
}

/**
 * El turno de preguntar, en un solo UPDATE (revisión, hallazgo 8): dos revisiones a la vez (dos pestañas) ya no pasan las
 * dos la ventana de 10 s, porque solo una consigue mover `checked_at`. Toca solo la fila del pago, sin otro candado tomado,
 * así que no choca con el orden de la spec 3 §9. Un pago `pagado` no cambia (G1, `payment_inmutable`) y no da turno.
 */
export async function tomarTurnoDeConsulta(db: DbOrTx, pagoId: string, now: Date): Promise<boolean> {
  const hace = new Date(now.getTime() - CONSULTA_CADA_MS);
  const r = await db
    .update(payment)
    .set({ checkedAt: now })
    .where(and(eq(payment.id, pagoId), inArray(payment.status, ['pendiente', 'vencido']), or(isNull(payment.checkedAt), lte(payment.checkedAt, hace))))
    .returning({ id: payment.id });
  return r.length > 0;
}

/**
 * `sinTurno`: tocaba preguntarle a la pasarela y el turno era de otra llamada, así que esto es lo guardado, que puede ser de
 * antes de que ella mandara su pago. No va si se preguntó o si no había nada que preguntar.
 */
export type CompraRevisada = CompraParaAlumna & { sinTurno?: true };

/**
 * Solo su dueña (otra: null). Devuelve la compra a la vista; la pieza, solo con `conPieza` (la página al cargarse; la
 * revisión de cada pocos segundos no la pide: revisión, hallazgo 10).
 */
export async function revisarCompra(
  db: Db,
  studentId: string,
  saleId: string,
  now: Date,
  opts: { vuelveDePagar?: boolean; escribiendo?: boolean; conductor?: Conductor; conPieza?: boolean } = {},
): Promise<CompraRevisada | null> {
  if (!isUuid(saleId)) return null;
  const [v] = await db
    .select({ status: sale.status, channel: sale.channel, expiresAt: sale.expiresAt })
    .from(sale)
    .where(and(eq(sale.id, saleId), eq(sale.studentId, studentId)));
  if (!v || v.channel !== 'en_linea') return null;
  // T10 (tercera vuelta de F1, MENOR 2): un vencido marcado sin referencia cuenta en `pagoEnElAire` sin tope y su cobro pudo
  // quedar vivo. Pasadas las 24 h de `seguimiento` (`fueraDeSeguimiento`, el mismo límite que `enSeguimiento`) ya solo lo
  // consulta «revisar», por el id del pago (pregunta 7), o diría «Confirmando» para siempre. Antes lo sigue `seguimiento`.
  const sinSeguimiento = fueraDeSeguimiento(v.expiresAt, now);
  const pago = await pagoPorRevisar(db, saleId, v.status, sinSeguimiento);
  // `consulta` solo es la respuesta que pidió esta llamada en su turno; con la de otro, o con la guardada, queda null.
  let consulta: ConsultaPago | null = null;
  const toca = !!pago && tocaPreguntar(v.status, pago, sinSeguimiento);
  const conTurno = toca && (await tomarTurnoDeConsulta(db, pago.id, now));
  if (pago && conTurno) {
    if (pago.status !== 'vencido') consulta = await consultarPago(db, pago.id, now, { conductor: opts.conductor });
    else {
      // Un vencido, siempre por `consultarVencido` (cancela su cobro si sigue vivo; decisión 15), también el que no tiene
      // referencia (T10): la marca solo se va con lo que la pasarela diga. Para el lugar en cero: sin confirmar espera como
      // sin respuesta; cancelado o muerto, como no pagado.
      const c = await consultarVencido(db, pago.id, now, { conductor: opts.conductor });
      consulta = !c ? null : c.tipo === 'pagado' ? c : c.tipo === 'sin_confirmar' ? { tipo: 'sin_respuesta' } : { tipo: 'no_pagado', rechazo: null, vivo: false };
    }
  }

  // El lugar en cero (spec 3b §5.6): pagado → lo usa la entrega (N1); en proceso o sin respuesta → hasta 2 minutos más;
  // no → vencido. Solo con la respuesta que pidió ella misma, ya pasado el cero (revisión, hallazgo 9): una guardada pudo
  // pedirse antes del cero y la alumna pagar después. Sin turno no se cierra: lo cierra el reloj (N2) o la siguiente revisión.
  // Como `lugares` (decisión 17; Fable 5, F1): un pago anterior de esta venta `vencido` y marcado en proceso o sin respuesta
  // puede entrar todavía, así que con él también espera los 2 minutos, aunque el último diga no pagado.
  // Si se preguntó por un vencido y el pendiente también tiene su cobro (R35), falta su respuesta: no se cierra en esta vuelta.
  const lugar = await lugarDeVenta(db, saleId);
  if (consulta && consulta.tipo !== 'pagado' && lugar?.status === 'apartado' && lugar.expiresAt <= now) {
    const enGracia = now.getTime() < lugar.expiresAt.getTime() + ESPERA_LUGAR_MS;
    const espera = (enGracia && (SIN_RESOLVER.has(consulta.tipo) || (await tieneVencidoEnElAire(db, saleId)))) || (pago?.status === 'vencido' && (await pendienteConCobro(db, saleId)));
    if (!espera) {
      // Clase y luego alumna (spec 3 §9): ofrecerlo a la fila necesita la clase bloqueada. Si otro ya lo cerró, no hace nada.
      await inBookingTx(db, async (tx) => {
        await lockClasses(tx, [lugar.classId]);
        await lockStudentRow(tx, studentId);
        await cerrarLugarTx(tx, lugar.id, { status: 'vencido', reason: 'tiempo', ofrecer: true }, now);
      });
    }
  }
  const compra = await compraParaAlumna(db, studentId, saleId, now, { ...opts, sinAnotar: consulta?.tipo === 'pagado' && !consulta.aplicado });
  return compra && toca && !conTurno ? { ...compra, sinTurno: true } : compra;
}
