// tests/puestos-diag.test.ts
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import type * as schema from '@/db/schema';
import { isPgCode } from '@/lib/errors';
import { USO, describirBase, informe, leerSinPuesto, mensajeDeError, soloLectura, urlDeLaLectura, type Lectura } from '../scripts/diag-puestos-prod-sin-puesto';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from './helpers/migraciones';

/*
 * La lectura de producción de A1 (plan de Ajustes) sobre una base como la de producción de hoy: con las migraciones de
 * antes de la de los puestos (A2). Mientras A2 no exista, son todas; después, todas menos esa y las que vengan detrás,
 * porque con sus llaves ya no se puede guardar un puesto que no existe. Solo toca esta base, en memoria.
 */

let db: Db;
let dir: string | null = null;

/** Una cuenta con SQL suelto: antes de la migración de los puestos, `role` es texto libre. */
async function cuenta(c: { id: string; nombre: string; role: string | null; activa?: boolean; soporte?: boolean; permisos?: string[] }) {
  await db.execute(sql`
    insert into "user" (id, name, email, role, active, email_verified, support)
    values (${c.id}, ${c.nombre}, ${`${c.id}@prueba.mx`}, ${c.role}, ${c.activa ?? true}, true, ${c.soporte ?? false})`);
  for (const k of c.permisos ?? []) await db.execute(sql`insert into user_permission (user_id, permission_key) values (${c.id}, ${k})`);
}

beforeAll(async () => {
  const journal = JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as { entries: { tag: string }[] };
  if (journal.entries.some((e) => e.tag.endsWith('_puestos-datos'))) dir = carpetaAntesDe('puestos-datos');
  db = createDb('pglite:memory');
  await migrate(db as unknown as PgliteDatabase<typeof schema>, { migrationsFolder: dir ?? CARPETA_MIGRACIONES });
  // El catálogo lo escribe el despliegue (syncCatalog), no la migración: aquí solo los que se usan.
  for (const k of ['estudio.ver', 'web.publicar', 'clases.ver_todas', 'cuentas.gestionar']) {
    await db.execute(sql`insert into permission (key, label, description) values (${k}, ${k}, ${k})`);
  }
  await cuenta({ id: 'gaby', nombre: 'Gaby', role: 'duena', permisos: ['estudio.ver', 'cuentas.gestionar'] });
  await cuenta({ id: 'cami', nombre: 'Cami', role: 'coach' });
  // Ana maneja las cuentas, pero su puesto no es de los tres: después de la migración ya no cuenta.
  await cuenta({ id: 'ana', nombre: 'Ana López', role: 'instructora', permisos: ['estudio.ver', 'web.publicar', 'cuentas.gestionar'] });
  await cuenta({ id: 'zoe', nombre: 'Zoe Paz', role: null });
  await cuenta({ id: 'bea', nombre: 'Bea Ruiz', role: 'Duena', activa: false, permisos: ['clases.ver_todas'] });
  await cuenta({ id: 's-rara', nombre: 'Soporte Rara', role: 'jefa', soporte: true });
  await cuenta({ id: 's-nula', nombre: 'Soporte Nula', role: null, soporte: true });
  await cuenta({ id: 's-bien', nombre: 'Soporte Bien', role: 'duena', soporte: true, permisos: ['cuentas.gestionar'] }); // Soporte no cuenta
  for (const [role, key] of [['instructora', 'estudio.ver'], ['instructora', 'web.publicar'], ['coach', 'clases.ver_todas']]) {
    await db.execute(sql`insert into role_template (role, permission_key) values (${role}, ${key})`);
  }
});

