import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listMembers } from '@/lib/accounts/service';
import { getAllRoleTemplates } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { listarPuestos } from '@/lib/puestos/leer';
import { can, requireMember } from '@/lib/session';
import { armarFilas } from '../filas';
import type { PuestoEnPermisos } from '../personas';
import { VistaPermisos } from '../users-view';

export default async function PermisosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'cuentas.gestionar')) return <NoAccess />;
  // Soporte solo se ve a sí misma, y solo cuando es ella quien mira (duda 2): para cualquier otra, `soporteQueMira` no suma nada.
  const [cuentas, lista, plantillas] = await Promise.all([listMembers(db, { soporteQueMira: member.id }), listarPuestos(db), getAllRoleTemplates(db)]);
  const puestos: PuestoEnPermisos[] = lista.map((p) => ({ ...p, permisos: plantillas[p.clave] ?? [] }));
  const storage = getPhotoStorage();
  const filas = armarFilas(cuentas, puestos, { yo: member.id, ahora: new Date(), foto: (k) => storage.url(k) });
  return <VistaPermisos filas={filas} puestos={puestos} />;
}
