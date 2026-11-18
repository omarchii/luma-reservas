import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/session', () => ({ getPanelSession: async () => ({ real: { id: 'm1' }, viewed: null }) }));
vi.mock('@/lib/publish/service', () => ({
  refreshPublication: async () => {},
  getPublishView: async () => {
    throw new Error('falla de prueba');
  },
}));

import { GET } from '@/app/api/publicacion/route';

describe('GET /api/publicacion', () => {
  it('si algo falla, responde 500 con no-store y un mensaje simple', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(spy).toHaveBeenCalled();
    expect(await res.json()).toEqual({ error: 'No se pudo revisar tu página. Intenta de nuevo.' });
    spy.mockRestore();
  });
});