afterAll(async () => {
  await closeDb(db);
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const LECTURA: Lectura = {
  cuentas: [
    { id: 'ana', nombre: 'Ana López', correo: 'ana@prueba.mx', puesto: 'instructora', activa: true, permisos: 3 },
    { id: 'zoe', nombre: 'Zoe Paz', correo: 'zoe@prueba.mx', puesto: null, activa: true, permisos: 0 },
    { id: 'bea', nombre: 'Bea Ruiz', correo: 'bea@prueba.mx', puesto: 'Duena', activa: false, permisos: 1 },
  ],
  soporte: [
    { id: 's-nula', nombre: 'Soporte Nula', puesto: null },
    { id: 's-rara', nombre: 'Soporte Rara', puesto: 'jefa' },
  ],
  plantillas: [{ puesto: 'instructora', permisos: 2 }],
  delEquipo: 5, // Bea, desactivada, también cuenta; Soporte no
  gestionanDespues: 1, // solo Gaby: Ana pierde su puesto y Soporte no cuenta
};

describe('leerSinPuesto', () => {
  it('lista las cuentas que no son Soporte con un puesto que no es de los tres o sin él, activas primero, con sus permisos guardados', async () => {
    expect(await leerSinPuesto(db)).toEqual(LECTURA);
  });

  it('lee en una transacción de solo lectura: escribir ahí falla', async () => {
    await expect(
      soloLectura(db, async (tx) => {
        await tx.execute(sql`insert into permission (key, label, description) values ('x', 'x', 'x')`);
      }),
    ).rejects.toSatisfy((e: unknown) => isPgCode(e, '25006'));
    // Y lo de la base sigue igual.
    expect(await leerSinPuesto(db)).toEqual(LECTURA);
  });

  it('abre una sola transacción, y de solo lectura', async () => {
    const transaccion = vi.spyOn(db, 'transaction');
    try {
      await leerSinPuesto(db);
      expect(transaccion.mock.calls.map(([, opciones]) => opciones)).toEqual([{ accessMode: 'read only' }]);
    } finally {
      transaccion.mockRestore();
    }
  });
});

describe('informe', () => {
  it('dice a quién deja sin puesto, qué Soporte cambia y qué plantillas se borran, y que no se despliega sin el OK', () => {
    expect(informe(LECTURA).split('\n')).toEqual([
      'Cuentas del equipo, sin contar Soporte, cuyo puesto no es duena, recepcion ni coach: 3 (2 activas)',
      '  activa       Ana López · ana@prueba.mx · puesto «instructora» · 3 permisos guardados',
      '  activa       Zoe Paz · zoe@prueba.mx · sin puesto · 0 permisos guardados',
      '  desactivada  Bea Ruiz · bea@prueba.mx · puesto «Duena» · 1 permiso guardado',
      'Soporte cuyo puesto no es duena (la migración se lo pone): 2',
      '  Soporte Nula · sin puesto',
      '  Soporte Rara · puesto «jefa»',
      'Plantillas de puestos que no existen (la migración las borra): 1',
      '  «instructora» · 2 permisos',
      'Cuentas activas, sin contar Soporte, que siguen manejando las cuentas después de la migración: 1',
      'Hay 3 cuentas que la migración deja sin puesto: no se despliega sin el OK del usuario, que decide qué puesto darles.',
    ]);
  });

  it('si hay cuentas del equipo y ninguna seguiría manejando las cuentas, lo dice al final: no se despliega', () => {
    const r = informe({ ...LECTURA, gestionanDespues: 0 }).split('\n');
    expect(r).toContain('Cuentas activas, sin contar Soporte, que siguen manejando las cuentas después de la migración: 0');
    expect(r.at(-1)).toBe('Nadie del estudio podría manejar las cuentas: no se despliega; antes, en Usuarios, dale Gerencia a alguien con su cuenta activa y enciéndele «Decidir quién entra al panel» (cuentas.gestionar): cambiar el puesto no cambia sus permisos.');
    const sinNadie = informe({ cuentas: [], soporte: [], plantillas: [], delEquipo: 2, gestionanDespues: 0 }).split('\n');
    expect(sinNadie.slice(-2)).toEqual(['Ninguna cuenta queda sin puesto.', 'Nadie del estudio podría manejar las cuentas: no se despliega; antes, en Usuarios, dale Gerencia a alguien con su cuenta activa y enciéndele «Decidir quién entra al panel» (cuentas.gestionar): cambiar el puesto no cambia sus permisos.']);
    // Una sola, desactivada: ya hay cuentas del estudio y nadie las maneja.
    const desactivada = informe({ cuentas: [{ ...LECTURA.cuentas[2] }], soporte: [], plantillas: [], delEquipo: 1, gestionanDespues: 0 }).split('\n');
    expect(desactivada.at(-1)).toBe(r.at(-1));
  });

  it('si todavía no hay ninguna cuenta del equipo, dice que es lo esperado antes de la entrega, no que no se despliega', () => {
    expect(informe({ cuentas: [], soporte: [], plantillas: [], delEquipo: 0, gestionanDespues: 0 }).split('\n')).toEqual([
      'Cuentas del equipo, sin contar Soporte, cuyo puesto no es duena, recepcion ni coach: ninguna',
      'Soporte cuyo puesto no es duena (la migración se lo pone): ninguna',
      'Plantillas de puestos que no existen (la migración las borra): ninguna',
      'Cuentas activas, sin contar Soporte, que siguen manejando las cuentas después de la migración: 0',
      'Ninguna cuenta queda sin puesto.',
      'Todavía no hay cuentas del estudio: es lo esperado antes de la entrega.',
    ]);
  });

  it('sin nada que cambiar lo dice en una línea; con una sola cuenta, en singular', () => {
    expect(informe({ cuentas: [], soporte: [], plantillas: [], delEquipo: 2, gestionanDespues: 2 }).split('\n')).toEqual([
      'Cuentas del equipo, sin contar Soporte, cuyo puesto no es duena, recepcion ni coach: ninguna',
      'Soporte cuyo puesto no es duena (la migración se lo pone): ninguna',
      'Plantillas de puestos que no existen (la migración las borra): ninguna',
      'Cuentas activas, sin contar Soporte, que siguen manejando las cuentas después de la migración: 2',
      'Ninguna cuenta queda sin puesto.',
    ]);
    const una = informe({ cuentas: [{ ...LECTURA.cuentas[2] }], soporte: [], plantillas: [], delEquipo: 2, gestionanDespues: 1 }).split('\n');
    expect(una[0]).toBe('Cuentas del equipo, sin contar Soporte, cuyo puesto no es duena, recepcion ni coach: 1 (0 activas)');
    expect(una.at(-1)).toBe('Hay 1 cuenta que la migración deja sin puesto: no se despliega sin el OK del usuario, que decide qué puesto darles.');
  });
});

describe('a qué base entra', () => {
  it('nunca usa DATABASE_URL ni .env: sin DIAG_DATABASE_URL ni la URL pública de Railway, no lee', () => {
    expect(() => urlDeLaLectura({ DATABASE_URL: 'postgres://luma:luma@localhost:5432/luma' })).toThrow(USO);
    expect(() => urlDeLaLectura({ USAR_URL_PUBLICA: '1', DATABASE_URL: 'postgres://interna' })).toThrow(USO);
  });

  it('toma la URL que se le da; con la pública de Railway, con SSL', () => {
    expect(urlDeLaLectura({ DIAG_DATABASE_URL: ' postgres://a:b@h:5432/railway \r', DATABASE_URL: 'pglite:./.pglite' })).toEqual({ url: 'postgres://a:b@h:5432/railway', ssl: false });
    expect(urlDeLaLectura({ DIAG_DATABASE_URL: 'postgres://a:b@h:5432/railway', DATABASE_SSL: '1' })).toEqual({ url: 'postgres://a:b@h:5432/railway', ssl: true });
    expect(urlDeLaLectura({ USAR_URL_PUBLICA: '1', DATABASE_PUBLIC_URL: 'postgres://p:q@proxy:41234/railway', DATABASE_URL: 'postgres://interna' })).toEqual({ url: 'postgres://p:q@proxy:41234/railway', ssl: true });
  });

  it('dice la base sin usuario ni contraseña', () => {
    const dicho = describirBase('postgresql://postgres:secreto@monorail.proxy.rlwy.net:41234/railway');
    expect(dicho).toBe('monorail.proxy.rlwy.net:41234/railway');
    expect(dicho).not.toContain('secreto');
    expect(describirBase('pglite:./.pglite')).toBe('pglite:./.pglite');
  });

  // Mal pegada, lo que parece servidor, puerto o base puede ser un pedazo de la contraseña.
  it.each([
    'no es una url con secreto',
    'postgres:MiClave123',
    'postgresql://postgres:12/resto@host:5/railway',
    'postgresql://postgres:12?resto@host:5/railway',
    'postgresql://postgres:12#resto@host:5/railway',
    'postgresql:///railway',
    'https://host:5/railway',
  ])('si no es una dirección de Postgres bien formada, no enseña nada de ella ni se conecta: %s', (url) => {
    expect(describirBase(url)).toBe('(una dirección que no se pudo leer)');
    const aviso = 'La dirección que se dio no es la de una base de Postgres: no se leyó nada. Vuelve a copiarla completa.';
    expect(() => urlDeLaLectura({ DIAG_DATABASE_URL: url })).toThrow(new Error(aviso));
    expect(() => urlDeLaLectura({ USAR_URL_PUBLICA: '1', DATABASE_PUBLIC_URL: url })).toThrow(new Error(aviso));
  });
});

describe('mensajeDeError', () => {
  it('dice lo que respondió Postgres, no la consulta que falló', async () => {
    const e = await db.execute(sql`select * from no_existe`).then(() => null, (x: unknown) => x);
    expect((e as Error).message).toContain('Failed query');
    expect(mensajeDeError(e)).toBe('relation "no_existe" does not exist');
  });

  it('sin causa, o con una causa que no es un error o no dice nada, deja el mensaje de siempre', () => {
    expect(mensajeDeError(new Error('Se cortó'))).toBe('Se cortó');
    expect(mensajeDeError(new Error('Se cortó', { cause: 'algo' }))).toBe('Se cortó');
    expect(mensajeDeError(new Error('Se cortó', { cause: new Error('') }))).toBe('Se cortó');
    expect(mensajeDeError('Se cortó')).toBe('Se cortó');
  });

  it('nunca enseña la cadena de conexión', () => {
    const cadena = 'postgresql://postgres:secreto@host:5/railway';
    expect(mensajeDeError(new Error(`No abre ${cadena} hoy`))).toBe('No abre (la dirección de la base) hoy');
    expect(mensajeDeError(new Error('x', { cause: new Error(`No abre ${cadena}`) }))).toBe('No abre (la dirección de la base)');
  });
});
