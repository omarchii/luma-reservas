import { and, desc, eq, exists, gt, gte, inArray, ne, not, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { payment, receipt, refund, sale, saleLine, type SaleChannel } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { enFila } from '@/lib/booking/decide';
import { studioDate } from '@/lib/booking/time';
import { formatoFolio } from '@/lib/dinero/folio';
import { leerRecibo } from '@/lib/dinero/recibo';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { estadoDeCompra } from './estado';
import { otraSinEntregar, otrasComprasPagadas } from './otra-compra';

/*
 * Pagos y recibos de la alumna (spec 3b §8). Solo del servidor: la lista y el recibo los pinta su hueco (H4), y la ruta del
 * PDF también es suya. Devuelve claves de estado, nunca textos.
 */

export type ReciboEnLista = {
  saleId: string;
  /** null: «confirmando», aún sin recibo (cambios al contrato, 8), y «cobrado de más» o «en revisión», que no tienen recibo (abren su compra). */
  folio: string | null;
  fecha: string;
  paquete: string;
  totalCents: number;
  /**
   * `cobrado_de_mas` (R15, DIBUJO-r): la compra que canceló al empezar otra y cuyo pago sí se cobró (venta cerrada con un
   * pago `pagado` y `excess`). Sin recibo: al tocarla abre su compra (`/compra/<saleId>`), como «confirmando».
   * `en_revision` (DIBUJO-u): la misma, mientras su otra compra está pagada y sin entregar (`VistaCompra.enRevision`).
   */
  estado: 'vigente' | 'en_espera' | 'terminado' | 'vencido' | 'anulado' | 'sin_entregar' | 'confirmando' | 'cobrado_de_mas' | 'en_revision';
  quedanClases: number | null;
  devueltoCents: number;
  /** Lo cobrado de más en esa venta (sus pagos `pagado` con `excess`); 0 en las demás. */
  deMasCents: number;
  /** Por dónde se compró (en computadora: «en línea» o «en el estudio»; T11). */
  canal: CanalRecibo;
};
export type CanalRecibo = 'en_linea' | 'estudio';
/** Por canal de la venta; exhaustivo: un canal nuevo no compila hasta decir cómo sale. */
function canalDe(channel: SaleChannel): CanalRecibo {
  switch (channel) {
    case 'caja':
      return 'estudio';
    case 'en_linea':
      return 'en_linea';
    case 'link':
      // El link de pago (3f; hoy no existe ninguno) se paga en línea por la pasarela. Provisional: revisarlo cuando se
      // diseñe el 3f.
      return 'en_linea';
  }
}
/** Una venta sin recibo solo puede estar «confirmando» mientras dura el seguimiento (24 h, N2), más una hora. */
const VENTA_CONFIRMANDO_MS = 25 * 3_600_000;

/**
 * Spec 3b, §8: sus recibos, de cualquier canal, del más nuevo al más viejo; sin cortesías ni ventas en $0. Una compra que se
 * está confirmando (aún sin recibo) va hasta arriba, antes que todas (revisión del plan, hallazgo 37). Consultas fijas, no
 * una por venta.
 */
export async function recibosDeAlumna(db: DbOrTx, studentId: string, now: Date): Promise<ReciboEnLista[]> {
  const hoy = studioDate(now);
  const ventas = await db
    .select()
    .from(sale)
    .where(and(eq(sale.studentId, studentId), eq(sale.cortesia, false), gt(sale.totalCents, 0)))
    .orderBy(desc(sale.createdAt), desc(sale.id));
  if (ventas.length === 0) return [];
  const ids = ventas.map((v) => v.id);
  // El folio más nuevo primero: una venta corregida en caja (3c) tiene varios, y sin uno vigente vale el último.
  const recibos = await db.select().from(receipt).where(and(inArray(receipt.saleId, ids), eq(receipt.kind, 'pago'))).orderBy(desc(receipt.number));
  const lineas = await db.select().from(saleLine).where(inArray(saleLine.saleId, ids));
  const devoluciones = await db.select().from(refund).where(and(inArray(refund.saleId, ids), eq(refund.status, 'hecho')));
  const pagos = await db.select().from(payment).where(inArray(payment.saleId, ids));
  const rehechas = ventas.flatMap((v) => (v.replacedBy ? [v.replacedBy] : []));
  const duenas = new Map(
    rehechas.length ? (await db.select({ id: sale.id, studentId: sale.studentId }).from(sale).where(inArray(sale.id, rehechas))).map((s) => [s.id, s.studentId]) : [],
  );
  const paquetes = new Map((await loadPackages(db, studentId, { conAnulados: true })).map((p) => [p.id, p]));

  // La otra compra de cada una de las cobradas de más (una sola consulta para todas; ninguna si no hay).
  const cobradas = new Set(pagos.filter((p) => p.status === 'pagado' && p.excess).map((p) => p.saleId));
  const otras = await otrasComprasPagadas(db, ventas.filter((v) => cobradas.has(v.id)));

  const confirmando: ReciboEnLista[] = [];
  const out: ReciboEnLista[] = [];
  for (const v of ventas) {
    const linea = lineas.find((l) => l.saleId === v.id);
    const r = recibos.find((x) => x.saleId === v.id && x.status !== 'sustituido') ?? recibos.find((x) => x.saleId === v.id);
    const devueltoCents = devoluciones.filter((d) => d.saleId === v.id).reduce((s, d) => s + d.amountCents, 0);
    const paquete = linea?.name ?? '';
    const deLaVenta = pagos.filter((p) => p.saleId === v.id);
    const deMasCents = deLaVenta.filter((p) => p.status === 'pagado' && p.excess).reduce((s, p) => s + p.amountCents, 0);
    if (!r) {
      const cerrada = v.status === 'vencida' || v.status === 'cancelada';
      // La cobrada de más (R15) no tiene recibo y no se va a las 25 horas: se queda en la lista, en su fecha (DIBUJO-r).
      if (now.getTime() - v.createdAt.getTime() > VENTA_CONFIRMANDO_MS && !(cerrada && deMasCents > 0)) continue;
      // `estadoDeCompra` (G2) mira el último pago de la venta y también un pago anterior vencido en el aire
      // (`pagoEnElAire`, abierta o cerrada, como `leer.ts`; F1 y R35) y lo cobrado de más (`pagadoDeMasCents`, R15); para saber si se está
      // confirmando o se cobró de más no hacen falta el lugar, la fila ni los rechazos (los dos van antes en la tabla).
      const ultimo = [...deLaVenta].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
      const pagoEnElAire =
        (cerrada || v.status === 'abierta') && deLaVenta.some((p) => p.status === 'vencido' && (p.gatewayState === 'en_proceso' || p.gatewayState === 'sin_respuesta'));
      const vista = estadoDeCompra(
        {
          venta: { status: v.status, classId: v.classId, paidAt: v.paidAt },
          pago: ultimo && { status: ultimo.status, providerRef: ultimo.providerRef, gatewayState: ultimo.gatewayState, failureCode: ultimo.failureCode },
          lugar: null,
          deliveryIssue: null,
          rechazosUltimaHora: 0,
          vuelveDePagar: false,
          claseConLugar: false,
          ofertaViva: false,
          tieneReserva: false,
          claseMovida: false,
          pagoEnElAire,
          pagadoDeMasCents: cerrada ? deMasCents : 0,
          devueltoDeMasCents: cerrada ? devueltoCents : 0,
          otraSinEntregar: otraSinEntregar(otras.get(v.id)),
        },
        now,
      );
      // La cobrada de más va con las demás, en su fecha: debajo de la compra que sí se pagó (se empezó después; DIBUJO-r, 5).
      if (vista.estado === 'cobrada_de_mas') {
        out.push({
          saleId: v.id, folio: null, fecha: studioDate(v.createdAt), paquete, totalCents: v.totalCents, estado: vista.enRevision ? 'en_revision' : 'cobrado_de_mas', quedanClases: null, devueltoCents, deMasCents, canal: canalDe(v.channel),
        });
        continue;
      }
      if (vista.estado !== 'confirmando') continue;
      confirmando.push({
        saleId: v.id, folio: null, fecha: studioDate(v.createdAt), paquete, totalCents: v.totalCents, estado: 'confirmando', quedanClases: null, devueltoCents, deMasCents, canal: canalDe(v.channel),
      });
      continue;
    }
    // Rehecha para ella misma: la nueva ocupa su lugar en la lista. Rehecha para otra alumna: a ella le sale anulada.
    if (r.status === 'sustituido' && v.replacedBy && duenas.get(v.replacedBy) === studentId) continue;
    const pkg = linea?.packageId ? paquetes.get(linea.packageId) : undefined;
    const estado: ReciboEnLista['estado'] =
      v.status === 'anulada' || r.status !== 'vigente' || pkg?.anulado
        ? 'anulado'
        : !pkg
          ? linea?.deliveryIssue
            ? 'sin_entregar'
            : 'anulado'
          : pkg.classes !== null && pkg.balance <= 0
            ? 'terminado' // «Terminado» gana a «Vencido»: sin clases por usar, ya no importa que haya vencido
            : pkg.expiresOn < hoy
              ? 'vencido'
              : enFila(pkg, hoy)
                ? 'en_espera'
                : 'vigente';
    const quedanClases = pkg && pkg.classes !== null && estado !== 'anulado' ? Math.max(pkg.balance, 0) : null;
    // El día de la venta, como lo dice su recibo (`emitirReciboPagoTx`): el de una corrección se emite otro día (3c).
    out.push({
      saleId: v.id, folio: formatoFolio(r.prefix, r.number), fecha: studioDate(v.paidAt ?? r.issuedAt), paquete, totalCents: v.totalCents, estado, quedanClases, devueltoCents, deMasCents, canal: canalDe(v.channel),
    });
  }
  // Spec 3b §8 (contrato N3): la que se está confirmando, hasta arriba.
  return [...confirmando, ...out];
}

/**
 * ¿Le sale algún renglón «en línea» en Pagos y recibos? Lo mismo que `recibosDeAlumna(…).some((r) => r.canal === 'en_linea')`
 * (Tu cuenta enseña la entrada con «Cobrar en línea» apagado si lo hay; D1), sin armar la lista entera:
 * 1. Una venta suya en línea (no cortesía, de más de $0) con recibo de pago siempre sale, salvo la rehecha para ella misma
 *    (ahí sale la nueva, de caja). Basta una consulta `exists`.
 * 2. Las que no tienen recibo solo salen como «confirmando» (hasta 25 horas) o «cobrado de más» (cerrada, con un pago `pagado`
 *    de más). Esas las decide `estadoDeCompra`: solo si hay alguna que pueda serlo se arma la lista para saberlo.
 */
export async function tieneRecibosEnLinea(db: DbOrTx, studentId: string, now: Date): Promise<boolean> {
  const suyaEnLinea = and(eq(sale.studentId, studentId), eq(sale.cortesia, false), gt(sale.totalCents, 0), ne(sale.channel, 'caja'));
  const nueva = alias(sale, 'venta_nueva');
  const conRecibo = db
    .select({ x: sql`1` })
    .from(receipt)
    .where(and(eq(receipt.saleId, sale.id), eq(receipt.kind, 'pago')));
  const rehechaParaElla = db
    .select({ x: sql`1` })
    .from(nueva)
    .where(and(eq(nueva.id, sale.replacedBy), eq(nueva.studentId, studentId)));
  const reciboQueSale = db
    .select({ x: sql`1` })
    .from(receipt)
    .where(and(eq(receipt.saleId, sale.id), eq(receipt.kind, 'pago'), not(and(eq(receipt.status, 'sustituido'), exists(rehechaParaElla))!)));
  const [conRenglon] = await db.select({ id: sale.id }).from(sale).where(and(suyaEnLinea, exists(reciboQueSale))).limit(1);
  if (conRenglon) return true;
  const deMas = db
    .select({ x: sql`1` })
    .from(payment)
    .where(and(eq(payment.saleId, sale.id), eq(payment.status, 'pagado'), eq(payment.excess, true)));
  const [quizas] = await db
    .select({ id: sale.id })
    .from(sale)
    .where(and(suyaEnLinea, not(exists(conRecibo)), or(gte(sale.createdAt, new Date(now.getTime() - VENTA_CONFIRMANDO_MS)), exists(deMas))))
    .limit(1);
  if (!quizas) return false;
  return (await recibosDeAlumna(db, studentId, now)).some((r) => r.canal === 'en_linea');
}

export type ReciboParaAlumna = {
  saleId: string;
  estado: 'vigente' | 'cancelado';
  snapshot: ReciboSnapshot | null;
  sustituidoPor: string | null;
  devoluciones: ReciboSnapshot[];
  /**
   * La hora en que dimos por hecha cada devolución de `devoluciones`, en el mismo orden («5 ago 2026, 10:15 AM»):
   * `refund.done_at` (de donde sale el día de su foto), no la hora que dé la pasarela (salvo la hecha por fuera, `anotarDevueltoFuera`, que sí lleva la de allá). Sin ella (null) no se inventa otra:
   * el recibo dice solo el día. Las piezas solo la escriben si cae en el día de la foto.
   */
  devolucionesEmitido: (Date | null)[];
  /**
   * La hora del recibo («30 nov 2026, 9:12 AM»; la foto solo guarda el día): la del cobro (`sale.paid_at`, de donde sale el
   * día de la foto) y, sin ella, la de emisión (`issued_at`, que por la pasarela es la del aviso y puede caer en otro día).
   * Las piezas solo la escriben si cae en el día de la foto (`horaDelRecibo`).
   */
  emitido: Date;
  /**
   * «Vigencia · 30 días» (T5, paso 1): de la copia del paquete en el renglón de la venta (`sale_line.validity_days`, la que
   * entrega `entregarVentaTx`), nunca con la fecha de hoy. null: la venta no tiene renglón (el recibo no dice vigencia).
   */
  vigenciaDias: number | null;
  /** Las clases del mismo renglón (`sale_line.classes`; null: Ilimitado o sin renglón): «Paquete de 12 clases» del PDF (R16). */
  clases: number | null;
  /** El folio del recibo que este reemplazó (una venta rehecha para ella misma; «Reemplaza al recibo R-…»); null si no. */
  reemplazaA: string | null;
};

/** Lo que lleva el PDF de un recibo vigente (`recibo-respuesta.ts`): lo mismo para la alumna y para el equipo. */
export type ReciboParaPdf = Pick<ReciboParaAlumna, 'devoluciones' | 'emitido' | 'vigenciaDias' | 'clases' | 'reemplazaA'> & { snapshot: ReciboSnapshot };

type VentaDelRecibo = { id: string; studentId: string | null; replacedBy: string | null; paidAt: Date | null };
const VENTA_DEL_RECIBO = { id: sale.id, studentId: sale.studentId, replacedBy: sale.replacedBy, paidAt: sale.paidAt };

/**
 * Spec 3b, §8: un recibo suyo, con sus comprobantes de devolución. El de otra alumna, o uno que no existe: null, y la página
 * da 404. Uno sustituido dice cuál lo reemplazó solo si la venta nueva es de la misma alumna; si no, `cancelado` y nada más.
 */
export async function reciboDeAlumna(db: DbOrTx, studentId: string, saleId: string): Promise<ReciboParaAlumna | null> {
  const [v] = await db.select(VENTA_DEL_RECIBO).from(sale).where(and(eq(sale.id, saleId), eq(sale.studentId, studentId)));
  return v ? leerReciboDe(db, v) : null;
}

/**
 * El recibo vigente de cualquier venta (también de caja o sin alumna), con lo mismo que lleva el de la alumna: solo para el
 * equipo («Ver la venta», T8). Quien llama ya revisó `caja.ingresos`. null: la venta no existe o no tiene recibo vigente.
 */
export async function reciboDeVenta(db: DbOrTx, saleId: string): Promise<ReciboParaPdf | null> {
  const [v] = await db.select(VENTA_DEL_RECIBO).from(sale).where(eq(sale.id, saleId));
  const r = v ? await leerReciboDe(db, v, { soloVigente: true }) : null;
  return r?.snapshot ? { ...r, snapshot: r.snapshot } : null;
}

/** El recibo de una venta ya leída (el último; con `soloVigente`, el vigente o ninguno). De quién es lo revisa quien llama. */
async function leerReciboDe(db: DbOrTx, v: VentaDelRecibo, opts: { soloVigente?: boolean } = {}): Promise<ReciboParaAlumna | null> {
  const saleId = v.id;
  const [r] = await db
    .select({ id: receipt.id, status: receipt.status, snapshot: receipt.snapshot, issuedAt: receipt.issuedAt })
    .from(receipt)
    .where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago'), opts.soloVigente ? eq(receipt.status, 'vigente') : undefined))
    .orderBy(desc(receipt.issuedAt), desc(receipt.number))
    .limit(1);
  if (!r) return null;
  // Solo los «D-» vigentes: uno cancelado es una devolución revertida (`reembolso.revertido`), que no se hizo.
  const devs = await db
    .select({ snapshot: receipt.snapshot, issuedAt: receipt.issuedAt, doneAt: refund.doneAt })
    .from(receipt)
    .innerJoin(refund, eq(refund.id, receipt.refundId))
    .where(and(eq(refund.saleId, saleId), eq(receipt.kind, 'devolucion'), eq(receipt.status, 'vigente')))
    .orderBy(receipt.issuedAt);
  let sustituidoPor: string | null = null;
  if (r.status === 'sustituido' && v.replacedBy) {
    const [nueva] = await db.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, v.replacedBy));
    sustituidoPor = v.studentId && nueva?.studentId === v.studentId ? v.replacedBy : null;
  }
  // Sustituido a nombre de otra alumna: «Este recibo se canceló.» y nada más (spec §8), así que sin la foto.
  const sinDatos = r.status === 'sustituido' && sustituidoPor === null;
  const [linea] = await db.select({ dias: saleLine.validityDays, clases: saleLine.classes }).from(saleLine).where(eq(saleLine.saleId, saleId)).orderBy(saleLine.position).limit(1);
  // El recibo que éste reemplazó, solo si su venta también es de ella (rehecha a nombre de otra, no se dice de quién era).
  // Sin alumna, solo si es de la misma venta: de otra no se sabe si era de la misma persona.
  const [viejo] = await db
    .select({ prefix: receipt.prefix, number: receipt.number })
    .from(receipt)
    .innerJoin(sale, eq(sale.id, receipt.saleId))
    .where(and(eq(receipt.replacedBy, r.id), eq(receipt.kind, 'pago'), v.studentId ? eq(sale.studentId, v.studentId) : eq(sale.id, saleId)))
    .limit(1);
  return {
    saleId,
    emitido: v.paidAt ?? r.issuedAt,
    vigenciaDias: sinDatos ? null : (linea?.dias ?? null),
    clases: sinDatos ? null : (linea?.clases ?? null),
    reemplazaA: viejo ? formatoFolio(viejo.prefix, viejo.number) : null,
    estado: r.status === 'vigente' ? 'vigente' : 'cancelado',
    snapshot: sinDatos ? null : leerRecibo(r.snapshot),
    sustituidoPor,
    devoluciones: sinDatos ? [] : devs.map((d) => leerRecibo(d.snapshot)),
    devolucionesEmitido: sinDatos ? [] : devs.map((d) => d.doneAt),
  };
}
