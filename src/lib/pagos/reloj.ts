import { and, asc, eq, gt, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { gatewayEvent, moneyReview, payment, refund, sale, systemState, type Provider } from '@/db/schema';
import { alumnaOrigin } from '@/lib/alumna/host';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { aRevisarTx } from '@/lib/dinero/revisar';
import { formatMXN } from '@/lib/formato-dinero';
import { quienDe, reembolsoFallidoTx, reembolsoHechoTx } from '@/lib/pagos/aplicar';
import { aplicarConsulta, esPasajera, reaplicarAviso } from '@/lib/pagos/aviso';
import { cancelarCobroDe, pedirCobro } from '@/lib/pagos/cobrar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import type { Conductor, EstadoCobro, EstadoReembolso } from '@/lib/pagos/tipos';

/*
 * El reloj de pagos (spec del dinero, §7, «Reloj de pagos»): lo que la pasarela no avisó, o se avisó y no se pudo
 * aplicar. Como el de reservas (src/lib/booking/clock.ts): una vez por proceso, cada minuto, un solo proceso por minuto
 * (`pagos.reloj`), y un paso que falla no detiene a los demás. Cada paso tiene su tope por vuelta, y una falla pasajera
 * de la pasarela deja lo que falta para la siguiente: no se insiste con una pasarela caída.
 */

export { ESPERAS_ERROR_MIN } from './aviso';
/** Cuántas cosas revisa cada paso en una vuelta. */
export const TOPE_POR_VUELTA = 20;
/** Avisos en `error` y reembolsos de 3 días por vuelta, aparte: para que no tapen a los nuevos. */
const TOPE_ERRORES = 5;
const MIN = 60_000;
const DIA = 24 * 60 * MIN;
/** S5: con el cobro en proceso o la pasarela sin contestar, la venta espera hasta 2 minutos después de su hora. */
const GRACIA_VENCER_MIN = 2;
/** Un pago sin referencia se vuelve a pedir a los 2 minutos: antes, quien lo pidió puede seguir esperando a la pasarela. */
const SIN_REFERENCIA_MIN = 2;
/** Un reembolso pendiente se revisa a los 5 minutos: antes, su aviso puede venir en camino. */
const REEMBOLSO_VIEJO_MIN = 5;
/** A los 3 días sin respuesta, un reembolso va a «Por revisar» y ya no se pide a ciegas. */
const SIN_RESPUESTA_DIAS = 3;
/** Un aviso sin aplicar se vuelve a aplicar a los 5 minutos: antes, puede estar aplicándose. */
const AVISO_NUEVO_MIN = 5;

/**
 * La dirección de la compra en la app de la alumna (3b: `/compra/[id]`), el `volverA` de `pedirCobro` (E4). La 3b debe
 * dar la misma: con la misma clave, la pasarela devuelve el cobro de la primera llamada.
 */
export function direccionDeCompra(saleId: string, env: Record<string, string | undefined> = process.env): string {
  return `${alumnaOrigin(env)}/compra/${saleId}`;
}

/**
 * Antes de vencer, pregunta a la pasarela por cada pago pendiente de la venta (S5): si ya se pagó, lo aplica como un
 * aviso (`aplicarConsulta`) y, si cuadra, la venta ya no vence; si sigue en proceso, o la pasarela no contesta, espera
 * hasta 2 minutos después de su hora. Si la consulta no se pudo aplicar (su fila `consulta:<pagoId>` queda sin
 * `processed_at`), espera: la vuelve a aplicar el paso `avisos`, con sus esperas, y `vencerVentas` ya no la toma
 * mientras tanto. Después de la primera falla pasajera, en esta vuelta ya no se pregunta (`vuelta.caida`): se trata
 * como «no contestó». true: en esta vuelta no se vence.
 */
async function hayQueEsperar(db: Db, saleId: string, now: Date, enGracia: boolean, vuelta: { caida: boolean }): Promise<boolean> {
  const pendientes = await db
    .select({ id: payment.id, provider: payment.provider, providerRef: payment.providerRef })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente')));
  let esperar = false;
  for (const p of pendientes) {
    const conductor = p.provider && !vuelta.caida ? conductorDe(db, p.provider as Provider) : null;
    if (!conductor) {
      esperar ||= enGracia;
      continue;
    }
    let estado: EstadoCobro;
    try {
      estado = await conTope(conductor.consultarCobro({ referencia: p.providerRef ?? undefined, pagoId: p.id }));
    } catch (e) {
      console.error('[pagos] no se pudo preguntar por el cobro antes de vencer', e);
      if (esPasajera(e)) vuelta.caida = true; // no se insiste con una pasarela caída: hasta 20 × 10 s por vuelta
      esperar ||= enGracia;
      continue;
    }
    if (estado.estado === 'pagado') {
      // Si no cuadra, queda por revisar (E3) y la venta vence igual. Si no se pudo aplicar (500, o anotada en `error`),
      // espera, aun fuera de la gracia.
      await aplicarConsulta(db, { conductor, pagoId: p.id, estado }, now);
      const [c] = await db
        .select({ processedAt: gatewayEvent.processedAt })
        .from(gatewayEvent)
        .where(and(eq(gatewayEvent.provider, conductor.proveedor), eq(gatewayEvent.eventId, `consulta:${p.id}`)));
      if (!c?.processedAt) esperar = true;
    } else if (estado.estado === 'en_proceso') {
      esperar ||= enGracia;
    }
  }
  return esperar;
}

/** `vencer`: ventas abiertas con `expires_at` pasado (spec §7; S5: por su propia hora, nunca con un lugar). */
async function vencerVentas(db: Db, now: Date): Promise<number> {
  const ventas = await db
    .select({ id: sale.id, expiresAt: sale.expiresAt })
    .from(sale)
    .where(
      and(
        eq(sale.status, 'abierta'),
        lte(sale.expiresAt, now),
        // Una consulta que no se pudo aplicar la vuelve a aplicar el paso `avisos`, con sus esperas: mientras tanto, su
        // venta ni se pregunta ni se vence, y no ocupa el tope.
        sql`not exists (select 1 from "payment" p join "gateway_event" g on g.event_id = 'consulta:' || p.id::text where p.sale_id = ${sale.id} and p.status = 'pendiente' and g.processed_at is null)`,
      ),
    )
    .orderBy(asc(sale.expiresAt), asc(sale.id))
    .limit(TOPE_POR_VUELTA);
  const vuelta = { caida: false };
  let vencidas = 0;
  for (const v of ventas) {
    const enGracia = now.getTime() < v.expiresAt!.getTime() + GRACIA_VENCER_MIN * MIN;
    if (await hayQueEsperar(db, v.id, now, enGracia, vuelta)) continue;
    // Venta, luego pagos (spec §9), y se vuelve a revisar bajo candado: un aviso pudo pagarla mientras se preguntaba.
    // Cada venta con su try (spec §7, como `eachClass`): la más vieja sale primera en cada vuelta, y si su falla tumbara
    // el paso, ninguna otra vencería nunca. Una falla pasajera deja la vuelta; otra se anota y sigue con la siguiente.
    let vencidos: string[] | null;
    try {
      vencidos = await inBookingTx(db, async (tx) => {
        const venta = (await bloquearVentas(tx, [v.id])).get(v.id);
        if (!venta || venta.status !== 'abierta' || !venta.expiresAt || venta.expiresAt > now) return null;
        const pendientes = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.saleId, v.id), eq(payment.status, 'pendiente')));
        const out: string[] = [];
        for (const p of (await bloquearPagos(tx, pendientes.map((x) => x.id))).values()) {
          if (p.status !== 'pendiente') continue;
          await tx.update(payment).set({ status: 'vencido', closedAt: now }).where(eq(payment.id, p.id));
          out.push(p.id);
        }
        await tx.update(sale).set({ status: 'vencida', closedAt: now }).where(eq(sale.id, v.id));
        return out;
      });
    } catch (e) {
      if (esPasajera(e)) break;
      console.error('[pagos] no se pudo vencer la venta', e);
      continue;
    }
    if (!vencidos) continue;
    vencidas++;
    // Después de la transacción (E4). Uno `en_proceso` no se deja cancelar: si se paga, es pago tardío y E2 lo entrega.
    // De mejor esfuerzo y sin cola: si falla, se anota y la vuelta sigue; si la alumna paga ese cobro, entra como pago
    // tardío o de más (spec §7).
    for (const id of vencidos) {
      try {
        await cancelarCobroDe(db, id);
      } catch (e) {
        console.error('[pagos] no se pudo cancelar el cobro del pago vencido', e);
      }
    }
  }
  return vencidas;
}

