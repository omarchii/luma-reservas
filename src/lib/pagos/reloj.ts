import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { gatewayEvent, moneyReview, payment, paymentHold, refund, sale, systemState, type GatewayState, type Provider } from '@/db/schema';
import { alumnaOrigin } from '@/lib/alumna/host';
import { logAudit } from '@/lib/audit';
import { inBookingTx, lockClass } from '@/lib/booking/core';
import { consultarPago, consultarVencido } from '@/lib/compra/consultar';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { cerrarLugarTx } from '@/lib/compra/lugar';
import { ESPERA_LUGAR_MS } from '@/lib/compra/lugar-puro';
import { PARAM_VOLVIO } from '@/lib/compra/volver';
import { bloquearPagos, bloquearVentas } from '@/lib/dinero/candados';
import { aRevisarTx } from '@/lib/dinero/revisar';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { armarCorreoRecibo } from '@/lib/email/recibo';
import { formatMXN } from '@/lib/formato-dinero';
import { quienDe, reembolsoFallidoTx, reembolsoHechoTx } from '@/lib/pagos/aplicar';
import { esPasajera, reaplicarAviso } from '@/lib/pagos/aviso';
import { cancelarVencido, marcaAlVencer, pedirCobro } from '@/lib/pagos/cobrar';
import { conTope, conductorDe } from '@/lib/pagos/conductores';
import type { Conductor, EstadoReembolso } from '@/lib/pagos/tipos';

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
/** Si algún paso de la vuelta se cortó por una falla pasajera: se anota una vez por vuelta, no por paso. */
type Corte = { hubo: boolean };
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
 * dar la misma: con la misma clave, la pasarela devuelve el cobro de la primera llamada. Trae `?volvio=1`: la pasarela
 * regresa ahí y la página sabe que vuelve de pagar (`vuelveDePagar`, src/lib/compra/volver.ts; revisión de T0, I1).
 */
export function direccionDeCompra(saleId: string, env: Record<string, string | undefined> = process.env): string {
  return `${alumnaOrigin(env)}/compra/${saleId}?${PARAM_VOLVIO}=1`;
}

/**
 * ¿Hay que esperar antes de vencer esta venta (o su lugar)? Pregunta por cada pago pendiente con `consultarPago` (K2): lo
 * pagado ya queda aplicado y cada respuesta anotada en el pago con la tabla de K2 (spec 3b §6.6; revisión, hallazgo 12).
 * Sin conductor, o con la pasarela ya caída en esta vuelta, no pregunta: anota `sin_respuesta` sin llamar a un pago con
 * referencia (hallazgo 11), para que `seguimiento` lo consulte después y la alumna lo vea «confirmando». En la gracia
 * espera si sigue en proceso o sin respuesta; si la consulta pagada no se pudo aplicar (su fila `consulta:<pagoId>` queda
 * sin `processed_at`), espera aun fuera de ella: la vuelve a aplicar el paso `avisos`. `consultarPago` no distingue una
 * falla pasajera de otra, así que tras cualquier `sin_respuesta` ya no se pregunta en esta vuelta (`vuelta.caida`).
 * Con `conVencidos` (el paso `lugares`, decisión 17): un pago `vencido` de la venta marcado `en_proceso` o `sin_respuesta`
 * puede entrar todavía, así que da la gracia sin preguntar (lo consulta `seguimiento`).
 * true: en esta vuelta no se vence.
 */
