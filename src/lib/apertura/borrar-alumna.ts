import { createHash } from 'node:crypto';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, DbOrTx, Tx } from '@/db';
import {
  acuityImportStudent, auditLog, booking, cashMovement, classSession, creditMovement, freezeRequest, gatewayEvent, moneyReview, packageAdjustment, payment,
  paymentHold, pushSubscription, receipt, receiptEmail, refund, sale, saleLine, student, studentAccount, studentNote, studentNotification,
  studentNotificationPref, studentPackage, studentRateLimit, studentSession, studentVerification, teamMember, waitlistEntry,
} from '@/db/schema';
import { borrarSalud, getHealth } from '@/lib/alumna/health';
import { correoDeBorrada, esCorreoDeBorrada, NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { logAudit } from '@/lib/audit';
import { cancelBookingTx } from '@/lib/booking/cancel';
import { inBookingTx, loadPackages, lockClasses, lockStudentRow, type ClassRow } from '@/lib/booking/core';
import { cancelKind, movidaDespues } from '@/lib/booking/decide';
import { muestraTomada } from '@/lib/booking/muestra';
import { conMarca, guardarMarca, hayClave, hayMarcasConOtraClave, SIN_CLAVE, SinClaveError } from '@/lib/booking/muestra-marcas';
import { expireDueOffers, offerFreePlaces } from '@/lib/booking/offers';
import { getBookingRules } from '@/lib/booking/rules';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { bloquearPagos, bloquearReembolsos, bloquearVentas } from '@/lib/dinero/candados';
import { formatoFolio } from '@/lib/dinero/folio';
import { UserFacingError, isPgCode } from '@/lib/errors';
import { formatMXN } from '@/lib/formato-dinero';
import {
  BORRADO, diezDigitos, esCambioConElla, esMotivoDeCambio, esNotaDeLaApp, limpiaBitacora, limpiaCambioDeOtra, limpiaSuyo, limpiaTexto, quienEra, sinAcentos, sinDatosEnAviso, sinQuienLaRecibio, type QuienEra,
} from './borrar-textos';
import { sinCandados, type Candado } from './candados';

/*
 * Borrar a una alumna que lo pide (decidido por el usuario, 2026-12-22; `pnpm alumna:borrar`). Se borra quién es; el dinero,
 * los movimientos y las asistencias se quedan en cantidades y fechas, a nombre de «Alumna borrada». Su recibo conserva el
 * nombre. Ninguna pantalla lo usa.
 *
 * Candados, en el orden de la app (dinero/candados.ts): clases por id, la alumna, ventas, pagos, reembolsos. Los de la base
 * (`sinCandados`) van al final: detienen lo que otros escriben en esas tablas y así duran lo menos posible.
 */

export type ReservaFutura = { id: string; classId: string; cuando: string; regresa: boolean };
/**
 * Algo escrito a mano que puede hablar de ella, de su salud o de otra persona: qué es y de cuándo (la clase o el día), para
 * encontrarlo en el panel. Nunca el texto.
 */
export type PorLeer = { que: string; cuando: string };
/** Un aviso de dinero que no se sabe de quién es: su id de Conekta, su tipo y cuándo llegó. */
export type AvisoSuelto = { id: string; tipo: string; cuando: string };
export type PlanBorrar = {
  studentId: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  /** Reservas de clases que no han empezado: se cancelan. `regresa` en falso: ya es tarde y la clase se usa. */
  reservas: ReservaFutura[];
  listas: { id: string; classId: string; cuando: string; ofrecida: boolean }[];
  /** Paquetes que valen hoy o después y todavía tienen clases (contando las que regresan). `quedan` null: Ilimitado. */
  sinUsar: { id: string; nombre: string; quedan: number | null; vence: string }[];
  /** Lo que se borra, contado; de salud y de la nota del equipo nunca se dice nada. `notas`: las escritas a mano sobre su dinero. */
  seBorra: { sesiones: number; aparatos: number; avisos: number; notas: number };
  /** Lo que se queda sin nombre. */
  seQueda: { ventas: number; pagos: number; asistencias: number; paquetes: number };
  recibosPorMandar: number;
  importadaDeAcuity: boolean;
  /** Ya tomó la clase muestra: se guarda una marca que no dice quién es, para que no la tome otra vez. */
  muestra: boolean;
  /** Hay marcas de antes hechas con otra clave del servidor: esas ya no reconocen a nadie. */
  marcasConOtraClave: boolean;
  /** Lo escrito a mano que se queda, sin su nombre, y hay que leer. */
  porLeer: PorLeer[];
  /** Avisos de dinero sin pago ligado y sin resolver. No detienen: pueden ser de cualquiera. */
  avisosSueltos: AvisoSuelto[];
  /** Por qué no se puede borrar todavía. Vacío: se puede. */
  detiene: string[];
  /** El código que pide `--aplicar`: cambia si cambia algo de lo que se enseñó. */
  codigo: string;
};

export type ResultadoBorrar = {
  studentId: string;
  reservasCanceladas: number;
  listas: number;
  /** Notas de clase que quizá hablan de ella y no se tocaron: hay otra persona con ese nombre en la clase. */
  notasPorRevisar: string[];
  /** Lo escrito a mano que se quedó y hay que leer (el del seco). */
  porLeer: PorLeer[];
};

const CAMBIO = 'Algo cambió desde que corriste el seco, así que no se borró nada. Vuelve a correrlo y revisa el código nuevo.';
export const NO_ESTA = 'No hay ninguna alumna con ese correo. Revisa que esté bien escrito; si ya la borraste, no hay nada más que hacer.';
const OCUPADA = 'La app está ocupada en este momento y no se borró nada. Vuelve a intentarlo en un minuto.';

/** Cambiaron sus clases mientras se bloqueaban: con el código 40001, `inBookingTx` deshace todo y vuelve a empezar. */
class CambiaronLasClases extends Error {
  readonly code = '40001';
}

const cuando = (c: Pick<ClassRow, 'localDate' | 'startsAt'>) => `${dayLabelShort(c.localDate)} · ${timeLabel(studioTime(c.startsAt))}`;
const contiene = (col: SQL | typeof studentRateLimit.key, texto: string) => sql`position(${texto} in lower(${col})) > 0`;

/** La alumna de ese correo, sin importar mayúsculas. null si no está. */
export async function buscarAlumna(db: DbOrTx, correo: string): Promise<typeof student.$inferSelect | null> {
  const buscado = correo.trim().toLowerCase();
  if (esCorreoDeBorrada(buscado)) throw new UserFacingError('Ese correo es el de una alumna que ya se borró.');
  const filas = await db.select().from(student).where(sql`lower(${student.email}) = ${buscado}`);
  if (filas.length > 1) throw new UserFacingError('Hay más de una cuenta con ese correo (cambian las mayúsculas): avísale al desarrollador.');
  return filas[0] ?? null;
}

/** Los ids de su dinero. Los avisos de la pasarela, también los que solo la nombran en lo que llegó, sin pago ligado. */
async function suDinero(db: DbOrTx, s: { id: string; email: string }) {
  const ventas = await db.select().from(sale).where(eq(sale.studentId, s.id)).orderBy(asc(sale.id));
  const ventaIds = ventas.map((v) => v.id);
  const pagos = await db.select().from(payment).where(inArray(payment.saleId, ventaIds)).orderBy(asc(payment.id));
  const reembolsos = await db.select().from(refund).where(inArray(refund.saleId, ventaIds)).orderBy(asc(refund.id));
  const renglones = await db.select().from(saleLine).where(inArray(saleLine.saleId, ventaIds)).orderBy(asc(saleLine.id));
  const pagoIds = pagos.map((p) => p.id);
  const reembolsoIds = reembolsos.map((r) => r.id);
  // Entre comillas, como van en el JSON: así «ana@…» no encuentra el aviso de «mariana@…».
  const señas = [s.email, ...ventaIds, ...pagoIds, ...reembolsoIds, ...[...pagos, ...reembolsos].flatMap((x) => (x.providerRef ? [x.providerRef] : []))].map((x) =>
    JSON.stringify(x.toLowerCase()),
  );
  const nombrada = sql`exists (select 1 from jsonb_array_elements_text(${JSON.stringify(señas)}::jsonb) as t(dato) where position(t.dato in lower(${gatewayEvent.raw}::text)) > 0)`;
  const avisos = await db
    .select()
    .from(gatewayEvent)
    .where(or(inArray(gatewayEvent.paymentId, pagoIds), inArray(gatewayEvent.refundId, reembolsoIds), nombrada))
    .orderBy(asc(gatewayEvent.id));
  const revisiones = await db
    .select()
    .from(moneyReview)
    .where(
      or(
        inArray(moneyReview.saleId, ventaIds),
        inArray(moneyReview.saleLineId, renglones.map((r) => r.id)),
        inArray(moneyReview.paymentId, pagoIds),
        inArray(moneyReview.refundId, reembolsoIds),
        inArray(moneyReview.gatewayEventId, avisos.map((a) => a.id)),
      ),
    )
    .orderBy(asc(moneyReview.id));
  return { ventas, ventaIds, pagos, pagoIds, reembolsos, reembolsoIds, renglones, avisos, revisiones };
}
type SuDinero = Awaited<ReturnType<typeof suDinero>>;

/**
 * Las compras que en Caja pasaron de una alumna a otra (`cambiarVenta`, 3c) y una de las dos es ella: en lo de la otra quedó
 * escrito su nombre, en la bitácora y, si ella la recibió, en el paquete anulado. `folios`: como van en la frase; null si fue
 * una cortesía, que no lleva recibo.
 */
async function comprasPasadas(db: DbOrTx, studentId: string) {
  const [vieja, nueva, rVieja, rNueva] = [alias(sale, 'vieja'), alias(sale, 'nueva'), alias(receipt, 'r_vieja'), alias(receipt, 'r_nueva')];
  const filas = await db
    .select({ de: vieja.studentId, a: nueva.studentId, packageId: saleLine.packageId, motivo: studentPackage.voidReason, vp: rVieja.prefix, vn: rVieja.number, np: rNueva.prefix, nn: rNueva.number })
    .from(vieja)
    .innerJoin(nueva, and(eq(nueva.id, vieja.replacedBy), ne(nueva.studentId, vieja.studentId)))
    .innerJoin(saleLine, eq(saleLine.saleId, vieja.id))
    .innerJoin(studentPackage, eq(studentPackage.id, saleLine.packageId))
    .leftJoin(rVieja, and(eq(rVieja.saleId, vieja.id), eq(rVieja.kind, 'pago'), sql`${rVieja.replacedBy} in (select id from receipt where sale_id = ${nueva.id})`))
    .leftJoin(rNueva, eq(rNueva.id, rVieja.replacedBy))
    .where(and(eq(vieja.voidKind, 'rehecha'), or(eq(vieja.studentId, studentId), eq(nueva.studentId, studentId))))
    .orderBy(asc(vieja.id));
  return filas.map((f) => ({
    otra: (f.de === studentId ? f.a : f.de)!, laRecibio: f.a === studentId, packageId: f.packageId!, motivo: f.motivo,
    folios: f.vp !== null && f.np !== null ? `(${formatoFolio(f.vp, f.vn!)}, ahora ${formatoFolio(f.np, f.nn!)})` : null,
  }));
}

/** Los correos a los que Caja mandó sus recibos (3c): el suyo o el que se escribió a mano. */
const correosDeSusRecibos = (db: DbOrTx, ventaIds: string[]) =>
  db
    .select({ id: receiptEmail.id })
    .from(receiptEmail)
    .innerJoin(receipt, eq(receipt.id, receiptEmail.receiptId))
    .where(and(inArray(receipt.saleId, ventaIds), ne(receiptEmail.toEmail, BORRADO)))
    .orderBy(asc(receiptEmail.id));

/** Lo que del dinero no está cerrado. Nada se supone: con cualquiera de estos no se borra. */
function dineroPendiente(d: SuDinero, apartados: number): string[] {
  const out: string[] = [];
  const venta = new Map(d.ventas.map((v) => [v.id, v]));
  const dia = (x: Date) => dayLabelShort(studioDate(x));
  for (const v of d.ventas) if (v.status === 'abierta') out.push(`Tiene una compra sin terminar de ${formatMXN(v.totalCents)} (${dia(v.createdAt)}): espera a que se pague o se venza.`);
  for (const p of d.pagos) {
    if (p.status === 'pendiente') out.push(`Tiene un pago pendiente de ${formatMXN(p.amountCents)} (${dia(p.createdAt)}).`);
    // Vencido aquí, pero la pasarela todavía no confirma que ya no se puede cobrar (`marcaAlVencer`, pagos/cobrar.ts).
    else if (p.status === 'vencido' && (p.gatewayState === 'en_proceso' || p.gatewayState === 'sin_respuesta')) {
      out.push(`Tiene un pago vencido de ${formatMXN(p.amountCents)} (${dia(p.createdAt)}) que la pasarela no ha aclarado: puede que sí se haya cobrado.`);
    }
  }
  for (const r of d.reembolsos) if (r.status === 'pendiente') out.push(`Tiene una devolución en curso de ${formatMXN(r.amountCents)} (${dia(r.createdAt)}).`);
  if (apartados > 0) out.push('Tiene un lugar apartado mientras paga.');
  const sinRevisar = d.revisiones.filter((r) => r.reviewedAt === null).length;
  if (sinRevisar > 0) out.push(`Tiene ${sinRevisar} ${sinRevisar === 1 ? 'asunto' : 'asuntos'} en «Por revisar»: ciérralo primero en el panel.`);
  const sinAplicar = d.avisos.filter((a) => a.processedAt === null).length;
  if (sinAplicar > 0) out.push(`Hay ${sinAplicar} ${sinAplicar === 1 ? 'aviso' : 'avisos'} de la pasarela sobre ella sin aplicar.`);
  // Una venta suya que sigue `pagada` con un pago que no llegó a `pagado` no existe (lo cuida la base): aquí no se repite.
  for (const r of d.renglones) {
    if (r.deliveryIssue !== null && r.packageId === null && venta.get(r.saleId)?.status === 'pagada' && !d.reembolsos.some((x) => x.saleId === r.saleId && x.status === 'hecho')) {
      out.push(`Pagó «${r.name}» (${dia(venta.get(r.saleId)!.createdAt)}) y no se le entregó ni consta que se le haya devuelto.`);
    }
  }
  return out;
}

/** Sus reservas en pie de clases que no han empezado, y los lugares que tiene en listas de espera. */
async function suAgenda(db: DbOrTx, studentId: string, now: Date) {
  const reservas = await db
    .select({ b: booking, c: classSession })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt), asc(booking.id));
  const listas = await db
    .select({ w: waitlistEntry, c: classSession })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])))
    .orderBy(asc(classSession.startsAt), asc(waitlistEntry.id));
  return { reservas, listas };
}