/**
 * `sin_referencia`: pagos pendientes sin `provider_ref` (spec §7): la transacción que la anota se cayó, o la pasarela no
 * contestó. Se vuelve a pedir con la misma clave (el id del pago) y la misma dirección; pasada la ventana de la clave,
 * `pedirCobro` primero busca el cobro (E4).
 */
async function pagosSinReferencia(db: Db, now: Date): Promise<number> {
  const pagos = await db
    .select({ id: payment.id, saleId: payment.saleId })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(
      and(
        eq(payment.status, 'pendiente'),
        isNull(payment.providerRef),
        isNotNull(payment.provider),
        lte(payment.createdAt, new Date(now.getTime() - SIN_REFERENCIA_MIN * MIN)),
        eq(sale.status, 'abierta'),
        gt(sale.expiresAt, now),
      ),
    )
    .orderBy(asc(payment.createdAt), asc(payment.id))
    .limit(TOPE_POR_VUELTA);
  let pedidos = 0;
  for (const p of pagos) {
    try {
      if (await pedirCobro(db, p.id, now, { volverA: direccionDeCompra(p.saleId) })) pedidos++;
    } catch (e) {
      if (esPasajera(e)) break;
      console.error('[pagos] no se pudo pedir el cobro sin referencia', e);
    }
  }
  return pedidos;
}

