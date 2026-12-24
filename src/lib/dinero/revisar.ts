import { and, asc, count, desc, eq, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import {
  gatewayEvent,
  moneyReview,
  payment,
  receipt,
  refund,
  sale,
  saleLine,
  student,
  teamMember,
  user,
  type EventType,
  type PaymentMethod,
  type PaymentStatus,
  type RefundStatus,
  type Provider,
  type ReviewKind,
  type SaleStatus,
} from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { coachShortName } from '@/lib/booking/coach-name';
import { inBookingTx } from '@/lib/booking/core';
import { dineroDeVenta, type DineroDeVenta } from '@/lib/dinero/disponible';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { formatMXN } from '@/lib/formato-dinero';
import { conductorDe } from '@/lib/pagos/conductores';
import { consultaGuardada } from '@/lib/pagos/tipos';
import { isUuid, sinTextoVisible } from '@/lib/validation';

/*
 * «Por revisar» (spec del dinero, §7; decisión 10; B2, B3, B5, I8): el dinero que no se pudo anotar como una venta
 * normal. Cada cosa es una fila de `money_review` que nace en la misma transacción que su causa y no sale sola: sale
 * cuando Gerencia la marca «Ya lo revisé» (E1b). La pantalla es la de H7 (`/panel/por-revisar`).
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
     * Anulada, o cancelada o vencida con un pago de más (el pago tardío de una compra que se cerró, T1 y M5): todo lo
     * disponible (B3; revisión del plan de las pantallas, 1). Un reembolso que no salió: su monto menos lo que ya lo vuelve
     * a pedir (sus reintentos que no fallaron), sin pasar de lo disponible. Lo demás: lo que pasa de su total.
     */
    porDevolverCents: number;
    /** La venta tiene otro reembolso `pendiente` (no el de esta cosa): el dinero ya se está devolviendo. */
    reembolsoPendiente: boolean;
    /** Tiene su recibo de pago vigente (`reciboVigente`): sin él, «Ver la venta» no sale (T8). */
    conRecibo: boolean;
  } | null;
  pago: {
    id: string;
    montoCents: number;
    method: PaymentMethod;
    status: PaymentStatus;
    referencia: string | null;
    excess: boolean;
    /**
     * Ya llegó un aviso `reembolso.externo` o `contracargo` de este pago (`gateway_event.payment_id`, aplicar.ts): parte del
     * dinero ya salió o lo retuvo el banco, y «No se han devuelto» ya no se puede decir (revisión de Fable de T1 y T2, 1).
     */
    devolucionOContracargo: boolean;
    /** Lo ya anotado como devuelto de este pago (sus reembolsos `hecho`); nunca se deduce de un aviso. */
    devueltoCents: number;
    /** Lo que falta por devolver de este pago: la misma cuenta que `anotarDevueltoFuera` (lo que está en camino tampoco falta). */
    faltaCents: number;
  } | null;
  /** El renglón que no se entregó (`sin_entregar`): su monto (`total_cents`) y si es la clase muestra (`is_trial`). */
  renglon: { id: string; nombre: string; problema: string | null; montoCents: number; muestra: boolean } | null;
  /** Con el reembolso que lo vuelve a pedir (`retry_of`), el más nuevo, y cuándo se pidió (`created_at`: «Pedida el…»). */
  reembolso: {
    id: string;
    montoCents: number;
    status: RefundStatus;
    referencia: string | null;
    reintento: { id: string; status: RefundStatus } | null;
    pedidoEn: Date;
  } | null;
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
    /** La referencia, el monto y la moneda que trae el aviso (de `raw`, como lo lee su conductor); null si ya no se puede leer. */
    referencia: string | null;
    montoCents: number | null;
    /** Como la trae el aviso («MXN», «mxn», «USD»…); null si no la trae: entonces no se sabe si son pesos. */
    moneda: string | null;
    /** Cuándo lo vuelve a intentar el reloj (`next_try_at`); null si ya no lo intenta. */
    siguienteIntento: Date | null;
  } | null;
  /** Se puede anotar como devuelto desde la pasarela (`anotarDevueltoFuera`): `esDevueltoAnotable`. */
  sePuedeAnotarDevuelto: boolean;
};

/**
 * Si una cosa de «Por revisar» se puede anotar como ya devuelta por fuera (spec §7, el pedazo de los pagos de más, 2026-12-22;
 * lo demás espera al 3d): sigue sin revisar, es un pago de más o el aviso de una devolución hecha en la pasarela, y su pago
 * es de más, en línea, y de una venta que se cerró sin entregar. La misma regla para la pantalla y para `anotarDevueltoFuera`.
 */
