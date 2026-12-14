import { asc, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { puesto, roleTemplate, user } from '@/db/schema';
import { frenaElBorrado, isPgCode } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { comprobarPuestosDeSiempre, pistaSiQuedanSinPuesto } from '@/lib/puestos/sin-puesto';
import { createTestDb, makeMember } from './helpers/db';

const choca = (codigo: string) => (err: unknown) => isPgCode(err, codigo);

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

describe('pistaSiQuedanSinPuesto (release.ts, si la migración falla)', () => {
  it('con 23514 de user_con_puesto, también envuelto, dice que corran la lectura; con otro error, nada', () => {
    const choque = Object.assign(new Error('viola user_con_puesto'), { code: '23514', constraint: 'user_con_puesto' });
    expect(pistaSiQuedanSinPuesto(choque)).toContain('scripts/diag-puestos-prod-sin-puesto.ts');
    expect(pistaSiQuedanSinPuesto(new Error('falló la consulta', { cause: choque }))).toContain('hay cuentas sin puesto');
    expect(pistaSiQuedanSinPuesto(Object.assign(new Error('otra'), { code: '23505' }))).toBeNull();
    expect(pistaSiQuedanSinPuesto(new Error('sin código'))).toBeNull();
  });
  it('un 23514 de otra regla CHECK (o sin nombre de regla) no da pista', () => {
    expect(pistaSiQuedanSinPuesto(Object.assign(new Error('otra regla'), { code: '23514', constraint: 'booking_status_check' }))).toBeNull();
    expect(pistaSiQuedanSinPuesto(new Error('envuelto', { cause: Object.assign(new Error('x'), { code: '23514', constraint: 'gallery_slot_check' }) }))).toBeNull();
    expect(pistaSiQuedanSinPuesto(Object.assign(new Error('sin nombre'), { code: '23514' }))).toBeNull();
  });
});
