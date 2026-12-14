import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isAPIError } from 'better-auth/api';
import { cache } from 'react';
import { db } from '@/db';
import { auth } from '@/lib/auth';
import { loadMember, type Member } from '@/lib/member';
import { PANEL_PATH_HEADER, entrarCon } from '@/lib/panel/volver';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VIEW_AS_COOKIE, readViewAs, resolvePanelViewAs, type PanelSession } from '@/lib/view-as';

export type { Member, PanelSession };

/** Secreto para firmar la cookie de "Ver como": el mismo que usa Better Auth (incluye el de desarrollo). */
export async function viewAsSecret() {
  return (await auth.$context).secret;
}

/**
 * La cuenta que entró (real) y, si usa "Ver como", la persona que está viendo.
 * Nombre, puesto y permisos de las dos se leen de la base en cada petición («sin puesto, sin permisos» llega de
 * `getUserPermissions`).
 */
export const getPanelSession = cache(async (): Promise<(PanelSession & { viewAsEnded: boolean; sessionId: string }) | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  // Renovar la sesión (7 días más) escribe la base y la cookie. Una página del servidor no puede escribir la cookie
  // (nextCookies se traga el error): la base quedaría renovada y la cookie, escrita al entrar, se vencería a los 7 días
  // aunque se usara a diario (F13 de la revisión de la 5a). Ahí no se renueva; lo hace el navegador al abrir el panel
  // (RefreshPanelSession) o una acción de servidor, que sí escribe cookies. Como en la app de la alumna (getAlumna).
  const inAction = h.has('next-action');
  let s;
  try {
    s = await auth.api.getSession({ headers: h, ...(inAction ? {} : { query: { disableRefresh: true } }) });
  } catch (err) {
    // 401: la sesión se borró entre leerla y renovarla (salió en otra pestaña). Ya no hay nadie; no es una falla.
    if (isAPIError(err) && err.statusCode === 401) return null;
    throw err;
  }
  if (!s) return null;
  const real = await loadMember(db, s.user.id);
  if (!real) return null;
  const value = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  const cookie = value ? readViewAs(await viewAsSecret(), s.session.id, value) : ({ status: 'none' } as const);
  return { real, ...(await resolvePanelViewAs(db, real, cookie)), sessionId: s.session.id };
});

/** Lo que ve la pantalla: la persona vista con "Ver como", o la que entró. Solo para leer; para guardar usa runAction. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const s = await getPanelSession();
  return s ? (s.viewed ?? s.real) : null;
});

/**
 * Sin sesión, a Entrar con `volver` a la página donde estaba (la ruta la pone el proxy; también al tocar una acción), y con la
 * marca de que se cerró: aquí sí había sesión (la página trajo la cookie, o la acción salió de una página del panel ya abierta).
 */
export async function aEntrarSinSesion(): Promise<never> {
  redirect(entrarCon((await headers()).get(PANEL_PATH_HEADER), { cerrada: true }));
}

export async function requireMember(): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) return aEntrarSinSesion();
  return m;
}

export async function requirePanelSession() {
  const s = await getPanelSession();
  if (!s) return aEntrarSinSesion();
  return s;
}

export function can(member: Member, key: PermissionKey) {
  return member.permissions.has(key);
}
