import { and, asc, desc, eq, gte, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, DbOrTx, Tx } from '@/db';
import { cashMovement, payment, receipt, sale, saleLine, student, user } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { isRealDate, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { SaleRow } from '@/lib/dinero/candados';
import { formatoFolio } from '@/lib/dinero/folio';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { plano, planoJs } from '@/lib/equipo/reservas';
import { loQueSeLleva } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { sumarFormas } from './dinero-venta';
import { movimientosDelDia, paraCuadrar, rangoDelDia, totalDe, ventasQueCuentan, type MovimientoDeCaja } from './movimientos';
import type { EstadoVenta, FormaCaja, VentaEnLista } from './tipos';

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
