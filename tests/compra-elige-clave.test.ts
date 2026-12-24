import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType } from '@/db/schema';
import { makeStudent, makeStudio } from './helpers/booking';
import { tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';

/*
 * `/comprar?paquete=` con la clave del paquete (`package_type.key`), como liga el sitio web, además de su id. La página
 * corre con la base de verdad; se mira qué paquete llega marcado (`inicial`), siempre por su id.
 */

const m = vi.hoisted(() => ({ alumna: { id: '', name: 'Ana' } }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ requireAlumna: async () => m.alumna }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const g = globalThis as unknown as { __lumaDb?: Db };
const { default: ComprarPage } = await import('@/app/alumna/(app)/comprar/page');

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  await makeStudio(db);
  m.alumna.id = await makeStudent(db, 'Ana');
});
afterAll(() => {
  g.__lumaDb = undefined;
});

/** Lo que llega marcado en celular y en computadora. */
async function marcado(paquete?: string | string[]) {
  const pagina = (await ComprarPage({ searchParams: Promise.resolve(paquete === undefined ? {} : { paquete }) })) as { props: { inicial: { cel: string | null; pc: string | null } } };
  return pagina.props.inicial;
}
const idDe = async (key: string) => (await tipoDe(db, key)).id;

describe('/comprar?paquete= con la clave del paquete', () => {
  it('la clave marca el mismo paquete que su id, y lo que queda marcado es el id', async () => {
    for (const key of ['3', 'ilimitado']) {
      const id = await idDe(key);
      expect(await marcado(id)).toEqual({ cel: id, pc: id });
      expect(await marcado(key)).toEqual({ cel: id, pc: id });
    }
  });

  it('un paquete creado en el panel, con su clave larga, también', async () => {
    const key = crypto.randomUUID();
    const [t] = await db.insert(packageType).values({ key, name: '20 clases', priceCents: 300000, classes: 20, validityDays: 30, sortOrder: 5 }).returning({ id: packageType.id });
    expect(await marcado(key)).toEqual({ cel: t.id, pc: t.id });
  });

  it('escondido, la muestra, una clave que no existe o repetida: como un id que no existe', async () => {
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    const nada = await marcado(crypto.randomUUID());
    expect(nada).toEqual({ cel: null, pc: await idDe('12') }); // en computadora, el recomendado
    expect(await marcado()).toEqual(nada);
    for (const v of ['3', await idDe('3'), 'muestra', await idDe('muestra'), 'no-existe', 'ILIMITADO', '', ['3', 'ilimitado']]) expect(await marcado(v), String(v)).toEqual(nada);
  });
});
