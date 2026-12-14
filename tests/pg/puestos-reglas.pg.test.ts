import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { puesto, roleTemplate, user } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { syncCatalog, type Actor } from '@/lib/permissions/service';
import { PUESTO_SIN_PERMISOS, crearPuesto, guardarPuesto, quitarPuesto } from '@/lib/puestos/cambiar';
import { genteDePuestos, puestoPorClave } from '@/lib/puestos/leer';
import { makeMember, makePuesto } from '../helpers/db';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));

/* Reglas simples de los puestos, sin concurrencia, con Postgres real: sin permisos no se crea ni se guarda; con gente no se quita. */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Actor;

beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
  gerencia = await makeMember(ctx.db, { name: 'Ximena', role: 'duena' });
});
afterAll(async () => ctx?.stop());

const plantilla = async (clave: string) => (await ctx.db.select().from(roleTemplate).where(eq(roleTemplate.role, clave))).map((r) => r.permissionKey);

describe('un puesto sin permisos', () => {
  it('crear con la lista vacía falla con «Prende algo primero.» y no se crea el puesto', async () => {
    const antes = (await ctx.db.select().from(puesto)).length;
    const err = await crearPuesto(ctx.db, gerencia, { nombre: 'Vacío', permisos: [] }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err).toMatchObject({ message: PUESTO_SIN_PERMISOS });
    expect(PUESTO_SIN_PERMISOS).toBe('Prende algo primero.');
    expect(await ctx.db.select().from(puesto).where(eq(puesto.nombreComparar, 'vacio'))).toEqual([]);
    expect(await ctx.db.select().from(puesto)).toHaveLength(antes);
  });

  it('guardar con la lista vacía falla con «Prende algo primero.» y el puesto y su plantilla quedan igual', async () => {
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Redes', permisos: ['estudio.ver', 'galeria.editar'] });
    const visto = (await puestoPorClave(ctx.db, clave))!;
    const err = await guardarPuesto(ctx.db, gerencia, { clave, nombre: 'Otro nombre', permisos: [], marca: visto.marca }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err).toMatchObject({ message: PUESTO_SIN_PERMISOS });
    expect(await puestoPorClave(ctx.db, clave)).toEqual(visto);
    expect(await plantilla(clave)).toHaveLength(2);
    expect((await plantilla(clave)).sort()).toEqual(['estudio.ver', 'galeria.editar'].sort());
  });
});

describe('quitar un puesto', () => {
  it('con una persona activa devuelve «tieneGente» con su nombre y total, y el puesto sigue', async () => {
    const clave = await makePuesto(ctx.db, { nombre: 'Cafetería', permisos: ['estudio.ver'] });
    const ana = await makeMember(ctx.db, { name: 'Ana', role: clave });
    const r = await quitarPuesto(ctx.db, gerencia, { clave });
    expect(r).toEqual({ tipo: 'tieneGente', nombre: 'Cafetería', total: 1, personas: [{ id: ana.id, nombre: 'Ana' }] });
    expect(await puestoPorClave(ctx.db, clave)).not.toBeNull();
    expect(await plantilla(clave)).toEqual(['estudio.ver']);
  });

  it('una persona desactivada también cuenta como gente', async () => {
    const clave = await makePuesto(ctx.db, { nombre: 'Bodega', permisos: ['estudio.ver'] });
    const bea = await makeMember(ctx.db, { name: 'Bea', role: clave, active: false });
    const r = await quitarPuesto(ctx.db, gerencia, { clave });
    expect(r).toEqual({ tipo: 'tieneGente', nombre: 'Bodega', total: 1, personas: [{ id: bea.id, nombre: 'Bea' }] });
    expect(await puestoPorClave(ctx.db, clave)).not.toBeNull();
  });

  it('Soporte no cuenta como gente: aunque tuviera el puesto a mano, el conteo da 0 y Soporte sin puesto no estorba', async () => {
    const clave = await makePuesto(ctx.db, { nombre: 'Archivo', permisos: ['estudio.ver'] });
    const soporte = await makeMember(ctx.db, { name: 'Soporte', role: null, support: true });
    expect(await ctx.db.select({ id: user.id }).from(user).where(eq(user.id, soporte.id))).toHaveLength(1);
    // Soporte con el puesto puesto a mano (no debería pasar): el conteo lo deja fuera.
    const otro = await makeMember(ctx.db, { name: 'Soporte 2', role: null, support: true });
    await ctx.db.update(user).set({ role: clave }).where(eq(user.id, otro.id));
    expect((await genteDePuestos(ctx.db)).get(clave)).toEqual({ total: 0, personas: [] });
    await ctx.db.update(user).set({ role: null }).where(eq(user.id, otro.id));
    const r = await quitarPuesto(ctx.db, gerencia, { clave });
    expect(r).toEqual({ tipo: 'quitado', nombre: 'Archivo' });
    expect(await puestoPorClave(ctx.db, clave)).toBeNull();
    expect(await plantilla(clave)).toEqual([]);
  });

  it('sin nadie, se quita y su plantilla se va', async () => {
    const clave = await makePuesto(ctx.db, { nombre: 'Temporal', permisos: ['estudio.ver', 'web.publicar'] });
    const r = await quitarPuesto(ctx.db, gerencia, { clave });
    expect(r).toEqual({ tipo: 'quitado', nombre: 'Temporal' });
    expect(await puestoPorClave(ctx.db, clave)).toBeNull();
    expect(await plantilla(clave)).toEqual([]);
  });
});