async function hayQueEsperar(
  db: Db,
  saleId: string,
  now: Date,
  enGracia: boolean,
  vuelta: { caida: boolean },
  opts: { conVencidos?: boolean } = {},
): Promise<boolean> {
  const pendientes = await db
    .select({ id: payment.id, provider: payment.provider, providerRef: payment.providerRef })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente')));
  let esperar = false;
  for (const p of pendientes) {
    const conductor = p.provider && !vuelta.caida ? conductorDe(db, p.provider as Provider) : null;
    if (!conductor) {
      if (p.provider && p.providerRef) await consultarPago(db, p.id, now, { sinPreguntar: true });
      esperar ||= enGracia;
      continue;
    }
    const r = await consultarPago(db, p.id, now, { conductor });
    if (!r) continue; // ya no estaba pendiente ni vencido
    if (r.tipo === 'pagado') {
      // Si no cuadra, queda por revisar (E3) y la venta vence igual, pasados sus 2 minutos (su pago ya quedó `en_proceso`:
      // `vencerVentas` lo mira bajo candado). Si no se pudo aplicar (500, o anotada en `error`),
      // espera, aun fuera de la gracia: el paso `avisos` la vuelve a aplicar.
      const [c] = await db
        .select({ processedAt: gatewayEvent.processedAt })
        .from(gatewayEvent)
        .where(and(eq(gatewayEvent.provider, conductor.proveedor), eq(gatewayEvent.eventId, `consulta:${p.id}`)));
      if (!c?.processedAt) esperar = true;
    } else if (r.tipo === 'sin_respuesta') {
      vuelta.caida = true; // no se insiste: hasta 20 × 10 s por vuelta
      esperar ||= enGracia;
    } else if (r.tipo === 'en_proceso') {
      esperar ||= enGracia;
    }
  }
  if (!esperar && enGracia && opts.conVencidos && (await tieneVencidoEnElAire(db, saleId))) esperar = true;
  return esperar;
}

/**
 * Un pago `vencido` cuya cancelación la pasarela no confirmó (marcado `en_proceso` o `sin_respuesta`): puede entrar
 * todavía (decisiones 14 y 17).
 */
export const vencidoEnElAire = () => and(eq(payment.status, 'vencido'), inArray(payment.gatewayState, ['en_proceso', 'sin_respuesta']));

/**
 * Decisión 17: ¿tiene esta venta un pago vencido en el aire? El lugar en cero le da su gracia sin preguntar (lo consulta
 * `seguimiento`). Lo usan `lugares` (con `conVencidos`) y `revisarCompra` (Fable 5, F1).
 */
export async function tieneVencidoEnElAire(db: DbOrTx, saleId: string): Promise<boolean> {
  const [enElAire] = await db
    .select({ id: payment.id })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), vencidoEnElAire()))
    .limit(1);
  return !!enElAire;
}

/** `vencer`: ventas abiertas con `expires_at` pasado (spec §7; S5: por su propia hora, nunca con un lugar). */
async function vencerVentas(db: Db, now: Date, corte: Corte): Promise<number> {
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
    let vencidos: { id: string; antes: GatewayState | null }[] | null;
    try {
      vencidos = await inBookingTx(db, async (tx) => {
        const venta = (await bloquearVentas(tx, [v.id])).get(v.id);
        if (!venta || venta.status !== 'abierta' || !venta.expiresAt || venta.expiresAt > now) return null;
        const pendientes = await tx.select({ id: payment.id }).from(payment).where(and(eq(payment.saleId, v.id), eq(payment.status, 'pendiente')));
        const out: { id: string; antes: GatewayState | null }[] = [];
        for (const p of (await bloquearPagos(tx, pendientes.map((x) => x.id))).values()) {
          if (p.status !== 'pendiente') continue;
          // Pasó a en proceso después de la consulta (R34), o la pasarela lo dio por pagado y no cuadró: dentro de la gracia se espera, como si la consulta lo hubiera dicho.
          if (enGracia && p.gatewayState === 'en_proceso') return null;
          // Marcado en esta misma transacción si su cobro pudo enseñarse (hallazgo de Fable, F1): la marca se va solo con
          // la cancelación confirmada, abajo; si el proceso muere antes, `seguimiento` lo consulta.
          await tx.update(payment).set({ status: 'vencido', closedAt: now, ...marcaAlVencer(p) }).where(eq(payment.id, p.id));
          out.push({ id: p.id, antes: p.gatewayState });
        }
        await tx.update(sale).set({ status: 'vencida', closedAt: now }).where(eq(sale.id, v.id));
        return out;
      });
    } catch (e) {
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
      console.error('[pagos] no se pudo vencer la venta', e);
      continue;
    }
    if (!vencidos) continue;
    vencidas++;
    // Después de la transacción (E4). Uno `en_proceso` no se deja cancelar: si se paga, es pago tardío y E2 lo entrega.
    // De mejor esfuerzo y sin cola: si falla, se anota y la vuelta sigue (el pago sigue marcado para `seguimiento`); si la
    // alumna paga ese cobro, entra como pago tardío o de más (spec §7).
    for (const { id, antes } of vencidos) {
      try {
        await cancelarVencido(db, { id, antes });
      } catch (e) {
        console.error('[pagos] no se pudo cancelar el cobro del pago vencido', e);
      }
    }
  }
  return vencidas;
}

