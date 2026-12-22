import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { routeFor } from '@/lib/alumna/host';
import { devolver, olvidarCuenta } from '@/lib/alertas/cuenta';
import { ARRANQUE_MS, PARADO_MS, revisarRelojes } from '@/lib/alertas/relojes';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', () => ({
  get db() {
    return h.db;
  },
}));
import { GET } from '@/app/api/salud/relojes/route';

const AHORA = new Date('2026-12-28T15:00:00Z');
const hace = (ms: number) => new Date(AHORA.getTime() - ms).toISOString();
const prendidos = { ahora: AHORA, encendidos: true, arriba: ARRANQUE_MS };
const caida = { select: () => { throw new Error('10.0.0.1 no contesta'); } } as unknown as Db;
beforeEach(() => olvidarCuenta());
afterEach(() => vi.unstubAllEnvs());

describe('revisarRelojes', () => {
  it('bien si los dos corrieron hace menos de 10 minutos', async () => {
    const db = await createTestDb();
    await writeState(db, 'reservas.reloj', hace(60_000));
    await writeState(db, 'pagos.reloj', hace(PARADO_MS - 1));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: true });
  });
  it('dice cuál está parado', async () => {
    const db = await createTestDb();
    await writeState(db, 'reservas.reloj', hace(60_000));
    await writeState(db, 'pagos.reloj', hace(PARADO_MS));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['pagos'] });
    await writeState(db, 'reservas.reloj', 'no es una fecha');
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['reservas', 'pagos'] });
  });
  it('recién arrancado se espera a la primera vuelta; después, no', async () => {
    const db = await createTestDb();
    expect(await revisarRelojes(db, { ...prendidos, arriba: ARRANQUE_MS - 1 })).toEqual({ ok: true });
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['reservas', 'pagos'] });
  });
  it('apagados en local: no se revisan', async () => {
    expect(await revisarRelojes(await createTestDb(), { ...prendidos, encendidos: false })).toEqual({ ok: true });
  });
  it('falla si un aviso no pudo salir en la última hora', async () => {
    const db = await createTestDb();
    await writeState(db, 'reservas.reloj', hace(0));
    await writeState(db, 'pagos.reloj', hace(0));
    await devolver(db, [{ huella: 'a', veces: 1 }], new Date(hace(59 * 60_000)), { pudoSalir: false });
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['avisos'] });
  });
  it('sin base', async () => {
    expect(await revisarRelojes(caida, prendidos)).toEqual({ ok: false, falla: ['base'] });
    const colgada = { select: () => ({ from: () => ({ where: () => new Promise(() => {}) }) }) } as unknown as Db;
    expect(await revisarRelojes(colgada, { ...prendidos, tope: 20 })).toEqual({ ok: false, falla: ['base'] });
  });
});

describe('GET /api/salud/relojes', () => {
  it('200 y 503, sin guardarse y sin detalles', async () => {
    vi.stubEnv('RELOJ', '1');
    vi.spyOn(process, 'uptime').mockReturnValue(3_600);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = await createTestDb();
    h.db = db;
    await writeState(db, 'reservas.reloj', new Date().toISOString());
    await writeState(db, 'pagos.reloj', new Date().toISOString());
    const bien = await GET();
    expect([bien.status, await bien.json(), bien.headers.get('cache-control')]).toEqual([200, { ok: true }, 'no-store']);
    await writeState(db, 'pagos.reloj', '2026-01-01T00:00:00.000Z');
    const mal = await GET();
    expect([mal.status, await mal.json(), mal.headers.get('cache-control')]).toEqual([503, { ok: false, falla: ['pagos'] }, 'no-store']);
    h.db = caida;
    const sinBase = await GET();
    expect(sinBase.status).toBe(503);
    expect(await sinBase.text()).toBe('{"ok":false,"falla":["base"]}');
    vi.restoreAllMocks();
  });
  it('abre en la dirección del panel (app.lumapilates.mx), sin sesión', () => {
    expect(routeFor(false, '/api/salud/relojes')).toEqual({ kind: 'pass' });
    expect(routeFor(true, '/api/salud/relojes')).toEqual({ kind: 'not-found' });
  });
});
