import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { almacenEnBase } from '@/lib/alertas/cuenta';
import { instalarAlertas, quitarAlertas } from '@/lib/alertas/enganche';
import { routeFor } from '@/lib/alumna/host';
import { saludAvisos, saludRelojes } from '@/lib/alertas/salud';
import { ARRANQUE_MS, PARADO_MS, SIN_LIMPIAR_MS, avisosExigidos, compartida, revisarAvisos, revisarRelojes } from '@/lib/alertas/relojes';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', () => ({
  get db() {
    return h.db;
  },
}));
import { GET } from '@/app/api/salud/relojes/route';
import { GET as GET_AVISOS } from '@/app/api/salud/avisos/route';

const AHORA = new Date('2026-12-28T15:00:00Z');
const hace = (ms: number) => new Date(AHORA.getTime() - ms).toISOString();
const prendidos = { ahora: AHORA, encendidos: { relojes: true, limpieza: true }, arriba: 3 * 60 * 60_000 };
const sanos = async (db: Db, ahora = AHORA) => {
  for (const k of ['reservas.reloj', 'pagos.reloj', 'avisos.reloj', 'limpieza.ultima'] as const) await writeState(db, k, ahora.toISOString());
};
const caida = { select: () => { throw new Error('10.0.0.1 no contesta'); } } as unknown as Db;
beforeEach(() => {
  saludRelojes.olvidar();
  saludAvisos.olvidar();
});
afterEach(() => vi.unstubAllEnvs());

describe('revisarRelojes', () => {
  it('bien si corrieron hace menos de 10 minutos', async () => {
    const db = await createTestDb();
    await sanos(db);
    await writeState(db, 'reservas.reloj', hace(60_000));
    await writeState(db, 'pagos.reloj', hace(PARADO_MS - 1));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: true });
  });
  it('dice cuál está parado', async () => {
    const db = await createTestDb();
    await sanos(db);
    await writeState(db, 'reservas.reloj', hace(60_000));
    await writeState(db, 'pagos.reloj', hace(PARADO_MS));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['pagos'] });
    await writeState(db, 'reservas.reloj', 'no es una fecha');
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['reservas', 'pagos'] });
  });
  it('una base recién estrenada: sin las claves, se espera 10 minutos', async () => {
    const db = await createTestDb();
    expect(await revisarRelojes(db, { ...prendidos, arriba: PARADO_MS - 1 })).toEqual({ ok: true });
    expect(await revisarRelojes(db, { ...prendidos, arriba: PARADO_MS })).toEqual({ ok: false, falla: ['reservas', 'pagos', 'envios', 'limpieza'] });
  });
  it('un despliegue tras una caída larga: medio minuto para anotarse, y uno que se reinicia cada 2 minutos sí se ve', async () => {
    const db = await createTestDb();
    await sanos(db);
    await writeState(db, 'pagos.reloj', hace(60 * 60_000));
    expect(await revisarRelojes(db, { ...prendidos, arriba: 20_000 })).toEqual({ ok: true });
    expect(await revisarRelojes(db, { ...prendidos, arriba: 60_000 })).toEqual({ ok: false, falla: ['pagos'] });
  });
  it('los envíos que no terminan una vuelta y la limpieza de más de 48 horas', async () => {
    const db = await createTestDb();
    await sanos(db);
    await writeState(db, 'avisos.reloj', hace(PARADO_MS));
    await writeState(db, 'limpieza.ultima', hace(SIN_LIMPIAR_MS - 1));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['envios'] });
    // Los envíos se anotan al terminar: tras arrancar se les da su tiempo.
    expect(await revisarRelojes(db, { ...prendidos, arriba: 5 * 60_000 })).toEqual({ ok: true });
    await writeState(db, 'avisos.reloj', hace(0));
    await writeState(db, 'limpieza.ultima', hace(SIN_LIMPIAR_MS));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['limpieza'] });
  });
  it('una hora del futuro no es sana; un minuto de diferencia, sí', async () => {
    const db = await createTestDb();
    await sanos(db);
    await writeState(db, 'reservas.reloj', hace(-30_000));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: true });
    await writeState(db, 'reservas.reloj', hace(-24 * 60 * 60_000));
    expect(await revisarRelojes(db, prendidos)).toEqual({ ok: false, falla: ['reservas'] });
  });
  it('apagados en local: no se revisan', async () => {
    expect(await revisarRelojes(await createTestDb(), { ...prendidos, encendidos: { relojes: false, limpieza: false } })).toEqual({ ok: true });
  });
  it('sin base', async () => {
    expect(await revisarRelojes(caida, prendidos)).toEqual({ ok: false, falla: ['base'] });
    const colgada = { select: () => ({ from: () => ({ where: () => new Promise(() => {}) }) }) } as unknown as Db;
    expect(await revisarRelojes(colgada, { ...prendidos, tope: 20 })).toEqual({ ok: false, falla: ['base'] });
  });
});