/**
 * `lugares` (spec 3b, §5.6): los lugares apartados cuya hora pasó. Pregunta por el pago pendiente de su venta con
 * `consultarPago`: si se pagó, ya lo aplicó y la entrega reserva; en proceso o sin respuesta, espera hasta `ESPERA_LUGAR_MS`;
 * también con un pago `vencido` de su venta todavía en el aire (decisión 17). Si no, el lugar vence y se ofrece. Uno sin
 * pago pendiente (sin referencia y ya vencido, o pagado con la reserva fallida) se cierra sin preguntar. La clase se
 * bloquea antes de cerrarlo (spec 3, §9).
 */
async function lugaresVencidos(db: Db, now: Date, corte: Corte): Promise<number> {
  const filas = await db
    .select({ id: paymentHold.id, saleId: paymentHold.saleId, classId: paymentHold.classId, expiresAt: paymentHold.expiresAt })
    .from(paymentHold)
    .where(
      and(
        eq(paymentHold.status, 'apartado'),
        lte(paymentHold.expiresAt, now),
        // Como en `vencer`: una consulta pagada que no se pudo aplicar la vuelve a aplicar el paso `avisos`, con sus esperas;
        // mientras tanto su lugar ni se pregunta ni se cierra, y no ocupa el tope (la red de `apartados` lo suelta a los 2 min).
        sql`not exists (select 1 from "payment" p join "gateway_event" g on g.event_id = 'consulta:' || p.id::text where p.sale_id = ${paymentHold.saleId} and p.status = 'pendiente' and g.processed_at is null)`,
      ),
    )
    .orderBy(asc(paymentHold.expiresAt), asc(paymentHold.id))
    .limit(TOPE_POR_VUELTA);
  const vuelta = { caida: false };
  let cerrados = 0;
  for (const h of filas) {
    try {
      const enGracia = now.getTime() < h.expiresAt.getTime() + ESPERA_LUGAR_MS;
      if (await hayQueEsperar(db, h.saleId, now, enGracia, vuelta, { conVencidos: true })) continue;
      // Si la consulta ya lo aplicó y reservó, el lugar es `usado` y cerrarLugarTx devuelve false.
      const cerrado = await inBookingTx(db, async (tx) => {
        await lockClass(tx, h.classId);
        return cerrarLugarTx(tx, h.id, { status: 'vencido', reason: 'tiempo', ofrecer: true }, now);
      });
      if (cerrado) cerrados++;
    } catch (e) {
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
      console.error('[pagos] no se pudo cerrar el lugar apartado', e);
    }
  }
  return cerrados;
}

/** Spec 3b, §6.6: cada cuánto y hasta cuándo (desde la hora de su venta) se pregunta por un cobro que quedó en el aire. */
export const SEGUIR_CADA_MS = 10 * MIN;
export const SEGUIR_HASTA_MS = DIA;

/**
 * Un pago que `seguimiento` todavía sigue (sin su paso de cada 10 minutos): vencido en el aire, de pasarela y dentro de
 * las 24 horas desde la hora de su venta. Pide `sale` unida al pago. De ellos, `empezarCompra` solo
 * espera a los de `enElBanco` (Fable 3, respuesta del usuario del 2026-12-20): con uno así, no empieza otra.
 */
export const enSeguimiento = (now: Date) => and(vencidoEnElAire(), isNotNull(payment.provider), gt(sale.expiresAt, limiteDeSeguimiento(now)));

/**
 * De los que `seguimiento` sigue, los que además pudieron pagarse: con su cobro (`provider_ref`), que se le enseñó, o en
 * proceso, que lo dijo la pasarela. Solo estos detienen otro cobro (R34). Uno `sin_respuesta` y sin referencia nunca se le
 * enseñó a nadie (pregunta 7): no detiene, pero tampoco se da por muerto; `seguimiento` y «revisar» (T10) siguen por él.
 */
export const enElBanco = (now: Date) => and(enSeguimiento(now), or(isNotNull(payment.providerRef), eq(payment.gatewayState, 'en_proceso')));