export function esDevueltoAnotable(x: {
  cosa: { kind: ReviewKind; reviewedAt: Date | null };
  avisoTipo: EventType | null;
  pago: { excess: boolean; status: PaymentStatus; method: PaymentMethod; provider: Provider | null } | null;
  ventaStatus: SaleStatus | null;
}): boolean {
  const { cosa, pago } = x;
  if (cosa.reviewedAt !== null || !pago) return false;
  if (cosa.kind !== 'pago_de_mas' && !(cosa.kind === 'aviso_no_cuadra' && x.avisoTipo === 'reembolso.externo')) return false;
  if (!pago.excess || pago.status !== 'pagado' || !pago.provider || (pago.method !== 'en_linea' && pago.method !== 'spei')) return false;
  return x.ventaStatus === 'cancelada' || x.ventaStatus === 'vencida';
}

/** Una cosa ya revisada («Ya revisado», H7): la misma cosa, con quién la revisó, cuándo y su nota. */
export type CosaRevisada = CosaPorRevisar & {
  revision: {
    nota: string;
    /** El nombre corto de quien la revisó (`nombreDeQuienReviso`). */
    porNombre: string;
    en: Date;
  };
};

const ids = (xs: (string | null)[]): string[] => [...new Set(xs.filter((x): x is string => x !== null))];
const porId = <T extends { id: string }>(xs: T[]): Map<string, T> => new Map(xs.map((x) => [x.id, x]));
/** Una consulta con `in (…)`, sin ir a la base si no hay ids. */
async function traer<T>(xs: string[], q: (xs: string[]) => PromiseLike<T[]>): Promise<T[]> {
  return xs.length ? await q(xs) : [];
}

/**
 * La referencia, el monto y la moneda que trae un aviso guardado: los de la consulta del reloj (`consultaGuardada`, E3) o
 * los que lee su conductor de `raw`. Sin conductor, o si ya no se puede leer: null (no lanza: es solo para que Gerencia lo
 * busque). La moneda va con el monto: «Por revisar» solo lo pinta si son pesos.
 */
function datosDelAviso(
  db: DbOrTx,
  a: { provider: string; eventId: string; raw: unknown },
): { referencia: string | null; montoCents: number | null; moneda: string | null } {
  try {
    const aviso = consultaGuardada(a.eventId, a.raw) ?? conductorDe(db, a.provider as Provider)?.traducirAviso(a.raw);
    return { referencia: aviso?.referencia ?? null, montoCents: aviso?.montoCents ?? null, moneda: aviso?.moneda ?? null };
  } catch {
    return { referencia: null, montoCents: null, moneda: null };
  }
}

/**
 * Lo que falta revisar, de lo más viejo a lo más nuevo (spec §7, «Por revisar»). Pide `caja.ingresos`. Junto a cada
 * cosa, cómo está hoy el dinero de su venta (`dineroDeVenta`, la misma cuenta que la revisión diferida de A2).
 */
export async function porRevisar(db: Db, e: Equipo): Promise<CosaPorRevisar[]> {
  puede(e, 'caja.ingresos');
  // Una sola lectura (repeatable read, sin escribir): cada fila y el dinero de su venta salen de la misma foto de la base.
  return db.transaction(async (tx) => armarCosas(tx, await filasDonde(tx, isNull(moneyReview.reviewedAt), [asc(moneyReview.createdAt), asc(moneyReview.id)])), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  });
}

/** Cuánto de lo ya revisado se trae si el límite no sirve (el del plan, T2: `{ limite: 50 }`). */
export const LIMITE_REVISADAS = 50;

/**
 * Lo ya revisado («Ya revisado», H7), de lo más reciente a lo más viejo por «Ya lo revisé» (`reviewed_at`), hasta
 * `limite`. El mismo permiso, la misma lectura y la misma cosa que `porRevisar`, más quién, cuándo y su nota. Sin índice
 * propio para `reviewed_at desc`: son pocas filas (se anota en el plan). Un `limite` que no sea un entero de 1 o más
 * (NaN, negativo, cero, con decimales, infinito) usa el de siempre, `LIMITE_REVISADAS`.
 */
