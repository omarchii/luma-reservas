import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { requirePanelSession } from '@/lib/session';
import { reformersAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { VistaReformers } from './vista-reformers';

/**
 * Ajustes › Los reformers (spec del panel, sección 9; bloque 3, p5 y p6). Con «Cambiar el horario y los reformers»
 * (`horario.editar`); sin él, «sin acceso». En «Ver como», guardar lo frena el servidor y su mensaje sale en la hoja.
 */
export default async function ReformersPage() {
  const sesion = await requirePanelSession();
  if (!permisosParaLeer(sesion).has('horario.editar')) return <NoAccess />;
  const r = await reformersAction();
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Los reformers" className="rise" />
      {r.ok ? <VistaReformers vista={r.data} /> : <NoSeCargo />}
    </div>
  );
}