type ReembolsoPendiente = { id: string; saleId: string; paymentId: string | null; provider: string | null; providerRef: string | null; amountCents: number; createdAt: Date };

/** Se pide a la pasarela con la misma clave (el id del reembolso), contra la referencia del pago que devuelve. */
async function pedirReembolso(db: Db, conductor: Conductor, r: ReembolsoPendiente): Promise<EstadoReembolso> {
  const [p] = r.paymentId ? await db.select({ ref: payment.providerRef }).from(payment).where(eq(payment.id, r.paymentId)) : [];
  if (!p?.ref) throw new Error(`El reembolso ${r.id} no tiene un pago con referencia: no se puede pedir a la pasarela.`);
  return conTope(conductor.reembolsar({ referenciaPago: p.ref, montoCents: r.amountCents, reembolsoId: r.id }));
}

/**
 * Qué sabe la pasarela del reembolso (spec §7): con referencia, se pregunta; sin ella, dentro de la ventana de la clave
 * se pide otra vez con la misma clave, y fuera, primero se busca por nuestro id y solo se pide si no existe. A los
 * 3 días ya no se pide a ciegas.
 */
async function estadoDelReembolso(db: Db, conductor: Conductor, r: ReembolsoPendiente, now: Date, sinRespuesta: boolean): Promise<EstadoReembolso> {
  if (r.providerRef) return conTope(conductor.consultarReembolso({ referencia: r.providerRef }));
  const enVentana = now.getTime() - r.createdAt.getTime() < conductor.capacidades().ventanaClaveHoras * 60 * MIN;
  if (enVentana && !sinRespuesta) return pedirReembolso(db, conductor, r);
  const ya = await conTope(conductor.consultarReembolso({ reembolsoId: r.id }));
  return ya.estado === 'no_existe' && !sinRespuesta ? pedirReembolso(db, conductor, r) : ya;
}

/** Hecho o fallido se aplican como su aviso (E2); si sigue pendiente, se anota la referencia que dio. true: quedó resuelto. */
async function anotarReembolso(db: Db, r: ReembolsoPendiente, estado: EstadoReembolso, now: Date): Promise<boolean> {
  if (estado.estado === 'hecho') {
    await inBookingTx(db, (tx) => reembolsoHechoTx(tx, { refundId: r.id, referencia: estado.referencia }, now));
    return true;
  }
  if (estado.estado === 'fallido') {
    await inBookingTx(db, (tx) => reembolsoFallidoTx(tx, { refundId: r.id, codigoFallo: estado.codigoFallo }));
    return true;
  }
  if (estado.referencia && !r.providerRef) {
    await db.update(refund).set({ providerRef: estado.referencia }).where(and(eq(refund.id, r.id), eq(refund.status, 'pendiente'), isNull(refund.providerRef)));
  }
  return false;
}