/** Sus clases con algo escrito por el equipo (la nota o por qué se canceló): ahí puede venir su nombre. */
async function clasesConNota(db: DbOrTx, studentId: string) {
  const suyas = sql`(select ${booking.classId} from ${booking} where ${booking.studentId} = ${studentId} union select ${waitlistEntry.classId} from ${waitlistEntry} where ${waitlistEntry.studentId} = ${studentId} union select ${paymentHold.classId} from ${paymentHold} where ${paymentHold.studentId} = ${studentId})`;
  return db
    .select()
    .from(classSession)
    .where(and(sql`${classSession.id} in ${suyas}`, or(isNotNull(classSession.staffNote), isNotNull(classSession.cancelReason))))
    .orderBy(asc(classSession.startsAt));
}

/**
 * Los avisos reales de dinero sin pago ni devolución ligados y sin resolver (sin aplicar, o todavía en «Por revisar»), como
 * los de una orden hecha en el panel de Conekta. Ya no se guarda de quién son (`sinDatosDeClienta`, pagos/aviso.ts): se
 * listan para buscarlos allá. `suyos` ya detienen por su cuenta. No va la prueba del webhook ni lo que la app ignoró. Un id
 * o un tipo sin la forma de los de Conekta no se enseña: va el de aquí.
 */
