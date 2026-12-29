import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from '@/db';
import { nominaCierre, nominaCierreCoach, nominaPago } from '@/db/schema';
import { isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { diaDeMes } from '@/lib/fechas-es';
import { joinEs } from '@/lib/text';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { porNombre } from './leer';
import { anotar, anotarVarios, delAl, pesos, textoCorto } from './textos';
import type { PeriodoN } from './tipos';

/*
 * «Pagada» (spec 4c §7): una seña con su fecha, y si se quiere, cómo se pagó y una nota. No mueve dinero ni toca la foto ni
 * la Caja. El `envio` guardado reconoce un doble toque y es la versión de lo que se estaba viendo.
 */

export type Forma = 'transferencia' | 'efectivo' | 'otro';
/** Una sola: sin cantidad, es el total. Repartido: dos formas distintas que suman el total. */
export type ComoSePago = { forma: Forma } | { reparto: [{ forma: Forma; cents: number }, { forma: Forma; cents: number }] } | null;
export type PagoEscrito = { fecha: string; como: ComoSePago; nota: string | null };

const id = z.guid().toLowerCase();
const fecha = z.string().refine(isRealDate);
const forma = z.enum(['transferencia', 'efectivo', 'otro']);
const parte = z.strictObject({ forma, cents: z.int().positive() });
const como = z.union([z.strictObject({ forma }), z.strictObject({ reparto: z.tuple([parte, parte]).refine(([a, b]) => a.forma !== b.forma) })]).nullable();
const MARCAR = z.strictObject({ envio: id, cierreCoachId: id, fecha, como, nota: z.string().nullable() });
const CORREGIR = MARCAR.extend({ vio: id });
const QUITAR = z.strictObject({ cierreCoachId: id, vio: id });
// En la lista va solo la forma: el reparto y la nota se anotan después, al corregir.
const TODAS = z.strictObject({
  envio: id, cierreId: id, fecha,
  coaches: z.array(z.strictObject({ cierreCoachId: id, forma: forma.nullable() })).min(1).refine((l) => new Set(l.map((c) => c.cierreCoachId)).size === l.length),
});
function leido<T>(esquema: z.ZodType<T>, i: unknown): T {
  const r = esquema.safeParse(i);
  if (!r.success) throw new NominaError('DATOS');
  return r.data;
}

type Fila = typeof nominaPago.$inferSelect;
type Anotado = Pick<Fila, 'fecha' | 'transferenciaCents' | 'efectivoCents' | 'otroCents' | 'nota'>;
const FORMAS = [['transferencia', 'transferenciaCents', 'Transferencia'], ['efectivo', 'efectivoCents', 'Efectivo'], ['otro', 'otroCents', 'Otro']] as const;

/** Como se guarda: cada forma en su columna y las demás vacías, nunca en $0. */
function anotado(p: PagoEscrito, totalCents: number): Anotado {
  const partes = !p.como ? [] : 'forma' in p.como ? [{ forma: p.como.forma, cents: totalCents }] : p.como.reparto;
  const de = (f: Forma) => partes.find((x) => x.forma === f)?.cents ?? null;
  return { fecha: p.fecha, transferenciaCents: de('transferencia'), efectivoCents: de('efectivo'), otroCents: de('otro'), nota: textoCorto(p.nota) || null };
}
const igual = (a: Anotado, b: Anotado) => a.fecha === b.fecha && a.nota === b.nota && FORMAS.every(([, col]) => a[col] === b[col]);
function revisar(a: Anotado, totalCents: number, now: Date): void {
  if (a.fecha > studioDate(now)) throw new NominaError('FECHA_FUTURA');
  const partes = FORMAS.flatMap(([, col]) => a[col] ?? []);
  if (partes.length > 0 && partes.reduce((n, x) => n + x, 0) !== totalCents) throw new NominaError('NO_SUMA');
}

/** Con el año: la fecha puede ser de cualquier día de antes. */
function enTexto(a: Anotado): string {
  const formas = FORMAS.flatMap(([, col, nombre]) => (a[col] === null ? [] : [`${nombre} ${pesos(a[col])}`]));
  return `el ${diaDeMes(a.fecha)} de ${a.fecha.slice(0, 4)}, ${formas.length > 0 ? joinEs(formas) : 'sin forma'}${a.nota ? `, «${a.nota}»` : ''}`;
}

const cc = nominaCierreCoach;
const deLaFoto = { id: cc.id, coachId: cc.coachId, nombre: cc.nombre, totalCents: cc.totalCents, desde: nominaCierre.desde, hasta: nominaCierre.hasta, pago: nominaPago };
type DeLaFoto = { id: string; coachId: string; nombre: string; totalCents: number; desde: string; hasta: string; pago: Fila | null };
const leerFoto = (tx: Tx, donde: ReturnType<typeof eq>): Promise<DeLaFoto[]> =>
  tx.select(deLaFoto).from(cc).innerJoin(nominaCierre, eq(nominaCierre.id, cc.cierreId)).leftJoin(nominaPago, eq(nominaPago.cierreCoachId, cc.id)).where(donde);
async function leerUna(tx: Tx, cierreCoachId: string): Promise<DeLaFoto> {
  const [c] = await leerFoto(tx, eq(cc.id, cierreCoachId));
  // Las de un periodo abierto no están: todavía no tienen foto.
  if (!c) throw new NominaError('NO_EXISTE');
  return c;
}
const porNombreDe = (a: DeLaFoto, b: DeLaFoto) => porNombre({ nombre: a.nombre, id: a.coachId }, { nombre: b.nombre, id: b.coachId });
const loDe = (c: DeLaFoto) => `${c.nombre} ${delAl(c)}, ${pesos(c.totalCents)}`;

async function guardar(tx: Tx, e: Equipo, envio: string, marcadas: { c: DeLaFoto; a: Anotado }[], now: Date): Promise<void> {
  await tx.insert(nominaPago).values(marcadas.map(({ c, a }) => ({ cierreCoachId: c.id, totalCents: c.totalCents, ...a, envio, por: e.name, porId: e.id, createdAt: now })));
  await anotarVarios(tx, e, marcadas.map(({ c, a }) => ['nomina.pagada', c.id, `Marcó pagado lo de ${loDe(c)}: ${enTexto(a)}`]));
}

export async function marcarPagada(db: Db, e: Equipo, i: { envio: string; cierreCoachId: string } & PagoEscrito, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const { envio, cierreCoachId, ...p } = leido(MARCAR, i);
  await enNomina(db, async (tx) => {
    const c = await leerUna(tx, cierreCoachId);
    const a = anotado(p, c.totalCents);
    if (c.pago) {
      if (c.pago.envio === envio && igual(c.pago, a)) return;
      throw new NominaError('CAMBIO');
    }
    if (c.totalCents <= 0) throw new NominaError('TOTAL_CERO');
    revisar(a, c.totalCents, now);
    await guardar(tx, e, envio, [{ c, a }], now);
  });
}

/** Todas o ninguna. `coaches`: la lista entera que se veía; si ya no es la que falta de marcar, `CAMBIO`. */
export async function marcarTodas(
  db: Db, e: Equipo, i: { envio: string; cierreId: string; fecha: string; coaches: { cierreCoachId: string; forma: Forma | null }[] }, now: Date,
): Promise<void> {
  puedeNomina(e, 'editar');
  const { envio, cierreId, fecha: dia, coaches } = leido(TODAS, i);
  await enNomina(db, async (tx) => {
    const todas = (await leerFoto(tx, eq(cc.cierreId, cierreId))).sort(porNombreDe);
    if (todas.length === 0) throw new NominaError('NO_EXISTE');
    const formaDe = new Map(coaches.map((c) => [c.cierreCoachId, c.forma]));
    const conAnotado = (cs: DeLaFoto[]) => cs.map((c) => {
      const f = formaDe.get(c.id);
      return { c, a: anotado({ fecha: dia, como: f ? { forma: f } : null, nota: null }, c.totalCents) };
    });
    const pedidas = conAnotado(todas.filter((c) => formaDe.has(c.id)));
    if (pedidas.length !== coaches.length) throw new NominaError('CAMBIO');
    if (pedidas.every(({ c, a }) => c.pago?.envio === envio && igual(c.pago, a))) return;
    const faltan = todas.filter((c) => c.totalCents > 0 && !c.pago);
    if (faltan.length !== coaches.length || faltan.some((c) => !formaDe.has(c.id))) throw new NominaError('CAMBIO');
    for (const { c, a } of pedidas) revisar(a, c.totalCents, now);
    await guardar(tx, e, envio, pedidas, now);
  });
}

/** `vio`: el `envio` del pago que se estaba viendo. */
export async function corregirPagada(db: Db, e: Equipo, i: { envio: string; cierreCoachId: string; vio: string } & PagoEscrito, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const { envio, cierreCoachId, vio, ...p } = leido(CORREGIR, i);
  await enNomina(db, async (tx) => {
    const c = await leerUna(tx, cierreCoachId);
    if (!c.pago) throw new NominaError('CAMBIO');
    const a = anotado(p, c.totalCents);
    const yaAsi = igual(c.pago, a);
    if (c.pago.envio === envio && yaAsi) return;
    // Con el mismo envío que ya está guardado, la versión no cambiaría.
    if (c.pago.envio !== vio || envio === vio) throw new NominaError('CAMBIO');
    if (yaAsi) return;
    revisar(a, c.totalCents, now);
    await tx.update(nominaPago).set({ ...a, envio, corregidaPor: e.name, corregidaPorId: e.id, corregidaAt: now }).where(eq(nominaPago.cierreCoachId, c.id));
    await anotar(tx, e, 'nomina.pagada_corregir', c.id, `Corrigió el pago de ${loDe(c)}. Decía: ${enTexto(c.pago)}. Ahora: ${enTexto(a)}`);
  });
}

/** Borra todo lo anotado. Una que ya no está cuenta como hecha. `now` no se lee: la bitácora lleva la hora de la base. */
export const quitarPagada: (db: Db, e: Equipo, i: { cierreCoachId: string; vio: string }, now: Date) => Promise<void> = async (db, e, i) => {
  puedeNomina(e, 'editar');
  const { cierreCoachId, vio } = leido(QUITAR, i);
  await enNomina(db, async (tx) => {
    const c = await leerUna(tx, cierreCoachId);
    if (!c.pago) return;
    if (c.pago.envio !== vio) throw new NominaError('CAMBIO');
    await tx.delete(nominaPago).where(eq(nominaPago.cierreCoachId, c.id));
    await anotar(tx, e, 'nomina.pagada_quitar', c.id, `Le quitó «Pagada» a lo de ${loDe(c)}. Decía: ${enTexto(c.pago)}`);
  });
};

/** Lo cerrado que falta de marcar, del periodo más viejo al más nuevo. Lo de $0 no se paga. */
export async function faltaPagar(db: Db, e: Equipo): Promise<{ cierreId: string; periodo: PeriodoN; coaches: { cierreCoachId: string; nombre: string; totalCents: number }[] }[]> {
  puedeNomina(e, 'ver');
  const c = nominaCierre;
  const filas = await db
    .select({ cierreId: c.id, desde: c.desde, hasta: c.hasta, cada: c.cada, corto: c.corto, cierreCoachId: cc.id, id: cc.coachId, nombre: cc.nombre, totalCents: cc.totalCents })
    .from(cc)
    .innerJoin(c, eq(c.id, cc.cierreId))
    .leftJoin(nominaPago, eq(nominaPago.cierreCoachId, cc.id))
    .where(and(gt(cc.totalCents, 0), isNull(nominaPago.cierreCoachId)))
    .orderBy(asc(c.desde), asc(c.hasta), asc(c.cada));
  return [...Map.groupBy(filas, (f) => f.cierreId)].map(([cierreId, suyas]) => {
    const { desde, hasta, cada, corto } = suyas[0];
    return { cierreId, periodo: { desde, hasta, cada, corto }, coaches: suyas.sort(porNombre).map(({ cierreCoachId, nombre, totalCents }) => ({ cierreCoachId, nombre, totalCents })) };
  });
}
