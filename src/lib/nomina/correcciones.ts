import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { TOPE_NOMINA_CENTS, nominaCorreccion } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { losMismos } from './comparar';
import { type Diferencia, type Visto, abiertoDe, cerradoDe, diferencias, esObjeto, leerCorrecciones, mismasCausas } from './diferencias';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, cuentaDePeriodo, leerBase, nombresDe } from './leer';
import { claveDe, diaCerrado } from './periodos';
import { anotar, delAl, pesos, textoCorto } from './textos';
import type { PeriodoN } from './tipos';

/*
 * La corrección a mano (spec 4c §8.2): para lo que el sistema no puede ver, como una tarifa mal escrita. Entra al periodo
 * abierto más antiguo de esa coach y se quita mientras siga abierto. `id` es el envío: un doble toque guarda una sola.
 */

const vale = (cents: number) => Number.isInteger(cents) && cents !== 0 && Math.abs(cents) <= TOPE_NOMINA_CENTS;

/** Antes de guardarla: a dónde entra, el total de ese periodo hoy y el que quedaría, y del mismo periodo cerrado, la diferencia por decidir y los ids de las correcciones que ya tiene. */
export async function verCorreccion(db: Db, e: Equipo, i: { cierreId: string; coachId: string; cents: number }, now: Date): Promise<{ entraA: PeriodoN; antesCents: number; quedaCents: number; diferencia: Diferencia | null; correcciones: string[] }> {
  puedeNomina(e, 'ver');
  if (!vale(i.cents)) throw new NominaError('DATOS');
  const base = await leerBase(db);
  cerradoDe(base, i);
  const { periodo: entraA } = abiertoDe(base, i.coachId, now);
  const { coaches } = await cuentaDePeriodo(db, base, entraA, now);
  const antesCents = coaches.find((c) => c.coachId === i.coachId)?.totalCents ?? 0;
  const [diferencia = null] = await diferencias(db, base, now, i);
  return { entraA, antesCents, quedaCents: antesCents + i.cents, diferencia, correcciones: (await leerCorrecciones(db, i)).map((c) => c.id) };
}

/** Con lo que se veía: si otra persona ya decidió la diferencia o le puso otra corrección, o si ya se cerró el periodo al que se dijo que entraba (`entraA`), `CAMBIO`. */
export async function ponerCorreccion(db: Db, e: Equipo, i: Visto & { id: string; cierreId: string; coachId: string; cents: number; motivo: string; entraA: PeriodoN }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const motivo = textoCorto(i.motivo);
  if (motivo === '') throw new NominaError('FALTA_MOTIVO');
  if (!isUuid(i.id) || !vale(i.cents) || !esObjeto(i.entraA) || !esObjeto(i.vio) || !Array.isArray(i.vioCorrecciones)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    // Primero, si ese envío ya se guardó: no falla aunque el periodo que la recibió se haya cerrado después.
    const [ya] = await tx.select().from(nominaCorreccion).where(eq(nominaCorreccion.id, i.id));
    if (ya) {
      if (ya.cierreId === i.cierreId && ya.coachId === i.coachId && ya.cents === i.cents && ya.motivo === motivo) return;
      throw new NominaError('CAMBIO');
    }
    const base = await leerBase(tx);
    const de = cerradoDe(base, i);
    const [d] = await diferencias(tx, base, now, i);
    if (!mismasCausas(i.vio, d?.causas ?? []) || !losMismos(i.vioCorrecciones, (await leerCorrecciones(tx, i)).map((c) => c.id))) throw new NominaError('CAMBIO');
    const { periodo, dia } = abiertoDe(base, i.coachId, now);
    if (claveDe(i.entraA) !== claveDe(periodo)) throw new NominaError('CAMBIO');
    await tx.insert(nominaCorreccion).values({ id: i.id, cierreId: i.cierreId, coachId: i.coachId, dia, cents: i.cents, motivo, por: e.name, porId: e.id, createdAt: now });
    await anotar(tx, e, 'nomina.correccion', i.id, `Le puso a ${nombresDe(base).get(i.coachId)} una corrección de ${pesos(i.cents)} ${delAl(de)}, en el periodo ${delAl(periodo)}: «${motivo}»`);
  }, { instante: true });
}

/** Una que ya no está cuenta como quitada. `now` no se lee: que siga abierto lo dicen los cierres. */
export const quitarCorreccion: (db: Db, e: Equipo, id: string, now: Date) => Promise<void> = async (db, e, id) => {
  puedeNomina(e, 'editar');
  if (!isUuid(id)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const [c] = await tx.select().from(nominaCorreccion).where(eq(nominaCorreccion.id, id));
    if (!c) return;
    const base = await leerBase(tx);
    if (diaCerrado(calendarioDe(base), c.coachId, cierresDe(base), c.dia)) throw new NominaError('PERIODO_CERRADO');
    await tx.delete(nominaCorreccion).where(eq(nominaCorreccion.id, id));
    await anotar(tx, e, 'nomina.quitar_correccion', id, `Le quitó a ${nombresDe(base).get(c.coachId)} la corrección de ${pesos(c.cents)} ${delAl(cerradoDe(base, c))}: «${c.motivo}»`);
  });
};
