import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { puesto, roleTemplate, user } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { isPgCode } from '@/lib/errors';
import { sortByCatalog } from '@/lib/permissions/catalog';
import { setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import { PUESTO_REPETIDO, crearPuesto, guardarPuesto, quitarPuesto, type Quitado } from '@/lib/puestos/cambiar';
import { puestoPorClave } from '@/lib/puestos/leer';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

vi.mock('server-only', () => ({}));

/*
 * Plan de Ajustes, A5, con Postgres real: dos que guardan el mismo puesto, dos que crean el mismo nombre (y la base que
 * frena a la segunda), y quitar un puesto mientras alguien lo recibe, en los dos órdenes. Cada caso dice su `hold`:
 * otra conexión toma ese candado, las operaciones se forman detrás y, con `inOrder`, pasan en el orden del arreglo.
 * La base es una para todo el archivo: cada caso usa su propio nombre de puesto.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Actor;
let otra: Actor;

beforeAll(async () => {
  ctx = await startRealPostgres();
  await syncCatalog(ctx.db);
  gerencia = await makeMember(ctx.db, { name: 'Ximena', role: 'duena' });
  otra = await makeMember(ctx.db, { name: 'Valeria', role: 'duena' });
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
/** Guardar y quitar bloquean la fila del puesto con FOR UPDATE. */
const holdPuesto = (clave: string) => (tx: Tx) => tx.select({ clave: puesto.clave }).from(puesto).where(eq(puesto.clave, clave)).for('update');
/**
 * El candado de quien está dando el puesto (invitar y «Su puesto», A6; y la llave de `user.role`): KEY SHARE. Guardar
 * espera a que termine solo porque pide FOR UPDATE: sin él, su plantilla (cuya llave pide KEY SHARE) pasaría de largo.
 */
const holdDandolo = (clave: string) => (tx: Tx) => tx.select({ clave: puesto.clave }).from(puesto).where(eq(puesto.clave, clave)).for('key share');
/** Crear, guardar y quitar toman primero el candado de las cuentas (`lockAccountAdmin`). */
const holdCuentas = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:cuentas.gestionar'))`);
const rolDe = async (id: string) => (await ctx.db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

describe('dos personas a la vez', () => {
  it('dos Gerencias guardan con qué empieza el mismo puesto con la misma marca: una guarda y la otra choca, con lo nuevo', async () => {
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(ctx.db, clave))!;
    const r = await overlap(
      holdDandolo(clave),
      [
        () => guardarPuesto(ctx.db, gerencia, { clave, permisos: ['estudio.ver', 'galeria.editar'], marca: visto.marca }),
        () => guardarPuesto(ctx.db, otra, { clave, nombre: 'Fotos', permisos: ['web.publicar'], marca: visto.marca }),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    const err = reason(r[1]);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ clave, nombre: 'Redes', permisos: sortByCatalog(['estudio.ver', 'galeria.editar']) });
    expect((await puestoPorClave(ctx.db, clave))!).toMatchObject({ nombre: 'Redes', permisos: sortByCatalog(['estudio.ver', 'galeria.editar']) });
  });

  it('dos personas crean «Contenido» a la vez: una lo crea y a la otra le sale «Ya hay un puesto…», en el campo', async () => {
    const r = await overlap(
      holdCuentas,
      [
        () => crearPuesto(ctx.db, gerencia, { nombre: 'Contenido', permisos: ['estudio.ver'] }),
        () => crearPuesto(ctx.db, otra, { nombre: '  contenido ', permisos: ['web.publicar'] }),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toMatchObject({ message: PUESTO_REPETIDO, field: 'nombre' });
    expect(await ctx.db.select().from(puesto).where(eq(puesto.nombreComparar, 'contenido'))).toHaveLength(1);
  });

  it('si la otra todavía no termina de guardar el mismo nombre, la base frena a la segunda (índice único): mismo aviso', async () => {
    const r = await overlap((tx) => tx.insert(puesto).values({ clave: 'p_ventas0001', nombre: 'Ventas', nombreComparar: 'ventas' }), [
      () => crearPuesto(ctx.db, gerencia, { nombre: 'VENTAS', permisos: ['estudio.ver'] }),
    ]);
    expect(reason(r[0])).toMatchObject({ message: PUESTO_REPETIDO, field: 'nombre' });
    expect(await ctx.db.select().from(puesto).where(eq(puesto.nombreComparar, 'ventas'))).toHaveLength(1);
  });

  it('renombrar a un nombre que otra persona está creando: el mismo aviso, y el nombre no cambia', async () => {
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Limpieza', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(ctx.db, clave))!;
    const r = await overlap((tx) => tx.insert(puesto).values({ clave: 'p_eventos001', nombre: 'Eventos', nombreComparar: 'eventos' }), [
      () => guardarPuesto(ctx.db, gerencia, { clave, nombre: 'Eventos', permisos: visto.permisos, marca: visto.marca }),
    ]);
    expect(reason(r[0])).toMatchObject({ message: PUESTO_REPETIDO, field: 'nombre' });
    expect((await puestoPorClave(ctx.db, clave))!.nombre).toBe('Limpieza');
  });
});

describe('perder «Manejar las cuentas» mientras guarda', () => {
  it('crear, guardar y quitar esperan a quien se lo está quitando (candado de las cuentas) y ya no pueden', async () => {
    const dani = await makeMember(ctx.db, { name: 'Dani', role: 'duena' });
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Tienda', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(ctx.db, clave))!;
    const r = await overlap<unknown>(
      holdCuentas,
      [
        () => setUserPermission(ctx.db, otra, dani.id, 'cuentas.gestionar', false),
        () => crearPuesto(ctx.db, dani, { nombre: 'Bazar', permisos: ['estudio.ver'] }),
        () => guardarPuesto(ctx.db, dani, { clave, permisos: ['web.publicar'], marca: visto.marca }),
        () => quitarPuesto(ctx.db, dani, { clave }),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    for (const x of r.slice(1)) expect(reason(x)).toMatchObject({ message: 'No tienes permiso para hacer esto. Pídele acceso a gerencia.' });
    expect(await puestoPorClave(ctx.db, clave)).toEqual(visto);
    expect(await ctx.db.select().from(puesto).where(eq(puesto.nombreComparar, 'bazar'))).toEqual([]);
  });
});

describe('quitar mientras alguien recibe el puesto', () => {
  it('si alguien lo está recibiendo, «Sí, quitarlo» espera, la cuenta y da «todavía tiene a 1 persona»', async () => {
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Fotos', permisos: ['galeria.editar'] });
    const sofi = await makeMember(ctx.db, { name: 'Sofi', role: 'coach' });
    // Su llave foránea pide la fila del puesto con KEY SHARE hasta que termine.
    const r = await overlap((tx) => tx.update(user).set({ role: clave }).where(eq(user.id, sofi.id)), [() => quitarPuesto(ctx.db, gerencia, { clave })]);
    expect(r[0]).toMatchObject({ status: 'fulfilled', value: { tipo: 'tieneGente', nombre: 'Fotos', total: 1, personas: [{ id: sofi.id, nombre: 'Sofi' }] } });
    expect(await puestoPorClave(ctx.db, clave)).not.toBeNull();
    expect(await rolDe(sofi.id)).toBe(clave);
  });

  it('si «Sí, quitarlo» llega primero, quien lo iba a recibir choca con la llave y el puesto se quita con su plantilla', async () => {
    const { clave } = await crearPuesto(ctx.db, gerencia, { nombre: 'Recados', permisos: ['estudio.ver'] });
    const lu = await makeMember(ctx.db, { name: 'Lu', role: 'coach' });
    const r = await overlap<Quitado | null>(
      holdPuesto(clave),
      [
        () => quitarPuesto(ctx.db, gerencia, { clave }),
        async () => {
          await ctx.db.update(user).set({ role: clave }).where(eq(user.id, lu.id));
          return null;
        },
      ],
      { inOrder: true },
    );
    expect(r[0]).toMatchObject({ status: 'fulfilled', value: { tipo: 'quitado', nombre: 'Recados' } });
    expect(isPgCode(reason(r[1]), '23503')).toBe(true);
    expect(await puestoPorClave(ctx.db, clave)).toBeNull();
    expect(await ctx.db.select().from(roleTemplate).where(eq(roleTemplate.role, clave))).toEqual([]);
    expect(await rolDe(lu.id)).toBe('coach');
  });
});
