'use server';

import { asc } from 'drizzle-orm';
import { NAV_ITEMS, isAllowed } from '@/components/shell/nav-items';
import { db } from '@/db';
import { teamMember, user } from '@/db/schema';
import { runReadAction, type ActionResult } from '@/lib/action-result';
import type { SearchItem } from '@/lib/search';
import { can } from '@/lib/session';

/**
 * Todo lo que el buscador puede encontrar para quien ve la pantalla (en "Ver como", con los permisos
 * de la persona vista): las secciones que puede abrir, las fichas del equipo si las edita y las
 * cuentas si las gestiona. El buscador lo pide una vez al abrirse y filtra en la pantalla.
 */
export async function searchItemsAction(): Promise<ActionResult<SearchItem[]>> {
  return runReadAction(async (viewer) => {
    const sections: SearchItem[] = NAV_ITEMS.filter((i) => isAllowed(i, viewer.permissions)).map((i) => ({
      kind: 'seccion',
      label: i.label,
      href: i.href,
      ...(i.description ? { hint: i.description } : {}),
    }));
    const [team, accounts] = await Promise.all([
      can(viewer, 'equipo.editar')
        ? db.select({ id: teamMember.id, name: teamMember.name, role: teamMember.role }).from(teamMember).orderBy(asc(teamMember.sortOrder), asc(teamMember.name))
        : [],
      // Hoy toda cuenta es del panel. Cuando lleguen las cuentas de clientas (reservas), aquí se filtra
      // a las del equipo: Usuarios solo gestiona a quien entra al panel.
      can(viewer, 'cuentas.gestionar') ? db.select({ id: user.id, name: user.name, email: user.email }).from(user).orderBy(asc(user.name)) : [],
    ]);
    return [
      ...sections,
      ...team.map((t): SearchItem => ({ kind: 'persona', label: t.name, href: `/panel/equipo/${t.id}`, hint: t.role })),
      ...accounts.map((a): SearchItem => ({ kind: 'cuenta', label: a.name, href: `/panel/usuarios/${a.id}`, hint: a.email })),
    ];
  });
}