async function losAvisosSueltos(db: DbOrTx, suyos: string[]): Promise<AvisoSuelto[]> {
  const g = gatewayEvent;
  const filas = await db
    .select({ id: g.id, eventId: g.eventId, type: g.type, crudo: sql<string | null>`${g.raw}->>'type'`, receivedAt: g.receivedAt })
    .from(g)
    .where(
      and(
        sql`${g.provider} <> 'simulado'`,
        isNull(g.paymentId),
        isNull(g.refundId),
        sql`(${g.type} <> 'otro' or ${g.result} is distinct from 'ignorado')`,
        sql`not (${g.type} = 'otro' and coalesce(${g.raw}->>'type', '') in ('webhook_ping', 'webhook.ping'))`,
        or(isNull(g.processedAt), sql`exists (select 1 from ${moneyReview} where ${moneyReview.gatewayEventId} = ${g.id} and ${moneyReview.reviewedAt} is null)`),
      ),
    )
    .orderBy(asc(g.receivedAt), asc(g.id));
  return filas
    .filter((a) => !suyos.includes(a.id))
    .map((a) => ({
      id: /^[\w-]{1,64}$/.test(a.eventId) ? a.eventId : a.id,
      tipo: a.crudo && /^[a-z_]+(\.[a-z_]+)*$/.test(a.crudo) ? a.crudo : a.type,
      cuando: `${dayLabelShort(studioDate(a.receivedAt))} · ${timeLabel(studioTime(a.receivedAt))}`,
    }));
}

/**
 * Lo revisado de un aviso ligado al pago o a la devolución de otra persona, que solo la nombra a ella (su correo): su nota no
 * es de su dinero, así que no se borra.
 */
const esDeOtra = (d: SuDinero, r: SuDinero['revisiones'][number]): boolean => {
  const suya = d.ventaIds.includes(r.saleId ?? '') || d.pagoIds.includes(r.paymentId ?? '') || d.reembolsoIds.includes(r.refundId ?? '') || d.renglones.some((x) => x.id === r.saleLineId);
  const a = d.avisos.find((x) => x.id === r.gatewayEventId);
  return !suya && !!a && (a.paymentId !== null || a.refundId !== null) && !d.pagoIds.includes(a.paymentId ?? '') && !d.reembolsoIds.includes(a.refundId ?? '');
};

/**
 * Lo escrito a mano sobre su dinero y sus paquetes, que se cambia entero por «[borrado]» (decidido por el usuario,
 * 2026-12-22): puede hablar de su salud. Lo que escribe la app no va: sus notas fijas (`esNotaDeLaApp`), por qué no se entregó
 * un paquete, los motivos de lista, la nota de un aviso y el motivo de un paquete que se cambió o que ella pasó a otra (ese
 * nombre es de la otra).
 */
