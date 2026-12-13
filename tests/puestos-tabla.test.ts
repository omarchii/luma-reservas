import { asc, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { puesto, roleTemplate, systemState, user } from '@/db/schema';
import { frenaElBorrado, isPgCode } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { SIN_PUESTO_KEY, avisarQuedaronSinPuesto, comprobarPuestosDeSiempre, type QuedoSinPuesto } from '@/lib/puestos/sin-puesto';
import { readState, writeState } from '@/lib/system-state';
import { createTestDb, makeMember } from './helpers/db';

const choca = (codigo: string) => (err: unknown) => isPgCode(err, codigo);
type Estado = { cuentas: QuedoSinPuesto[]; avisadas?: number; avisadoAt: string | null };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('la tabla de los puestos', () => {
  it('la migración crea los tres de siempre: clave, nombre, nombre para comparar y orden de tarjetas y hojas', async () => {
    const filas = await db.select().from(puesto).orderBy(asc(puesto.orden));
    expect(filas.map(({ clave, nombre, nombreComparar, deSiempre, orden, creadoPor }) => ({ clave, nombre, nombreComparar, deSiempre, orden, creadoPor }))).toEqual([
      { clave: 'coach', nombre: 'Coach', nombreComparar: 'coach', deSiempre: true, orden: 1, creadoPor: null },
      { clave: 'recepcion', nombre: 'Recepción', nombreComparar: 'recepcion', deSiempre: true, orden: 2, creadoPor: null },
      { clave: 'duena', nombre: 'Gerencia', nombreComparar: 'gerencia', deSiempre: true, orden: 3, creadoPor: null },
    ]);
    expect(filas.every((f) => f.creadoAt instanceof Date)).toBe(true);
  });

  it('uno agregado nace con orden 1000 y sin ser de los tres', async () => {
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    const [p] = await db.select().from(puesto).where(eq(puesto.clave, 'p_redes00001'));
    expect(p).toMatchObject({ deSiempre: false, orden: 1000, creadoPor: null });
  });

  it('el puesto de una cuenta tiene que existir, y sin puesto no se queda (user_con_puesto); Soporte sí puede', async () => {
    const m = await makeMember(db, { role: 'coach' });
    await expect(db.update(user).set({ role: 'jefa-suprema' }).where(eq(user.id, m.id))).rejects.toSatisfy(choca('23503'));
    await expect(db.update(user).set({ role: null }).where(eq(user.id, m.id))).rejects.toSatisfy(choca('23514'));
    await expect(db.insert(user).values({ id: 'sin', name: 'Sin', email: 'sin@prueba.mx', role: null })).rejects.toSatisfy(choca('23514'));
    const [u] = await db.select({ role: user.role }).from(user).where(eq(user.id, m.id));
    expect(u.role).toBe('coach');
    const soporte = await makeMember(db, { role: null, support: true, permissions: [] });
    const [s] = await db.select({ role: user.role }).from(user).where(eq(user.id, soporte.id));
    expect(s.role).toBeNull();
  });

  it('una plantilla solo es de un puesto que existe', async () => {
    await expect(db.insert(roleTemplate).values({ role: 'jefa-suprema', permissionKey: 'estudio.ver' })).rejects.toSatisfy(choca('23503'));
  });

  it('un puesto con gente no se borra, aunque esté desactivada; sin gente, se borra y su plantilla se va con él', async () => {
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    await db.insert(roleTemplate).values([
      { role: 'p_redes00001', permissionKey: 'estudio.ver' },
      { role: 'p_redes00001', permissionKey: 'web.publicar' },
    ]);
    const vero = await makeMember(db, { name: 'Vero', role: 'coach' });
    await db.update(user).set({ role: 'p_redes00001' }).where(eq(user.id, vero.id));
    await expect(db.delete(puesto).where(eq(puesto.clave, 'p_redes00001'))).rejects.toSatisfy(frenaElBorrado);
    await db.update(user).set({ active: false }).where(eq(user.id, vero.id));
    await expect(db.delete(puesto).where(eq(puesto.clave, 'p_redes00001'))).rejects.toSatisfy(frenaElBorrado);
    expect(await db.select().from(roleTemplate).where(eq(roleTemplate.role, 'p_redes00001'))).toHaveLength(2);

    await db.update(user).set({ role: 'coach' }).where(eq(user.id, vero.id));
    await db.delete(puesto).where(eq(puesto.clave, 'p_redes00001'));
    expect(await db.select().from(puesto).where(eq(puesto.clave, 'p_redes00001'))).toEqual([]);
    expect(await db.select().from(roleTemplate).where(eq(roleTemplate.role, 'p_redes00001'))).toEqual([]);
  });

  it('dos puestos no pueden tener el mismo nombre para comparar', async () => {
    await expect(db.insert(puesto).values({ clave: 'p_otra000001', nombre: 'GERENCIA', nombreComparar: 'gerencia' })).rejects.toSatisfy(choca('23505'));
  });
});

const ana: QuedoSinPuesto = { id: 'u-ana', nombre: 'Ana López', puestoAntes: 'instructora', activa: true };
const zoe: QuedoSinPuesto = { id: 'u-zoe', nombre: 'Zoe Paz', puestoAntes: null, activa: true };
const bea: QuedoSinPuesto = { id: 'u-bea', nombre: 'Bea Ruiz', puestoAntes: 'Duena', activa: false };

describe('avisarQuedaronSinPuesto', () => {
  it('en una base nueva nadie quedó sin puesto: no da nombres y lo marca una sola vez', async () => {
    expect(await readState<Estado>(db, SIN_PUESTO_KEY)).toEqual({ cuentas: [], avisadoAt: null });
    expect(await avisarQuedaronSinPuesto(db)).toEqual([]);
    const marcado = await readState<Estado>(db, SIN_PUESTO_KEY);
    expect(marcado?.cuentas).toEqual([]);
    expect(marcado?.avisadas).toBe(0);
    expect(Number.isNaN(Date.parse(marcado?.avisadoAt ?? ''))).toBe(false);
    expect(await avisarQuedaronSinPuesto(db)).toEqual([]);
    expect((await readState<Estado>(db, SIN_PUESTO_KEY))?.avisadoAt).toBe(marcado?.avisadoAt);
  });

  it('da un renglón por cuenta, en el orden que dejó la migración, y una sola vez', async () => {
    await writeState(db, SIN_PUESTO_KEY, { cuentas: [ana, zoe, bea], avisadoAt: null });
    expect(await avisarQuedaronSinPuesto(db)).toEqual([
      'Ana López (su puesto era «instructora»; activa)',
      'Zoe Paz (ya estaba sin puesto; activa)',
      'Bea Ruiz (su puesto era «Duena»; desactivada)',
    ]);
    // Los nombres no se quedan en system_state: solo cuántas eran.
    const despues = await readState<Estado>(db, SIN_PUESTO_KEY);
    expect(despues?.cuentas).toEqual([]);
    expect(despues?.avisadas).toBe(3);
    expect(despues?.avisadoAt).toEqual(expect.any(String));
    expect(await avisarQuedaronSinPuesto(db)).toEqual([]);
  });

  it('sin la fila no hace nada ni la crea', async () => {
    await db.delete(systemState).where(eq(systemState.key, SIN_PUESTO_KEY));
    expect(await avisarQuedaronSinPuesto(db)).toEqual([]);
    expect(await readState(db, SIN_PUESTO_KEY)).toBeNull();
  });
});

describe('comprobarPuestosDeSiempre (release.ts, justo después de migrar)', () => {
  it('con la migración corrida no dice nada; sin uno de los tres, dice cuántos hay y el despliegue no sigue', async () => {
    await expect(comprobarPuestosDeSiempre(db)).resolves.toBeUndefined();
    await db.delete(puesto).where(eq(puesto.clave, 'recepcion')); // nadie lo tiene en una base nueva
    await expect(comprobarPuestosDeSiempre(db)).rejects.toThrow('[release] faltan puestos de siempre: hay 2 de 3');
  });

  it('sin la tabla, dice que la migración no corrió', async () => {
    await db.execute(sql`drop table puesto cascade`);
    await expect(comprobarPuestosDeSiempre(db)).rejects.toThrow('[release] la migración de los puestos no corrió: no existe la tabla puesto');
  });

  it('otro error de la base pasa tal cual', async () => {
    await db.execute(sql`alter table puesto rename column de_siempre to otra`);
    await expect(comprobarPuestosDeSiempre(db)).rejects.toSatisfy(choca('42703'));
  });
});

describe('frenaElBorrado', () => {
  it('reconoce los dos códigos, también envueltos, y ningún otro', () => {
    expect(frenaElBorrado({ code: '23001' })).toBe(true);
    expect(frenaElBorrado(new Error('x', { cause: { code: '23503' } }))).toBe(true);
    expect(frenaElBorrado({ code: '23505' })).toBe(false);
    expect(frenaElBorrado(new Error('x'))).toBe(false);
  });
});
