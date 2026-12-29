import type { Metadata } from 'next';
import { and, desc, eq } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { QuitaMarca } from '@/components/alumna/compra/marca-direccion';
import { MarcaReservar } from '@/components/alumna/compra/menu-reservar';
import { Pago, type EleccionDeCompra } from '@/components/alumna/compra/pago';
import { Resultado } from '@/components/alumna/compra/resultado';
import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import { db } from '@/db';
import { MOTIVOS_RECHAZO, payment } from '@/db/schema';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { PAGO_LISTO } from '@/lib/alumna/compra-textos';
import { loadStudioContact } from '@/lib/alumna/contacto';
import { loadEscribenos, pedirEnPago, transferirDe } from '@/lib/alumna/escribenos';
import { escribirDePago } from '@/lib/alumna/escribir-pago';
import { loadHecha, quedanDe } from '@/lib/alumna/hecha';
import { loadSaldo } from '@/lib/alumna/saldo';
import { getAlumna, requireAlumna } from '@/lib/alumna/session';
import { dayLabelShort, studioDate, studioTime } from '@/lib/booking/time';
import { pedirSiCorrigieronCorreo } from '@/lib/compra/correo-corregido';
import { compraParaAlumna, type CompraParaAlumna } from '@/lib/compra/leer';
import { muestraPiezaDePrueba } from '@/lib/compra/pago-de-prueba';
import { datosDelResultado, esCompraVieja } from '@/lib/compra/resultado';
import { PARAM_VOLVIO, volvioDe } from '@/lib/compra/volver';
import { timeLabel } from '@/lib/dates';
import { conductorDe } from '@/lib/pagos/conductores';
import { HorarioConCuenta } from '../../horario-con-cuenta';

/*
 * La compra de la alumna (`/compra/<id>`, spec 3b §3 y §4; T3 del plan de las pantallas de la compra). Se entra y se sale
 * con carga completa (R2): la CSP abierta a la pasarela solo vive aquí. Lo que enseña lo dice `compraParaAlumna`; la
 * página solo junta lo que la pantalla pinta además (el WhatsApp del estudio y si va la pieza de prueba).
 * `anulada` lleva al recibo (R6), y también una compra vieja, con su paquete ya acabado o vencido (R25); los pagados pintan el resultado (T4); lo demás, Pago.
 */

/** El proveedor del último pago pendiente de la venta (M4): la pieza de prueba solo mueve uno del simulado. */
async function proveedorPendiente(saleId: string): Promise<string | null> {
  const [pago] = await db
    .select({ provider: payment.provider })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente')))
    .orderBy(desc(payment.createdAt), desc(payment.id))
    .limit(1);
  return pago?.provider ?? null;
}

/**
 * Pagó y su clase quedó reservada: la Reserva hecha de `/clase/<id>/hecha`, con su recibo (`o-hecha-*`). Con la clase ya
 * empezada o la reserva ya cancelada, tomada o en falta, lleva a la clase, que dice cómo está y no manda a ningún otro lado.
 * A su recibo solo va una compra vieja (R25) cuya reserva ya no está `reservada`: quien compró una sola clase y la reservó al
 * pagar tiene 0 desde ese momento, y si abre esto con la clase recién empezada todavía no es una compra vieja.
 */
async function Reservada({ compra, alumna, now }: { compra: CompraParaAlumna; alumna: { id: string; name: string }; now: Date }) {
  if (!compra.clase) notFound();
  // Solo existe con la reserva todavía `reservada`, aunque la clase ya haya empezado.
  const hecha = await loadHecha(db, compra.clase.id, alumna.id, now);
  if (!hecha && (await esCompraVieja(db, alumna.id, compra.saleId, now))) redirect(`/cuenta/pagos/${compra.saleId}`);
  if (!hecha || compra.clase.startsAt <= now) redirect(`/clase/${compra.clase.id}`);
  const [icono, saldo] = await Promise.all([iconoParaServir(db), loadSaldo(db, alumna.id, now)]);
  return (
    <div data-resultado-compra={compra.vista.estado} className="contents">
      <MarcaReservar />
      <QuitaMarca />
      <div className="hidden lg:contents">
        <HorarioConCuenta alumna={alumna} dia={hecha.date} comoInicio />
      </div>
      <ReservaHecha hecha={hecha} name={alumna.name} icono={archivosIcono(icono).apple} recibo={{ renglon: PAGO_LISTO.recibo, frase: PAGO_LISTO.confirmacionYRecibo(quedanDe(saldo).frase) }} />
    </div>
  );
}

