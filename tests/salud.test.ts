import { describe, expect, it, vi } from 'vitest';

const execute = vi.hoisted(() => vi.fn());
vi.mock('@/db', () => ({ db: { execute } }));
import { GET } from '@/app/api/salud/route';

describe('/api/salud', () => {
  it('200 si la base contesta', async () => {
    execute.mockResolvedValueOnce({ rows: [{ ok: 1 }] });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it('503 si la base no contesta, sin detalles', async () => {
    execute.mockRejectedValueOnce(new Error('connection refused at 10.0.0.1'));
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('10.0.0.1');
  });
});