async function notasDeSuDinero(db: DbOrTx, studentId: string, d: SuDinero): Promise<Cambio[]> {
  const out: Cambio[] = [];
  const nota = (tabla: string, columna: string, id: string, antes: string | null) => {
    if (antes !== null && antes !== BORRADO && !esNotaDeLaApp(antes)) out.push({ tabla, columna, id, valor: BORRADO });
  };
  for (const v of d.ventas) nota('sale', 'void_note', v.id, v.voidNote);
  for (const r of d.reembolsos) nota('refund', 'note', r.id, r.note);
  for (const m of await db.select().from(cashMovement).where(inArray(cashMovement.saleId, d.ventaIds)).orderBy(asc(cashMovement.id))) nota('cash_movement', 'note', m.id, m.note);
  for (const r of d.revisiones) if (!esDeOtra(d, r)) nota('money_review', 'review_note', r.id, r.reviewNote);
  const cambiadas = new Set(d.ventas.filter((v) => v.voidKind === 'rehecha').map((v) => v.id));
  const deCambio = new Set(d.renglones.filter((r) => cambiadas.has(r.saleId)).map((r) => r.packageId));
  for (const p of await db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId)).orderBy(asc(studentPackage.id))) {
    if (!(deCambio.has(p.id) && p.voidReason !== null && esMotivoDeCambio(p.voidReason))) nota('student_package', 'void_reason', p.id, p.voidReason);
  }
  return out;
}

/**
 * Dónde queda algo escrito a mano que también puede hablar de otra persona: las notas de sus clases y las del pago de otra. De
 * ellas solo se quita su nombre; lo demás lo lee una persona.
 */
async function loQueHayPorLeer(db: DbOrTx, studentId: string, d: SuDinero): Promise<PorLeer[]> {
  const out: PorLeer[] = [];
  for (const r of d.revisiones) {
    if (r.reviewNote !== null && esDeOtra(d, r)) out.push({ que: 'La nota de «Ya lo revisé» de un pago de otra persona (también está en la bitácora)', cuando: r.reviewedAt ? dayLabelShort(studioDate(r.reviewedAt)) : 'sin fecha' });
  }
  for (const c of await clasesConNota(db, studentId)) {
    if (c.staffNote !== null) out.push({ que: 'La nota de una clase', cuando: cuando(c) });
    if (c.cancelReason !== null) out.push({ que: 'Por qué se canceló una clase', cuando: cuando(c) });
  }
  return out;
}

const cuantos = async (db: DbOrTx, consulta: SQL): Promise<number> => Number(((await db.execute(sql`select count(*)::int as n ${consulta}`)).rows[0] as { n: number }).n);

/**
 * La definición de la app (`muestraTomada`), y también la que volvió después de borrarse con otro correo: su marca suma el
 * de ahora. Si hay marcas y falta la clave no se sabe: cuenta como que sí, y sin clave se detiene.
 */
async function tomoLaMuestra(db: DbOrTx, s: { id: string; phone: string | null }): Promise<boolean> {
  try {
    return (await muestraTomada(db, s.id)) || (await conMarca(db, { celulares: [s.phone] })).celulares.length > 0;
  } catch (e) {
    if (e instanceof SinClaveError) return true;
    throw e;
  }
}

async function planDe(db: DbOrTx, s: typeof student.$inferSelect, now: Date, renuncia: boolean): Promise<{ plan: PlanBorrar; dinero: SuDinero }> {
  const rules = await getBookingRules(db);
  const hoy = studioDate(now);
  const { reservas, listas } = await suAgenda(db, s.id, now);
  const dinero = await suDinero(db, s);
  const paquetes = await loadPackages(db, s.id);
  const regresa = (r: (typeof reservas)[number]) => cancelKind(r.c.startsAt, now, rules, movidaDespues(r.c, r.b)) === 'a_tiempo';
  const sinUsar = paquetes
    .filter((p) => p.expiresOn >= hoy)
    .map((p) => ({ id: p.id, nombre: p.name ?? 'Paquete', vence: p.expiresOn, quedan: p.classes === null ? null : p.balance + reservas.filter((r) => r.b.packageId === p.id && regresa(r)).length }))
    .filter((p) => p.quedan === null || p.quedan > 0)
    .sort((a, b) => (a.vence === b.vence ? (a.id < b.id ? -1 : 1) : a.vence < b.vence ? -1 : 1));
  const apartados = await cuantos(db, sql`from ${paymentHold} where ${paymentHold.studentId} = ${s.id} and ${paymentHold.status} = 'apartado'`);
  const recibosPorMandar = await cuantos(
    db,
    sql`from ${receipt} join ${sale} on ${sale.id} = ${receipt.saleId} where ${sale.studentId} = ${s.id} and ${sale.channel} = 'en_linea' and ${receipt.status} = 'vigente' and ${receipt.emailedAt} is null and ${receipt.emailAttempts} < 4`,
  );

  const muestra = await tomoLaMuestra(db, s);
  const notas = await notasDeSuDinero(db, s.id, dinero);
  const porLeer = await loQueHayPorLeer(db, s.id, dinero);
  const avisosSueltos = await losAvisosSueltos(db, dinero.avisos.map((a) => a.id));
  const detiene = dineroPendiente(dinero, apartados);
  if (muestra && !hayClave()) detiene.push(SIN_CLAVE);
  for (const r of reservas) if (r.b.attendance === 'llego') detiene.push(`Ya la marcaron como que llegó a su clase del ${cuando(r.c)}: espera a que termine.`);
  if (sinUsar.length > 0 && !renuncia) {
    const cuales = sinUsar.map((p) => `${p.nombre}: ${p.quedan === null ? 'sin límite' : `${p.quedan} ${p.quedan === 1 ? 'clase' : 'clases'}`}, vence el ${dayLabelShort(p.vence)}`).join('; ');
    detiene.push(`Le quedan clases sin usar (${cuales}). Si renuncia a ellas o ya se le devolvió su dinero, agrega --renuncia-a-clases.`);
  }

  const huella = {
    s: [s.id, s.email, s.name, s.lastName, s.phone, s.active],
    reservas: reservas.map((r) => [r.b.id, r.b.classId, regresa(r), r.b.attendance]),
    listas: listas.map((l) => [l.w.id, l.w.status]),
    sinUsar: sinUsar.map((p) => [p.id, p.quedan, p.vence]),
    ventas: dinero.ventas.map((v) => [v.id, v.status]),
    pagos: dinero.pagos.map((p) => [p.id, p.status, p.gatewayState]),
    reembolsos: dinero.reembolsos.map((r) => [r.id, r.status]),
    avisos: dinero.avisos.map((a) => [a.id, a.processedAt !== null]),
    revisiones: dinero.revisiones.map((r) => [r.id, r.reviewedAt !== null]),
    apartados,
    muestra,
    notas: notas.map((x) => [x.tabla, x.id]),
    porLeer: porLeer.map((x) => [x.que, x.cuando]),
    avisosSueltos: avisosSueltos.map((a) => a.id),
    renuncia: renuncia && sinUsar.length > 0,
  };
  const plan: PlanBorrar = {
    studentId: s.id,
    nombre: `${s.name} ${s.lastName}`.trim(),
    correo: s.email,
    telefono: s.phone,
    reservas: reservas.map((r) => ({ id: r.b.id, classId: r.c.id, cuando: cuando(r.c), regresa: regresa(r) })),
    listas: listas.map((l) => ({ id: l.w.id, classId: l.c.id, cuando: cuando(l.c), ofrecida: l.w.status === 'ofrecida' })),
    sinUsar,
    seBorra: {
      sesiones: await cuantos(db, sql`from ${studentSession} where ${studentSession.userId} = ${s.id}`),
      aparatos: await cuantos(db, sql`from ${pushSubscription} where ${pushSubscription.studentId} = ${s.id}`),
      avisos: await cuantos(db, sql`from ${studentNotification} where ${studentNotification.studentId} = ${s.id}`),
      notas: notas.length,
    },
    seQueda: {
      ventas: dinero.ventas.length,
      pagos: dinero.pagos.length,
      asistencias: await cuantos(db, sql`from ${booking} where ${booking.studentId} = ${s.id} and ${booking.status} in ('tomada', 'falta')`),
      paquetes: await cuantos(db, sql`from ${studentPackage} where ${studentPackage.studentId} = ${s.id}`),
    },
    recibosPorMandar,
    importadaDeAcuity: (await cuantos(db, sql`from ${acuityImportStudent} where ${acuityImportStudent.studentId} = ${s.id}`)) > 0,
    muestra,
    marcasConOtraClave: await hayMarcasConOtraClave(db),
    porLeer,
    avisosSueltos,
    detiene,
    codigo: createHash('sha256').update(JSON.stringify(huella)).digest('hex').slice(0, 12),
  };
  return { plan, dinero };
}

