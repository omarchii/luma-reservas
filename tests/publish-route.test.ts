import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', async (orig) => ({ ...(await orig<typeof import('@/db')>()), db: new Proxy({}, { get: (_t, k) => (holder.db as Record<string | symbol, unknown>)[k] }) }));

import { GET } from '@/app/api/public/site/route';

let n = 0;
const call = (qs = '', ip = `10.0.0.${++n}`) => GET(new Request(`http://localhost:3000/api/public/site${qs}`, { headers: { 'x-forwarded-for': ip } }));

describe('GET /api/public/site', () => {
  beforeEach(async () => {
    holder.db = (await createTestDb()) as Db;
  });

  it('404 sin publicación', async () => {
    const res = await call();
    expect(res.status).toBe(404);
  });

  it('400 con número inválido', async () => {
    for (const q of ['?publicacion=abc', '?publicacion=-1', '?publicacion=1234567890']) expect((await call(q)).status).toBe(400);
  });

  it('cabeceras de caché: sin número se guarda un minuto, con número nunca', async () => {
    await syncCatalog(holder.db as Db);
    await seedContent(holder.db as Db);
    const sin = await call();
    expect(sin.status).toBe(200);
    expect(sin.headers.get('Cache-Control')).toBe('public, max-age=60');
    const con = await call('?publicacion=1');
    expect(con.status).toBe(200);
    expect(con.headers.get('Cache-Control')).toBe('no-store');
  });

  it('429 con Retry-After al pasar el límite', async () => {
    const ip = '10.9.9.9';
    let last: Response | undefined;
    for (let i = 0; i < 61; i++) last = await call('', ip);
    expect(last!.status).toBe(429);
    expect(last!.headers.get('Retry-After')).toBe('60');
  });
});
