import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import {
  gatewayEvent,
  moneyReview,
  payment,
  refund,
  sale,
  saleLine,
  student,
  type EventType,
  type PaymentMethod,
  type PaymentStatus,
  type RefundStatus,
  type Provider,
  type ReviewKind,
  type SaleStatus,
} from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { dineroDeVenta, type DineroDeVenta } from '@/lib/dinero/disponible';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { formatMXN } from '@/lib/formato-dinero';
import { conductorDe } from '@/lib/pagos/conductores';
import { consultaGuardada } from '@/lib/pagos/tipos';
import { isUuid, sinTextoVisible } from '@/lib/validation';

/*
 * «Por revisar» (spec del dinero, §7; decisión 10; B2, B3, B5, I8): el dinero que no se pudo anotar como una venta
 * normal. Cada cosa es una fila de `money_review` que nace en la misma transacción que su causa y no sale sola: sale
 * cuando Gerencia la marca «Ya lo revisé» (E1b). La pantalla llega con el 3b.
 */

/** Lo que causa una cosa de «Por revisar» (spec §7, la tabla). */
export type Causa =
  | { kind: 'aviso_no_cuadra' | 'aviso_error'; gatewayEventId: string }
  | { kind: 'pago_de_mas'; paymentId: string; saleId: string }
  | { kind: 'sin_entregar'; saleLineId: string; saleId: string }
  | { kind: 'reembolso_fallido' | 'reembolso_sin_respuesta'; refundId: string; saleId: string };

/** La fila de la causa: `cause_id` es la columna de su causa según `kind` (el CHECK de A1 lo exige). */
function filaDe(c: Causa) {
  switch (c.kind) {
    case 'aviso_no_cuadra':
    case 'aviso_error':
      return { kind: c.kind, causeId: c.gatewayEventId, gatewayEventId: c.gatewayEventId };
    case 'pago_de_mas':
      return { kind: c.kind, causeId: c.paymentId, paymentId: c.paymentId, saleId: c.saleId };
    case 'sin_entregar':
      return { kind: c.kind, causeId: c.saleLineId, saleLineId: c.saleLineId, saleId: c.saleId };
    case 'reembolso_fallido':
    case 'reembolso_sin_respuesta':
      return { kind: c.kind, causeId: c.refundId, refundId: c.refundId, saleId: c.saleId };
  }
}

/**
 * Anota una cosa en «Por revisar», en la transacción de su causa. La misma causa todavía sin revisar no se repite
 * (único parcial de A1 sobre `kind` y `cause_id`): `on conflict do nothing`. true si la anotó; false si ya estaba
 * (quien escribe su frase de bitácora solo la escribe con true).
 */
export async function aRevisarTx(tx: Tx, causa: Causa): Promise<boolean> {
  // Atado al único parcial: otro único que se sume después no se traga en silencio, sino que lanza.
  const filas = await tx
    .insert(moneyReview)
    .values(filaDe(causa))
    .onConflictDoNothing({ target: [moneyReview.kind, moneyReview.causeId], where: isNull(moneyReview.reviewedAt) })
    .returning({ id: moneyReview.id });
  return filas.length > 0;
}

/** Una cosa de «Por revisar» con cómo está hoy su dinero (spec §7: «para saber cuándo ya se resolvió»). */
export type CosaPorRevisar = {
  id: string;
  kind: ReviewKind;
  createdAt: Date;
  /** La venta de la causa (en un aviso, la de su pago o su reembolso; null si el aviso no los encontró). */
  venta: {
    id: string;
    status: SaleStatus;
    totalCents: number;
    alumna: { id: string; nombre: string } | null;
    disponibleCents: number;
    /**
     * Anulada: todo lo disponible (B3). Un reembolso que no salió: su monto menos lo que ya lo vuelve a pedir (sus
     * reintentos que no fallaron), sin pasar de lo disponible. Lo demás: lo que pasa de su total.
     */
    porDevolverCents: number;
    /** La venta tiene otro reembolso `pendiente` (no el de esta cosa): el dinero ya se está devolviendo. */
    reembolsoPendiente: boolean;
  } | null;
  pago: { id: string; montoCents: number; method: PaymentMethod; status: PaymentStatus; referencia: string | null; excess: boolean } | null;
  renglon: { id: string; nombre: string; problema: string | null } | null;
  /** Con el reembolso que lo vuelve a pedir (`retry_of`), el más nuevo. */
  reembolso: { id: string; montoCents: number; status: RefundStatus; referencia: string | null; reintento: { id: string; status: RefundStatus } | null } | null;
  aviso: {
    id: string;
    /** El id del aviso en la pasarela (`event_id`; `consulta:<pagoId>` en una consulta del reloj): para buscarlo allá. */
    eventoId: string;
    tipo: EventType;
    result: 'aplicado' | 'ignorado' | 'no_cuadra' | 'error' | null;
    /** El reloj ya lo pudo aplicar (un aviso en `error` que se arregló solo). */
    aplicado: boolean;
    nota: string | null;
    intentos: number;
    recibido: Date;
    /** La referencia y el monto que trae el aviso (de `raw`, como lo lee su conductor); null si ya no se puede leer. */
    referencia: string | null;
    montoCents: number | null;
  } | null;
};

