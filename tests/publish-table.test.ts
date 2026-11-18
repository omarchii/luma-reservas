import { describe, expect, it } from 'vitest';
import { publication } from '@/db/schema';
import { isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

describe('tabla de publicaciones', () => {
  it('solo deja una publicación en curso a la vez', async () => {
    const db = await createTestDb();
    await db.insert(publication).values({ status: 'publicando', snapshot: {} });
    await expect(db.insert(publication).values({ status: 'publicando', snapshot: {} })).rejects.toSatisfy(isUniqueViolation);
    // Terminadas puede haber muchas.
    await db.insert(publication).values([{ status: 'lista', snapshot: {} }, { status: 'fallo', snapshot: {} }]);
  });

  it('rechaza un estado que no existe', async () => {
    const db = await createTestDb();
    await expect(db.insert(publication).values({ status: 'otra', snapshot: {} })).rejects.toThrow();
  });

  it('numera las publicaciones en orden', async () => {
    const db = await createTestDb();
    const [a] = await db.insert(publication).values({ status: 'lista', snapshot: {} }).returning();
    const [b] = await db.insert(publication).values({ status: 'lista', snapshot: {} }).returning();
    expect(b.numero).toBe(a.numero + 1);
  });
});
