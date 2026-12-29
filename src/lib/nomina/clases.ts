import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { nominaCierreCoach, nominaCierreRenglon, nominaClase } from '@/db/schema';
import { lockClasses, type ClassRow } from '@/lib/booking/core';
import type { Equipo } from '@/lib/equipo/acceso';
import { claseEnTexto } from '@/lib/equipo/lista';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, leerBase, leerClases, nombresDe, type Base } from './leer';
import { diaCerrado } from './periodos';
import { anotar, textoCorto } from './textos';
import { tarifaDe } from './vigente';

/*
 * Lo que Gerencia decide de una clase (spec 4c §3 y §4.4): pagarla o no, y si no cuenta como suplencia. Primero el candado
 * del pago y después las clases, en su orden de siempre (`lockClasses`); ya bloqueadas se leen sus reservas y lo decidido. Si
 * la clase cambia después, la base anula la decisión (drizzle/0035_nomina.sql); las anuladas se quedan.
 */

const viva = (claseIds: string[], tipo: 'pago' | 'suplencia') => and(inArray(nominaClase.claseId, claseIds), eq(nominaClase.tipo, tipo), isNull(nominaClase.anuladaAt));
const cerrada = (base: Base, c: Pick<ClassRow, 'coachId' | 'localDate'>) => diaCerrado(calendarioDe(base), c.coachId, cierresDe(base), c.localDate);
const antes = (d: { pagar: boolean | null; motivo: string | null }) => `antes, ${d.pagar ? 'pagarla' : 'no pagarla'}: «${d.motivo}»`;
const termino = (c: ClassRow, now: Date) => now.getTime() >= c.startsAt.getTime() + c.durationMinutes * 60_000;

/**
 * Pagar o no la tarifa de una vacía o cancelada. Decidir otra vez reemplaza la decisión viva; lo mismo otra vez no hace nada.
 * `vio.decisionId`: la decisión que se estaba viendo, o null; si otra persona ya decidió o la quitó, `CAMBIO`.
 */
export async function decidirClase(
  db: Db, e: Equipo, i: { claseId: string; pagar: boolean; motivo: string; vio: { coachId: string; estado: 'vacia' | 'cancelada'; decisionId: string | null } }, now: Date,
): Promise<void> {
  puedeNomina(e, 'editar');
  const motivo = textoCorto(i.motivo);
  if (motivo === '') throw new NominaError('FALTA_MOTIVO');
  if (typeof i.pagar !== 'boolean') throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const { inicio } = calendarioDe(base);
    const [cls] = (await lockClasses(tx, [i.claseId])).values();
    const c = (await leerClases(tx, { desde: cls.localDate, hasta: cls.localDate })).find((x) => x.id === cls.id);
    // La que quitó un horario nuevo no llega; una por dar nunca se vio vacía.
    if (!c || (c.estado === 'por_dar' && i.vio.estado === 'vacia')) throw new NominaError('NADA_QUE_DECIDIR');
    if (c.coachId !== i.vio.coachId || c.estado !== i.vio.estado) throw new NominaError('CAMBIO');
    if (c.decision?.pagar === i.pagar && c.decision.motivo === motivo) return;
    if ((c.decision?.id ?? null) !== i.vio.decisionId) throw new NominaError('CAMBIO');
    if (c.dia < inicio) throw new NominaError('NADA_QUE_DECIDIR');
    if (cerrada(base, cls)) throw new NominaError('PERIODO_CERRADO');
    // Por venir todavía se puede volver a abrir; y sin tarifa no hay qué pagar.
    if (c.estado === 'cancelada' && (!termino(cls, now) || (tarifaDe(base.tarifas.filter((t) => t.coachId === c.coachId), c.dia)?.cents ?? null) === null)) throw new NominaError('NADA_QUE_DECIDIR');
    await tx.delete(nominaClase).where(viva([c.id], 'pago'));
    await tx.insert(nominaClase).values({ claseId: c.id, coachId: c.coachId, tipo: 'pago', estado: i.vio.estado, pagar: i.pagar, motivo, por: e.name, porId: e.id, createdAt: now });
    const como = c.estado === 'cancelada' ? 'cancelada' : 'en la que no vino nadie';
    await anotar(tx, e, 'nomina.decidir_clase', c.id, `Decidió ${i.pagar ? 'pagarle' : 'no pagarle'} a ${nombresDe(base).get(c.coachId)} ${claseEnTexto(cls)}, ${como}: «${motivo}»${c.decision ? ` (${antes(c.decision)})` : ''}`);
  });
}

/** Quita la decisión viva: vuelve a mandar el ajuste. Sin ninguna, ya está como se pide; si es otra que la que se veía (`vio`), `CAMBIO`. `now` no se lee: que siga abierto lo dicen los cierres. */
export const regresarClase: (db: Db, e: Equipo, i: { claseId: string; vio: string | null }, now: Date) => Promise<void> = async (db, e, i) => {
  puedeNomina(e, 'editar');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    calendarioDe(base);
    const [cls] = (await lockClasses(tx, [i.claseId])).values();
    const [d] = await tx.select().from(nominaClase).where(viva([cls.id], 'pago'));
    if (!d) return;
    if (d.id !== i.vio) throw new NominaError('CAMBIO');
    // Con el periodo cerrado manda la foto, y un «No pagarla» de después se regresa con su diferencia.
    if (cerrada(base, cls)) throw new NominaError('PERIODO_CERRADO');
    await tx.delete(nominaClase).where(eq(nominaClase.id, d.id));
    await anotar(tx, e, 'nomina.regresar_clase', cls.id, `Regresó ${claseEnTexto(cls)}, de ${nombresDe(base).get(cls.coachId)}, a como estaba (${antes(d)})`);
  });
};

