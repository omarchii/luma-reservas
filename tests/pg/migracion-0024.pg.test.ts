import { rmSync } from 'node:fs';
import { asc, eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { puesto, roleTemplate, systemState, user, userPermission } from '@/db/schema';
import { frenaElBorrado, isPgCode } from '@/lib/errors';
import { SIN_PUESTO_KEY, avisarQuedaronSinPuesto, type QuedoSinPuesto } from '@/lib/puestos/sin-puesto';
import { readState } from '@/lib/system-state';
import { leerSinPuesto } from '../../scripts/diag-puestos-prod-sin-puesto';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { startRealPostgres } from './helpers';

/*
 * El paso de datos de la migración de los puestos (plan de Ajustes, A2) con Postgres real. Antes de las llaves: crea los
 * tres, pone `duena` a Soporte, anota a toda cuenta que no es Soporte y queda sin puesto (con su puesto de antes), deja en
 * nulo las que tenían otro y borra las plantillas de puestos que no existen. Lo que anota es lo mismo que dice la lectura
 * de producción de A1. Después, las llaves frenan lo que deben y el nombre para comparar no se repite. Las cuentas que
 * deja sin puesto no pasarían la 0026 (`user_con_puesto`, 2026-12-13): por eso esos casos migran solo hasta la 0025.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let dir: string;
let hasta0025: string;
const abiertas: Db[] = [];
const choca = (codigo: string) => (err: unknown) => isPgCode(err, codigo);
type Estado = { cuentas: QuedoSinPuesto[]; avisadas?: number; avisadoAt: string | null };

beforeAll(async () => {
  ctx = await startRealPostgres();
  dir = carpetaAntesDe('puestos-datos');
  hasta0025 = carpetaAntesDe('cuenta-con-puesto');
});
afterAll(async () => {
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  rmSync(dir, { recursive: true, force: true });
  rmSync(hasta0025, { recursive: true, force: true });
});

/** Una base nueva en el mismo servidor, con las migraciones de antes de la de los puestos. */
async function baseDeAntes(nombre: string): Promise<Db> {
  await ctx.db.execute(sql.raw(`create database "${nombre}"`));
  const db = createDb(ctx.url.replace(/\/luma$/, `/${nombre}`));
  abiertas.push(db);
  await migrate(db, { migrationsFolder: dir });
  return db;
}

/** El catálogo lo escribe el despliegue (syncCatalog), no la migración: aquí solo los que se usan. */
async function permisos(db: Db, keys: string[]) {
  for (const k of keys) await db.execute(sql`insert into permission (key, label, description) values (${k}, ${k}, ${k}) on conflict do nothing`);
}

/** Una cuenta con SQL suelto: antes de la migración, `role` es texto libre. */
async function cuenta(db: Db, c: { id: string; nombre: string; role: string | null; activa?: boolean; soporte?: boolean; permisos?: string[] }) {
  await db.execute(sql`
    insert into "user" (id, name, email, role, active, email_verified, support)
    values (${c.id}, ${c.nombre}, ${`${c.id}@prueba.mx`}, ${c.role}, ${c.activa ?? true}, true, ${c.soporte ?? false})`);
  for (const k of c.permisos ?? []) await db.execute(sql`insert into user_permission (user_id, permission_key) values (${c.id}, ${k})`);
}

const puestoDe = async (db: Db) => Object.fromEntries((await db.select({ id: user.id, role: user.role }).from(user)).map((u) => [u.id, u.role]));

describe('la migración de los puestos con Postgres real', () => {
  it('deja sin puesto a las cuentas con otro, anota a todas las que quedan sin puesto, pone duena a Soporte y borra las plantillas sobrantes', async () => {
    const db = await baseDeAntes('antes_con_cuentas');
    await permisos(db, ['estudio.ver', 'web.publicar', 'clases.ver_todas']);
    await cuenta(db, { id: 'gaby', nombre: 'Gaby', role: 'duena', permisos: ['estudio.ver'] });
    await cuenta(db, { id: 'cami', nombre: 'Cami', role: 'coach' });
    await cuenta(db, { id: 'rosa', nombre: 'Rosa', role: 'recepcion', activa: false });
    await cuenta(db, { id: 'ana', nombre: 'Ana', role: 'instructora', permisos: ['estudio.ver', 'web.publicar'] });
    await cuenta(db, { id: 'zoe', nombre: 'Zoe', role: null });
    await cuenta(db, { id: 'bea', nombre: 'Bea', role: 'Duena', activa: false, permisos: ['clases.ver_todas'] });
    // Casi uno de los tres, pero no: vacío, con un espacio y en mayúsculas.
    await cuenta(db, { id: 'carla', nombre: 'Carla', role: '' });
    await cuenta(db, { id: 'dora', nombre: 'Dora', role: ' duena' });
    await cuenta(db, { id: 'eva', nombre: 'Eva', role: 'DUENA' });
    await cuenta(db, { id: 's-apagada', nombre: 'Soporte Apagada', role: 'jefa', activa: false, soporte: true });
    await cuenta(db, { id: 's-rara', nombre: 'Soporte Rara', role: 'jefa', soporte: true });
    await cuenta(db, { id: 's-nula', nombre: 'Soporte Nula', role: null, soporte: true });
    // (duda nueva: Soporte con coach o recepcion): también pasa a duena.
    await cuenta(db, { id: 's-coach', nombre: 'Soporte Coach', role: 'coach', soporte: true });
    await cuenta(db, { id: 's-bien', nombre: 'Soporte Bien', role: 'duena', soporte: true });
    for (const [role, key] of [['duena', 'estudio.ver'], ['coach', 'clases.ver_todas'], ['instructora', 'estudio.ver'], ['Duena', 'web.publicar']]) {
      await db.execute(sql`insert into role_template (role, permission_key) values (${role}, ${key})`);
    }

    // Lo que diría la lectura de producción (A1) justo antes de migrar.
    const lectura = await leerSinPuesto(db);
    expect(lectura.cuentas.map((c) => c.id)).toEqual(['ana', 'carla', 'dora', 'eva', 'zoe', 'bea']);
    expect(lectura.soporte.map((s) => s.id)).toEqual(['s-apagada', 's-coach', 's-nula', 's-rara']);
    expect(lectura.plantillas).toEqual([{ puesto: 'Duena', permisos: 1 }, { puesto: 'instructora', permisos: 1 }]);

    await migrate(db, { migrationsFolder: hasta0025 });

    expect(
      await db
        .select({ clave: puesto.clave, nombre: puesto.nombre, nombreComparar: puesto.nombreComparar, deSiempre: puesto.deSiempre, orden: puesto.orden, creadoPor: puesto.creadoPor })
        .from(puesto)
        .orderBy(asc(puesto.orden)),
    ).toEqual([
      { clave: 'coach', nombre: 'Coach', nombreComparar: 'coach', deSiempre: true, orden: 1, creadoPor: null },
      { clave: 'recepcion', nombre: 'Recepción', nombreComparar: 'recepcion', deSiempre: true, orden: 2, creadoPor: null },
      { clave: 'duena', nombre: 'Gerencia', nombreComparar: 'gerencia', deSiempre: true, orden: 3, creadoPor: null },
    ]);
    expect(await puestoDe(db)).toEqual({
      gaby: 'duena',
      cami: 'coach',
      rosa: 'recepcion',
      ana: null,
      zoe: null,
      bea: null,
      carla: null,
      dora: null,
      eva: null,
      's-apagada': 'duena',
      's-rara': 'duena',
      's-nula': 'duena',
      's-coach': 'duena',
      's-bien': 'duena',
    });
    // Lo guardado se queda: sin puesto no cuenta (A3), pero la migración no lo borra.
    expect(
      await db
        .select({ userId: userPermission.userId, key: userPermission.permissionKey })
        .from(userPermission)
        .orderBy(asc(userPermission.userId), asc(userPermission.permissionKey)),
    ).toEqual([
      { userId: 'ana', key: 'estudio.ver' },
      { userId: 'ana', key: 'web.publicar' },
      { userId: 'bea', key: 'clases.ver_todas' },
      { userId: 'gaby', key: 'estudio.ver' },
    ]);

    const estado = await readState<Estado>(db, SIN_PUESTO_KEY);
    expect(estado).toEqual({
      cuentas: [
        { id: 'ana', nombre: 'Ana', puestoAntes: 'instructora', activa: true },
        { id: 'carla', nombre: 'Carla', puestoAntes: '', activa: true },
        { id: 'dora', nombre: 'Dora', puestoAntes: ' duena', activa: true },
        { id: 'eva', nombre: 'Eva', puestoAntes: 'DUENA', activa: true },
        { id: 'zoe', nombre: 'Zoe', puestoAntes: null, activa: true },
        { id: 'bea', nombre: 'Bea', puestoAntes: 'Duena', activa: false },
      ],
      avisadoAt: null,
    });
    // La lectura de A1 y lo que anotó la migración son las mismas cuentas, en el mismo orden.
    expect(estado?.cuentas.map((c) => c.id)).toEqual(lectura.cuentas.map((c) => c.id));

    expect(await db.select({ role: roleTemplate.role, key: roleTemplate.permissionKey }).from(roleTemplate).orderBy(asc(roleTemplate.role))).toEqual([
      { role: 'coach', key: 'clases.ver_todas' },
      { role: 'duena', key: 'estudio.ver' },
    ]);

    // El despliegue escribe sus nombres una sola vez.
    expect(await avisarQuedaronSinPuesto(db)).toEqual([
      'Ana (su puesto era «instructora»; activa)',
      'Carla (su puesto era «»; activa)',
      'Dora (su puesto era « duena»; activa)',
      'Eva (su puesto era «DUENA»; activa)',
      'Zoe (ya estaba sin puesto; activa)',
      'Bea (su puesto era «Duena»; desactivada)',
    ]);
    expect(await readState<Estado>(db, SIN_PUESTO_KEY)).toMatchObject({ cuentas: [], avisadas: 6, avisadoAt: expect.any(String) });
    expect(await avisarQuedaronSinPuesto(db)).toEqual([]);

    // Con ellas sin puesto, la 0026 no entra (ver migracion-0026.pg.test.ts).
    await expect(migrate(db, { migrationsFolder: CARPETA_MIGRACIONES })).rejects.toSatisfy(choca('23514'));
  });

  it('sobre una base vacía crea los tres y anota que nadie quedó sin puesto', async () => {
    const db = await baseDeAntes('antes_vacia');
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
    expect((await db.select({ clave: puesto.clave }).from(puesto).orderBy(asc(puesto.orden))).map((p) => p.clave)).toEqual(['coach', 'recepcion', 'duena']);
    expect(await readState(db, SIN_PUESTO_KEY)).toEqual({ cuentas: [], avisadoAt: null });
  });

  it('si ya había una fila con esa clave, la pisa: los nombres no se pierden y el despliegue los avisa', async () => {
    const db = await baseDeAntes('antes_con_fila');
    await cuenta(db, { id: 'ana', nombre: 'Ana', role: 'instructora' });
    const deAntes = JSON.stringify({ cuentas: [], avisadas: 0, avisadoAt: '2026-01-01T00:00:00.000Z' });
    await db.execute(sql`insert into system_state (key, value, updated_at) values (${SIN_PUESTO_KEY}, ${deAntes}::jsonb, '2026-01-01')`);
    await migrate(db, { migrationsFolder: hasta0025 });
    expect(await readState(db, SIN_PUESTO_KEY)).toEqual({ cuentas: [{ id: 'ana', nombre: 'Ana', puestoAntes: 'instructora', activa: true }], avisadoAt: null });
    const [fila] = await db.select({ updatedAt: systemState.updatedAt }).from(systemState).where(eq(systemState.key, SIN_PUESTO_KEY));
    expect(fila.updatedAt.getTime()).toBeGreaterThan(Date.parse('2026-01-02'));
    expect(await avisarQuedaronSinPuesto(db)).toEqual(['Ana (su puesto era «instructora»; activa)']);
  });

  it('las llaves frenan: un puesto que no existe y un puesto con gente; sin gente se borra con su plantilla; el nombre no se repite', async () => {
    const db = ctx.db; // con todas las migraciones (startRealPostgres)
    await permisos(db, ['estudio.ver', 'web.publicar']);
    await cuenta(db, { id: 'g1', nombre: 'Gaby', role: 'duena' });
    await expect(db.execute(sql`update "user" set role = 'jefa' where id = 'g1'`)).rejects.toSatisfy(choca('23503'));
    await expect(db.execute(sql`insert into role_template (role, permission_key) values ('jefa', 'estudio.ver')`)).rejects.toSatisfy(choca('23503'));

    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    await db.insert(roleTemplate).values([
      { role: 'p_redes00001', permissionKey: 'estudio.ver' },
      { role: 'p_redes00001', permissionKey: 'web.publicar' },
    ]);
    await cuenta(db, { id: 'v1', nombre: 'Vero', role: 'p_redes00001' });
    await expect(db.delete(puesto).where(eq(puesto.clave, 'p_redes00001'))).rejects.toSatisfy(frenaElBorrado);
    await expect(db.delete(puesto).where(eq(puesto.clave, 'duena'))).rejects.toSatisfy(frenaElBorrado);
    expect(await db.select().from(roleTemplate).where(eq(roleTemplate.role, 'p_redes00001'))).toHaveLength(2);

    await db.update(user).set({ role: 'duena' }).where(eq(user.id, 'v1'));
    await db.delete(puesto).where(eq(puesto.clave, 'p_redes00001'));
    expect(await db.select().from(roleTemplate).where(eq(roleTemplate.role, 'p_redes00001'))).toEqual([]);

    await expect(db.insert(puesto).values({ clave: 'p_otra000001', nombre: 'GERENCIA', nombreComparar: 'gerencia' })).rejects.toSatisfy(choca('23505'));

    // Las reglas de las dos llaves, como pide la spec (renglón 779).
    const reglas = await db.execute<{ tabla: string; regla: string }>(sql`
      select kcu.table_name as tabla, rc.delete_rule as regla
      from information_schema.referential_constraints rc
      join information_schema.key_column_usage kcu on kcu.constraint_name = rc.constraint_name
      join information_schema.constraint_column_usage ccu on ccu.constraint_name = rc.constraint_name
      where ccu.table_name = 'puesto'
      order by kcu.table_name`);
    expect(reglas.rows).toEqual([
      { tabla: 'role_template', regla: 'CASCADE' },
      { tabla: 'user', regla: 'RESTRICT' },
    ]);
  });
});
