import { beforeEach, describe, expect, it, vi } from 'vitest';

const foto = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/photos/storage', () => ({ getPhotoStorage: () => ({}) }));
vi.mock('@/lib/email/foto-coach', () => ({ fotoCoachParaCorreo: foto }));

import { GET } from '@/app/correo/coach/[foto]/route';
import { routeFor } from '@/lib/alumna/host';

const ID = '0b8f3c1e-6a2d-4f7a-9c1b-2e3d4f5a6b7c';
const pedir = (nombre: string) => GET(new Request(`https://app.prueba.mx/correo/coach/${nombre}`), { params: Promise.resolve({ foto: nombre }) });

describe('GET /correo/coach/<id>.jpg', () => {
  beforeEach(() => {
    foto.mockReset();
  });

  it('la sirve en JPG, guardada un año, sin sesión', async () => {
    foto.mockResolvedValue(Buffer.from([0xff, 0xd8, 0xff]));
    const r = await pedir(`${ID}.jpg`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
    expect(r.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(foto).toHaveBeenCalledWith({}, {}, ID);
  });

  it('sin «.jpg», con otro nombre o con «../»: 404 sin buscarla', async () => {
    for (const n of [ID, `${ID}.webp`, 'no-es-id.jpg', '..%2Fx.jpg', `${ID}.jpg.jpg`]) expect((await pedir(n)).status).toBe(404);
    expect(foto).not.toHaveBeenCalled();
  });

  it('si no es de nadie del equipo o ya no está: 404', async () => {
    foto.mockResolvedValue(null);
    expect((await pedir(`${ID}.jpg`)).status).toBe(404);
  });

  it('si falla al armarla: 503 y no se guarda', async () => {
    foto.mockRejectedValue(new Error('se cayó la base'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await pedir(`${ID}.jpg`);
    expect(r.status).toBe(503);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('pasa sin cambio por las dos direcciones, la del panel y la de la alumna', () => {
    expect(routeFor(false, `/correo/coach/${ID}.jpg`)).toEqual({ kind: 'pass' });
    expect(routeFor(true, `/correo/coach/${ID}.jpg`)).toEqual({ kind: 'pass' });
  });
});