/** Con el periodo cerrado, la seña solo se toca en una clase que no está en la foto de esa coach. La que está ahí es de uno cerrado. */
async function fueraDeLaFoto(tx: Tx, clases: readonly ClassRow[]): Promise<void> {
  const enFoto = await tx
    .select({ claseId: nominaCierreRenglon.claseId, coachId: nominaCierreCoach.coachId })
    .from(nominaCierreRenglon)
    .innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, nominaCierreRenglon.cierreCoachId))
    .where(inArray(nominaCierreRenglon.claseId, clases.map((c) => c.id)));
  const malas = clases.filter((c) => enFoto.some((f) => f.claseId === c.id && f.coachId === c.coachId));
  if (malas.length > 0) throw new NominaError('YA_EN_LA_FOTO', malas.map((c) => c.id));
}

/** Una clase de la lista, con la coach que se estaba viendo. */
type SenaVista = { claseId: string; coachId: string };
/** Las clases ya bloqueadas, por hora, y las que tienen la seña quitada. Si alguna ya es de otra coach, `CAMBIO`: su bono es otro. */
async function paraLaSena(tx: Tx, vistas: readonly SenaVista[]) {
  const base = await leerBase(tx);
  const { inicio } = calendarioDe(base);
  const bloqueadas = await lockClasses(tx, vistas.map((v) => v.claseId));
  const clases = [...bloqueadas.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const deOtra = clases.filter((c) => vistas.some((v) => bloqueadas.get(v.claseId) === c && v.coachId !== c.coachId));
  if (deOtra.length > 0) throw new NominaError('CAMBIO', deOtra.map((c) => c.id));
  const vivas = await tx.select({ claseId: nominaClase.claseId }).from(nominaClase).where(viva(clases.map((c) => c.id), 'suplencia'));
  return { base, inicio, clases, quitadas: new Set(vivas.map((v) => v.claseId)) };
}
async function anotarSena(tx: Tx, e: Equipo, base: Base, que: 'quitar' | 'volver', clases: readonly ClassRow[]): Promise<void> {
  const nombre = (id: string | null) => (id && nombresDe(base).get(id)) ?? 'otra coach';
  const cual = (c: ClassRow) => `${claseEnTexto(c)} (${nombre(c.coachId)} cubrió a ${nombre(c.coachTitularId)})`;
  const varias = clases.length > 1;
  const cuales = varias ? `${clases.length} clases: ${new Intl.ListFormat('es-MX').format(clases.map((c) => cual(c).replace('la clase del', 'la del')))}` : cual(clases[0]);
  const frase = que === 'quitar' ? `Quitó la seña de suplencia a ${cuales}` : `Volvió a contar como suplencia ${cuales}`;
  await anotar(tx, e, que === 'quitar' ? 'nomina.quitar_suplencia' : 'nomina.volver_suplencia', varias ? null : clases[0].id, frase);
}

/** «No cuenta como suplencia», en una o en varias: todas o ninguna. La que ya la tenía quitada se queda como está. */
export async function quitarSuplencia(db: Db, e: Equipo, vistas: SenaVista[], now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  if (vistas.length === 0) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const { base, inicio, clases, quitadas } = await paraLaSena(tx, vistas);
    const faltan = clases.filter((c) => !quitadas.has(c.id));
    if (faltan.length === 0) return;
    const yaNo = faltan.filter((c) => c.coachTitularId === null || c.coachTitularId === c.coachId || c.cancelOrigen === 'horario');
    if (yaNo.length > 0) throw new NominaError('CAMBIO', yaNo.map((c) => c.id));
    const deAntes = faltan.filter((c) => c.localDate < inicio);
    if (deAntes.length > 0) throw new NominaError('NADA_QUE_DECIDIR', deAntes.map((c) => c.id));
    await fueraDeLaFoto(tx, faltan);
    await tx.insert(nominaClase).values(faltan.map((c) => ({ claseId: c.id, coachId: c.coachId, tipo: 'suplencia' as const, por: e.name, porId: e.id, createdAt: now })));
    await anotarSena(tx, e, base, 'quitar', faltan);
  });
}

/** «Sí cuenta como suplencia»: todas o ninguna. La que ya cuenta se queda como está. `now` no se lee. */
export const volverSuplencia: (db: Db, e: Equipo, vistas: SenaVista[], now: Date) => Promise<void> = async (db, e, vistas) => {
  puedeNomina(e, 'editar');
  if (vistas.length === 0) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const { base, clases, quitadas } = await paraLaSena(tx, vistas);
    const suyas = clases.filter((c) => quitadas.has(c.id));
    if (suyas.length === 0) return;
    await fueraDeLaFoto(tx, suyas);
    await tx.delete(nominaClase).where(viva(suyas.map((c) => c.id), 'suplencia'));
    await anotarSena(tx, e, base, 'volver', suyas);
  });
};