/** La compra, leída una vez por carga: la usan el título de la pestaña y la página. `marca`: su `?volvio=`, tal como llegó. */
const leeCompra = cache(async (alumnaId: string, id: string, marca: string) => {
  const now = new Date();
  const volvio = volvioDe(marca, now.getTime());
  const lee = () => compraParaAlumna(db, alumnaId, id, now, { vuelveDePagar: volvio?.vigente === true, conPieza: true });
  let compra = await lee();
  // «El pago en línea no acepta tu correo»: si el estudio ya lo corrigió, se abre aquí (Parte zk).
  if (compra && (await pedirSiCorrigieronCorreo(db, alumnaId, compra, now))) compra = await lee();
  return { now, volvio, compra };
});
const marcaDe = (busqueda: Record<string, string | string[] | undefined>) => new URLSearchParams([busqueda[PARAM_VOLVIO] ?? []].flat().map((v) => [PARAM_VOLVIO, v])).toString();

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * El título de la pestaña: «Pago», y ya pagada, la etiqueta de su pantalla. Si `requireAlumna` la va a mandar a otro lado, no
 * lee la compra: pediría la pieza a la pasarela para nada.
 */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const alumna = await getAlumna();
  const sigue = alumna && !alumna.firstTime && !alumna.textosPendientes;
  const estado = sigue ? (await leeCompra(alumna.id, (await params).id, marcaDe(await searchParams))).compra?.vista.estado : undefined;
  if (estado === 'pagada_con_reserva') return { title: 'Reserva confirmada' };
  if (estado === 'pagada_sin_entregar') return { title: PAGO_LISTO.entrega.etiqueta };
  return { title: estado?.startsWith('pagada_') ? PAGO_LISTO.etiqueta : 'Pago' };
}

export default async function CompraPage({ params, searchParams }: Props) {
  const alumna = await requireAlumna();
  const [{ id }, busqueda] = await Promise.all([params, searchParams]);
  const { now, volvio, compra } = await leeCompra(alumna.id, id, marcaDe(busqueda));
  if (!compra) notFound();
  const estado = compra.vista.estado;
  if (estado === 'anulada') redirect(`/cuenta/pagos/${compra.saleId}`);

  if (estado === 'pagada_con_reserva') return Reservada({ compra, alumna, now });
  // Sin entregar no hay paquete: nunca va al recibo sin decirle qué pasó (R25).
  if (estado.startsWith('pagada_') && (await esCompraVieja(db, alumna.id, compra.saleId, now))) redirect(`/cuenta/pagos/${compra.saleId}`);

  const escribenos = await loadEscribenos(db, alumna, now);
  const escribirUrl = escribirDePago(escribenos);
  if (estado.startsWith('pagada_')) return <Resultado compra={compra} escribirUrl={escribirUrl} datos={await datosDelResultado(db, alumna.id, compra, now)} />;

  // Lo que eligió y la coach vienen en la misma lectura de la compra (M5, R12).
  const { typeId, precioVistoCents, reformerId, claseVista } = compra.eleccion;
  if (!typeId) notFound();
  let clase = null;
  let empieza: Date | null = null;
  if (compra.clase) {
    // Con su lugar apartado, la hora que vio al apartar (la que compara `claseMovida`); con el lugar ya cerrado, la de la
    // clase: si el estudio la movió después, la que vio ya no es.
    empieza = (compra.lugar ? claseVista : null) ?? compra.clase.startsAt;
    const hora = timeLabel(studioTime(empieza));
    const fecha = studioDate(empieza);
    clase = {
      cuando: fecha === studioDate(now) ? `Hoy, ${hora}` : `${dayLabelShort(fecha)}, ${hora}`,
      coach: compra.coach,
      coachNombre: compra.coach?.short ?? compra.clase.coach,
    };
  }
  const eleccion: EleccionDeCompra = {
    typeId,
    vio: { priceCents: precioVistoCents, classes: compra.paquete.classes, validityDays: compra.paquete.validityDays, ...(compra.clase && { startsAt: (claseVista ?? compra.clase.startsAt).toISOString() }) },
    ...(compra.clase && { classId: compra.clase.id }),
    ...(compra.clase && reformerId && { reformerId }),
  };
  const q = new URLSearchParams();
  if (eleccion.classId) q.set('clase', eleccion.classId);
  if (eleccion.reformerId) q.set('lugar', eleccion.reformerId);
  q.set('paquete', eleccion.typeId);

  const contacto = await loadStudioContact(db);
  return (
    <Pago
      compra={compra}
      ahora={now.toISOString()}
      volvio={volvio}
      clase={clase}
      escribirUrl={escribirUrl}
      pedir={pedirEnPago(contacto.whatsapp, alumna, compra.paquete.name, empieza, now)}
      transferir={transferirDe(contacto, alumna, compra.paquete.name, empieza, now)}
      eleccion={eleccion}
      regresarHref={`/comprar?${q.toString()}`}
      cerrarHref={compra.clase ? '/' : '/paquetes'}
      piezaDePrueba={muestraPiezaDePrueba({ produccion: process.env.NODE_ENV === 'production', simuladoPrendido: conductorDe(db, 'simulado') !== null, proveedorPendiente: await proveedorPendiente(compra.saleId) })}
      motivos={MOTIVOS_RECHAZO}
    />
  );
}
