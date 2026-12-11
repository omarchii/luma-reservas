import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requirePanelSession } from '@/lib/session';
import { CuentaPersona } from './cuenta-persona';
import { leerCuentaPersona } from './leer-cuenta';

export default async function PersonaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { real, viewed } = await requirePanelSession(); // cada página verifica; el layout no basta
  const me = viewed ?? real;
  if (!can(me, 'cuentas.gestionar')) return <NoAccess />;
  const datos = await leerCuentaPersona(db, me, id);
  if (!datos) notFound();
  const esTuya = id === me.id;
  return (
    <>
      <CrumbName name={datos.cuenta.nombre} />
      <CuentaPersona
        key={id}
        {...datos}
        esTuya={esTuya}
        puedeVerComo={!viewed && !esTuya && datos.cuenta.estado === 'activa' && datos.cuenta.puesto !== null}
      />
    </>
  );
}
