import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { fichaInicial } from '@/lib/accounts/ficha-inicial';
import { listLinkableTeamMembers } from '@/lib/accounts/service';
import { PUESTO_YA_NO_EXISTE_ELIGE } from '@/lib/permissions/puesto';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { listarPuestos } from '@/lib/puestos/leer';
import { can, requireMember } from '@/lib/session';
import { AgregarPersona } from './agregar-persona';
import { puestoInicial, type PuestoParaInvitar } from './textos';

type Busqueda = { ficha?: string | string[]; puesto?: string | string[] };

/**
 * Agregar persona (spec del panel, parte 1, sección 9). Todos los puestos de la tabla, en su orden (los tres de siempre y
 * luego los agregados). `?puesto=` lo elige («Invitar a alguien» de un
 * puesto sin nadie); `?ficha=` elige la ficha y escribe su nombre («Invitarla» de Equipo).
 */
export default async function AgregarPersonaPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  const [puestos, plantillas, fichas, { ficha, puesto }] = await Promise.all([listarPuestos(db), getAllRoleTemplates(db), listLinkableTeamMembers(db), searchParams]);
  const ofrecidos: PuestoParaInvitar[] = puestos.map((p) => ({ clave: p.clave, nombre: p.nombre, permisos: plantillas[p.clave] ?? [] }));
  return (
    <AnchoPagina>
      <AgregarPersona
        puestos={ofrecidos}
        fichas={fichas}
        inicial={{ puesto: puestoInicial(puesto, ofrecidos), ...fichaInicial(ficha, fichas) }}
        textos={{ yaNoExisteElige: PUESTO_YA_NO_EXISTE_ELIGE }}
      />
    </AnchoPagina>
  );
}