/** La hora de venta más vieja que `seguimiento` todavía sigue: el límite de `enSeguimiento` y de `fueraDeSeguimiento`. */
const limiteDeSeguimiento = (now: Date) => new Date(now.getTime() - SEGUIR_HASTA_MS);

/**
 * Lo contrario de `enSeguimiento` para la hora de una venta: ya pasaron sus 24 h (`expires_at <=` el límite) y `seguimiento`
 * no la sigue. Una venta sin `expires_at` (la de caja) tampoco la sigue: su `gt` no la toma. Lo usa `revisarCompra` (T10).
 */
export const fueraDeSeguimiento = (expiresAt: Date | null, now: Date): boolean => expiresAt === null || expiresAt.getTime() <= limiteDeSeguimiento(now).getTime();

/**
 * `seguimiento` (spec 3b, §6.6): todo pago `vencido` marcado `en_proceso` o `sin_respuesta` (no solo el último de su venta,
 * decisión 14), cada 10 minutos hasta 24 horas desde la hora de su venta. Se consulta con `consultarVencido` (decisión 15):
 * lo pagado lo aplica, un cobro vivo lo cancela allá y lo que la pasarela no confirma lo deja marcado. Pasadas las 24 horas
 * ya no se pregunta ni se crea nada en «Por revisar»: un pago tardío llega por su aviso (spec 3 §7). Al primer
 * `sin_respuesta` la vuelta corta (decisión 18, como el plan): los demás guardan su `checked_at` viejo y su marca, y van
 * primeros en la vuelta siguiente; el que no contestó queda con la hora de ahora y pasa al final del orden. Uno que nunca se
 * consultó (`checked_at` nulo: así lo deja `cancelarCobroDe`) va antes que todos: el ASC de Postgres pone los nulos al final,
 * y con 10 o más que nunca contestan siempre habría uno que tocara delante de él (revisión de N2, segunda vuelta).
 */
async function seguirCobros(db: Db, now: Date, corte: Corte): Promise<number> {
  const filas = await db
    .select({ id: payment.id, provider: payment.provider })
    .from(payment)
    .innerJoin(sale, eq(sale.id, payment.saleId))
    .where(
      and(
        enSeguimiento(now),
        or(isNull(payment.checkedAt), lte(payment.checkedAt, new Date(now.getTime() - SEGUIR_CADA_MS))),
        // Como en `vencer` y `lugares`: una consulta pagada que no se pudo aplicar (su fila `consulta:<pagoId>` sin
        // `processed_at`) la vuelve a aplicar el paso `avisos`, con sus esperas. Su `checked_at` no avanza (`consultarPago`
        // no lo anota cuando dice pagado): sin esto se pediría y se aplicaría cada minuto (revisión de N2).
        sql`not exists (select 1 from "gateway_event" g where g.event_id = 'consulta:' || ${payment.id}::text and g.processed_at is null)`,
      ),
    )
    .orderBy(sql`${payment.checkedAt} asc nulls first`, asc(payment.id))
    .limit(TOPE_POR_VUELTA);
  let preguntados = 0;
  for (const p of filas) {
    try {
      const conductor = conductorDe(db, p.provider as Provider);
      if (!conductor) continue; // sin conductor no se pregunta; lo anotado se queda y la ventana de 24 h sigue corriendo
      const r = await consultarVencido(db, p.id, now, { conductor });
      if (!r) continue;
      if (r.tipo === 'sin_confirmar') {
        // `en_proceso`: contestó. `sin_respuesta`: no contestó a la consulta o a la cancelación; no se insiste en esta vuelta.
        // También corta un vencido vivo sin referencia propia ni hallada: `consultarPago` lo deja `sin_respuesta` y
        // `cancelarCobroDe` da false sin anotar (revisión de K2, cuarta vuelta). Su `checked_at` ya es el de ahora (lo anotó
        // `consultarPago`) y va al final: la rueda sigue la hora de la última consulta, con los nulos primero, así que con N
        // cobros que nunca contestan a cada uno le vuelve a tocar cada 10 minutos, o cada N si son más de 10. Hoy casi no
        // pasa: los dos conductores traen referencia con `pendiente`.
        const [f] = await db.select({ gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, p.id));
        if (f?.gatewayState === 'sin_respuesta') break;
      }
      preguntados++;
    } catch (e) {
      // La base, no la pasarela (`consultarVencido` no lanza por la pasarela).
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
      console.error('[pagos] no se pudo seguir el cobro', e);
    }
  }
  return preguntados;
}