export async function yaRevisadas(db: Db, e: Equipo, opts: { limite: number }): Promise<CosaRevisada[]> {
  puede(e, 'caja.ingresos');
  const limite = Number.isSafeInteger(opts.limite) && opts.limite >= 1 ? opts.limite : LIMITE_REVISADAS;
  return db.transaction(
    async (tx) => {
      const filas = await filasDonde(tx, isNotNull(moneyReview.reviewedAt), [desc(moneyReview.reviewedAt), desc(moneyReview.id)], limite);
      const cosas = await armarCosas(tx, filas);
      const nombres = await nombresDeQuienReviso(tx, ids(filas.map((f) => f.reviewedBy)));
      return cosas.map((c, i) => {
        const f = filas[i];
        // money_review_reviewed_check: con `reviewed_at`, también `reviewed_by` y `review_note`.
        return { ...c, revision: { nota: f.reviewNote!, porNombre: nombres.get(f.reviewedBy!) ?? COMO_FIRMA_SOPORTE, en: f.reviewedAt! } };
      });
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

/** Cómo firma Soporte ante el estudio al revisar (`reviewerName`, audit.ts). */
const COMO_FIRMA_SOPORTE = 'Gerencia';

/**
 * El nombre corto de quien revisó, por id de cuenta (`reviewed_by` es `user.id`): el de su ficha de coach si la tiene
 * (`coachShortName`), si no, la primera palabra de su nombre (el mismo que el saludo del Inicio, `saludoBase`). Soporte
 * firma como «Gerencia» (`reviewerName`). Una cuenta que no se encuentra (las cuentas no se borran) queda como Soporte.
 */
async function nombresDeQuienReviso(tx: DbOrTx, userIds: string[]): Promise<Map<string, string>> {
  const filas = await traer(userIds, (x) =>
    tx
      .select({ id: user.id, name: user.name, support: user.support, ficha: teamMember.name })
      .from(user)
      .leftJoin(teamMember, and(eq(teamMember.userId, user.id), isNull(teamMember.removedAt)))
      .where(inArray(user.id, x))
      .orderBy(asc(teamMember.sortOrder), asc(teamMember.id)),
  );
  const nombres = new Map<string, string>();
  for (const u of filas) {
    if (nombres.has(u.id)) continue;
    nombres.set(u.id, u.support ? COMO_FIRMA_SOPORTE : u.ficha ? coachShortName(u.ficha) : (u.name.trim().split(/\s+/)[0] || COMO_FIRMA_SOPORTE));
  }
  return nombres;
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

export type FilaRevisar = typeof moneyReview.$inferSelect;

async function filasDonde(tx: Tx, donde: SQL, orden: SQL[], limite?: number): Promise<FilaRevisar[]> {
  const q = tx.select().from(moneyReview).where(donde).orderBy(...orden);
  return limite === undefined ? await q : await q.limit(limite);
}

/** Cada fila con cómo está hoy su dinero, en el orden en que llegan (el armado de `porRevisar` y de `yaRevisadas`). */
async function armarCosas(tx: Tx, filas: FilaRevisar[]): Promise<CosaPorRevisar[]> {
  if (filas.length === 0) return [];

  const avisos = porId(await traer(ids(filas.map((f) => f.gatewayEventId)), (x) => tx.select().from(gatewayEvent).where(inArray(gatewayEvent.id, x))));
  const pagos = porId(
    await traer(ids([...filas.map((f) => f.paymentId), ...[...avisos.values()].map((a) => a.paymentId)]), (x) =>
      tx.select().from(payment).where(inArray(payment.id, x)),
    ),
  );
  // Los pagos con una devolución desde Conekta o un contracargo ya avisados (el aviso se guarda con su pago aunque no cuadre).
  const avisosDeSalida = await traer([...pagos.keys()], (x) =>
    tx
      .select({ paymentId: gatewayEvent.paymentId, tipo: gatewayEvent.type })
      .from(gatewayEvent)
      .where(and(inArray(gatewayEvent.paymentId, x), inArray(gatewayEvent.type, ['reembolso.externo', 'contracargo']))),
  );
  const conDevolucion = new Set(avisosDeSalida.map((g) => g.paymentId));
  // Con un contracargo, lo que salió no es una devolución del estudio: no se anota así (lo del banco es del 3d).
  const conContracargo = new Set(avisosDeSalida.filter((g) => g.tipo === 'contracargo').map((g) => g.paymentId));
  // Lo anotado de cada pago por separado: con dos pagos en la venta no se mezclan.
  const devueltoDe = new Map<string, { hecho: number; vivo: number }>();
  for (const r of await traer([...pagos.keys()], (x) =>
    tx.select({ paymentId: refund.paymentId, status: refund.status, amountCents: refund.amountCents }).from(refund).where(inArray(refund.paymentId, x)),
  )) {
    if (!r.paymentId || r.status === 'fallido') continue;
    const antes = devueltoDe.get(r.paymentId) ?? { hecho: 0, vivo: 0 };
    devueltoDe.set(r.paymentId, { hecho: antes.hecho + (r.status === 'hecho' ? r.amountCents : 0), vivo: antes.vivo + r.amountCents });
  }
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
  // Qué ventas tienen su recibo de pago vigente: lo que mira `reciboVigente`, en una sola consulta para toda la lista.
  const conRecibo = new Set(
    (
      await traer(ventaIds, (x) =>
        tx
          .select({ saleId: receipt.saleId })
          .from(receipt)
          .where(and(inArray(receipt.saleId, x), eq(receipt.kind, 'pago'), eq(receipt.status, 'vigente'))),
      )
    ).map((r) => r.saleId),
  );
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
    const devuelto = (p && devueltoDe.get(p.id)) ?? { hecho: 0, vivo: 0 };
    const porDevolver = (venta: NonNullable<typeof v>, dd: DineroDeVenta): number => {
      // Anulada (B3), o cancelada o vencida con un pago de más (T1, M5): nada de lo que entró se entregó (revisión del plan
      // de las pantallas, 1).
      if (venta.status === 'anulada' || venta.status === 'cancelada' || venta.status === 'vencida') return dd.disponibleCents;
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
              conRecibo: conRecibo.has(v.id),
            }
          : null,
      pago: p
        ? {
            id: p.id,
            montoCents: p.amountCents,
            method: p.method,
            status: p.status,
            referencia: p.providerRef,
            excess: p.excess,
            devolucionOContracargo: conDevolucion.has(p.id),
            devueltoCents: devuelto.hecho,
            faltaCents: Math.max(0, Math.min(p.amountCents - devuelto.vivo, d?.disponibleCents ?? 0)),
          }
        : null,
      renglon: l ? { id: l.id, nombre: l.name, problema: l.deliveryIssue, montoCents: l.totalCents, muestra: l.isTrial } : null,
      reembolso: r
        ? { id: r.id, montoCents: r.amountCents, status: r.status, referencia: r.providerRef, reintento: reintentos.get(r.id) ?? null, pedidoEn: r.createdAt }
        : null,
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
            siguienteIntento: a.nextTryAt,
          }
        : null,
      sePuedeAnotarDevuelto: esDevueltoAnotable({ cosa: f, avisoTipo: a?.type ?? null, pago: p ?? null, ventaStatus: v?.status ?? null }) && !conContracargo.has(p?.id ?? null),
    };
  });
}