/** Tres días sin respuesta: a «Por revisar» una sola vez (aunque ya se haya revisado), con su frase. */
async function reembolsoSinRespuesta(db: Db, r: ReembolsoPendiente): Promise<void> {
  await inBookingTx(db, async (tx) => {
    const [ya] = await tx
      .select({ id: moneyReview.id })
      .from(moneyReview)
      .where(and(eq(moneyReview.kind, 'reembolso_sin_respuesta'), eq(moneyReview.causeId, r.id)))
      .limit(1);
    if (ya) return;
    // Solo quien lo anota escribe su frase: dos vueltas a la vez (dos instancias) no la repiten.
    if (!(await aRevisarTx(tx, { kind: 'reembolso_sin_respuesta', refundId: r.id, saleId: r.saleId }))) return;
    const [v] = await tx.select({ studentId: sale.studentId, buyerName: sale.buyerName }).from(sale).where(eq(sale.id, r.saleId));
    await logAudit(tx, {
      actorId: null,
      action: 'venta.reembolso_sin_respuesta',
      entity: 'venta',
      entityId: r.saleId,
      summary: `La pasarela no responde por la devolución de ${formatMXN(r.amountCents)} a ${await quienDe(tx, v!)}: queda por revisar`,
    });
  });
}

/** `reembolsos`: los reembolsos a la pasarela que siguen `pendiente` (spec §7, «Reembolsos pendientes»). */
async function reembolsosPendientes(db: Db, now: Date): Promise<number> {
  const limite = new Date(now.getTime() - SIN_RESPUESTA_DIAS * DIA);
  const base = and(eq(refund.status, 'pendiente'), eq(refund.method, 'pasarela'), lte(refund.createdAt, new Date(now.getTime() - REEMBOLSO_VIEJO_MIN * MIN)));
  const cols = { id: refund.id, saleId: refund.saleId, paymentId: refund.paymentId, provider: refund.provider, providerRef: refund.providerRef, amountCents: refund.amountCents, createdAt: refund.createdAt };
  const lista: ReembolsoPendiente[] = [
    ...(await db.select(cols).from(refund).where(and(base, gt(refund.createdAt, limite))).orderBy(asc(refund.createdAt), asc(refund.id)).limit(TOPE_POR_VUELTA)),
    // Los de 3 días o más: primero los que aún no tienen su «sin respuesta»; si no, 5 que siguen sin respuesta taparían
    // al sexto para siempre.
    ...(await db
      .select(cols)
      .from(refund)
      .where(and(base, lte(refund.createdAt, limite)))
      .orderBy(
        sql`exists (select 1 from ${moneyReview} where ${moneyReview.kind} = 'reembolso_sin_respuesta' and ${moneyReview.causeId} = ${refund.id})`,
        asc(refund.createdAt),
        asc(refund.id),
      )
      .limit(TOPE_ERRORES)),
  ];
  let resueltos = 0;
  for (const r of lista) {
    const conductor = r.provider ? conductorDe(db, r.provider as Provider) : null;
    if (!conductor) continue;
    const sinRespuesta = r.createdAt.getTime() <= limite.getTime();
    try {
      const estado = await estadoDelReembolso(db, conductor, r, now, sinRespuesta);
      if (await anotarReembolso(db, r, estado, now)) resueltos++;
      else if (sinRespuesta) await reembolsoSinRespuesta(db, r);
    } catch (e) {
      if (esPasajera(e)) break;
      console.error('[pagos] no se pudo revisar el reembolso', e);
    }
  }
  return resueltos;
}

