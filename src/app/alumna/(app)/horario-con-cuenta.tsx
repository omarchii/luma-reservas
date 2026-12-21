import type { ReactNode } from 'react';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { ApartadoAcabo, ApartadoFlota } from '@/components/alumna/compra/apartado-horario';
import { OfertaFlota } from '@/components/alumna/espera/oferta-aviso';
import { CoachButton } from '@/components/alumna/horario/coach-filter';
import { HorarioView } from '@/components/alumna/horario/horario-view';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { sinApartados, suApartado } from '@/lib/alumna/apartado';
import { loadHorario } from '@/lib/alumna/horario';
import { readPreferences } from '@/lib/alumna/preferencias';
import { cobrarEnLineaActivo } from '@/lib/compra/encender';
import { precioDesde } from '@/lib/compra/opciones';
import { ofertasDeLaCarga } from './ofertas-de-la-carga';
import { RailInicio } from './rail-inicio';

type Props = {
  alumna: { id: string; name: string };
  /** La columna derecha en computadora. Sin ella, la de inicio (saludo, tu próxima clase y Tu camino). */
  rail?: ReactNode;
  /** Lo que va encima: la hoja de Elegir lugar en celular, el aviso de «sin clases», la reserva hecha. */
  overlay?: ReactNode;
  /** El nombre de la columna derecha para el lector de pantalla. */
  railLabel?: string;
  /** El día que abre (el de la clase, en Elegir lugar). */
  dia?: string;
  selectedId?: string;
  /** La clase llena se toca y abre su lista de espera (2e-espera). Sin cuenta, no; en «cambiar de clase» (2d), tampoco. */
  listaDeEspera?: boolean;
  /** Cambiar de clase: a dónde lleva tocar una clase (`/mis-clases/cambiar/<reserva>/`), seguido del id de la clase. */
  claseHref?: string;
  /**
   * El horario de inicio (`/`), el que trae el dibujo de D-63: con el menú angosto, la columna del saludo mide 280. En las
   * páginas de una clase, la columna de 372 (el salón no cabe en 280) y el aviso del lugar liberado junto a ella (4c).
   */
  inicio?: boolean;
  /** Detrás de la ventana de Reserva hecha: el horario como es, con la columna de 280 bajo 1200 (4c, `e-lib-hecha`). */
  comoInicio?: boolean;
  /** Celular: va en lugar del renglón de la marca y el filtro de coach (el encabezado de «Cambia tu clase»). */
  encabezado?: ReactNode;
};

/**
 * El horario con cuenta (renglones 9 y 10 de computadora; Horario de WAqhy…). Lo usan `/`, `/clase/[id]` y
 * `/clase/[id]/hecha`. En celular la columna derecha no sale: en el diseño no existe.
 */
export async function HorarioConCuenta({ alumna, rail, railLabel = 'Tu día', overlay, dia, selectedId, listaDeEspera, claseHref, inicio = false, comoInicio = false, encabezado }: Props) {
  const now = new Date();
  const [leido, prefs, ofertas, cobro] = await Promise.all([
    loadHorario(db, alumna.id, now),
    readPreferences(db, alumna.id),
    ofertasDeLaCarga(alumna.id),
    cobrarEnLineaActivo(db),
  ]);
  // Su lugar apartado mientras paga (N5 de la compra): solo con «Cobrar en línea» encendido, y no al cambiar de clase. Sin
  // eso, el horario va como antes de la compra (D1).
  const conApartado = cobro && !claseHref;
  const horario = conApartado ? leido : sinApartados(leido);
  const suyo = conApartado ? suApartado(horario) : null;
  const ahora = now.toISOString();
  // «Comprar paquete» (N4): solo en la columna de inicio. El servidor no sabe si es celular, donde no se ve: por eso lee solo
  // los precios, en una consulta. Con un lugar apartado no sale (sin dibujo, apartado por el usuario).
  const sinTarjeta = !conApartado || !!rail || leido.days.some((d) => d.classes.some((c) => c.pagando));
  const comprarDesde = sinTarjeta ? null : await precioDesde(db);
  return (
    <AppColumns
      rail={rail ?? <RailInicio alumna={alumna} now={now} compacta={inicio || comoInicio} comprarDesde={comprarDesde} />}
      railLabel={railLabel}
      railDesktopOnly
      railCompacto={inicio || comoInicio ? 'menu-angosto' : undefined}
    >
      {encabezado ?? <CabeceraCel>{horario.days.length > 0 ? <CoachButton coaches={horario.coaches} days={horario.days} /> : null}</CabeceraCel>}
      {/* La página de su clase dice ella misma que se acabó el tiempo (`ApartadoEnClase`). */}
      {conApartado ? <ApartadoAcabo pagando={suyo && suyo.classId !== selectedId ? suyo.lugar : null} ahora={ahora} /> : null}
      <HorarioView
        horario={horario}
        cuenta
        vista={prefs.scheduleView ?? 'dia'}
        dia={dia}
        selectedId={selectedId}
        level={1}
        listaDeEspera={claseHref ? false : listaDeEspera}
        claseHref={claseHref}
        // El aviso chico del lugar liberado (D-63), en el renglón del título (4c, 5 a 7); en una clase, sin el de la clase
        // abierta y sin renglones fijos con reloj (4c, `e-lib-*`). En «cambiar de clase» no va: «Verlo» la sacaría del cambio.
        aviso={
          claseHref ? null : (
            <>
              <OfertaFlota ofertas={ofertas} ahora={ahora} excluir={selectedId} enClase={!inicio && !comoInicio} />
              {conApartado && inicio ? <ApartadoFlota pagando={suyo?.lugar ?? null} ahora={ahora} /> : null}
            </>
          )
        }
        ahora={ahora}
      />
      {overlay}
    </AppColumns>
  );
}
