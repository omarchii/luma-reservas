import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { studioDate } from '@/lib/booking/time';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { requirePanelSession } from '@/lib/session';
import { horarioAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { VistaHorario } from './vista-horario';

/**
 * Ajustes › El horario de siempre (spec del panel, sección 9; bloque 3, p3 y p4). Con «Cambiar el horario y los reformers»
 * (`horario.editar`); sin él, «sin acceso». Lee con `horarioAction` («Ver como» incluido); en «Ver como», guardar lo frena
 * el servidor (`runEquipoAction`) y su mensaje sale en la hoja.
 */
export default async function HorarioPage() {
  const sesion = await requirePanelSession();
  if (!permisosParaLeer(sesion).has('horario.editar')) return <NoAccess />;
  const r = await horarioAction();
  return (
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="El horario de siempre" className="rise" />
      {r.ok ? <VistaHorario horario={r.data} hoy={studioDate(new Date())} /> : <NoSeCargo />}
    </AnchoPagina>
  );
}
