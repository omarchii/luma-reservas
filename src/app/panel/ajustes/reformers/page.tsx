import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { MuestraSacarReformer } from '@/app/panel/muestrario/sacar-reformer/muestra';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { reformersAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { VistaReformers } from './vista-reformers';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const uno = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);

/**
 * Ajustes › Los reformers (spec del panel, sección 9; bloque 3, p5 y p6). Con «Cambiar el horario y los reformers»
 * (`horario.editar`); sin él, «sin acceso». En «Ver como», guardar lo frena el servidor y su mensaje sale en la hoja.
 * Solo en pruebas (`existeElMuestrario`), `?muestra=<estado>&contesta=<…>` abre «¿Sacar de uso el reformer 4?» en ese
 * estado con lo que contestaría el servidor (`MuestraSacarReformer`), aquí mismo: con el armazón y las migas de Reformers.
 */
export default async function ReformersPage({ searchParams }: Props) {
  const sesion = await requirePanelSession();
  if (!permisosParaLeer(sesion).has('horario.editar')) return <NoAccess />;
  const sp = await searchParams;
  const muestra = existeElMuestrario(process.env) ? uno(sp.muestra) : null;
  const r = muestra ? null : await reformersAction();
  return (
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Los reformers" className="rise" />
      {muestra ? <MuestraSacarReformer estado={muestra} contesta={uno(sp.contesta)} /> : r?.ok ? <VistaReformers vista={r.data} /> : <NoSeCargo />}
    </AnchoPagina>
  );
}
