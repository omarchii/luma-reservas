import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { loadFilas } from '@/lib/alumna/espera';
import { dayParts, type CoachView } from '@/lib/alumna/horario';
import { loadSaldo, saldoTexto, type Saldo } from '@/lib/alumna/saldo';
import { studioDate, studioTime } from '@/lib/booking/time';
import type { CompraParaAlumna } from './leer';

/*
 * Lo que pinta el resultado de una compra pagada además de la compra (T4): su saldo de verdad para el boleto cargado, su
 * clase en palabras y la fila de su oferta viva, que es lo que toma «Tomar mi lugar». Solo lee, y todo se puede mandar al
 * navegador.
 */

export type BoletoCargado = {
  /** Las clases que le quedan; null con el Ilimitado (el ∞). */
  numero: number | null;
  /** Bajo el número: «clases», «clase» o «sin límite», las palabras de Tu paquete (`tu-paquete.ts`). */
  unidad: string;
  /** «clases te quedan» y «de 12 · vence 30 dic» (`saldoTexto`). */
  titulo: string;
  sub: string;
};

export type ClaseDelResultado = {
  id: string;
  /** Día de Cancún: a él regresa «Elegir otra clase». */
  date: string;
  /** "10:00" */
  time: string;
  /** «Hoy, lunes 30». */
  dia: string;
  duracion: number;
  coach: Pick<CoachView, 'short' | 'photo'> | null;
};

export type DatosResultado = { boleto: BoletoCargado; clase: ClaseDelResultado | null; ofertaId: string | null };

function boletoDe(s: Saldo): BoletoCargado {
  const t = saldoTexto(s);
  if (t.big === '∞') return { numero: null, unidad: 'sin límite', titulo: t.title, sub: t.sub };
  return { numero: t.big, unidad: t.big === 1 ? 'clase' : 'clases', titulo: t.title, sub: t.sub };
}

export async function datosDelResultado(db: DbOrTx, studentId: string, compra: CompraParaAlumna, now: Date): Promise<DatosResultado> {
  const boleto = boletoDe(await loadSaldo(db, studentId, now));
  if (!compra.clase) return { boleto, clase: null, ofertaId: null };
  const { id, startsAt } = compra.clase;
  const [c] = await db.select({ localDate: classSession.localDate, duracion: classSession.durationMinutes }).from(classSession).where(eq(classSession.id, id));
  const oferta = (await loadFilas(db, studentId, now, { soloOfertas: true })).find((f) => f.classId === id);
  return {
    boleto,
    clase: { id, date: c.localDate, time: studioTime(startsAt), dia: dayParts(c.localDate, studioDate(now)).title, duracion: c.duracion, coach: compra.coach },
    ofertaId: oferta?.entryId ?? null,
  };
}
