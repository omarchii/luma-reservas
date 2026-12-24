import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ApartadoEnClase, LugarApartadoRail, LugarApartadoSheet } from '@/components/alumna/compra/lugar-apartado';
import { SinClasesCompra } from '@/components/alumna/compra/sin-clases-compra';
import { EsperaHoja, EsperaRail } from '@/components/alumna/espera/clase-espera';
import { EsperaMarco } from '@/components/alumna/espera/marco';
import { ClaseNoEstaHoja, ClaseNoEstaRail } from '@/components/alumna/reservar/clase-no-esta';
import { LugarRail } from '@/components/alumna/reservar/lugar-panel';
import { LugarSheet } from '@/components/alumna/reservar/lugar-sheet';
import { SinClasesAviso } from '@/components/alumna/reservar/sin-clases';
import { db } from '@/db';
import { claseConApartado } from '@/lib/alumna/apartado';
import { loadClase, type Clase } from '@/lib/alumna/clase';
import { loadEscribenos } from '@/lib/alumna/escribenos';
import { escribirDePago } from '@/lib/alumna/escribir-pago';
import { loadEspera, type Espera, type OfertaVista } from '@/lib/alumna/espera';
import { AVISO_LUGAR, momentoLista, pantallaEspera } from '@/lib/alumna/espera-textos';
import { noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { getAlumna } from '@/lib/alumna/session';
import { igualParaClase, lastPackage, noClassesLead, palomitas, vencioTexto, vistaSinClases } from '@/lib/alumna/sin-clases';
import { studioInstant } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';
import { HorarioConCuenta } from '../../horario-con-cuenta';

// Con una dirección que no es de una clase, la página llama a notFound() y Next pone este título: el de la 404.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return { title: isUuid((await params).id) ? 'Elige tu lugar' : 'No encontramos esa página' };
}

/**
 * Elegir lugar: el horario con la clase marcada, y encima la hoja (celular) o en la columna derecha (computadora).
 * Si la clase está llena, su lista de espera (2e-espera, lectura 20).
 */
export default async function ClasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const uno = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);
  const aviso = uno(q.aviso);
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí (Conócete dice «Guardar y elegir mi lugar»), con la marca del
  // aviso para todas si la traía (G15).
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}${aviso === AVISO_LUGAR ? `?aviso=${AVISO_LUGAR}` : ''}`)}`);
  const now = new Date();
  // Lectura 9: primero la lista (vence lo vencido, lectura 5) y después la clase, con la misma hora.
  const espera = await loadEspera(db, id, alumna.id, now);
  const clase = await loadClase(db, id, alumna.id, now, { conComprar: true });
  if (!clase) {
    // Lectura 28: una dirección que no es de una clase da 404; una clase que ya no existe sale como «ya no está en el horario».
    if (!isUuid(id)) notFound();
    // El mismo marco que en las demás ramas, sin oferta (lectura 22): `date` no se usa sin oferta.
    return (
      <HorarioConCuenta
        alumna={alumna}
        rail={<ClaseNoEstaRail />}
        railLabel="Tu reserva"
        overlay={
          <EsperaMarco vista={null} ahora={now.toISOString()} date={id}>
            <ClaseNoEstaHoja />
          </EsperaMarco>
        }
      />
    );
  }
  // La lista de espera (lectura 20): su oferta, «Estás en la lista», «Se acabó el tiempo» o «Esta clase está llena».
  const pantalla = espera ? pantallaEspera(espera.estado, { mine: clase.mine !== null, razon: clase.razon, hayLugar: clase.seats.some((s) => s.free) }) : null;
  // Su lugar apartado mientras paga (N5 de la compra), solo con «Cobrar en línea» encendido. Con una oferta en pie en esta
  // clase manda la oferta; si el suyo la llenó, no es «Esta clase está llena».
  const suyo = pantalla === 'ofrecida' ? null : claseConApartado(clase);
  // El marco va en el hueco `overlay` de todas las ramas de abajo (lectura 22).
  const vista = espera && pantalla === 'ofrecida' ? ofertaDeLaClase(espera, clase) : null;
  const marco = (children: ReactNode) => (
    <EsperaMarco vista={vista} ahora={now.toISOString()} date={clase.date}>
      <ApartadoEnClase pagando={suyo} ahora={now.toISOString()} date={clase.date}>
        {children}
      </ApartadoEnClase>
    </EsperaMarco>
  );
  if (suyo) {
    const p = { clase, mio: suyo, ahora: now.toISOString(), escribirUrl: escribirDePago(await loadEscribenos(db, alumna, now)) };
    return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<LugarApartadoRail {...p} />} railLabel="Tu reserva" overlay={marco(<LugarApartadoSheet {...p} />)} />;
  }
  if (espera && pantalla) {
    const momento = momentoLista({ anotada: uno(q.anotada), aviso });
    return (
      <HorarioConCuenta
        alumna={alumna}
        dia={clase.date}
        selectedId={clase.id}
        // Con la oferta, la columna de siempre (la ventana va al centro); si no, la de la lista.
        rail={pantalla === 'ofrecida' ? undefined : <EsperaRail espera={espera} clase={clase} momento={momento} pantalla={pantalla} />}
        railLabel={pantalla === 'ofrecida' ? undefined : 'Lista de espera'}
        overlay={marco(pantalla === 'ofrecida' ? null : <EsperaHoja espera={espera} clase={clase} momento={momento} pantalla={pantalla} />)}
      />
    );
  }
  // Lectura 9: el aviso al centro a quien se le acabaron las clases, una vez cada vez que se le acaban. Las siguientes
  // veces, el botón apagado. Quien nunca ha tenido paquete no lo ve (corrección 3, aprobada por el usuario).
  if (!clase.closed && clase.credit.kind === 'sin' && clase.credit.reason === 'terminado' && (await noClassesNoticeDue(db, alumna.id))) {
    const last = await lastPackage(db, alumna.id, new Date());
    // Con «Cobrar en línea» encendido, con «Comprar otro igual» (N3 de la compra); apagado, el de siempre.
    if (clase.comprar) {
      const escribirUrl = escribirDePago(await loadEscribenos(db, alumna, now));
      const v = vistaSinClases(last, await igualParaClase(db, alumna.id, clase.id, now));
      const suClase = { id: clase.id, startsAt: studioInstant(clase.date, clase.time).toISOString(), reformerId: clase.suggestedId };
      return <HorarioConCuenta alumna={alumna} dia={clase.date} overlay={marco(<SinClasesCompra v={v} clase={suClase} dia={clase.date} escribirUrl={escribirUrl} />)} />;
    }
    const vencio = vencioTexto(last);
    return <HorarioConCuenta alumna={alumna} dia={clase.date} overlay={marco(<SinClasesAviso lead={noClassesLead(last)} palomitas={vencio ? null : palomitas(last)} vencio={vencio} dia={clase.date} />)} />;
  }
  return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<LugarRail clase={clase} />} railLabel="Tu reserva" overlay={marco(<LugarSheet clase={clase} />)} />;
}

/** La oferta de esta clase como la pinta la ventana (`OfertaVista`). */
function ofertaDeLaClase(espera: Espera, clase: Clase): OfertaVista | null {
  if (!espera.entryId || !espera.oferta) return null;
  return { entryId: espera.entryId, classId: clase.id, date: clase.date, time: clase.time, duration: clase.duration, day: clase.day, coach: clase.coach, oferta: espera.oferta };
}
