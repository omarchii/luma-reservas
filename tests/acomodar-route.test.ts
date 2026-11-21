import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ value: null as unknown }));
const recrop = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getPanelSession: async () => session.value }));
vi.mock('@/lib/photos/service', () => ({ recropPhoto: recrop }));
vi.mock('@/lib/photos/storage', () => ({ getPhotoStorage: () => ({}) }));
vi.mock('@/lib/photos/upload-limit', () => ({ uploadAllowed: () => true }));
vi.mock('@/db', () => ({ db: {} }));

import { POST } from '@/app/api/fotos/acomodar/route';
import { UserFacingError } from '@/lib/errors';

const member = { id: 'm1', name: 'X', permissions: new Set(['equipo.editar']) };
const req = (body: string, headers: Record<string, string> = { 'content-length': String(body.length) }) =>
  new Request('http://x/api/fotos/acomodar', { method: 'POST', body, headers });

describe('POST /api/fotos/acomodar', () => {
  beforeEach(() => {
    session.value = { real: member, viewed: null, viewAsEnded: false };
    recrop.mockReset();
  });

  it('sin sesión: 401', async () => {
    session.value = null;
    expect((await POST(req('{}'))).status).toBe(401);
  });

  it('en "Ver como": 403 y no acomoda', async () => {
    session.value = { real: member, viewed: { ...member, id: 'm2' }, viewAsEnded: false };
    expect((await POST(req('{"photoId":"a"}'))).status).toBe(403);
    expect(recrop).not.toHaveBeenCalled();
  });

  it('sin tamaño declarado: 411; muy grande: 413', async () => {
    expect((await POST(req('{}', {}))).status).toBe(411);
    expect((await POST(req('x'.repeat(10), { 'content-length': '999999' }))).status).toBe(413);
  });

  it('cuerpo que no es JSON: 400', async () => {
    expect((await POST(req('no es json'))).status).toBe(400);
  });

  it('sin permiso o foto que ya no está: 400 con el mensaje del servicio', async () => {
    recrop.mockRejectedValue(new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a gerencia.'));
    const res = await POST(req('{"photoId":"a","recorte":{}}'));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/gerencia/);
  });

  it('error inesperado: 500 con el mensaje simple', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    recrop.mockRejectedValue(new Error('falla'));
    expect((await POST(req('{"photoId":"a","recorte":{}}'))).status).toBe(500);
    spy.mockRestore();
  });

  it('bien: 200 con la foto nueva', async () => {
    recrop.mockResolvedValue({ id: 'p2', url: 'u', large: 'l', original: null, crop: null });
    const res = await POST(req('{"photoId":"a","recorte":{}}'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, data: { id: 'p2', url: 'u', large: 'l', original: null, crop: null } });
  });
});
