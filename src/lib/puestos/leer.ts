import 'server-only';
import { and, eq, isNotNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { puesto, user, type PuestoFila } from '@/db/schema';
import { personPhotoKey } from '@/lib/accounts/photo';
import { marcaDe } from '@/lib/ajustes/marca';
import { sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import { getRoleTemplate } from '@/lib/permissions/service';
import { esDeFabrica } from './frase';
import { ordenarPuestos, type PuestoVista } from './nombres';

/* Leer los puestos de la tabla (spec del panel, sección 9, «Los puestos son datos»). Lo usan las pantallas de Permisos y A5. */

const vista = (p: PuestoFila): PuestoVista => ({ clave: p.clave, nombre: p.nombre, deSiempre: p.deSiempre, orden: p.orden, creadoAt: p.creadoAt.toISOString() });

/** Todos los puestos, ya con `ordenarPuestos` (Coach, Recepción, Gerencia y los agregados por cuándo se crearon). */
export async function listarPuestos(db: DbOrTx): Promise<PuestoVista[]> {
  return ordenarPuestos((await db.select().from(puesto)).map(vista));
}

export type PuestoConPlantilla = PuestoVista & { permisos: PermissionKey[]; deFabrica: boolean; marca: string };

/** Un puesto con su plantilla guardada (en el orden del catálogo), si es de fábrica y su marca; null si no existe. */
export async function puestoPorClave(db: DbOrTx, clave: string): Promise<PuestoConPlantilla | null> {
  const [fila] = await db.select().from(puesto).where(eq(puesto.clave, clave));
  if (!fila) return null;
  const permisos = await getRoleTemplate(db, clave);
  return { ...vista(fila), permisos, deFabrica: esDeFabrica(clave, permisos), marca: marcaDePuesto({ nombre: fila.nombre, permisos }) };
}

/** marcaDe({ nombre, permisos ordenados con sortByCatalog }): la comparan guardarPuesto (A5) y la página del puesto. */
export function marcaDePuesto(p: { nombre: string; permisos: readonly PermissionKey[] }): string {
  return marcaDe({ nombre: p.nombre, permisos: sortByCatalog(p.permisos) });
}

export type GenteDePuesto = { total: number; personas: { id: string; nombre: string; photoKey: string | null }[] /* hasta 3, por nombre */ };

/**
 * Quién tiene cada puesto: todos los puestos de la tabla, también los que no tienen a nadie (`total: 0`). Sin Soporte;
 * cuentan activas, con invitación enviada y desactivadas. El orden por nombre es el del español (no el de la base).
 */
export async function genteDePuestos(db: DbOrTx): Promise<Map<string, GenteDePuesto>> {
  const [puestos, cuentas] = await Promise.all([
    db.select({ clave: puesto.clave }).from(puesto),
    db
      .select({ id: user.id, nombre: user.name, role: user.role, photoKey: personPhotoKey(user.id) })
      .from(user)
      .where(and(eq(user.support, false), isNotNull(user.role))),
  ]);
  const gente = new Map<string, GenteDePuesto>(puestos.map((p) => [p.clave, { total: 0, personas: [] }]));
  for (const c of [...cuentas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) {
    const g = c.role ? gente.get(c.role) : undefined;
    if (!g) continue;
    g.total += 1;
    if (g.personas.length < 3) g.personas.push({ id: c.id, nombre: c.nombre, photoKey: c.photoKey });
  }
  return gente;
}