const ids = (xs: (string | null)[]): string[] => [...new Set(xs.filter((x): x is string => x !== null))];
const porId = <T extends { id: string }>(xs: T[]): Map<string, T> => new Map(xs.map((x) => [x.id, x]));
/** Una consulta con `in (…)`, sin ir a la base si no hay ids. */
async function traer<T>(xs: string[], q: (xs: string[]) => PromiseLike<T[]>): Promise<T[]> {
  return xs.length ? await q(xs) : [];
}

/**
 * La referencia y el monto que trae un aviso guardado: los de la consulta del reloj (`consultaGuardada`, E3) o los que
 * lee su conductor de `raw`. Sin conductor, o si ya no se puede leer: null (no lanza: es solo para que Gerencia lo busque).
 */
function datosDelAviso(db: DbOrTx, a: { provider: string; eventId: string; raw: unknown }): { referencia: string | null; montoCents: number | null } {
  try {
    const aviso = consultaGuardada(a.eventId, a.raw) ?? conductorDe(db, a.provider as Provider)?.traducirAviso(a.raw);
    return { referencia: aviso?.referencia ?? null, montoCents: aviso?.montoCents ?? null };
  } catch {
    return { referencia: null, montoCents: null };
  }
}

/**
 * Lo que falta revisar, de lo más viejo a lo más nuevo (spec §7, «Por revisar»). Pide `caja.ingresos`. Junto a cada
 * cosa, cómo está hoy el dinero de su venta (`dineroDeVenta`, la misma cuenta que la revisión diferida de A2).
 */
