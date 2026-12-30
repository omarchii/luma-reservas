import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../src/db';
import { account, user, userPermission, verification } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { auth } from '../src/lib/auth';
import type { PermissionKey } from '../src/lib/permissions/catalog';

type Semilla = {
  clave: string;
  nombre: string;
  /** Clave del puesto: toda cuenta lleva uno (`user_con_puesto`, 2026-12-13). */
  puesto: string;
  mas?: PermissionKey[];
  menos?: PermissionKey[];
  estado?: 'activa' | 'invitada' | 'desactivada';
  /** Nunca puso contraseña (invitada, o desactivada sin haber entrado). */
  nuncaEntro?: boolean;
  /** Su invitación nunca salió (sin enlace). */
  sinMandar?: boolean;
};

const DIA = 86_400_000;
const PROYECTOS = ['telefono', 'computadora'] as const;
const corto = (p: (typeof PROYECTOS)[number]) => (p === 'telefono' ? 'Cel' : 'Compu');

/** Las cuentas de la cuenta de una persona (B4) y de «Su puesto» (B5). */
export const SEMILLAS: Semilla[] = [
  { clave: 'dani', nombre: 'Dani', puesto: 'recepcion', mas: ['web.publicar'], menos: ['alumnas.nota'] },
  { clave: 'ross', nombre: 'Ross', puesto: 'coach', estado: 'invitada', nuncaEntro: true },
  { clave: 'andy', nombre: 'Andy', puesto: 'coach', estado: 'desactivada' },
  { clave: 'bere', nombre: 'Bere', puesto: 'coach', estado: 'desactivada', nuncaEntro: true },
  { clave: 'paola', nombre: 'Paola', puesto: 'coach' },
  // Con «Exportar a Excel»: la ven con «Ver como» en `reportes-bajar.spec.ts`.
  { clave: 'gema', nombre: 'Gema', puesto: 'recepcion', mas: ['reportes.ver', 'reportes.exportar'] },
  { clave: 'nadia', nombre: 'Nadia', puesto: 'coach', estado: 'desactivada' },
  ...PROYECTOS.flatMap((p): Semilla[] => [
    { clave: `tere-${p}`, nombre: `Tere ${corto(p)}`, puesto: 'recepcion' },
    { clave: `beto-${p}`, nombre: `Beto ${corto(p)}`, puesto: 'coach' },
    { clave: `vero-${p}`, nombre: `Vero ${corto(p)}`, puesto: 'recepcion', mas: ['web.publicar'], menos: ['alumnas.nota'] },
    { clave: `memo-${p}`, nombre: `Memo ${corto(p)}`, puesto: 'coach' },
    { clave: `lalo-${p}`, nombre: `Lalo ${corto(p)}`, puesto: 'coach', estado: 'desactivada' },
    { clave: `sara-${p}`, nombre: `Sara ${corto(p)}`, puesto: 'coach', estado: 'desactivada', nuncaEntro: true },
    { clave: `rocio-${p}`, nombre: `Rocío ${corto(p)}`, puesto: 'coach', estado: 'invitada', nuncaEntro: true },
    // Abril es de la captura «sin-mandar» y nadie la cambia; a Alba, `usuarios-cuenta.spec.ts` le manda la invitación.
    { clave: `abril-${p}`, nombre: `Abril ${corto(p)}`, puesto: 'coach', estado: 'invitada', nuncaEntro: true, sinMandar: true },
    { clave: `alba-${p}`, nombre: `Alba ${corto(p)}`, puesto: 'coach', estado: 'invitada', nuncaEntro: true, sinMandar: true },
    { clave: `lupe-${p}`, nombre: `Lupe ${corto(p)}`, puesto: 'coach' },
    { clave: `fer-${p}`, nombre: `Fer ${corto(p)}`, puesto: 'recepcion' },
    { clave: `gala-${p}`, nombre: `Gala ${corto(p)}`, puesto: 'recepcion', mas: ['web.publicar'] },
    { clave: `pili-${p}`, nombre: `Pili ${corto(p)}`, puesto: 'coach' },
    { clave: `iris-${p}`, nombre: `Iris ${corto(p)}`, puesto: 'recepcion', mas: ['web.publicar'] },
    { clave: `olga-${p}`, nombre: `Olga ${corto(p)}`, puesto: 'recepcion' },
    { clave: `rita-${p}`, nombre: `Rita ${corto(p)}`, puesto: 'recepcion' },
  ]),
];

export async function sembrarCuentasDePersona(db: Db): Promise<void> {
  if (process.env.CAPTURAS && !process.env.CAPTURAS_PERSONA) return;
  const hash = await (await auth.$context).password.hash('prueba-e2e-123');
  const ahora = Date.now();
  const ids: Record<string, string> = {};
  for (const s of SEMILLAS) {
    // El alta da la plantilla del puesto; lo distinto se pone después.
    const id = await insertMember(db, { name: s.nombre, email: `${s.clave}@cuentas.prueba.mx`, role: s.puesto }, null);
    if (s.mas?.length) await db.insert(userPermission).values(s.mas.map((permissionKey) => ({ userId: id, permissionKey }))).onConflictDoNothing();
    if (s.menos?.length) await db.delete(userPermission).where(and(eq(userPermission.userId, id), inArray(userPermission.permissionKey, s.menos)));
    const sinEntrar = s.nuncaEntro === true;
    await db
      .update(user)
      .set({ role: s.puesto, active: s.estado !== 'desactivada', emailVerified: !sinEntrar, lastSignInAt: sinEntrar ? null : new Date(ahora - DIA) })
      .where(eq(user.id, id));
    if (sinEntrar && (s.sinMandar || s.estado === 'desactivada')) {
      // Sin enlace: su cuenta dice «Falta mandar su invitación». Desactivada, como hace la app: al desactivarla se borran.
    } else if (sinEntrar) {
      await db.insert(verification).values({ id: randomUUID(), identifier: `e2e-cuenta-${s.clave}`, value: id, expiresAt: new Date(ahora + 7 * DIA), createdAt: new Date(ahora - 2 * DIA), updatedAt: new Date(ahora - 2 * DIA) });
    } else {
      await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
    }
    ids[s.clave] = id;
  }
  const [yo] = await db.select({ id: user.id }).from(user).where(eq(user.email, 'ximena@prueba.mx'));
  mkdirSync('tests/e2e/fixtures', { recursive: true });
  writeFileSync('tests/e2e/fixtures/cuentas-persona.json', JSON.stringify({ ...ids, yo: yo?.id ?? null }, null, 2));
}
