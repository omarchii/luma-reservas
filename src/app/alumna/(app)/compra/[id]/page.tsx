import type { Metadata } from 'next';
import { and, desc, eq } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { Pago, type EleccionDeCompra } from '@/components/alumna/compra/pago';
import { Resultado } from '@/components/alumna/compra/resultado';
import { db } from '@/db';
import { MOTIVOS_RECHAZO, classSession, paymentHold, reformer, saleLine } from '@/db/schema';
import { loadEscribenos } from '@/lib/alumna/escribenos';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { dayLabelShort, studioDate, studioTime } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { vuelveDePagar } from '@/lib/compra/volver';
import { timeLabel } from '@/lib/dates';
import { conductorDe } from '@/lib/pagos/conductores';

export const metadata: Metadata = { title: 'Pago' };

/*
 * La compra de la alumna (`/compra/<id>`, spec 3b §3 y §4; T3 del plan de las pantallas de la compra). Se entra y se sale
 * con carga completa (R2): la CSP abierta a la pasarela solo vive aquí. Lo que enseña lo dice `compraParaAlumna`; la
 * página solo junta lo que la pantalla pinta además (la coach, el número del reformer, el WhatsApp del estudio).
 * `anulada` lleva al recibo (R6); los pagados pintan el resultado (T4); lo demás, Pago.
 */

/**
 * Lo que eligió para esta compra, leído de la venta (ya se sabe que es suya): el paquete y lo que vio de él, la clase y el
 * reformer de su último lugar. Lo usan «Regresar» (Elige tu paquete con lo mismo) y «Empezar otra vez» (R6).
 * Pendiente para la sesión: `CompraParaAlumna` no trae el paquete ni el reformer (R12: lo suma la sesión entre tandas).
 */
async function eleccionDe(saleId: string) {
  const [linea] = await db
    .select({ typeId: saleLine.packageTypeId, priceCents: saleLine.listPriceCents, classes: saleLine.classes, validityDays: saleLine.validityDays })
    .from(saleLine)
    .where(and(eq(saleLine.saleId, saleId), eq(saleLine.position, 1)));
  const [lugar] = await db
    .select({ reformerId: paymentHold.reformerId, numero: reformer.number })
    .from(paymentHold)
    .innerJoin(reformer, eq(reformer.id, paymentHold.reformerId))
    .where(eq(paymentHold.saleId, saleId))
    .orderBy(desc(paymentHold.createdAt), desc(paymentHold.id))
    .limit(1);
  return { linea: linea ?? null, lugar: lugar ?? null };
}

export default async function CompraPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const alumna = await requireAlumna();
  const [{ id }, busqueda] = await Promise.all([params, searchParams]);
  const now = new Date();
  const volvio = vuelveDePagar(busqueda);
  const compra = await compraParaAlumna(db, alumna.id, id, now, { vuelveDePagar: volvio, conPieza: true });
  if (!compra) notFound();
  const estado = compra.vista.estado;
  if (estado === 'anulada') redirect(`/cuenta/pagos/${compra.saleId}`);

  const escribenos = await loadEscribenos(db, alumna, now);
  const escribirUrl = escribenos.topics.find((t) => t.id === 'paquete')?.whatsappUrl ?? null;
  if (estado.startsWith('pagada_')) return <Resultado compra={compra} ahora={now.toISOString()} escribirUrl={escribirUrl} />;

  const { linea, lugar } = await eleccionDe(compra.saleId);
  if (!linea?.typeId) notFound();
  let clase = null;
  if (compra.clase) {
    const [c] = await db.select({ coachId: classSession.coachId, localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, compra.clase.id));
    const coach = c?.coachId ? ((await coachViews(db, [c.coachId]))[0] ?? null) : null;
    const hora = timeLabel(studioTime(compra.clase.startsAt));
    const fecha = c?.localDate ?? studioDate(compra.clase.startsAt);
    clase = {
      cuando: fecha === studioDate(now) ? `Hoy, ${hora}` : `${dayLabelShort(fecha)}, ${hora}`,
      coach,
      coachNombre: coach?.short ?? compra.clase.coach,
      reformer: lugar?.numero ?? null,
    };
  }
  const eleccion: EleccionDeCompra = {
    typeId: linea.typeId,
    vio: { priceCents: linea.priceCents, classes: linea.classes, validityDays: linea.validityDays, ...(compra.clase && { startsAt: compra.clase.startsAt.toISOString() }) },
    ...(compra.clase && { classId: compra.clase.id }),
    ...(compra.clase && lugar && { reformerId: lugar.reformerId }),
  };
  const q = new URLSearchParams();
  if (eleccion.classId) q.set('clase', eleccion.classId);
  if (eleccion.reformerId) q.set('lugar', eleccion.reformerId);
  q.set('paquete', eleccion.typeId);

  return (
    <Pago
      compra={compra}
      ahora={now.toISOString()}
      vuelveDePagar={volvio}
      clase={clase}
      ofertaHora={compra.ofertaHasta ? studioTime(compra.ofertaHasta) : null}
      escribirUrl={escribirUrl}
      eleccion={eleccion}
      regresarHref={`/comprar?${q.toString()}`}
      cerrarHref={compra.clase ? '/' : '/paquetes'}
      piezaDePrueba={process.env.NODE_ENV !== 'production' && conductorDe(db, 'simulado') !== null}
      motivos={MOTIVOS_RECHAZO}
    />
  );
}
