import type { ReactNode } from 'react';
import { OfertaRenglones } from '@/components/alumna/espera/oferta-aviso';
import { CoachButton } from '@/components/alumna/horario/coach-filter';
import { HorarioView } from '@/components/alumna/horario/horario-view';
import { Marca } from '@/components/alumna/marca';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadOfertasAviso } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { readPreferences } from '@/lib/alumna/preferencias';
import { errorSummary } from '@/lib/alumna/safe-log';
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
  /** Celular: va en lugar del renglón de la marca y el filtro de coach (el encabezado de «Cambia tu clase»). */
  encabezado?: ReactNode;
};

/**
 * El horario con cuenta (renglones 9 y 10 de computadora; Horario de WAqhy…). Lo usan `/`, `/clase/[id]` y
 * `/clase/[id]/hecha`. En celular la columna derecha no sale: en el diseño no existe.
 */
export async function HorarioConCuenta({ alumna, rail, railLabel = 'Tu día', overlay, dia, selectedId, listaDeEspera, claseHref, encabezado }: Props) {
  const now = new Date();
  const [horario, prefs, ofertas] = await Promise.all([
    loadHorario(db, alumna.id, now),
    readPreferences(db, alumna.id),
    loadOfertasAviso(db, alumna.id, now).catch((err: unknown) => {
      console.error('[alumna] no se pudieron leer sus ofertas para el renglón del horario:', errorSummary(err));
      return [];
    }),
  ]);
  return (
    <AppColumns rail={rail ?? <RailInicio alumna={alumna} now={now} />} railLabel={railLabel} railDesktopOnly>
      {encabezado ?? (
        <div className="flex items-center justify-between gap-3 lg:hidden">
          <Marca />
          {horario.days.length > 0 ? <CoachButton coaches={horario.coaches} days={horario.days} /> : null}
        </div>
      )}
      {/* G11: arriba del horario, sus lugares liberados con su contador (menos el de la clase abierta). En «cambiar de
          clase» no: «Verlo» la sacaría del cambio. */}
      {claseHref ? null : <OfertaRenglones ofertas={ofertas} ahora={now.toISOString()} excluir={selectedId} />}
      <HorarioView
        horario={horario}
        cuenta
        vista={prefs.scheduleView ?? 'dia'}
        dia={dia}
        selectedId={selectedId}
        level={1}
        listaDeEspera={claseHref ? false : listaDeEspera}
        claseHref={claseHref}
      />
      {overlay}
    </AppColumns>
  );
}