/** El seco: qué pasaría, sin escribir nada (la transacción es de solo lectura). null si no hay nadie con ese correo. */
export async function planBorrarAlumna(db: Db, correo: string, now: Date, opts: { renuncia?: boolean } = {}): Promise<PlanBorrar | null> {
  return db.transaction(
    async (tx) => {
      const s = await buscarAlumna(tx, correo);
      return s ? (await planDe(tx, s, now, !!opts.renuncia)).plan : null;
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

/** Un texto o un aviso que cambia, en una tabla que quizá trae candado. */
type Cambio = { tabla: string; columna: string; id: string; valor: unknown; json?: boolean };
const CANDADO_DE: Readonly<Record<string, string>> = {
  acuity_import_student: 'acuity_import_student_no_change',
  cash_movement: 'cash_movement_inmutable',
  credit_movement: 'credit_movement_no_change',
  gateway_event: 'gateway_event_inmutable',
  money_review: 'money_review_inmutable',
  receipt_email: 'receipt_email_inmutable',
  refund: 'refund_inmutable',
  sale: 'sale_inmutable',
  sale_line: 'sale_line_inmutable',
  student_package: 'student_package_anulado_una_vez',
};
/** El motivo de devolver o ajustar que habla de su salud, como lo guarda `credit_movement.note` (`MOTIVO_TEXTO`, equipo/saldo.ts). */
const NOTAS_DE_SALUD: ReadonlySet<string> = new Set(['Se enfermó', 'Salud o viaje']);

/**
 * Qué cambia en las tablas con candado: las notas escritas a mano sobre su dinero, enteras (`notasDeSuDinero`), y de lo demás,
 * solo los renglones que de verdad traen algo de ella. En el nombre de quien compró, el suyo se busca sin mirar mayúsculas ni
 * acentos. En lo que escribe la app (`deLaApp`), solo con mayúscula: hay frases que el sistema compara enteras. Y su nombre en el
 * paquete de quien le pasó una compra, y los correos de sus recibos, enteros.
 */
async function cambiosConCandado(tx: Tx, studentId: string, d: SuDinero, q: QuienEra): Promise<Cambio[]> {
  const out: Cambio[] = await notasDeSuDinero(tx, studentId, d);
  const con = (limpia: typeof limpiaSuyo) => (tabla: string, columna: string, id: string, antes: string | null, tope?: number) => {
    if (antes === null) return;
    const valor = limpia(antes, q, tope);
    if (valor !== antes) out.push({ tabla, columna, id, valor });
  };
  const texto = con(limpiaSuyo);
  const deLaApp = con(limpiaTexto);
  for (const v of d.ventas) texto('sale', 'buyer_name', v.id, v.buyerName, 80);
  for (const r of d.renglones) deLaApp('sale_line', 'delivery_issue', r.id, r.deliveryIssue, 140);
  for (const r of d.revisiones) if (esDeOtra(d, r)) deLaApp('money_review', 'review_note', r.id, r.reviewNote, 280);
  for (const m of await tx.select().from(creditMovement).where(and(eq(creditMovement.studentId, studentId), isNotNull(creditMovement.note)))) {
    if (NOTAS_DE_SALUD.has(m.note!)) out.push({ tabla: 'credit_movement', columna: 'note', id: m.id, valor: 'Otro' });
    else deLaApp('credit_movement', 'note', m.id, m.note);
  }
  for (const a of d.avisos) {
    deLaApp('gateway_event', 'note', a.id, a.note);
    const limpio = sinDatosEnAviso(a.raw, q);
    if (JSON.stringify(limpio) !== JSON.stringify(a.raw)) out.push({ tabla: 'gateway_event', columna: 'raw', id: a.id, valor: limpio, json: true });
  }
  for (const c of await comprasPasadas(tx, studentId)) {
    if (c.laRecibio && c.motivo !== null) out.push({ tabla: 'student_package', columna: 'void_reason', id: c.packageId, valor: sinQuienLaRecibio(c.motivo) });
  }
  for (const r of await correosDeSusRecibos(tx, d.ventaIds)) out.push({ tabla: 'receipt_email', columna: 'to_email', id: r.id, valor: BORRADO });
  return out;
}

/**
 * Quita su nombre de las notas de sus clases, que también pueden hablar de otra: solo con mayúscula. Si en la clase hay otra
 * persona con ese nombre, escrito como sea, no se toca y se dice.
 */
async function limpiarNotasDeClase(tx: Tx, clases: ClassRow[], studentId: string, q: QuienEra): Promise<string[]> {
  const porRevisar: string[] = [];
  for (const c of clases) {
    const nota = c.staffNote === null ? null : limpiaTexto(c.staffNote, q, 140);
    const motivo = c.cancelReason === null ? null : limpiaTexto(c.cancelReason, q);
    if (nota === c.staffNote && motivo === c.cancelReason) continue;
    const otras = await tx
      .selectDistinct({ nombre: sql<string>`${student.name} || ' ' || ${student.lastName}` })
      .from(student)
      .where(sql`${student.id} <> ${studentId} and ${student.id} in (select ${booking.studentId} from ${booking} where ${booking.classId} = ${c.id} union select ${waitlistEntry.studentId} from ${waitlistEntry} where ${waitlistEntry.classId} = ${c.id})`);
    const coach = await tx.select({ nombre: teamMember.name }).from(teamMember).where(eq(teamMember.id, c.coachId));
    if ([...otras, ...coach].some((o) => limpiaSuyo(o.nombre, q) !== o.nombre)) porRevisar.push(cuando(c));
    else await tx.update(classSession).set({ staffNote: nota, cancelReason: motivo }).where(eq(classSession.id, c.id));
  }
  return porRevisar;
}

/**
 * Su nombre en la bitácora de la otra alumna de una compra que pasó entre las dos. El renglón se reconoce por sus folios; el de
 * una cortesía, que no tiene, por su nombre de hoy, o porque es el único que hay.
 */
async function limpiarBitacoraDeOtras(tx: Tx, studentId: string, q: QuienEra): Promise<void> {
  for (const c of await comprasPasadas(tx, studentId)) {
    const suyos = await tx
      .select({ id: auditLog.id, summary: auditLog.summary })
      .from(auditLog)
      .where(and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, c.otra), eq(auditLog.action, 'caja.cambiar')));
    const sinFolio = suyos.filter((r) => r.summary.startsWith(c.laRecibio ? 'Pasó la compra de ' : 'Le dio a ') && !/\(\S+, ahora \S+\)/.test(r.summary));
    const conElla = sinFolio.filter((r) => esCambioConElla(r.summary, q));
    const esos = c.folios !== null ? suyos.filter((r) => r.summary.includes(c.folios!)) : conElla.length > 0 || sinFolio.length > 1 ? conElla : sinFolio;
    for (const r of esos) {
      const summary = limpiaCambioDeOtra(r.summary);
      if (summary !== r.summary) await tx.update(auditLog).set({ summary }).where(eq(auditLog.id, r.id));
    }
  }
}

/** Los códigos para entrar y los pases que llevan su correo, su cuenta o sus sesiones. */
async function borrarAccesos(tx: Tx, s: { id: string; email: string }) {
  const correo = s.email.toLowerCase();
  const sesiones = (await tx.select({ id: studentSession.id }).from(studentSession).where(eq(studentSession.userId, s.id))).map((x) => x.id);
  const v = studentVerification;
  const suyas = await tx
    .select({ id: v.id })
    .from(v)
    .where(
      or(
        eq(v.value, s.id),
        contiene(sql`${v.identifier}`, s.id.toLowerCase()),
        contiene(sql`${v.value}`, s.id.toLowerCase()),
        contiene(sql`${v.value}`, JSON.stringify(correo)),
        // `<tipo>-otp-<correo>` (Better Auth) y `change-email-otp-<cuenta>:<correo>`: se compara lo que va después, entero.
        sql`substring(lower(${v.identifier}) from '^(?:sign-in|email-verification|forget-password)-otp-(.*)$') = ${correo}`,
        sql`substring(lower(${v.identifier}) from '^change-email-otp-[^:]*:(.*)$') = ${correo}`,
        inArray(sql`substring(${v.identifier} from '^(?:contrasena|ya-entraste|sin-codigo):(.*)$')`, sesiones),
      ),
    );
  const ids = suyas.map((x) => x.id);
  // «Ya entraste» guarda el id de su pase.
  await tx.delete(v).where(or(inArray(v.id, ids), inArray(v.value, ids)));
  await tx.delete(studentRateLimit).where(contiene(studentRateLimit.key, correo));
  await tx.delete(pushSubscription).where(eq(pushSubscription.studentId, s.id));
  await tx.delete(studentSession).where(eq(studentSession.userId, s.id));
  await tx.delete(studentAccount).where(eq(studentAccount.userId, s.id));
}

/**
 * Borra a la alumna de ese correo, todo en una transacción. `codigo` es el del seco: con los candados puestos se vuelve a
 * calcular y, si algo cambió o algo la detiene, no se toca nada. null si no hay nadie con ese correo (ya se borró).
 */
export async function borrarAlumna(db: Db, input: { correo: string; codigo: string; renuncia?: boolean }, now: Date): Promise<ResultadoBorrar | null> {
  try {
    return await inBookingTx(db, (tx) => borrarTx(tx, input, now));
  } catch (e) {
    if (isPgCode(e, '55P03')) throw new UserFacingError(OCUPADA);
    throw e;
  }
}

async function borrarTx(tx: Tx, input: { correo: string; codigo: string; renuncia?: boolean }, now: Date): Promise<ResultadoBorrar | null> {
  // Si no consigue un candado pronto, se rinde: esperando, detendría a la app detrás de él.
  await tx.execute(sql`select set_config('lock_timeout', '10s', true)`);
  const visto = await buscarAlumna(tx, input.correo);
  if (!visto) return null;
  const id = visto.id;

  // Leer primero, bloquear después, volver a leer.
  const antes = await suAgenda(tx, id, now);
  const conNota = await clasesConNota(tx, id);
  const clases = await lockClasses(tx, [...antes.reservas, ...antes.listas].map((x) => x.c.id).concat(conNota.map((c) => c.id)));
  await lockStudentRow(tx, id);
  const dineroAntes = await suDinero(tx, visto);
  await bloquearVentas(tx, dineroAntes.ventaIds);
  await bloquearPagos(tx, dineroAntes.pagoIds);
  await bloquearReembolsos(tx, dineroAntes.reembolsoIds);
  const s = await buscarAlumna(tx, input.correo);
  if (!s || s.id !== id) throw new UserFacingError(CAMBIO);
  const { plan, dinero } = await planDe(tx, s, now, !!input.renuncia);
  const notas = await clasesConNota(tx, id);
  if ([...plan.reservas, ...plan.listas].some((x) => !clases.has(x.classId)) || notas.some((c) => !clases.has(c.id))) throw new CambiaronLasClases('Cambiaron sus clases mientras se bloqueaban.');
  if (plan.detiene.length > 0) throw new UserFacingError(['No se borró nada:', ...plan.detiene.map((x) => `- ${x}`)].join('\n'));
  if (plan.codigo !== input.codigo.trim()) throw new UserFacingError(CAMBIO);

  const q = quienEra(s);
  // Antes de borrar sus avisos: «Ya se enteró» se anota sobre el id del aviso.
  const avisoIds = (await tx.select({ id: studentNotification.id }).from(studentNotification).where(eq(studentNotification.studentId, id))).map((x) => x.id);

  // 1. Sus lugares. Primero sale de las listas, para que nada de lo que suelte se le ofrezca a ella; cancelar una reserva
  //    ofrece ese lugar a la fila, con su aviso, como siempre. Lo hace «el sistema»: a ella no le llega nada. Con la cuenta
  //    en pausa no se deja cancelar, así que se activa mientras tanto: nadie lo ve, va en esta misma transacción.
  const rules = await getBookingRules(tx);
  if (!s.active) await tx.update(student).set({ active: true }).where(eq(student.id, id));
  if (plan.listas.length > 0) await tx.update(waitlistEntry).set({ status: 'retirada', updatedAt: now }).where(inArray(waitlistEntry.id, plan.listas.map((l) => l.id)));
  for (const r of plan.reservas) await cancelBookingTx(tx, { kind: 'sistema' }, { studentId: id, bookingId: r.id, classId: r.classId }, now, rules);
  for (const l of plan.listas) {
    if (!l.ofrecida) continue;
    const cls = clases.get(l.classId)!;
    await expireDueOffers(tx, cls, rules, now);
    await offerFreePlaces(tx, cls, rules, now);
  }
  // Sus pausas: la que espera respuesta se retira; de todas se va lo que escribió y el motivo de salud.
  await tx.update(freezeRequest).set({ status: 'retirada', decidedAt: now }).where(and(eq(freezeRequest.studentId, id), eq(freezeRequest.status, 'en_revision')));
  await tx.update(freezeRequest).set({ reason: sql`case when ${freezeRequest.reason} = 'enfermedad' then 'otro' else ${freezeRequest.reason} end`, reasonNote: null, teamNote: null }).where(eq(freezeRequest.studentId, id));
  await tx.update(packageAdjustment).set({ reason: 'otro' }).where(and(eq(packageAdjustment.studentId, id), inArray(packageAdjustment.reason, ['se_enfermo', 'salud_viaje'])));

  // 2. La bitácora: solo los renglones que se sabe que son suyos, por su id.
  const deEntidad = (entidad: string, ids: SQL) => and(eq(auditLog.entity, entidad), sql`${auditLog.entityId} in ${ids}`);
  const lista = (ids: string[]) => sql`(select jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`;
  const renglones = await tx
    .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary })
    .from(auditLog)
    .where(
      or(
        and(eq(auditLog.entity, 'alumna'), eq(auditLog.entityId, id)),
        deEntidad('reserva', sql`(select ${booking.id}::text from ${booking} where ${booking.studentId} = ${id})`),
        // «Anotó a … en la lista» (3c) lleva el id de su lugar en la lista, no el de una reserva.
        deEntidad('reserva', sql`(select ${waitlistEntry.id}::text from ${waitlistEntry} where ${waitlistEntry.studentId} = ${id})`),
        deEntidad('venta', lista(dinero.ventaIds)),
        deEntidad('por_revisar', lista(dinero.revisiones.map((r) => r.id))),
        deEntidad('aviso_pasarela', lista(dinero.avisos.map((a) => a.id))),
        deEntidad('student_notification', lista(avisoIds)),
      ),
    );
  const deOtra = new Set(dinero.revisiones.filter((r) => esDeOtra(dinero, r)).map((r) => r.id));
  for (const r of renglones) {
    const summary = r.entity === 'por_revisar' && deOtra.has(r.entityId ?? '') ? limpiaTexto(r.summary, q) : limpiaBitacora(r.action, r.summary, q);
    if (summary !== r.summary) await tx.update(auditLog).set({ summary }).where(eq(auditLog.id, r.id));
  }
  await limpiarBitacoraDeOtras(tx, id, q);
  const notasPorRevisar = await limpiarNotasDeClase(tx, notas, id, q);

  // 3. Lo suyo que no necesita nadie más.
  await borrarAccesos(tx, s);
  await borrarSalud(tx, id);
  await tx.delete(studentNote).where(eq(studentNote.studentId, id));
  await tx.delete(studentNotification).where(eq(studentNotification.studentId, id));
  await tx.delete(studentNotificationPref).where(eq(studentNotificationPref.studentId, id));
  // Un recibo sin mandar ya no sale: el reloj no revisa si la cuenta está activa, y su correo ya no existe.
  if (dinero.ventaIds.length > 0) {
    await tx
      .update(receipt)
      .set({ emailAttempts: 4, emailNextTryAt: null })
      .where(and(inArray(receipt.saleId, dinero.ventas.filter((v) => v.channel === 'en_linea').map((v) => v.id)), isNull(receipt.emailedAt), lt(receipt.emailAttempts, 4)));
  }

  if (plan.muestra) await guardarMarca(tx, s);

  // 4. Su fila se queda, sin ella: las reservas y el dinero la necesitan.
  const correoNuevo = correoDeBorrada();
  await tx
    .update(student)
    .set({
      name: NOMBRE_BORRADA, lastName: '', email: correoNuevo, emailVerified: false, image: null, phone: null, birthDate: null,
      emergencyName: '', emergencyPhone: '', healthAskedAt: null, noClassesNoticeAt: null, passwordOfferedAt: null, scheduleView: null, active: false, updatedAt: now,
    })
    .where(eq(student.id, id));
  // La constancia de que se hizo. Ninguna pantalla la enseña (`PERMISO_DE_ENTIDAD`).
  await logAudit(tx, { actorId: null, action: 'alumna.borrar', entity: 'borrado', entityId: id, summary: 'Se borraron los datos de una alumna que lo pidió' });

  // 5. Al final, lo que trae candado: las notas del dinero, lo que mandó la pasarela y su correo de Acuity.
  const cambios = await cambiosConCandado(tx, id, dinero, q);
  const tablas = [...new Set([...cambios.map((c) => c.tabla), ...(plan.importadaDeAcuity ? ['acuity_import_student'] : [])])].sort();
  if (tablas.length > 0) {
    await sinCandados(tx, tablas.map((tabla): Candado => ({ tabla, candado: CANDADO_DE[tabla] })), async () => {
      for (const c of cambios) {
        const valor = c.json ? sql`${JSON.stringify(c.valor)}::jsonb` : sql`${c.valor}`;
        await tx.execute(sql`update ${sql.identifier(c.tabla)} set ${sql.identifier(c.columna)} = ${valor} where id = ${c.id}`);
      }
      if (plan.importadaDeAcuity) await tx.update(acuityImportStudent).set({ email: correoNuevo }).where(eq(acuityImportStudent.studentId, id));
    });
  }
  return { studentId: id, reservasCanceladas: plan.reservas.length, listas: plan.listas.length, notasPorRevisar, porLeer: plan.porLeer };
}

