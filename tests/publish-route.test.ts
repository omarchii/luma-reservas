import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

const holder = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', async (orig) => ({ ...(await orig<typeof import('@/db')>()), db: new Proxy({}, { get: (_t, k) => (holder.db as Record<string | symbol, unknown>)[k] }) }));

vi.mock('@/lib/publish/providers', async (orig) => ({
  ...(await orig<typeof import('@/lib/publish/providers')>()),
  getPublisher: () => ({ dispatch: async () => ({ runId: null }), check: async () => ({ state: 'done', ok: true, detail: '' }), tokenExpiration: async () => null }),
}));

import { GET } from '@/app/api/public/site/route';

// El limitador es del módulo y dura toda la corrida del archivo: por eso cada prueba usa IPs propias.
let n = 0;
const call = (qs = '', ip = `10.0.0.${++n}`) => GET(new Request(`http://localhost:3000/api/public/site${qs}`, { headers: { 'x-real-ip': ip } }));

describe('GET /api/public/site', () => {
  beforeEach(async () => {
    holder.db = (await createTestDb()) as Db;
  });

  it('404 sin publicación', async () => {
    const res = await call();
    expect(res.status).toBe(404);
  });

  it('si armar la copia falla, responde 500 con no-store y un mensaje simple', async () => {
    holder.db = {
      select: () => {
        throw new Error('falla de prueba');
      },
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call('?publicacion=1');
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'No se pudo leer la página' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('400 con número inválido', async () => {
    for (const q of ['?publicacion=abc', '?publicacion=-1', '?publicacion=1234567890']) expect((await call(q)).status).toBe(400);
  });

  it('cabeceras de caché: sin número se guarda pero se revisa, con número nunca', async () => {
    await syncCatalog(holder.db as Db);
    await seedContent(holder.db as Db);
    const sin = await call();
    expect(sin.status).toBe(200);
    expect(sin.headers.get('Cache-Control')).toBe('no-cache');
    const con = await call('?publicacion=1');
    expect(con.status).toBe(200);
    expect(con.headers.get('Cache-Control')).toBe('no-store');
  });

  it('el límite toma la IP de X-Real-IP', async () => {
    const call2 = (ip: string) => GET(new Request('http://x/api/public/site', { headers: { 'x-real-ip': ip } }));
    for (let i = 0; i < 60; i++) await call2('203.0.113.1');
    expect((await call2('203.0.113.1')).status).toBe(429);
    expect((await call2('203.0.113.2')).status).not.toBe(429);
  });

  it('429 con Retry-After al pasar el límite', async () => {
    const ip = '10.9.9.9';
    let last: Response | undefined;
    for (let i = 0; i < 61; i++) last = await call('', ip);
    expect(last!.status).toBe(429);
    expect(last!.headers.get('Retry-After')).toBe('60');
  });

  it('sin número pone al día la publicación en curso y entrega esa, no la anterior', async () => {
    await syncCatalog(holder.db as Db);
    await seedContent(holder.db as Db);
    const d = holder.db as Db;
    const [first] = await d.select().from(publication);
    const [{ numero }] = await d.insert(publication).values({ status: 'publicando', snapshot: first.snapshot }).returning();
    const res = await call();
    expect(((await res.json()) as { publicacion: { numero: number } }).publicacion.numero).toBe(numero);
  });
});