export const NOTA_MAX = 280;
/**
 * La hoja «Ya lo revisé» no enseña NOTA_VACIA ni NOTA_LARGA: apaga «Guardar» antes, con la nota vacía o larga, y enseña
 * el texto del dibujo (revisión del plan de las pantallas, 4). Quedan para quien llame sin la hoja.
 */
export const NOTA_VACIA = 'Escribe qué se hizo.';
/** Ver NOTA_VACIA. */
export const NOTA_LARGA = `Es muy largo. Usa hasta ${NOTA_MAX} letras.`;
export const NO_ESTA = 'No encontramos lo que buscas.';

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

/** «Ximena ya lo revisó.», con quien la revisó. */
export async function yaLaRevisoOtra(tx: DbOrTx, f: Pick<FilaRevisar, 'reviewedBy'>): Promise<ConflictError> {
  const quien = (await nombresDeQuienReviso(tx, ids([f.reviewedBy]))).get(f.reviewedBy ?? '') ?? COMO_FIRMA_SOPORTE;
  return new ConflictError(`${quien} ya lo revisó.`);
}

/**
 * Cierra una cosa ya bloqueada (con su aviso, si tiene) y sin revisar, con quién, cuándo y su nota, y deja su frase en la
 * bitácora. Un aviso en `error` también se cierra (`processed_at`): el reloj ya no lo reintenta.
 */
export async function marcarRevisadaTx(tx: Tx, f: FilaRevisar, o: { actorId: string; nota: string }, now: Date): Promise<void> {
  if (f.kind === 'aviso_error' && f.gatewayEventId) {
    await tx.update(gatewayEvent).set({ processedAt: now }).where(and(eq(gatewayEvent.id, f.gatewayEventId), isNull(gatewayEvent.processedAt)));
  }
  await tx.update(moneyReview).set({ reviewedBy: o.actorId, reviewedAt: now, reviewNote: o.nota }).where(eq(moneyReview.id, f.id));
  await logAudit(tx, { actorId: o.actorId, action: 'por_revisar.revisado', entity: 'por_revisar', entityId: f.id, summary: await fraseDe(tx, f, o.nota) });
}

/**
 * «Ya lo revisé» (spec §7): pide `caja.reembolsar` (cierra algo de dinero; solo Gerencia, sin permiso nuevo). Se anota
 * una sola vez: si la misma persona la vuelve a marcar (doble toque), no hace nada; si ya la revisó otra, lanza
 * `ConflictError` («Ximena ya lo revisó.», texto aprobado en ELECCIONES-COMPRA, respuestas del usuario, 3) sin cambiar
 * nada, y la hoja quita la tarjeta. Sobre un aviso en `error` lo cierra (`processed_at`): el reloj ya no lo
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
    if (f.reviewedAt) {
      if (f.reviewedBy === actor.id) return;
      throw await yaLaRevisoOtra(tx, f);
    }
    await marcarRevisadaTx(tx, f, { actorId: actor.id, nota }, now);
  });
}