/**
 * `sin_referencia`: pagos pendientes sin `provider_ref` (spec §7): la transacción que la anota se cayó, o la pasarela no
 * contestó. Se vuelve a pedir con la misma clave (el id del pago) y la misma dirección; pasada la ventana de la clave,
 * `pedirCobro` primero busca el cobro (E4). No mientras su alumna tenga un pago vencido sin confirmar en otra compra en línea
 * sin pagar o en esta misma, si pudo pagarse (`enElBanco`, R34): no se abre otro cobro hasta que se aclare.
 */
async function pagosSinReferencia(db: Db, now: Date, corte: Corte): Promise<number> {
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
        sql`not exists (select 1 from "payment" p2 join "sale" s2 on s2.id = p2.sale_id where (s2.id = ${sale.id} or (s2.student_id = ${sale.studentId} and s2.channel = 'en_linea' and s2.status in ('abierta', 'vencida', 'cancelada'))) and p2.status = 'vencido' and p2.gateway_state in ('en_proceso', 'sin_respuesta') and (p2.provider_ref is not null or p2.gateway_state = 'en_proceso') and p2.provider is not null and s2.expires_at > ${limiteDeSeguimiento(now).toISOString()}::timestamptz)`,
      ),
    )
    .orderBy(asc(payment.createdAt), asc(payment.id))
    .limit(TOPE_POR_VUELTA);
  let pedidos = 0;
  for (const p of pagos) {
    try {
      if (await pedirCobro(db, p.id, now, { volverA: direccionDeCompra(p.saleId) })) pedidos++;
    } catch (e) {
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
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
async function reembolsosPendientes(db: Db, now: Date, corte: Corte): Promise<number> {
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
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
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
async function avisosPendientes(db: Db, now: Date, corte: Corte): Promise<number> {
  const nuevos = await db
    .select({ id: gatewayEvent.id })
    .from(gatewayEvent)
    .where(and(isNull(gatewayEvent.processedAt), isNull(gatewayEvent.result), lte(gatewayEvent.receivedAt, new Date(now.getTime() - AVISO_NUEVO_MIN * MIN))))
    // Un `otro` (el `charge.paid` que espera a la pasarela hasta 24 h) solo vigila: nunca va delante de lo que entrega.
    .orderBy(sql`${gatewayEvent.type} = 'otro'`, asc(gatewayEvent.receivedAt), asc(gatewayEvent.id))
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
      if (esPasajera(e)) {
        corte.hubo = true;
        break;
      }
      console.error('[pagos] no se pudo volver a aplicar el aviso', e);
    }
  }
  return intentados;
}

/**
 * `recibos` (spec 3b §8, H5; T7): el correo del recibo de cada venta en línea pagada, una sola vez. El pie del estudio y la
 * dirección de los logos se leen una vez por vuelta. Cuenta los que se intentaron (salieran o no, como `avisos`); los que
 * fallan los reintenta `mandarRecibosPendientes` a su hora.
 */
async function mandarRecibos(db: Db, now: Date): Promise<number> {
  const base = { footer: await loadEmailFooter(db), assetsBase: emailAssetsBase() };
  const { mandados, fallidos } = await mandarRecibosPendientes(db, now, { armar: armarCorreoRecibo(base) });
  return mandados + fallidos;
}

/** Corre los pasos del reloj de pagos. Un paso que falla queda en −1 y los demás siguen. */
export async function runPagosTick(db: Db, now: Date): Promise<Record<string, number>> {
  const corte: Corte = { hubo: false };
  const steps: [string, () => Promise<number>][] = [
    ['vencer', () => vencerVentas(db, now, corte)],
    ['lugares', () => lugaresVencidos(db, now, corte)],
    ['sin_referencia', () => pagosSinReferencia(db, now, corte)],
    ['reembolsos', () => reembolsosPendientes(db, now, corte)],
    ['avisos', () => avisosPendientes(db, now, corte)],
    ['seguimiento', () => seguirCobros(db, now, corte)],
    ['recibos', () => mandarRecibos(db, now)],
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
  if (corte.hubo) console.error('[pagos] una vuelta del reloj se cortó por una falla pasajera: lo que falta va en la siguiente');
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