/**
 * La comprobación de después de confirmar, por su id: qué quedó de lo que se tenía que ir. Vacío: nada. Cubre lo que alguien
 * guardara a la vez, que `buscarRestos` no ve (su salud, el contacto de emergencia). Dice qué es, nunca qué trae.
 */
export async function loQueQuedo(db: DbOrTx, studentId: string): Promise<string[]> {
  const out: string[] = [];
  if ((await getHealth(db, studentId)) !== null) out.push('Lo de su salud.');
  if ((await cuantos(db, sql`from ${studentNote} where ${studentNote.studentId} = ${studentId}`)) > 0) out.push('La nota del equipo.');
  const contar = (n: number, uno: string, varios: string) => n > 0 && out.push(`${n} ${n === 1 ? uno : varios}.`);
  contar(await cuantos(db, sql`from ${studentSession} where ${studentSession.userId} = ${studentId}`), 'sesión abierta', 'sesiones abiertas');
  contar(await cuantos(db, sql`from ${studentAccount} where ${studentAccount.userId} = ${studentId}`), 'forma de entrar (contraseña o Google)', 'formas de entrar (contraseña o Google)');
  contar(await cuantos(db, sql`from ${pushSubscription} where ${pushSubscription.studentId} = ${studentId}`), 'aparato con avisos', 'aparatos con avisos');
  contar(await cuantos(db, sql`from ${studentNotification} where ${studentNotification.studentId} = ${studentId}`), 'aviso', 'avisos');
  const [s] = await db.select().from(student).where(eq(student.id, studentId));
  if (!s) return [...out, 'Su fila no está, y tenía que quedarse vacía.'];
  const dinero = await suDinero(db, s);
  contar((await notasDeSuDinero(db, studentId, dinero)).length, 'nota de su dinero', 'notas de su dinero');
  contar((await correosDeSusRecibos(db, dinero.ventaIds)).length, 'correo al que se mandó su recibo', 'correos a los que se mandó su recibo');
  const enSuFila = [
    s.name !== NOMBRE_BORRADA || s.lastName !== '' ? 'su nombre' : '',
    esCorreoDeBorrada(s.email) && !s.emailVerified ? '' : 'su correo',
    s.phone !== null ? 'su celular' : '',
    s.birthDate !== null ? 'su cumpleaños' : '',
    s.image !== null ? 'su foto' : '',
    s.emergencyName !== '' || s.emergencyPhone !== '' ? 'su contacto de emergencia' : '',
    s.active ? 'la cuenta activa' : '',
    s.healthAskedAt !== null ? 'si ya llenó su salud' : '',
  ].filter(Boolean);
  if (enSuFila.length > 0) out.push(`En su fila: ${new Intl.ListFormat('es-MX', { type: 'conjunction' }).format(enSuFila)}.`);
  return out;
}

