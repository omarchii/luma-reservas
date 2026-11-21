import type { PermissionKey } from '@/lib/permissions/catalog';

/** "Avisos por correo" sale solo a quien aprueba, y nunca en "Ver como" (ahí no se guarda nada). */
export function showRequestEmailToggle({ member, viewing }: { member: { permissions: ReadonlySet<PermissionKey> }; viewing: boolean }) {
  return !viewing && member.permissions.has('perfil.aprobar');
}
