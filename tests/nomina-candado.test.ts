import { sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { auditLog, nominaFrecuencia } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { CONCURRENT_CHANGE, UserFacingError } from '@/lib/errors';
import { puedeNomina } from '@/lib/nomina/acceso';
import { enNomina } from '@/lib/nomina/candado';
import { NominaError, TEXTO_NOMINA, type CodigoNomina } from '@/lib/nomina/errores';
import { anotar, delAl, pesos, textoCorto } from '@/lib/nomina/textos';
import { createTestDb, makeMember } from './helpers/db';

const con = (...p: string[]) => ({ id: 'u', name: 'Ana', permissions: new Set(p), coachId: null, role: null }) as unknown as Equipo;
const choque = (code: string) => Object.assign(new Error('choque'), { code });
const filas = async <T>(q: Promise<unknown>) => ((await q) as { rows: T[] }).rows;

describe('el permiso', () => {
  it('sin ninguno, cerrado', () => {
    expect(() => puedeNomina(con(), 'ver')).toThrow(UserFacingError);
    expect(() => puedeNomina(con(), 'editar')).toThrow(UserFacingError);
  });
  it('con «ver» mira y no cambia', () => {
    expect(() => puedeNomina(con('nomina.ver'), 'ver')).not.toThrow();
    expect(() => puedeNomina(con('nomina.ver'), 'editar')).toThrow(UserFacingError);
  });
  it('«editar» sin «ver» no alcanza para nada; con los dos, sí', () => {
    expect(() => puedeNomina(con('nomina.editar'), 'ver')).toThrow(UserFacingError);
    expect(() => puedeNomina(con('nomina.editar'), 'editar')).toThrow(UserFacingError);
    expect(() => puedeNomina(con('nomina.ver', 'nomina.editar'), 'editar')).not.toThrow();
  });
});

describe('el candado', () => {
  let db: Db;
  let e: Equipo;
  beforeAll(async () => {
    db = await createTestDb({ compartida: true });
    e = { ...(await makeMember(db, { name: 'Ana', permissions: [] })), coachId: null, role: 'duena' };
  });
  const frecuencia = (tx: Tx) => tx.insert(nominaFrecuencia).values({ cada: 'quincena', por: e.name, porId: e.id, createdAt: new Date('2027-01-01T15:00:00Z') });
  const cuantas = async () => [(await db.select().from(nominaFrecuencia)).length, (await db.select().from(auditLog)).length];

  for (const [instante, nivel] of [[undefined, 'read committed'], [false, 'read committed'], [true, 'repeatable read']] as const) {
    describe(`con instante: ${instante}`, () => {
      const opts = instante === undefined ? undefined : { instante };

      it(`va en ${nivel} y con la tabla de los cierres apartada`, async () => {
        const [n, candados] = await enNomina(db, async (tx) => [
          await filas<{ transaction_isolation: string }>(tx.execute(sql`show transaction_isolation`)),
          await filas<{ mode: string }>(tx.execute(sql`select mode from pg_locks where relation = 'nomina_cierre'::regclass and granted`)),
        ] as const, opts);
        expect(n).toEqual([{ transaction_isolation: nivel }]);
        expect(candados.map((c) => c.mode)).toContain('ShareRowExclusiveLock');
      });

      it('repite con 40001 y 40P01, y no con otro error', async () => {
        for (const code of ['40001', '40P01']) {
          let n = 0;
          expect(await enNomina(db, async () => { if (++n < 2) throw choque(code); return n; }, opts)).toBe(2);
        }
        let n = 0;
        await expect(enNomina(db, async () => { n++; throw new Error('otro'); }, opts)).rejects.toThrow('otro');
        expect(n).toBe(1);
        n = 0;
        await expect(enNomina(db, async () => { n++; throw choque('40001'); }, opts)).rejects.toThrow(CONCURRENT_CHANGE);
        expect(n).toBe(3);
      });

      it('si la función lanza, se deshace todo: lo escrito y su renglón de la bitácora', async () => {
        const antes = await cuantas();
        let dentro = 0;
        await expect(enNomina(db, async (tx) => {
          await frecuencia(tx);
          await anotar(tx, e, 'nomina.empezar', null, 'Empezó el pago a coaches');
          dentro = (await tx.select().from(nominaFrecuencia)).length;
          throw new NominaError('CAMBIO');
        }, opts)).rejects.toMatchObject({ codigo: 'CAMBIO' });
        expect(dentro).toBe(antes[0] + 1);
        expect(await cuantas()).toEqual(antes);
      });

      it('al repetir por un choque, lo del primer intento no se queda', async () => {
        const [, antes] = await cuantas();
        let n = 0;
        await enNomina(db, async (tx) => {
          await anotar(tx, e, 'nomina.prueba', null, 'Una sola vez');
          if (++n < 2) throw choque('40001');
        }, opts);
        expect(n).toBe(2);
        expect((await cuantas())[1]).toBe(antes + 1);
      });
    });
  }

  it('la bitácora dice quién, qué y de qué, con la entidad del pago', async () => {
    await enNomina(db, (tx) => anotar(tx, e, 'nomina.cerrar', 'cierre-1', `Cerró el pago ${delAl({ desde: '2027-01-01', hasta: '2027-01-15' })}: ${pesos(159_050)}`));
    const r = (await db.select().from(auditLog)).find((x) => x.action === 'nomina.cerrar');
    expect(r).toMatchObject({ actorId: e.id, entity: 'nomina', entityId: 'cierre-1', summary: 'Cerró el pago del 1 al 15 de enero: $1,590.50' });
  });
});

describe('los errores', () => {
  it('cada código tiene su texto, y ninguno enseña el código', () => {
    for (const [codigo, texto] of Object.entries(TEXTO_NOMINA) as [CodigoNomina, string][]) {
      const err = new NominaError(codigo);
      expect(err).toBeInstanceOf(UserFacingError);
      expect(err).toMatchObject({ name: 'NominaError', codigo, message: texto, datos: undefined });
      expect(texto).toMatch(/^[A-ZÁÉÍÓÚÑ][^_]+\.$/);
    }
    expect(new Set(Object.values(TEXTO_NOMINA)).size).toBe(Object.keys(TEXTO_NOMINA).length);
  });
  it('lleva los datos que la pantalla necesita', () => {
    expect(new NominaError('BONO_FUERA', ['b1']).datos).toEqual(['b1']);
  });
});

describe('los textos', () => {
  it('pesos: centavos solo si los hay, y el menos delante', () => {
    const casos: [number, string][] = [
      [0, '$0'], [-0, '$0'], [1, '$0.01'], [50, '$0.50'], [99, '$0.99'], [100, '$1'], [159_000, '$1,590'], [159_050, '$1,590.50'], [159_005, '$1,590.05'],
      [9_999_900, '$99,999'], [123_456_789, '$1,234,567.89'], [-25_000, '\u2212$250'], [-25_010, '\u2212$250.10'], [-1, '\u2212$0.01'],
    ];
    for (const [cents, texto] of casos) expect(pesos(cents)).toBe(texto);
  });
  it('delAl: en el mes, entre dos meses, entre dos años y de un solo día', () => {
    const casos: [string, string, string][] = [
      ['2027-01-01', '2027-01-15', 'del 1 al 15 de enero'],
      ['2027-01-16', '2027-01-31', 'del 16 al 31 de enero'],
      ['2027-01-25', '2027-01-31', 'del 25 al 31 de enero'],
      ['2027-03-29', '2027-04-04', 'del 29 de marzo al 4 de abril'],
      ['2026-12-28', '2027-01-03', 'del 28 de diciembre de 2026 al 3 de enero de 2027'],
      ['2027-01-31', '2027-01-31', 'del 31 de enero'],
    ];
    for (const [desde, hasta, texto] of casos) expect(delAl({ desde, hasta })).toBe(texto);
  });
  it('textoCorto: sin espacios a los lados, y vacío si no se ve nada', () => {
    expect(textoCorto('  Cubrió a otra coach \n')).toBe('Cubrió a otra coach');
    for (const v of ['', '   ', '\u200B', ' \u200D\n\uFEFF ', null, undefined]) expect(textoCorto(v)).toBe('');
  });
  it('textoCorto: hasta 140 letras, contadas como la base; con 141 se rechaza, no se corta', () => {
    expect(textoCorto(` ${'a'.repeat(140)} `)).toBe('a'.repeat(140));
    // Un emoji son dos unidades en JavaScript y una letra en Postgres.
    expect(textoCorto('🌿'.repeat(140))).toBe('🌿'.repeat(140));
    for (const v of ['a'.repeat(141), '🌿'.repeat(141), 'a\u0000b']) expect(() => textoCorto(v)).toThrow(expect.objectContaining({ codigo: 'DATOS' }));
  });
});