export async function porRevisar(db: Db, e: Equipo): Promise<CosaPorRevisar[]> {
  puede(e, 'caja.ingresos');
  // Una sola lectura (repeatable read, sin escribir): cada fila y el dinero de su venta salen de la misma foto de la base.
  return db.transaction((tx) => leerPorRevisar(tx), { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

/**
 * Cuántas cosas esperan «Ya lo revisé» (el aviso del Inicio, H7; spec 3b §9). El mismo filtro que `porRevisar` (sin
 * `reviewed_at`) y el mismo permiso (`caja.ingresos`): quien no lo tiene ve 0, no un error.
 */
export async function cuantasPorRevisar(db: DbOrTx, e: Equipo): Promise<number> {
  if (!e.permissions.has('caja.ingresos')) return 0;
  const [{ n }] = await db.select({ n: count() }).from(moneyReview).where(isNull(moneyReview.reviewedAt));
  return n;
}

async function leerPorRevisar(tx: Tx): Promise<CosaPorRevisar[]> {
  const filas = await tx.select().from(moneyReview).where(isNull(moneyReview.reviewedAt)).orderBy(asc(moneyReview.createdAt), asc(moneyReview.id));
  if (filas.length === 0) return [];

  const avisos = porId(await traer(ids(filas.map((f) => f.gatewayEventId)), (x) => tx.select().from(gatewayEvent).where(inArray(gatewayEvent.id, x))));
  const pagos = porId(
    await traer(ids([...filas.map((f) => f.paymentId), ...[...avisos.values()].map((a) => a.paymentId)]), (x) =>
      tx.select().from(payment).where(inArray(payment.id, x)),
    ),
  );
  const reembolsos = porId(
    await traer(ids([...filas.map((f) => f.refundId), ...[...avisos.values()].map((a) => a.refundId)]), (x) =>
      tx.select().from(refund).where(inArray(refund.id, x)),
    ),
  );
  const renglones = porId(await traer(ids(filas.map((f) => f.saleLineId)), (x) => tx.select().from(saleLine).where(inArray(saleLine.id, x))));
  const ventaIds = ids([...filas.map((f) => f.saleId), ...[...pagos.values()].map((p) => p.saleId), ...[...reembolsos.values()].map((r) => r.saleId)]);
  const ventas = porId(
    await traer(ventaIds, (x) =>
      tx
        .select({ id: sale.id, status: sale.status, totalCents: sale.totalCents, studentId: sale.studentId, nombre: student.name, apellido: student.lastName })
        .from(sale)
        .leftJoin(student, eq(student.id, sale.studentId))
        .where(inArray(sale.id, x)),
    ),
  );
  // Los reembolsos `pendiente` de cada venta: «otro reembolso pendiente» no cuenta el de la cosa misma.
  const pendientesDe = new Map<string, string[]>();
  for (const r of await traer(ventaIds, (x) =>
    tx.select({ id: refund.id, saleId: refund.saleId }).from(refund).where(and(inArray(refund.saleId, x), eq(refund.status, 'pendiente'))),
  )) {
    pendientesDe.set(r.saleId, [...(pendientesDe.get(r.saleId) ?? []), r.id]);
  }
  const reintentos = new Map<string, { id: string; status: RefundStatus }>();
  const yaPedido = new Map<string, number>(); // lo que ya vuelven a pedir los reintentos que no fallaron, por reembolso
  const pedidosOtraVez = await traer([...reembolsos.keys()], (x) =>
    tx
      .select({ id: refund.id, status: refund.status, retryOf: refund.retryOf, amountCents: refund.amountCents })
      .from(refund)
      .where(inArray(refund.retryOf, x))
      .orderBy(asc(refund.createdAt), asc(refund.id)),
  );
  for (const r of pedidosOtraVez) {
    if (!r.retryOf) continue;
    reintentos.set(r.retryOf, { id: r.id, status: r.status }); // el más nuevo se queda
    if (r.status !== 'fallido') yaPedido.set(r.retryOf, (yaPedido.get(r.retryOf) ?? 0) + r.amountCents);
  }
  const dinero = new Map<string, DineroDeVenta>();
  for (const id of ventaIds) dinero.set(id, await dineroDeVenta(tx, id));

  return filas.map((f) => {
    const a = f.gatewayEventId ? avisos.get(f.gatewayEventId) : undefined;
    const p = pagos.get(f.paymentId ?? a?.paymentId ?? '');
    const r = reembolsos.get(f.refundId ?? a?.refundId ?? '');
    const l = f.saleLineId ? renglones.get(f.saleLineId) : undefined;
    const v = ventas.get(f.saleId ?? p?.saleId ?? r?.saleId ?? '');
    const d = v ? dinero.get(v.id) : undefined;
    const porDevolver = (venta: NonNullable<typeof v>, dd: DineroDeVenta): number => {
      if (venta.status === 'anulada') return dd.disponibleCents;
      // Un reembolso que no salió se le sigue debiendo, menos lo que ya lo vuelve a pedir (revisión del dinero 2, hallazgo 2).
      if (f.kind === 'reembolso_fallido' && r) return Math.max(0, Math.min(dd.disponibleCents, r.amountCents - (yaPedido.get(r.id) ?? 0)));
      return Math.max(0, dd.disponibleCents - venta.totalCents);
    };
    return {
      id: f.id,
      kind: f.kind,
      createdAt: f.createdAt,
      venta:
        v && d
          ? {
              id: v.id,
              status: v.status,
              totalCents: v.totalCents,
              alumna: v.studentId ? { id: v.studentId, nombre: `${v.nombre ?? ''} ${v.apellido ?? ''}`.trim() } : null,
              disponibleCents: d.disponibleCents,
              porDevolverCents: porDevolver(v, d),
              reembolsoPendiente: (pendientesDe.get(v.id) ?? []).some((id) => id !== r?.id),
            }
          : null,
      pago: p ? { id: p.id, montoCents: p.amountCents, method: p.method, status: p.status, referencia: p.providerRef, excess: p.excess } : null,
      renglon: l ? { id: l.id, nombre: l.name, problema: l.deliveryIssue } : null,
      reembolso: r ? { id: r.id, montoCents: r.amountCents, status: r.status, referencia: r.providerRef, reintento: reintentos.get(r.id) ?? null } : null,
      aviso: a
        ? {
            id: a.id,
            eventoId: a.eventId,
            tipo: a.type,
            result: a.result,
            aplicado: a.result === 'aplicado',
            nota: a.note,
            intentos: a.attempts,
            recibido: a.receivedAt,
            ...datosDelAviso(tx, a),
          }
        : null,
    };
  });
}

export const NOTA_MAX = 280;
/** Provisional (decisión 4): Fable lo revisa con la pantalla de «Por revisar» del 3b. */
export const NOTA_VACIA = 'Escribe qué se hizo.';
/** Provisional (decisión 4). */
export const NOTA_LARGA = `Es muy largo. Usa hasta ${NOTA_MAX} letras.`;
const NO_ESTA = 'No encontramos lo que buscas.';

type FilaRevisar = typeof moneyReview.$inferSelect;

/** La frase de la bitácora (spec §15: «Revisó el aviso de la pasarela: …»; las demás, provisionales). */
async function fraseDe(tx: Tx, f: FilaRevisar, nota: string): Promise<string> {
  if (f.kind === 'aviso_no_cuadra' || f.kind === 'aviso_error') return `Revisó el aviso de la pasarela: ${nota}`;
  const [v] = f.saleId
    ? await tx.select({ nombre: student.name, apellido: student.lastName }).from(sale).leftJoin(student, eq(student.id, sale.studentId)).where(eq(sale.id, f.saleId))
    : [];
  const quien = `${v?.nombre ?? ''} ${v?.apellido ?? ''}`.trim();
  if (f.kind === 'pago_de_mas') {
    const [p] = await tx.select({ monto: payment.amountCents }).from(payment).where(eq(payment.id, f.paymentId!));
    return `Revisó un pago de más de ${formatMXN(p.monto)}${quien ? ` de ${quien}` : ''}: ${nota}`;
  }
  if (f.kind === 'sin_entregar') return `Revisó un paquete sin entregar${quien ? ` de ${quien}` : ''}: ${nota}`;
  const [r] = await tx.select({ monto: refund.amountCents }).from(refund).where(eq(refund.id, f.refundId!));
  const a = quien ? ` a ${quien}` : '';
  return f.kind === 'reembolso_fallido'
    ? `Revisó una devolución de ${formatMXN(r.monto)}${a} que no salió: ${nota}`
    : `Revisó una devolución de ${formatMXN(r.monto)}${a} sin respuesta: ${nota}`;
}

/**
 * «Ya lo revisé» (spec §7): pide `caja.reembolsar` (cierra algo de dinero; solo Gerencia, sin permiso nuevo). Se anota
 * una sola vez; la segunda no hace nada. Sobre un aviso en `error` lo cierra (`processed_at`): el reloj ya no lo
 * reintenta, y si después se corrige el programa no vuelve a entregar.
 */
export async function yaLoRevise(db: Db, e: Equipo, input: { id: string; nota: string }, now: Date): Promise<void> {
  const actor = puede(e, 'caja.reembolsar');
  if (!isUuid(input.id)) throw new UserFacingError(NO_ESTA);
  const nota = input.nota.trim();
  if (sinTextoVisible(nota)) throw new UserFacingError(NOTA_VACIA, 'nota');
  if ([...nota].length > NOTA_MAX) throw new UserFacingError(NOTA_LARGA, 'nota');
  await inBookingTx(db, async (tx) => {
    const [vista] = await tx.select({ gatewayEventId: moneyReview.gatewayEventId }).from(moneyReview).where(eq(moneyReview.id, input.id));
    if (!vista) throw new UserFacingError(NO_ESTA);
    // El candado del aviso va antes que todos (spec §9), como en el aviso y en el reloj: así no se cruzan.
    if (vista.gatewayEventId) {
      await tx.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.id, vista.gatewayEventId)).for('no key update');
    }
    const [f] = await tx.select().from(moneyReview).where(eq(moneyReview.id, input.id)).for('no key update');
    if (f.reviewedAt) return;
    if (f.kind === 'aviso_error' && f.gatewayEventId) {
      await tx.update(gatewayEvent).set({ processedAt: now }).where(and(eq(gatewayEvent.id, f.gatewayEventId), isNull(gatewayEvent.processedAt)));
    }
    await tx.update(moneyReview).set({ reviewedBy: actor.id, reviewedAt: now, reviewNote: nota }).where(eq(moneyReview.id, f.id));
    await logAudit(tx, { actorId: actor.id, action: 'por_revisar.revisado', entity: 'por_revisar', entityId: f.id, summary: await fraseDe(tx, f, nota) });
  });
}
