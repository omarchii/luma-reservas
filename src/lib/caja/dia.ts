import { and, asc, desc, eq, gte, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, DbOrTx, Tx } from '@/db';
import { cashMovement, packageType, payment, receipt, refund, sale, saleLine, student, teamMember, user } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { channelsFor } from '@/lib/avisos/canales';
import { getPrefs } from '@/lib/avisos/preferencias';
import { coachShortName } from '@/lib/booking/coach-name';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { enFila, fechasEnFila } from '@/lib/booking/fila';
import { isRealDate, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { SaleRow } from '@/lib/dinero/candados';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { formatoFolio } from '@/lib/dinero/folio';
import { leerRecibo } from '@/lib/dinero/recibo';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { plano, planoJs } from '@/lib/equipo/reservas';
import { loQueSeLleva } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import {
  formasDeCaja, formasPorOrigen, leerDineroDeVenta, partesPorOrigen, porQueNoElDinero, sumarFormas, vieneDeUnCambio, type DineroLeido, type OrigenDePago, type ParteDelRegreso,
} from './dinero-venta';
import { CajaError, seRecarga } from './errores';
import { movimientosDelDia, paraCuadrar, rangoDelDia, totalDe, ventasQueCuentan, type MovimientoDeCaja } from './movimientos';
import { NO_VENTA, leerLoReservado, paqueteDeVenta, paquetesSin, pausaPorContestar, porQueNoElUso, porQueNoSeCambia, usoDePaquete, vioDeVenta } from './reservas';
import type { DevolucionDeVenta, EstadoVenta, FormaCaja, VentaAbierta, VentaEnLista } from './tipos';

const DATOS = 'Revisa los datos.';
/** Lo más que enseña una búsqueda: las ventas más nuevas. */
const TOPE_BUSCAR = 60;
const esCaja = (m: string): m is FormaCaja => m === 'efectivo' || m === 'terminal' || m === 'transferencia';
/**
 * Todo lo de adentro sale de la misma foto de la base (repeatable read, sin escribir), como `porRevisar`: si entra una venta
 * a la mitad, no sale en el total y falta en la lista (D16). También la usa el cuadre (S5).
 */
export const enUnaLectura = <T>(db: Db, leer: (tx: Tx) => Promise<T>): Promise<T> => db.transaction(leer, { isolationLevel: 'repeatable read', accessMode: 'read only' });

/** Arma los renglones de la lista, en el orden en que llegan las ventas. */
export async function armarLista(db: DbOrTx, ventas: readonly SaleRow[]): Promise<VentaEnLista[]> {
  if (ventas.length === 0) return [];
  const ids = ventas.map((v) => v.id);
  const personas = await db.select({ id: student.id, name: student.name, lastName: student.lastName }).from(student).where(inArray(student.id, ventas.flatMap((v) => v.studentId ?? [])));
  const renglones = await db.select().from(saleLine).where(and(inArray(saleLine.saleId, ids), eq(saleLine.position, 1)));
  const pagos = await db.select().from(payment).where(and(inArray(payment.saleId, ids), eq(payment.status, 'pagado')));
  // Su último recibo de pago: el vigente, o el que quedó cancelado o sustituido.
  const recibos = await db.select({ saleId: receipt.saleId, prefix: receipt.prefix, number: receipt.number }).from(receipt).where(and(inArray(receipt.saleId, ids), eq(receipt.kind, 'pago'))).orderBy(desc(receipt.number));
  // «Cobró Dani» sale de la venta (`created_by`), no del recibo, que no lo guarda (D16). Soporte sale sin nombre.
  const cajeras = await db.select({ id: user.id, nombre: shownName }).from(user).where(inArray(user.id, ventas.flatMap((v) => v.createdBy ?? [])));
  // Cambios (F5, F7 y «quien pierde la venta»): la que reemplazó a cada una y la que cada una reemplazó, con su alumna.
  const [vieja, nueva, deLaVieja, deLaNueva] = [alias(sale, 'vieja'), alias(sale, 'nueva'), alias(student, 'de_la_vieja'), alias(student, 'de_la_nueva')];
  const cambios = await db
    .select({ vieja: vieja.id, nueva: nueva.id, viejaDe: deLaVieja.id, nuevaDe: deLaNueva.id, tenia: sql<string>`trim(${deLaVieja.name} || ' ' || ${deLaVieja.lastName})`, tiene: sql<string>`trim(${deLaNueva.name} || ' ' || ${deLaNueva.lastName})` })
    .from(vieja).innerJoin(nueva, eq(nueva.id, vieja.replacedBy)).innerJoin(deLaVieja, eq(deLaVieja.id, vieja.studentId)).innerJoin(deLaNueva, eq(deLaNueva.id, nueva.studentId))
    .where(or(inArray(vieja.id, ids), inArray(nueva.id, ids)));
  const porViejo = new Map(cambios.map((c) => [c.vieja, c]));
  const porNuevo = new Map(cambios.map((c) => [c.nueva, c]));
  /** El nombre de la otra, solo si cambió de alumna. */
  const otra = (v: SaleRow, c: (typeof cambios)[number] | undefined) => (!c || c.viejaDe === c.nuevaDe ? null : c.vieja === v.id ? c.tiene : c.tenia);
  return ventas.map((v) => {
    const a = personas.find((p) => p.id === v.studentId);
    const l = renglones.find((x) => x.saleId === v.id);
    if (!a || !l) throw new Error(`La venta ${v.id} no tiene alumna o renglón.`);
    const suyos = pagos.filter((p) => p.saleId === v.id);
    const r = recibos.find((x) => x.saleId === v.id);
    const corregidos = suyos.filter((p) => p.correctionId !== null);
    const estado: EstadoVenta = v.status === 'anulada' ? (v.voidKind === 'rehecha' ? 'cambiada' : 'anulada') : corregidos.length > 0 ? 'corregida' : 'normal';
    // Cuándo se anuló o se cambió; si sigue en pie, la última corrección. Solo se dice si no fue el día de la venta (F2).
    const dia = studioDate(v.createdAt);
    const tocada = v.voidedAt ?? corregidos.map((p) => p.createdAt).sort((x, y) => x.getTime() - y.getTime()).at(-1);
    return {
      saleId: v.id, folio: r ? formatoFolio(r.prefix, r.number) : null, studentId: a.id, nombre: `${a.name} ${a.lastName}`.trim(),
      iniciales: `${[...a.name][0] ?? ''}${[...a.lastName][0] ?? ''}`.toUpperCase(), que: loQueSeLleva({ name: l.name, classes: l.classes, isTrial: l.isTrial }), clases: l.classes,
      totalCents: v.totalCents, cortesia: v.cortesia, formas: sumarFormas(suyos.flatMap((p) => (esCaja(p.method) ? [{ method: p.method, amountCents: p.amountCents }] : []))),
      anticipoCents: suyos.filter((p) => p.method === 'traspaso').reduce((s, p) => s + p.amountCents, 0), estado,
      hora: timeLabel(studioTime(v.createdAt)), dia, cobro: cajeras.find((c) => c.id === v.createdBy)?.nombre ?? null,
      tocadaOtroDia: tocada && studioDate(tocada) !== dia ? studioDate(tocada) : null,
      enLinea: false, // F4 la llena, junto con el filtro del canal
      pasoA: otra(v, porViejo.get(v.id)), veniaDe: otra(v, porNuevo.get(v.id)),
    };
  });
}

const deCajaDelDia = (dia: string) => {
  const { desde, hasta } = rangoDelDia(dia);
  return and(eq(sale.channel, 'caja'), isNotNull(sale.studentId), gte(sale.createdAt, desde), lt(sale.createdAt, hasta));
};
/** Las ventas de caja de ese día, la más nueva arriba. También la usa el cuadre (S5). */
export const ventasDeCajaDe = (db: DbOrTx, dia: string): Promise<SaleRow[]> => db.select().from(sale).where(deCajaDelDia(dia)).orderBy(desc(sale.createdAt), desc(sale.id));

export type MovidaDeOtroDia = { saleId: string; nombre: string; vendidaEl: string; netoCents: number };
export type DiaDeCaja = { dia: string; esHoy: boolean; ventas: VentaEnLista[]; total: { cents: number; ventas: number } | null; cuadrado: { marcados: number; de: number } | null; deOtroDia: MovidaDeOtroDia[] | null };

/**
 * Lo que movió el total de `dia` sin ser una venta de ese día (decisión 13): las que se anularon, se regresaron o se
 * corrigieron después. Sale de los mismos movimientos que el total, así que el total es siempre lo de sus ventas más esto.
 * Una corrección que solo cambia la forma queda en 0 y no sale: no mueve el total; se ve al cuadrar, forma por forma.
 */
async function movidasDeOtroDia(db: DbOrTx, dia: string, ms: readonly MovimientoDeCaja[]): Promise<MovidaDeOtroDia[]> {
  const neto = new Map<string, number>();
  for (const m of ms) neto.set(m.saleId, (neto.get(m.saleId) ?? 0) + m.amountCents);
  if (neto.size === 0) return [];
  const filas = await db
    .select({ id: sale.id, createdAt: sale.createdAt, comprador: sale.buyerName, name: student.name, lastName: student.lastName })
    .from(sale)
    .leftJoin(student, eq(student.id, sale.studentId))
    .where(and(inArray(sale.id, [...neto.keys()]), lt(sale.createdAt, rangoDelDia(dia).desde)))
    .orderBy(asc(sale.createdAt), asc(sale.id));
  return filas.flatMap((f) => {
    const netoCents = neto.get(f.id)!;
    return netoCents === 0 ? [] : [{ saleId: f.id, nombre: (f.name === null ? (f.comprador ?? '') : `${f.name} ${f.lastName}`).trim(), vendidaEl: studioDate(f.createdAt), netoCents }];
  });
}

/** Un día de Caja (D16): las de hoy con `caja.hoy`, sin total; cualquier día, con su total y su cuadre, con `caja.ingresos`. */
export async function ventasDelDia(db: Db, e: Equipo, input: { dia?: string }, now: Date): Promise<DiaDeCaja> {
  const hoy = studioDate(now);
  const dia = input.dia ?? hoy;
  const veTodo = e.permissions.has('caja.ingresos');
  if (!veTodo) puede(e, dia === hoy ? 'caja.hoy' : 'caja.ingresos');
  if (!isRealDate(dia) || dia > hoy) throw new UserFacingError(DATOS);
  return enUnaLectura(db, (tx) => leerDia(tx, dia, hoy, veTodo));
}
/** El día, dentro de una sola lectura. Sin `veTodo` ni siquiera se leen los movimientos: no hay total que mandar (D16). */
async function leerDia(tx: Tx, dia: string, hoy: string, veTodo: boolean): Promise<DiaDeCaja> {
  const filas = await ventasDeCajaDe(tx, dia);
  const ventas = await armarLista(tx, filas);
  if (!veTodo) return { dia, esHoy: dia === hoy, ventas, total: null, cuadrado: null, deOtroDia: null };
  const ms = await movimientosDelDia(tx, dia);
  const porCuadrar = paraCuadrar(ms);
  return {
    dia, esHoy: dia === hoy, ventas,
    total: { cents: totalDe(ms), ventas: ventasQueCuentan(dia, ms, filas) },
    cuadrado: { marcados: porCuadrar.filter((m) => m.marcado).length, de: porCuadrar.length },
    deOtroDia: await movidasDeOtroDia(tx, dia, ms),
  };
}

export type DiasDeCaja = { dias: DiaDeCaja[]; hayMas: boolean };
/** Cuántos días trae cada tanda de «Ventas» (dibujo d-entra y d-mas: «Los de esta semana» y luego los de antes). */
const DIAS_POR_TANDA = 7;

/** Los días anteriores a `antesDe` con una venta de caja o dinero en caja (una devolución también), del más nuevo al más viejo. La usan «Ventas» y, para saber si hay un día antes, el cuadre (S5). */
export async function diasConCaja(db: DbOrTx, antesDe: string, tope: number): Promise<string[]> {
  const { desde } = rangoDelDia(antesDe);
  const r = await db.execute<{ dia: string }>(sql`
    select distinct to_char(t.created_at at time zone 'America/Cancun', 'YYYY-MM-DD') as dia from (
      select ${sale.createdAt} as created_at from ${sale} where ${sale.channel} = 'caja' and ${sale.studentId} is not null and ${sale.createdAt} < ${desde}
      union all
      select ${cashMovement.createdAt} from ${cashMovement} where ${cashMovement.kind} in ('cobro', 'cobro_anulado', 'devolucion') and ${cashMovement.createdAt} < ${desde}
    ) t order by dia desc limit ${tope}`);
  return r.rows.map((x) => x.dia);
}

/** Los días de Caja anteriores a `antesDe`, de siete en siete, y si hay más. Todos salen de la misma lectura. */
export async function diasDeCaja(db: Db, e: Equipo, input: { antesDe: string }, now: Date): Promise<DiasDeCaja> {
  puede(e, 'caja.ingresos');
  if (!isRealDate(input.antesDe)) throw new UserFacingError(DATOS);
  const hoy = studioDate(now);
  return enUnaLectura(db, async (tx) => {
    const hay = await diasConCaja(tx, input.antesDe, DIAS_POR_TANDA + 1);
    const dias: DiaDeCaja[] = [];
    for (const dia of hay.slice(0, DIAS_POR_TANDA)) dias.push(await leerDia(tx, dia, hoy, true));
    return { dias, hayMas: hay.length > DIAS_POR_TANDA };
  });
}

/** Buscar una venta de cualquier día por el nombre de la alumna o por folio (dibujo d-busca, «Nombre o folio»): las 60 más nuevas, juntas por día. Un folio que ya se sustituyó también la encuentra. */
export async function buscarVentas(db: Db, e: Equipo, q: string, _now: Date): Promise<{ dia: string; ventas: VentaEnLista[] }[]> {
  puede(e, 'caja.ingresos');
  const t = planoJs(q.trim());
  if (t.length === 0) return [];
  const like = `%${t.replace(/[%_\\]/g, '\\$&')}%`;
  const porNombre = sql`${plano(sql`${student.name} || ' ' || ${student.lastName}`)} like ${like}`;
  // Como `formatoFolio`: el prefijo y el número con cuatro cifras o más.
  const porFolio = sql`exists (select 1 from ${receipt} where ${receipt.saleId} = ${sale.id} and ${receipt.kind} = 'pago' and ${plano(sql`${receipt.prefix} || lpad(${receipt.number}::text, greatest(4, length(${receipt.number}::text)), '0')`)} like ${like})`;
  const ventas = await enUnaLectura(db, async (tx) => {
    const filas = await tx
      .select({ s: sale })
      .from(sale)
      .innerJoin(student, eq(student.id, sale.studentId))
      .where(and(eq(sale.channel, 'caja'), or(porNombre, porFolio)))
      .orderBy(desc(sale.createdAt), desc(sale.id))
      .limit(TOPE_BUSCAR);
    return armarLista(tx, filas.map((f) => f.s));
  });
  const dias = new Map<string, VentaEnLista[]>();
  for (const v of ventas) dias.set(v.dia, [...(dias.get(v.dia) ?? []), v]);
  return [...dias].map(([dia, ventas]) => ({ dia, ventas }));
}

/** «Sus compras» en la ficha (`alumnas.ver`): las de caja, pagadas o de cortesía, también las anuladas; la más nueva arriba. Las de en línea, cuando F4 tenga dibujo. */
export async function comprasDeAlumna(db: Db, e: Equipo, studentId: string, _now: Date): Promise<VentaEnLista[]> {
  puede(e, 'alumnas.ver');
  return enUnaLectura(db, async (tx) => {
    const filas = await tx.select().from(sale).where(and(eq(sale.studentId, studentId), eq(sale.channel, 'caja'), inArray(sale.status, ['pagada', 'anulada']))).orderBy(desc(sale.createdAt), desc(sale.id));
    return armarLista(tx, filas);
  });
}

/** Lo que la hace visible: ver todas, ver las de hoy si es de hoy, o ver a la alumna («Sus compras», spec §14). Sin `dia`, la venta no existe: a quien solo ve las de hoy se le contesta igual que con una de otro día. */
function puedeVerla(e: Equipo, dia: string | null, hoy: string): void {
  if (e.permissions.has('caja.ingresos') || e.permissions.has('alumnas.ver')) return;
  puede(e, dia === hoy ? 'caja.hoy' : 'caja.ingresos');
}
/** Las que se abren en Caja. Una en línea sin pagar, vencida o cancelada no: para Caja no existe. */
const seAbre = (v: Pick<SaleRow, 'status'>) => v.status === 'pagada' || v.status === 'anulada';
/**
 * La venta, con el permiso de verla ya revisado. Va antes de mover nada al corregir, cambiar y anular (S2, S4, S7): quien no la
 * puede ver no mueve su dinero (D16). Antes de esto solo se busca si ese envío ya se guardó (D14). Sin permiso, el error de
 * siempre, sin decir si existe; una que no se abre (`seAbre`) contesta igual que una que no existe.
 */
export async function ventaVisible(db: DbOrTx, e: Equipo, saleId: string, now: Date): Promise<DineroLeido> {
  const hoy = studioDate(now);
  const leida = await leerDineroDeVenta(db, saleId);
  const d = leida && seAbre(leida.venta) ? leida : null;
  puedeVerla(e, d ? studioDate(d.venta.createdAt) : null, hoy);
  if (!d) throw new UserFacingError(NO_VENTA);
  return d;
}
const folioDe = async (db: DbOrTx, saleId: string): Promise<string | null> => {
  const [r] = await db.select({ p: receipt.prefix, n: receipt.number }).from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago'))).orderBy(desc(receipt.number)).limit(1);
  return r ? formatoFolio(r.p, r.n) : null;
};
/** De qué venta entró la primera vez cada peso que llegó por un cambio. El folio es el de hoy de esa venta (`folioDe`): si la corrigieron antes de cambiarla, el que sustituyó al primero. */
async function ventasDeOrigen(db: DbOrTx, d: DineroLeido): Promise<OrigenDePago> {
  const ids = d.pagos.flatMap((p) => p.originPaymentId ?? []);
  if (ids.length === 0) return new Map();
  const filas = await db.select({ pago: payment.id, saleId: sale.id, cuando: sale.createdAt }).from(payment).innerJoin(sale, eq(sale.id, payment.saleId)).where(inArray(payment.id, ids));
  const folios = new Map<string, string | null>();
  for (const id of new Set(filas.map((f) => f.saleId))) folios.set(id, await folioDe(db, id));
  return new Map(filas.map((f) => [f.pago, { saleId: f.saleId, folio: folios.get(f.saleId) ?? null, cuando: f.cuando }]));
}
/** Cada «D-» de la venta, en orden de folio (F1). Los de caja nacen `hecho` (`refund_caja_check`); los de la pasarela son del 3d. */
async function leerDevoluciones(db: DbOrTx, d: DineroLeido, partes: ParteDelRegreso[]): Promise<DevolucionDeVenta[]> {
  const filas = await db
    .select({ refundId: refund.id, receiptId: receipt.id, p: receipt.prefix, n: receipt.number, method: refund.method, amountCents: refund.amountCents, doneAt: refund.doneAt, note: refund.note, por: refund.createdBy })
    .from(refund)
    .innerJoin(receipt, and(eq(receipt.refundId, refund.id), eq(receipt.kind, 'devolucion')))
    .where(and(eq(refund.saleId, d.venta.id), eq(refund.status, 'hecho')))
    .orderBy(asc(receipt.number));
  const pago = formasPorOrigen(d);
  const r: DevolucionDeVenta[] = [];
  for (const f of filas) {
    if (!esCaja(f.method)) continue;
    const suyas = partes.filter((x) => x.method === f.method);
    // «Otra forma»: pasa de lo que pagó por ella (D6). Solo entonces la nota es un porqué; si no, es la de anular.
    const otra = f.amountCents > (pago.find((x) => x.method === f.method)?.amountCents ?? 0);
    r.push({
      refundId: f.refundId, receiptId: f.receiptId, folio: formatoFolio(f.p, f.n), method: f.method, amountCents: f.amountCents, cuando: f.doneAt!.toISOString(), por: await nombreDe(db, f.por),
      de: !otra && suyas.length === 1 ? suyas[0].de : null, pago: pago.map((x) => x.method), porQue: otra ? f.note : null,
    });
  }
  return r;
}
/** El nombre de quien lo hizo, como lo enseña la bitácora. También lo usa el correo del recibo (S9). */
export const nombreDe = async (db: DbOrTx, id: string | null): Promise<string | null> => (id ? ((await db.select({ n: shownName }).from(user).where(eq(user.id, id)))[0]?.n ?? null) : null);

/** El paquete que empieza hoy si este se anula (parte H, «con otro paquete en fila»), o null: de quienes lo esperan, el que queda empezando hoy (`paquetesSin`). */
function siguienteDe(pkgs: PackageView[], id: string, hoy: string, fechas: Record<string, string[]>): PackageView | null {
  const detras = pkgs.filter((x) => x.followsId === id && enFila(x, hoy)).sort((a, b) => a.startsOn.localeCompare(b.startsOn) || (a.grantedAt ?? 0) - (b.grantedAt ?? 0));
  const quedan = new Map(paquetesSin(pkgs, id, hoy, fechas).map((x) => [x.id, x.startsOn]));
  return detras.find((x) => quedan.get(x.id) === hoy) ?? null;
}

/** Una venta con todo lo que enseña su recibo y lo que se puede hacer con ella. Las horas van en ISO (`cuando`): la pantalla las escribe. */
export const ventaAbierta = (db: Db, e: Equipo, saleId: string, now: Date): Promise<VentaAbierta> =>
  enUnaLectura(db, async (tx) => {
    await ventaVisible(tx, e, saleId, now);
    return leerVentaAbierta(tx, e, saleId, now);
  });
/** Cómo quedó, sin pedir el permiso de verla: solo para quien ya pasó por `ventaVisible` o repite un envío que ella misma guardó (D14). Lo guardado se contesta siempre (D16). */
export const comoQuedo = (db: Db, e: Equipo, saleId: string, now: Date): Promise<VentaAbierta> => enUnaLectura(db, (tx) => leerVentaAbierta(tx, e, saleId, now));

async function leerVentaAbierta(db: Tx, e: Equipo, saleId: string, now: Date): Promise<VentaAbierta> {
  const hoy = studioDate(now);
  const d = await leerDineroDeVenta(db, saleId);
  if (!d || !d.venta.studentId || !seAbre(d.venta)) throw new UserFacingError(NO_VENTA);
  const [enLista] = await armarLista(db, [d.venta]);
  const paquete = await paqueteDeVenta(db, saleId);
  const reservado = paquete ? await leerLoReservado(db, paquete, now) : { reservas: [], esperas: [] };
  const uso = paquete ? await usoDePaquete(db, paquete.id, now) : { usadas: 0, conAjustes: false, neto: 0 };
  // El de ahora y el que sustituyó: «Antes era la L-0044.» (una corrección deja los dos en la misma venta, S2).
  const [r, anterior] = await db.select({ snapshot: receipt.snapshot, p: receipt.prefix, n: receipt.number }).from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago'))).orderBy(desc(receipt.number)).limit(2);
  const [renglon] = await db.select({ typeKey: packageType.key, vigenciaDias: saleLine.validityDays }).from(saleLine).innerJoin(packageType, eq(packageType.id, saleLine.packageTypeId)).where(and(eq(saleLine.saleId, saleId), eq(saleLine.position, 1)));
  const traspaso = d.pagos.find((p) => p.fromPaymentId !== null);
  const [vieja] = traspaso ? await db.select({ saleId: payment.saleId }).from(payment).where(eq(payment.id, traspaso.fromPaymentId!)) : [];
  const corregido = d.pagos.filter((p) => p.status === 'pagado' && p.correctionId !== null).at(-1);
  const devueltos = d.reembolsos.filter((x) => x.status !== 'fallido');
  const folios = await db.select({ p: receipt.prefix, n: receipt.number }).from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'devolucion'))).orderBy(asc(receipt.number));
  const coaches = await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(inArray(teamMember.id, [...reservado.reservas, ...reservado.esperas].map((x) => x.coachId)));
  const coachDe = (id: string) => {
    const c = coaches.find((x) => x.id === id);
    return c ? coachShortName(c.name) : null;
  };
  const tiene = (k: PermissionKey) => e.permissions.has(k);
  const enPie = paquete && !paquete.voidedAt ? paquete : null;
  const suyos = enPie ? await loadPackages(db, enPie.studentId) : [];
  const este = suyos.find((x) => x.id === enPie?.id);
  const siguiente = este ? siguienteDe(suyos, este.id, hoy, await fechasEnFila(db, enPie!.studentId, suyos, hoy)) : null;
  const [a] = await db.select({ email: student.email, active: student.active }).from(student).where(eq(student.id, d.venta.studentId));
  const noSeCambia = este ? await porQueNoSeCambia(db, este, hoy) : null;
  const porElDinero = porQueNoElDinero(d);
  const porQueNo = porElDinero ?? porQueNoElUso(uso);
  const mismoDia = studioDate(d.venta.createdAt) === hoy;
  const { disponibleCents } = await dineroDeVenta(db, saleId);
  const regresar = !porQueNo && tiene('caja.anular') && tiene('caja.reembolsar') && disponibleCents > 0;
  const partes = partesPorOrigen(d, await ventasDeOrigen(db, d));
  // La que esta reemplazó, solo si era de otra alumna: «Estaba a nombre de Ana Lucía Pech. La pasó Ximena, 7:41 PM.»
  const [laDeAntes] = enLista.veniaDe ? await db.select({ id: sale.id, por: sale.voidedBy, cuando: sale.voidedAt }).from(sale).where(eq(sale.replacedBy, saleId)) : [];
  // La aceptada que no ha terminado, o la que pidió y nadie contesta (F7). Las dos apagan `cambiar` (`porQueNoSeCambia`).
  const pausa = !este ? null : este.pauses.some((x) => x.to >= hoy) ? 'aceptada' : (await pausaPorContestar(db, este.id)) ? 'pedida' : null;
  return {
    ...enLista,
    recibo: r ? leerRecibo(r.snapshot) : null,
    anticipoDe: vieja ? await folioDe(db, vieja.saleId) : null,
    vieneDeCambio: vieneDeUnCambio(d),
    // Quién y cuándo la cambió son los de la marca de la vieja (`voided_by`, `voided_at`): «La cambió Ximena, 6:05 PM.»
    reemplazadaPor: d.venta.replacedBy ? { saleId: d.venta.replacedBy, folio: await folioDe(db, d.venta.replacedBy), por: await nombreDe(db, d.venta.voidedBy), cuando: d.venta.voidedAt!.toISOString(), alumna: enLista.pasoA } : null,
    vieneDe: laDeAntes ? { saleId: laDeAntes.id, nombre: enLista.veniaDe!, por: await nombreDe(db, laDeAntes.por), cuando: laDeAntes.cuando!.toISOString() } : null,
    corregida: corregido ? { por: await nombreDe(db, corregido.registeredBy), cuando: corregido.createdAt.toISOString(), folioAnterior: anterior ? formatoFolio(anterior.p, anterior.n) : null } : null,
    anulada: d.venta.voidKind === 'anulada'
      ? {
          por: await nombreDe(db, d.venta.voidedBy), cuando: d.venta.voidedAt!.toISOString(), nota: d.venta.voidNote,
          regreso: sumarFormas(devueltos.flatMap((x) => (x.method === 'pasarela' ? [] : [{ method: x.method, amountCents: x.amountCents }]))),
          devoluciones: folios.map((f) => formatoFolio(f.p, f.n)),
        }
      : null,
    devoluciones: await leerDevoluciones(db, d, partes),
    reservas: reservado.reservas.map((x) => ({ bookingId: x.bookingId, classId: x.classId, cuando: x.startsAt.toISOString(), coach: coachDe(x.coachId), lugar: x.lugar })),
    esperas: reservado.esperas.map((x) => ({ entryId: x.entryId, classId: x.classId, cuando: x.startsAt.toISOString(), coach: coachDe(x.coachId), lugar: x.lugar })),
    typeKey: renglon.typeKey, vigenciaDias: renglon.vigenciaDias,
    // Ya anulado no vence ni espera a nadie.
    vence: enPie?.expiresOn ?? null, enFila: !!este && enFila(este, hoy),
    siguiente: siguiente ? { que: loQueSeLleva({ name: siguiente.name ?? '', classes: siguiente.classes }), clases: siguiente.classes } : null,
    correo: tiene('alumnas.ver') ? a.email : null,
    // La misma cuenta que hace la entrega (`deliverOne`): si apagó el correo, o su cuenta está de baja, no le llega.
    avisaPorCorreo: a.active && channelsFor('compra_anulada', await getPrefs(db, d.venta.studentId)).email === 'enviar',
    puede: {
      corregir: !porElDinero && formasDeCaja(d).length > 0 && tiene(mismoDia ? 'caja.corregir' : 'caja.corregir.otros'),
      // Vencido, o con una pausa en pie o sin contestar, no se cambia (D12); no es un motivo de `porQueNo`: anular sí se puede.
      cambiar: !porQueNo && !noSeCambia && tiene('caja.anular') && tiene(d.venta.cortesia ? 'paquetes.cortesia' : 'paquetes.vender'),
      // Una venta que viene de un cambio solo se anula regresando (D7).
      anular: !porQueNo && tiene('caja.anular') && (!vieneDeUnCambio(d) || regresar),
      regresar,
      reservar: d.venta.status === 'pagada' && !!paquete && !paquete.voidedAt && tiene('reservas.alumnas'),
    },
    regresoSugerido: regresar ? formasPorOrigen(d) : null,
    partesDelRegreso: regresar ? partes : null,
    porQueNo, usadas: uso.usadas, ajusteNeto: uso.conAjustes ? uso.neto : null, pausa, vio: vioDeVenta(d, reservado),
  };
}

/**
 * Corre una operación y, si la venta ya no estaba como se vio (`seRecarga`), le suma cómo está ahora (D14). También en
 * `YA_USADO`, para decir cuántas usó (`actual.usadas`). Quien la llama ya revisó el permiso con `ventaVisible`; aquí se revisa otra vez, para que
 * un error nunca lleve una venta que esa persona no puede ver (D16).
 */
export async function conComoQuedo<T>(db: Db, e: Equipo, saleId: string, now: Date, hacer: () => Promise<T>): Promise<T> {
  try {
    return await hacer();
  } catch (err) {
    if (err instanceof CajaError && (seRecarga(err.code) || err.code === 'YA_USADO') && err.actual === undefined) throw new CajaError(err.code, { actual: await ventaAbierta(db, e, saleId, now) });
    throw err;
  }
}
