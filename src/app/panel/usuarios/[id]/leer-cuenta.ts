import 'server-only';
import { eq, max } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { verification } from '@/db/schema';
import { canChangeEmail, pendingEmailChange } from '@/lib/accounts/email-change';
import { getMember, listLinkableTeamMembers } from '@/lib/accounts/service';
import { lastSignInLabel } from '@/lib/dates';
import type { Actor } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { puestoPorClave } from '@/lib/puestos/leer';
import { hasOpenRequest } from '@/lib/team/requests';
import { listarPuestosUnaVez, plantillasUnaVez } from '../lecturas';
import { estadoDeCuenta } from '../personas';
import { cuandoSeMando, opcionesDePuesto, type CuentaVista, type OpcionPuesto } from './cuenta';

/** Todo lo de la página de una cuenta (B4). Null si no existe o no se puede ver (otra de Soporte). */
export async function leerCuentaPersona(db: DbOrTx, me: Actor, id: string, ahora = new Date()): Promise<{
  cuenta: CuentaVista;
  puestos: OpcionPuesto[];
  fichas: { id: string; nombre: string; fotoUrl: string | null }[];
  solicitudAbierta: boolean;
  puedeCambiarCorreo: boolean;
} | null> {
  const m = await getMember(db, id, { soporteQueMira: me.id }); // solo cuenta si quien mira es Soporte
  if (!m) return null;
  const esSoporte = m.soporte;
  const [puesto, lista, plantillas, fichas, puedeCorreo, porConfirmar, invitaciones, solicitudAbierta] = await Promise.all([
    !esSoporte && m.role ? puestoPorClave(db, m.role) : Promise.resolve(null),
    listarPuestosUnaVez(db),
    plantillasUnaVez(db),
    listLinkableTeamMembers(db, id),
    canChangeEmail(db, me, id),
    pendingEmailChange(db, id),
    db.select({ en: max(verification.createdAt) }).from(verification).where(eq(verification.value, id)),
    m.teamMember ? hasOpenRequest(db, m.teamMember.id) : Promise.resolve(false),
  ]);
  const mandada = invitaciones[0]?.en ?? null;
  const cuenta: CuentaVista = {
    id: m.id,
    nombre: m.name,
    correo: m.email,
    correoPorConfirmar: porConfirmar,
    fotoUrl: m.photoKey ? getPhotoStorage().url(m.photoKey) : null,
    estado: estadoDeCuenta(m),
    nuncaEntro: m.invitationPending,
    puesto: puesto ? { clave: puesto.clave, nombre: puesto.nombre, plantilla: [...puesto.permisos] } : null,
    esSoporte,
    permisos: [...m.permissions],
    ultimaVez: m.lastSignInAt ? lastSignInLabel(m.lastSignInAt, ahora) : null,
    invitacion: m.invitationPending && mandada ? cuandoSeMando(mandada, ahora) : null,
    ficha: m.teamMember ? { id: m.teamMember.id, nombre: m.teamMember.name } : null,
  };
  return {
    cuenta,
    puestos: opcionesDePuesto(lista, plantillas),
    fichas: fichas.map((f) => ({ id: f.id, nombre: f.name, fotoUrl: f.photoKey ? getPhotoStorage().url(f.photoKey) : null })),
    solicitudAbierta,
    puedeCambiarCorreo: puedeCorreo,
  };
}
