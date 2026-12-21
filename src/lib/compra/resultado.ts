import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, saleLine } from '@/db/schema';
import { loadFilas } from '@/lib/alumna/espera';
import { dayParts, type CoachView } from '@/lib/alumna/horario';
import { saldoTexto, type Saldo } from '@/lib/alumna/saldo';
import { loadPackages } from '@/lib/booking/core';
import type { PackageView } from '@/lib/booking/decide';
import { studioDate, studioTime } from '@/lib/booking/time';
import type { CompraParaAlumna } from './leer';

/*
 * Lo que pinta el resultado de una compra pagada además de la compra (T4): lo que queda del paquete que compró, su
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

/** `boleto`: null si la compra no dejó un paquete que enseñar (sin entregar, o su paquete ya no aparece). */
export type DatosResultado = { boleto: BoletoCargado | null; clase: ClaseDelResultado | null; ofertaId: string | null };

/** El saldo de un solo paquete, con las reglas de `saldoResumen`. En fila también: es lo que acaba de comprar. */
function saldoDe(p: PackageView, today: string): Saldo {
  if (p.expiresOn < today) return { kind: 'terminado' };
  if (p.classes === null) return { kind: 'ilimitado', vence: p.expiresOn };
  return p.balance > 0 ? { kind: 'clases', quedan: p.balance, de: p.classes, vence: p.expiresOn } : { kind: 'terminado' };
}

/** El boleto cargado: el paquete que dejó esta compra, no toda su cuenta (puede tener otro vigente). */
async function boletoDe(db: DbOrTx, studentId: string, saleId: string, today: string): Promise<BoletoCargado | null> {
  const [linea] = await db.select({ packageId: saleLine.packageId }).from(saleLine).where(and(eq(saleLine.saleId, saleId), eq(saleLine.position, 1)));
  if (!linea?.packageId) return null;
  const suyo = (await loadPackages(db, studentId)).find((p) => p.id === linea.packageId);
  if (!suyo) return null;
  const t = saldoTexto(saldoDe(suyo, today));
  if (t.big === '∞') return { numero: null, unidad: 'sin límite', titulo: t.title, sub: t.sub };
  return { numero: t.big, unidad: t.big === 1 ? 'clase' : 'clases', titulo: t.title, sub: t.sub };
}

export async function datosDelResultado(db: DbOrTx, studentId: string, compra: CompraParaAlumna, now: Date): Promise<DatosResultado> {
  const { estado, claseDespues } = compra.vista;
  const boleto = estado === 'pagada_sin_entregar' ? null : await boletoDe(db, studentId, compra.saleId, studioDate(now));
  if (!compra.clase) return { boleto, clase: null, ofertaId: null };
  const { id, startsAt } = compra.clase;
  const [c] = await db.select({ localDate: classSession.localDate, duracion: classSession.durationMinutes }).from(classSession).where(eq(classSession.id, id));
  const oferta = claseDespues === 'tomar_mi_lugar' ? (await loadFilas(db, studentId, now, { soloOfertas: true })).find((f) => f.classId === id) : undefined;
  return {
    boleto,
    clase: { id, date: c.localDate, time: studioTime(startsAt), dia: dayParts(c.localDate, studioDate(now)).title, duracion: c.duracion, coach: compra.coach },
    ofertaId: oferta?.entryId ?? null,
  };
}