const sinCorreo = (desde: string) => ({
  espera: { a: { modulo: 'pagos', tipo: 'Error', codigo: null, lugar: null, ruta: null, importante: true, veces: 1, desde, ultima: desde } },
});

describe('GET /api/salud/avisos', () => {
  it('una falla sin su correo se ve aquí, y no tapa a los relojes', async () => {
    vi.stubEnv('RELOJ', '1');
    vi.stubEnv('ALERTAS_CORREO', 'dev@ejemplo.mx');
    vi.spyOn(process, 'uptime').mockReturnValue(3_600);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = await createTestDb();
    h.db = db;
    await sanos(db, new Date());
    expect(await (await GET_AVISOS()).json()).toEqual({ ok: true });
    await writeState(db, 'alertas.errores', sinCorreo(new Date(Date.now() - 20 * 60_000).toISOString()));
    saludAvisos.olvidar();
    const mal = await GET_AVISOS();
    expect([mal.status, await mal.json(), mal.headers.get('cache-control')]).toEqual([503, { ok: false, falla: ['avisos'] }, 'no-store']);
    expect((await GET()).status).toBe(200);
    vi.restoreAllMocks();
  });
  it('sin ALERTAS_CORREO no hay a quién avisar; sin base, lo dice', async () => {
    const db = await createTestDb();
    await writeState(db, 'alertas.errores', sinCorreo(hace(20 * 60_000)));
    expect(await revisarAvisos(db, { ahora: AHORA, encendidos: false })).toEqual({ ok: true });
    expect(await revisarAvisos(caida, { ahora: AHORA, encendidos: true })).toEqual({ ok: false, falla: ['base'] });
  });
  it('en producción, con los avisos apagados no se ve en verde: sin ALERTAS_CORREO, o si no arrancaron', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.spyOn(process, 'uptime').mockReturnValue(3_600);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = await createTestDb();
    h.db = db;
    for (const correo of ['', 'dev@ejemplo.mx']) {
      vi.stubEnv('ALERTAS_CORREO', correo);
      saludAvisos.olvidar();
      const mal = await GET_AVISOS();
      expect([mal.status, await mal.text()], correo).toEqual([503, '{"ok":false,"falla":["avisos"]}']);
    }
    instalarAlertas({ para: 'dev@ejemplo.mx', almacen: almacenEnBase(() => db), enviar: async () => {} });
    saludAvisos.olvidar();
    expect((await GET_AVISOS()).status).toBe(200);
    quitarAlertas();
    vi.restoreAllMocks();
  });
  it('en local, en la CI y recién arrancado, apagados está bien', async () => {
    expect(avisosExigidos({ NODE_ENV: 'development' }, 3_600_000)).toBe(false);
    expect(avisosExigidos({ NODE_ENV: 'test' }, 3_600_000)).toBe(false);
    expect(avisosExigidos({ NODE_ENV: 'production' }, ARRANQUE_MS - 1)).toBe(false);
    expect(avisosExigidos({ NODE_ENV: 'production' }, ARRANQUE_MS)).toBe(true);
  });
  it('abre en la dirección del panel, sin sesión', () => {
    expect(routeFor(false, '/api/salud/avisos')).toEqual({ kind: 'pass' });
    expect(routeFor(true, '/api/salud/avisos')).toEqual({ kind: 'not-found' });
  });
});

describe('las rutas públicas no le pegan a la base en cada visita', () => {
  it('comparten la revisión en curso y guardan su resultado 15 segundos', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: AHORA });
    let n = 0;
    const pedir = compartida(async () => {
      await new Promise((r) => setTimeout(r, 5));
      return ++n;
    });
    expect(await Promise.all([pedir(), pedir(), pedir()])).toEqual([1, 1, 1]);
    vi.setSystemTime(AHORA.getTime() + 14_000);
    expect(await pedir()).toBe(1);
    vi.setSystemTime(AHORA.getTime() + 16_000);
    expect(await pedir()).toBe(2);
    vi.useRealTimers();
  });
});

describe('GET /api/salud/relojes', () => {
  it('200 y 503, sin guardarse y sin detalles', async () => {
    vi.stubEnv('RELOJ', '1');
    vi.spyOn(process, 'uptime').mockReturnValue(3_600);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const db = await createTestDb();
    h.db = db;
    await sanos(db, new Date());
    await writeState(db, 'reservas.reloj', new Date().toISOString());
    await writeState(db, 'pagos.reloj', new Date().toISOString());
    const bien = await GET();
    expect([bien.status, await bien.json(), bien.headers.get('cache-control')]).toEqual([200, { ok: true }, 'no-store']);
    await writeState(db, 'pagos.reloj', '2026-01-01T00:00:00.000Z');
    saludRelojes.olvidar();
    const mal = await GET();
    expect([mal.status, await mal.json(), mal.headers.get('cache-control')]).toEqual([503, { ok: false, falla: ['pagos'] }, 'no-store']);
    h.db = caida;
    saludRelojes.olvidar();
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
