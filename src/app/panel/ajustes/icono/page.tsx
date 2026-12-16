import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { NoAccess } from '@/components/shell/no-access';
import { permisosParaLeer } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requirePanelSession } from '@/lib/session';
import { iconoAction } from '../actions';
import { NoSeCargo } from '../no-se-cargo';
import { IconoVista } from './icono-vista';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Ajustes › Ícono de la app (spec 9; dibujo `icono`, p13 y p14). Leer y guardar piden «textos.editar» (decisión 11 de la
 * 2b): quien no lo tiene ve «sin acceso» (`rol !== 'ger'`, p3-linea.js:299). Solo en pruebas, `?fallar=icono` da el error.
 */
export default async function IconoPage({ searchParams }: Props) {
  const sesion = await requirePanelSession(); // cada página verifica; el layout no basta
  if (!permisosParaLeer(sesion).has('textos.editar')) return <NoAccess />;
  const sp = await searchParams;
  const r = existeElMuestrario(process.env) && sp.fallar === 'icono' ? null : await iconoAction();
  return (
    <AnchoPagina className="flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Ícono de la app" className="rise" />
      {r?.ok ? <IconoVista lectura={r.data} /> : <NoSeCargo />}
    </AnchoPagina>
  );
}
