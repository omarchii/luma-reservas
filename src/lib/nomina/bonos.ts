import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { TOPE_NOMINA_CENTS, nominaBono } from '@/db/schema';
import { isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { diaDeMes } from '@/lib/fechas-es';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, coachesCon, leerBase, nombresDe } from './leer';
import { claveDe, diaCerrado } from './periodos';
import { anotar, delAl, pesos, textoCorto } from './textos';
import type { PeriodoN } from './tipos';

/*
 * Los bonos a mano (spec 4c §5.4): van a un periodo abierto de esa coach y se quitan mientras siga abierto. `id` es el envío:
 * un doble toque guarda uno solo.
 */

export async function ponerBono(db: Db, e: Equipo, i: { id: string; coachId: string; periodo: PeriodoN; cents: number; motivo: string }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const motivo = textoCorto(i.motivo);
  if (motivo === '') throw new NominaError('FALTA_MOTIVO');
  if (!isUuid(i.id) || !isRealDate(i.periodo.desde) || !Number.isInteger(i.cents) || i.cents < 1 || i.cents > TOPE_NOMINA_CENTS) throw new NominaError('DATOS');
  const p = i.periodo;
  await enNomina(db, async (tx) => {
    // Primero, si ese envío ya se guardó: no falla aunque su periodo se haya cerrado después.
    const [ya] = await tx.select().from(nominaBono).where(eq(nominaBono.id, i.id));
    if (ya) {
      if (ya.coachId === i.coachId && ya.cents === i.cents && ya.motivo === motivo && ya.dia >= p.desde && ya.dia <= p.hasta) return;
      throw new NominaError('CAMBIO');
    }
    const base = await leerBase(tx);
    calendarioDe(base);
    const hoy = studioDate(now);
    if (p.desde > hoy) throw new NominaError('NO_HA_EMPEZADO');
    if (!coachesCon(base, p).includes(i.coachId)) throw new NominaError('NO_EXISTE');
    if (cierresDe(base).has(claveDe(p))) throw new NominaError('PERIODO_CERRADO');
    await tx.insert(nominaBono).values({ id: i.id, coachId: i.coachId, dia: hoy > p.hasta ? p.hasta : hoy, cents: i.cents, motivo, por: e.name, porId: e.id, createdAt: now });
    await anotar(tx, e, 'nomina.bono', i.id, `Le puso a ${nombresDe(base).get(i.coachId)} un bono de ${pesos(i.cents)} ${delAl(p)}: «${motivo}»`);
  });
}

/** Uno que ya no está cuenta como quitado. `now` no se lee: que siga abierto lo dicen los cierres. */
export const quitarBono: (db: Db, e: Equipo, id: string, now: Date) => Promise<void> = async (db, e, id) => {
  puedeNomina(e, 'editar');
  if (!isUuid(id)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const [b] = await tx.select().from(nominaBono).where(eq(nominaBono.id, id));
    if (!b) return;
    const base = await leerBase(tx);
    if (diaCerrado(calendarioDe(base), b.coachId, cierresDe(base), b.dia)) throw new NominaError('PERIODO_CERRADO');
    await tx.delete(nominaBono).where(eq(nominaBono.id, id));
    await anotar(tx, e, 'nomina.quitar_bono', id, `Le quitó a ${nombresDe(base).get(b.coachId)} el bono de ${pesos(b.cents)} del ${diaDeMes(b.dia)}: «${b.motivo}»`);
  });
};
