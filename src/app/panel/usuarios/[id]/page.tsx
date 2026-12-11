import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requirePanelSession } from '@/lib/session';
import { leerListaPermisos } from '../leer-lista';
import { CuentaPersona } from './cuenta-persona';
import { leerCuentaPersona } from './leer-cuenta';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const me = viewed ?? real;
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  // La lista va detrás de la hoja en celular; el servidor no sabe el ancho, y son tres lecturas cortas a la vez que las de la cuenta.
  const [datos, lista] = await Promise.all([leerCuentaPersona(db, me, id), leerListaPermisos(db, me.id)]);
  if (!datos) notFound();
  const esTuya = id === me.id;
  return (
    <>
      <CrumbName name={datos.cuenta.nombre} />
      <CuentaPersona
        key={id}
        {...datos}
        lista={lista}
        esTuya={esTuya}
        puedeVerComo={!viewed && !esTuya && datos.cuenta.estado === 'activa' && datos.cuenta.puesto !== null}
      />
    </>
  );
}