/**
 * `avisos` (spec §7, pasos 4 y 5): los que llegaron hace 5 minutos o más y no se aplicaron (la pasarela no contestó, el
 * cobro seguía en proceso, se cayó la transacción), hasta 20; y los que están en `error` cuya hora ya llegó, hasta 5.
 * «Ya lo revisé» les puso `processed_at`: ya no salen.
 */
async function avisosPendientes(db: Db, now: Date): Promise<number> {
  const nuevos = await db
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(isNull(gatewayEvent.processedAt), isNull(gatewayEvent.result), lte(gatewayEvent.receivedAt, new Date(now.getTime() - AVISO_NUEVO_MIN * MIN))))
    .orderBy(asc(gatewayEvent.receivedAt), asc(gatewayEvent.id))
    .limit(TOPE_POR_VUELTA);
  const conError = await db
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(isNull(gatewayEvent.processedAt), eq(gatewayEvent.result, 'error'), lte(gatewayEvent.nextTryAt, now)))
    .orderBy(asc(gatewayEvent.nextTryAt), asc(gatewayEvent.id))
    .limit(TOPE_ERRORES);
  let intentados = 0;
  for (const a of [...nuevos, ...conError]) {
    try {
      await reaplicarAviso(db, a.id, now);
      intentados++;
    } catch (e) {
      if (esPasajera(e)) break;
      console.error('[pagos] no se pudo volver a aplicar el aviso', e);
    }
  }
  return intentados;
}

/** Corre los pasos del reloj de pagos. Un paso que falla queda en −1 y los demás siguen. */
export async function runPagosTick(db: Db, now: Date): Promise<Record<string, number>> {
  const steps: [string, () => Promise<number>][] = [
    ['vencer', () => vencerVentas(db, now)],
    ['sin_referencia', () => pagosSinReferencia(db, now)],
    ['reembolsos', () => reembolsosPendientes(db, now)],
    ['avisos', () => avisosPendientes(db, now)],
  ];
  const out: Record<string, number> = {};
  for (const [name, step] of steps) {
    try {
      out[name] = await step();
    } catch (err) {
      console.error(`[pagos] falló "${name}"`, err);
      out[name] = -1;
    }
  }
  return out;
}

/**
 * Toma el paso de este minuto solo si el anterior fue hace 50 segundos o más, en una sola sentencia: si dos procesos lo
 * intentan a la vez, solo a uno le devuelve la fila (igual que `claimBookingTick`).
 */
export async function claimPagosTick(db: Db, now: Date): Promise<boolean> {
  const value = now.toISOString();
  const before = new Date(now.getTime() - 50_000).toISOString();
  const rows = await db
    .insert(systemState)
    .values({ key: 'pagos.reloj', value })
    .onConflictDoUpdate({
      target: systemState.key,
      set: { value, updatedAt: sql`now()` },
      setWhere: sql`(${systemState.value} #>> '{}')::timestamptz <= ${before}::timestamptz`,
    })
    .returning({ key: systemState.key });
  return rows.length > 0;
}

// Como el de reservas: el reloj del proceso vive en globalThis, para que un segundo `register` no arranque otro.
const globalForClock = globalThis as unknown as { __lumaPagosClock?: ReturnType<typeof setInterval> };

/**
 * En el servidor: al arrancar y cada minuto. Nunca lanza: un fallo solo se anota. Si un paso todavía no termina cuando
 * toca el siguiente, este proceso se lo salta. Una sola vez por proceso: devuelve false si ya estaba corriendo.
 */
export function startPagosClock(getDb: () => Db): boolean {
  if (globalForClock.__lumaPagosClock) return false;
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    void Promise.resolve()
      .then(async () => {
        const db = getDb();
        const now = new Date();
        if (await claimPagosTick(db, now)) await runPagosTick(db, now);
      })
      .catch((err) => console.error('[pagos] falló el reloj', err))
      .finally(() => {
        running = false;
      });
  };
  const t = setInterval(tick, MIN);
  t.unref?.();
  globalForClock.__lumaPagosClock = t;
  tick();
  return true;
}

/** Detiene el reloj de pagos del proceso (para las pruebas). */
export function stopPagosClock() {
  clearInterval(globalForClock.__lumaPagosClock);
  globalForClock.__lumaPagosClock = undefined;
}
