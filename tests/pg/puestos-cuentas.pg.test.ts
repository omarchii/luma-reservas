// tests/pg/puestos-cuentas.pg.test.ts
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { puesto, user } from '@/db/schema';
import { createMember } from '@/lib/accounts/service';
import { frenaElBorrado } from '@/lib/errors';
import { PUESTO_YA_NO_EXISTE_ELIGE, cambiarPuesto, type Regreso } from '@/lib/permissions/puesto';
import { permisosGuardados, setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import { makeMember, makePuesto } from '../helpers/db';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/*
 * Plan de Ajustes, A6, con Postgres real: dos Gerencias que se cambian el puesto una a la otra a la vez, y «Su puesto» o
 * invitar con un puesto que se quita a la vez, en los dos órdenes. «Quitar» se hace aquí a mano (bloquear la fila y
 * borrarla), como lo hace `quitarPuesto` (A5), para no depender de A5, que va a la vez.
 */

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Actor;

beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
  gerencia = await makeMember(ctx.db, { name: 'Ximena' });
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
/** Todo lo que puede dejar sin quién maneje las cuentas toma primero este candado (`lockAccountAdmin`). */
const holdCuentas = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:cuentas.gestionar'))`);
/** Lo que hace «Sí, quitarlo» con un puesto sin gente: bloquea su fila y la borra, sin soltarla hasta el final. */
const quitaElPuesto = (clave: string) => async (tx: Tx) => {
  await tx.select({ clave: puesto.clave }).from(puesto).where(eq(puesto.clave, clave)).for('update');
  await tx.delete(puesto).where(eq(puesto.clave, clave));
};
const rolDe = async (id: string) => (await ctx.db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

describe('«Su puesto» y el alta, a la vez', () => {
  it('dos Gerencias se pasan una a la otra a Coach a la vez: una guarda y la otra ya no puede', async () => {
    const ana = await makeMember(ctx.db, { name: 'Ana' });
    const bety = await makeMember(ctx.db, { name: 'Bety' });
    const r = await overlap<Regreso>(
      holdCuentas,
      [() => cambiarPuesto(ctx.db, ana, { userId: bety.id, puesto: 'coach', visto: 'duena' }), () => cambiarPuesto(ctx.db, bety, { userId: ana.id, puesto: 'coach', visto: 'duena' })],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(motivo(r[1])).toBe(SIN_PERMISO);
    expect(await rolDe(bety.id)).toBe('coach');
    expect(await rolDe(ana.id)).toBe('duena');
    expect((await permisosGuardados(ctx.db, ana.id)).has('cuentas.gestionar')).toBe(true);
  });

  it('«Su puesto» con un puesto que otra persona quita a la vez: espera y dice que ya no existe, sin tocar nada', async () => {
    const redes = await makePuesto(ctx.db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const vero = await makeMember(ctx.db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    const r = await overlap(quitaElPuesto(redes), [() => cambiarPuesto(ctx.db, gerencia, { userId: vero.id, puesto: redes, visto: 'recepcion' })]);
    expect(motivo(r[0])).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
    expect(await rolDe(vero.id)).toBe('recepcion');
    expect([...(await permisosGuardados(ctx.db, vero.id))]).toEqual(['web.publicar']);
  });

  it('invitar con un puesto que otra persona quita a la vez: no crea la cuenta ni manda nada', async () => {
    const ventas = await makePuesto(ctx.db, { nombre: 'Ventas', permisos: ['estudio.ver'] });
    const enviadas: string[] = [];
    const r = await overlap(quitaElPuesto(ventas), [
      () => createMember(ctx.db, gerencia, { name: 'Lu', email: 'lu@correo.mx', role: ventas }, { sendInvite: async (e) => void enviadas.push(e) }),
    ]);
    expect(motivo(r[0])).toBe(PUESTO_YA_NO_EXISTE_ELIGE);
    expect(await ctx.db.select().from(user).where(eq(user.email, 'lu@correo.mx'))).toEqual([]);
    expect(enviadas).toEqual([]);
  });

  it('invitar a un correo que otra conexión está guardando a la vez: espera y lo dice en el campo del correo, sin crear nada', async () => {
    const enviadas: string[] = [];
    const r = await overlap(
      (tx) => tx.insert(user).values({ id: 'otra-conexion', name: 'Lupe', email: 'lupe@correo.mx', role: 'coach', active: true, emailVerified: false }),
      [() => createMember(ctx.db, gerencia, { name: 'Lupita', email: 'lupe@correo.mx', role: 'coach' }, { sendInvite: async (e) => void enviadas.push(e) })],
    );
    expect(reason(r[0])).toMatchObject({ message: 'Ya hay una persona con ese correo.', field: 'email' });
    expect((await ctx.db.select({ name: user.name }).from(user).where(eq(user.email, 'lupe@correo.mx'))).map((u) => u.name)).toEqual(['Lupe']);
    expect(enviadas).toEqual([]);
  });

  it('le quitan «Manejar las cuentas» mientras invita: espera su turno y ya no puede', async () => {
    const ana = await makeMember(ctx.db, { name: 'Ana' });
    const enviadas: string[] = [];
    const r = await overlap<unknown>(
      holdCuentas,
      [
        () => setUserPermission(ctx.db, gerencia, ana.id, 'cuentas.gestionar', false),
        () => createMember(ctx.db, ana, { name: 'Nora', email: 'nora@correo.mx', role: 'duena' }, { sendInvite: async (e) => void enviadas.push(e) }),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(motivo(r[1])).toBe(SIN_PERMISO);
    expect(await ctx.db.select().from(user).where(eq(user.email, 'nora@correo.mx'))).toEqual([]);
    expect(enviadas).toEqual([]);
  });

  it('quitar el puesto mientras alguien lo recibe por «Su puesto»: el borrado espera y la llave lo frena', async () => {
    const fotos = await makePuesto(ctx.db, { nombre: 'Fotos', permisos: ['galeria.editar'] });
    const sofi = await makeMember(ctx.db, { name: 'Sofi', role: 'coach' });
    const r = await overlap<unknown>(
      // La fila de Sofi, ocupada: «Su puesto» ya tomó el puesto (KEY SHARE) y se queda esperando para cambiarla.
      (tx) => tx.select({ id: user.id }).from(user).where(eq(user.id, sofi.id)).for('update'),
      [
        () => cambiarPuesto(ctx.db, gerencia, { userId: sofi.id, puesto: fotos, visto: 'coach' }),
        async () => {
          await ctx.db.delete(puesto).where(eq(puesto.clave, fotos));
        },
      ],
      { inOrder: true },
    );
    expect(r[0]).toMatchObject({ status: 'fulfilled', value: { nombre: 'Sofi', puesto: 'Fotos' } });
    expect(frenaElBorrado(reason(r[1]))).toBe(true);
    expect(await rolDe(sofi.id)).toBe(fotos);
  });
});
