import { and, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, saleLine } from '@/db/schema';
import { loadFilas } from '@/lib/alumna/espera';
import { dayParts, type CoachView } from '@/lib/alumna/horario';
import { saldoTexto, type Saldo } from '@/lib/alumna/saldo';
import { loadPackages } from '@/lib/booking/core';
import { bookingWindow, type PackageView } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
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
  /** Si el estudio la canceló o la movió de la hora que ella vio al apartar (R26, `cambioDe`); null si no. */
  cambio: 'cancelada' | 'movida' | null;
};

/** `boleto`: null si la compra no dejó un paquete que enseñar (sin entregar, o su paquete ya no aparece). */
export type DatosResultado = { boleto: BoletoCargado | null; clase: ClaseDelResultado | null; ofertaId: string | null };

/** El saldo de un solo paquete, con las reglas de `saldoResumen`. En fila también: es lo que acaba de comprar. */
function saldoDe(p: PackageView, today: string): Saldo {
  if (p.expiresOn < today) return { kind: 'terminado' };
  if (p.classes === null) return { kind: 'ilimitado', vence: p.expiresOn };
  return p.balance > 0 ? { kind: 'clases', quedan: p.balance, de: p.classes, vence: p.expiresOn } : { kind: 'terminado' };
}

/** El paquete que dejó esta compra, no toda su cuenta (puede tener otro vigente). null sin entregar o si el estudio lo anuló. */
async function paqueteDe(db: DbOrTx, studentId: string, saleId: string): Promise<PackageView | null> {
  const [linea] = await db.select({ packageId: saleLine.packageId }).from(saleLine).where(and(eq(saleLine.saleId, saleId), eq(saleLine.position, 1)));
  if (!linea?.packageId) return null;
  return (await loadPackages(db, studentId)).find((p) => p.id === linea.packageId) ?? null;
}

/**
 * Una compra vieja (R25, 2026-12-21): el paquete que dejó ya se acabó (le quedan 0) o ya venció, por sus movimientos y su
 * vigencia con el día del estudio; los mismos dos casos de «Terminado» y «Vencido» en Pagos y recibos. La página lleva a su
 * recibo, salvo que la clase de la compra siga `reservada`: quien compró una sola clase y ya la reservó también tiene 0, y
 * eso no es una compra vieja; esa pregunta va antes que esta (`Reservada`, en la página).
 * Nunca lo es sin un paquete en pie (sin entregar, anulado): ahí la pantalla dice qué pasó. En fila tampoco: tiene sus clases.
 */
export async function esCompraVieja(db: DbOrTx, studentId: string, saleId: string, now: Date): Promise<boolean> {
  const suyo = await paqueteDe(db, studentId, saleId);
  return suyo !== null && saldoDe(suyo, studioDate(now)).kind === 'terminado';
}

/** El boleto cargado de su paquete. */
async function boletoDe(db: DbOrTx, studentId: string, saleId: string, today: string): Promise<BoletoCargado | null> {
  const suyo = await paqueteDe(db, studentId, saleId);
  if (!suyo) return null;
  const t = saldoTexto(saldoDe(suyo, today));
  if (t.big === '∞') return { numero: null, unidad: 'sin límite', titulo: t.title, sub: t.sub };
  return { numero: t.big, unidad: t.big === 1 ? 'clase' : 'clases', titulo: t.title, sub: t.sub };
}

/**
 * R26 (2026-12-21): si el estudio canceló su clase o la movió de hora, según cómo está hoy.
 * - `cancelada`: la clase está cancelada, o su lugar se soltó por eso y ella sigue sin verla en su horario (el estudio dejó de
 *   enseñar su día: `clase_cancelada` con la clase en pie, `abrir-dias.ts`). Si se volvió a abrir, no se dice, tenga lugar o no.
 * - `movida`: ya no empieza a la hora que ella vio al apartar (`payment_hold.class_starts_at`, la que compara `reservarAlPagarTx`).
 *   Sin lugar guardado no se sabe qué hora vio: null.
 */
async function cambioDe(db: DbOrTx, compra: CompraParaAlumna, c: { status: string; startsAt: Date; localDate: string; abiertaSolaAt: Date | null }, now: Date): Promise<ClaseDelResultado['cambio']> {
  if (c.status === 'cancelada') return 'cancelada';
  if (compra.vista.porQuePerdio === 'clase_cancelada') {
    const ventana = bookingWindow(c.startsAt, now, await getBookingRules(db), await diasAbiertos(db, c.localDate), c.abiertaSolaAt !== null);
    if (ventana === 'aun_no') return 'cancelada';
  }
  const vio = compra.eleccion.claseVista;
  return vio && vio.getTime() !== c.startsAt.getTime() ? 'movida' : null;
}

export async function datosDelResultado(db: DbOrTx, studentId: string, compra: CompraParaAlumna, now: Date): Promise<DatosResultado> {
  const { estado, claseDespues } = compra.vista;
  const boleto = estado === 'pagada_sin_entregar' ? null : await boletoDe(db, studentId, compra.saleId, studioDate(now));
  if (!compra.clase) return { boleto, clase: null, ofertaId: null };
  const { id, startsAt } = compra.clase;
  const [c] = await db
    .select({ localDate: classSession.localDate, duracion: classSession.durationMinutes, status: classSession.status, abiertaSolaAt: classSession.abiertaSolaAt })
    .from(classSession)
    .where(eq(classSession.id, id));
  const oferta = claseDespues === 'tomar_mi_lugar' ? (await loadFilas(db, studentId, now, { soloOfertas: true })).find((f) => f.classId === id) : undefined;
  return {
    boleto,
    clase: { id, date: c.localDate, time: studioTime(startsAt), dia: dayParts(c.localDate, studioDate(now)).title, duracion: c.duracion, coach: compra.coach, cambio: await cambioDe(db, compra, { ...c, startsAt }, now) },
    ofertaId: oferta?.entryId ?? null,
  };
}