export type Resto = { tabla: string; columna: string; que: 'correo' | 'celular' | 'nombre'; n: number };

/** Qué se puede buscar de ella en toda la base: sin celular o sin apellido, eso no (un nombre solo es de muchas). */
export function queSeBusca(de: { telefono: string | null; nombre: string }): Resto['que'][] {
  return ['correo', ...(diezDigitos(de.telefono) ? (['celular'] as const) : []), ...(/\s/.test(de.nombre) ? (['nombre'] as const) : [])];
}
/** Las tildes sueltas que deja `normalize(…, NFD)`: quitándolas, el texto queda sin acentos, como en `sinAcentos`. */
const TILDES = Array.from({ length: 0x70 }, (_, i) => String.fromCodePoint(0x300 + i)).join('');

/**
 * Busca en todas las columnas de texto y JSON de la base si quedó su correo, su celular o su nombre completo (`queSeBusca`),
 * sin mirar mayúsculas ni acentos. Una sola consulta. El nombre completo puede ser de otra persona que se llama igual.
 */
export async function buscarRestos(db: DbOrTx, de: { correo: string; telefono: string | null; nombre: string }): Promise<Resto[]> {
  const { rows } = await db.execute(sql`
    select c.table_name as tabla, c.column_name as columna from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.data_type in ('text', 'character varying', 'json', 'jsonb', 'ARRAY')
    order by 1, 2`);
  const escapar = (x: string) => sinAcentos(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seBusca = queSeBusca(de);
  const señas: [Resto['que'], string][] = [['correo', `(^|[^a-z0-9._%+])${escapar(de.correo)}($|[^a-z0-9-])`]];
  if (seBusca.includes('celular')) señas.push(['celular', `(^|[^0-9])(52[ ().-]*(1[ ().-]*)?)?[(]?${[...diezDigitos(de.telefono)!].join('[ ().-]*')}($|[^0-9])`]);
  if (seBusca.includes('nombre')) señas.push(['nombre', `(^|[^[:alpha:]])${de.nombre.split(/\s+/).map(escapar).join('\\s+')}($|[^[:alpha:]])`]);
  const partes = (rows as { tabla: string; columna: string }[]).flatMap(({ tabla, columna }) =>
    señas.map(([que, patron]) => sql`select ${tabla}::text as tabla, ${columna}::text as columna, ${que}::text as que, count(*)::int as n from ${sql.identifier(tabla)} where translate(normalize(${sql.identifier(columna)}::text, NFD), ${TILDES}, '') ~* ${patron}`),
  );
  const r = await db.execute(sql`select * from (${sql.join(partes, sql` union all `)}) x where n > 0 order by tabla, columna, que`);
  return r.rows as Resto[];
}
