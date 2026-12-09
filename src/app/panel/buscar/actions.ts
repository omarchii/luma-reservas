'use server';

import { db } from '@/db';
import { listSearchAccounts } from '@/lib/accounts/service';
import { runReadAction, type ActionResult } from '@/lib/action-result';
import type { SearchItem } from '@/lib/search';
import { can } from '@/lib/session';
import { listSearchTeam } from '@/lib/team/service';

/**
 * Las personas que el buscador puede encontrar para quien ve la pantalla (en "Ver como", con los permisos de la
 * persona vista): las fichas del equipo si las edita y las cuentas si las gestiona. Las secciones ya están en la
 * pantalla (destinosDeBusqueda), así que el buscador abre sin esperar esto.
 */
export async function searchPeopleAction(): Promise<ActionResult<SearchItem[]>> {
  return runReadAction(async (viewer) => {
    const [team, accounts] = await Promise.all([
      can(viewer, 'equipo.editar') ? listSearchTeam(db) : [],
      // Hoy toda cuenta es del panel. Cuando lleguen las cuentas de clientas (reservas), aquí se filtra
      // a las del equipo: Permisos solo gestiona a quien entra al panel. La de Soporte no sale.
      can(viewer, 'cuentas.gestionar') ? listSearchAccounts(db) : [],
    ]);
    return [
      ...team.map((t): SearchItem => ({ kind: 'persona', label: t.name, href: `/panel/equipo/${t.id}`, hint: t.role })),
      ...accounts.map((a): SearchItem => ({ kind: 'cuenta', label: a.name, href: `/panel/usuarios/${a.id}`, hint: a.email })),
    ];
  });
}
