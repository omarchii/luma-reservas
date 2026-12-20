import { notFound } from 'next/navigation';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { errorSummary } from '@/lib/alumna/safe-log';
import { can, requirePanelSession } from '@/lib/session';
import { leerListaPermisos } from '../leer-lista';
import { CuentaPersona } from './cuenta-persona';
import { leerCuentaPersona } from './leer-cuenta';

/** Sin la lista, la cuenta se ve igual; queda en el registro solo qué falló (`errorSummary`: sin datos de las personas). */
function sinLista(err: unknown): null {
  console.error('[permisos] no se pudo leer la lista de detrás de la cuenta de una persona:', errorSummary(err));
  return null;
}

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const me = viewed ?? real;
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  // La lista va detrás de la hoja en celular; el servidor no sabe el ancho. Los puestos y sus plantillas se leen una vez para
  // las dos (`lecturas.ts`). Si la lista falla, la cuenta se ve igual y detrás solo va el título de Permisos.
  const [datos, lista] = await Promise.all([leerCuentaPersona(db, me, id), leerListaPermisos(db, me.id).catch(sinLista)]);
  if (!datos) notFound();
  const esTuya = id === me.id;
  return (
    <AnchoPagina>
      <CrumbName name={datos.cuenta.nombre} />
      <CuentaPersona
        key={id}
        {...datos}
        lista={lista}
        esTuya={esTuya}
        puedeVerComo={!viewed && !esTuya && datos.cuenta.estado === 'activa' && datos.cuenta.puesto !== null}
      />
    </AnchoPagina>
  );
}
