// tests/puestos-leer.test.ts
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { puesto, roleTemplate, user } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { syncCatalog } from '@/lib/permissions/service';
import { genteDePuestos, listarPuestos, marcaDePuesto, puestoPorClave } from '@/lib/puestos/leer';
import { normalizarNombre } from '@/lib/puestos/nombres';
import { createTestDb, makeMember } from './helpers/db';

vi.mock('server-only', () => ({}));

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function agregar(clave: string, nombre: string, creadoAt: string, permisos: PermissionKey[] = []) {
  await db.insert(puesto).values({ clave, nombre, nombreComparar: normalizarNombre(nombre), creadoAt: new Date(creadoAt) });
  if (permisos.length) await db.insert(roleTemplate).values(permisos.map((permissionKey) => ({ role: clave, permissionKey })));
}

describe('listarPuestos', () => {
  it('los tres de la migración con sus nombres, en el orden de tarjetas y hojas; luego los agregados por cuándo se crearon', async () => {
    await agregar('p_zeta000001', 'Zeta', '2026-12-10T10:00:00Z');
    await agregar('p_alfa000001', 'Alfa', '2026-12-11T10:00:00Z');
    const ps = await listarPuestos(db);
    expect(ps.map((p) => [p.clave, p.nombre, p.deSiempre])).toEqual([
      ['coach', 'Coach', true],
      ['recepcion', 'Recepción', true],
      ['duena', 'Gerencia', true],
      ['p_zeta000001', 'Zeta', false],
      ['p_alfa000001', 'Alfa', false],
    ]);
    expect(ps[3].creadoAt).toBe('2026-12-10T10:00:00.000Z');
  });

  it('el nombre para comparar de cada puesto es su nombre normalizado (el de la migración también)', async () => {
    for (const f of await db.select({ nombre: puesto.nombre, c: puesto.nombreComparar }).from(puesto)) expect(f.c).toBe(normalizarNombre(f.nombre));
  });
});

describe('puestoPorClave', () => {
  it('trae su plantilla guardada, si es de fábrica y su marca', async () => {
    const coach = await puestoPorClave(db, 'coach');
    expect(coach).toMatchObject({ clave: 'coach', nombre: 'Coach', deSiempre: true, deFabrica: true });
    expect([...coach!.permisos].sort()).toEqual([...DEFAULT_ROLE_TEMPLATES.coach].sort());
    expect(coach!.marca).toBe(marcaDePuesto({ nombre: 'Coach', permisos: coach!.permisos }));
    // Gerencia le quita uno: ya no es de fábrica y la marca cambia.
    await db.delete(roleTemplate).where(and(eq(roleTemplate.role, 'coach'), eq(roleTemplate.permissionKey, 'clases.nota')));
    const otra = await puestoPorClave(db, 'coach');
    expect(otra).toMatchObject({ deFabrica: false });
    expect(otra!.marca).not.toBe(coach!.marca);
  });

  it('un agregado nunca es de fábrica; uno que no existe da null', async () => {
    await agregar('p_redes00001', 'Redes', '2026-12-10T10:00:00Z', ['galeria.editar']);
    expect(await puestoPorClave(db, 'p_redes00001')).toMatchObject({ nombre: 'Redes', deSiempre: false, deFabrica: false, permisos: ['galeria.editar'] });
    expect(await puestoPorClave(db, 'p_noexiste01')).toBeNull();
  });
});

describe('marcaDePuesto', () => {
  it('no depende del orden de los permisos; sí del nombre y de lo prendido', () => {
    const a = marcaDePuesto({ nombre: 'Redes', permisos: ['web.publicar', 'galeria.editar'] });
    expect(marcaDePuesto({ nombre: 'Redes', permisos: ['galeria.editar', 'web.publicar'] })).toBe(a);
    expect(marcaDePuesto({ nombre: 'Redes y fotos', permisos: ['galeria.editar', 'web.publicar'] })).not.toBe(a);
    expect(marcaDePuesto({ nombre: 'Redes', permisos: ['galeria.editar'] })).not.toBe(a);
  });
});

describe('genteDePuestos', () => {
  it('cuenta activas, con invitación enviada y desactivadas; sin Soporte ni cuentas sin puesto; hasta 3, por nombre', async () => {
    await agregar('p_redes00001', 'Redes', '2026-12-10T10:00:00Z');
    for (const name of ['Ross', 'Andy', 'Cami', 'José']) await makeMember(db, { name, role: 'coach', permissions: [] });
    const invitada = await makeMember(db, { name: 'Bety', role: 'coach', permissions: [] });
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, invitada.id));
    await makeMember(db, { name: 'Zoe', role: 'coach', permissions: [], active: false });
    await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: [] });
    await makeMember(db, { name: 'Sin', role: null, permissions: [] });
    const ximena = await makeMember(db, { name: 'Ximena', role: 'duena', permissions: [] });
    const gente = await genteDePuestos(db);
    expect(gente.get('coach')?.total).toBe(6);
    expect(gente.get('coach')?.personas.map((p) => p.nombre)).toEqual(['Andy', 'Bety', 'Cami']);
    expect(gente.get('duena')).toEqual({ total: 1, personas: [{ id: ximena.id, nombre: 'Ximena', photoKey: null }] });
    expect(gente.get('recepcion')).toEqual({ total: 0, personas: [] });
    expect(gente.get('p_redes00001')).toEqual({ total: 0, personas: [] });
  });
});
