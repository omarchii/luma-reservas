import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { ICONOS_APP, ICONO_APP_KEY, archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { manifiestoAlumna, respuestaManifiesto } from '@/lib/alumna/manifiesto';
import { SERVICE_WORKER, serviceWorker } from '@/lib/alumna/service-worker';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as icono from '@/lib/equipo/icono';
import { at } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const leerIcono = red(icono.leerIcono);
const guardarIcono = red(icono.guardarIcono);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
const NOW = at('2026-12-08', '10:00');
/** Una base que no responde: cualquier lectura lanza. */
const caida = {
  select: () => {
    throw new Error('la base no responde');
  },
};
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

/** Ancho y alto de un PNG: los lee del encabezado IHDR (bytes 16 a 23). */
const medidas = (src: string) => {
  const png = readFileSync(path.join(process.cwd(), 'public', src));
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
};

describe('los archivos de cada opción', () => {
  it('tierra conserva sus nombres de siempre; las otras llevan el suyo; todos existen con su tamaño', () => {
    expect(ICONOS_APP).toEqual(['tierra', 'marfil', 'arena', 'carbon']);
    expect(archivosIcono('tierra')).toEqual({ i192: '/reservas/icono-192.png', i512: '/reservas/icono-512.png', maskable: '/reservas/icono-maskable-512.png', apple: '/reservas/icono-apple.png' });
    expect(archivosIcono('carbon').maskable).toBe('/reservas/icono-maskable-512-carbon.png');
    for (const i of ICONOS_APP) {
      const a = archivosIcono(i);
      expect(medidas(a.i192), a.i192).toEqual([192, 192]);
      expect(medidas(a.i512), a.i512).toEqual([512, 512]);
      expect(medidas(a.maskable), a.maskable).toEqual([512, 512]);
      expect(medidas(a.apple), a.apple).toEqual([180, 180]);
    }
  });
});

describe('leer y guardar el ícono', () => {
  it('sin guardar, el de tierra; Gerencia elige otro y el manifiesto y los avisos usan el elegido', async () => {
    const l = await leerIcono(db, g);
    expect(l.icono).toBe('tierra');
    expect(l.opciones.map((o) => [o.icono, o.nombre])).toEqual([
      ['tierra', 'la Ü sobre tierra'], ['marfil', 'la Ü sobre marfil'], ['arena', 'la Ü sobre arena'], ['carbon', 'la Ü sobre carbón'],
    ]);
    expect(manifiestoAlumna(await iconoParaServir(db)).icons.map((i) => i.src)).toEqual(['/reservas/icono-192.png', '/reservas/icono-512.png', '/reservas/icono-maskable-512.png']);
    const r = await guardarIcono(db, g, { icono: 'marfil', marca: l.marca }, NOW);
    expect(r).toMatchObject({ icono: 'marfil', cambio: true });
    expect(await iconoParaServir(db)).toBe('marfil');
    const m = manifiestoAlumna(await iconoParaServir(db));
    expect(m.icons).toEqual([
      { src: '/reservas/icono-192-marfil.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/reservas/icono-512-marfil.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/reservas/icono-maskable-512-marfil.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
    // Lo demás del manifiesto no cambia.
    expect(m).toMatchObject({ id: '/', name: 'LÜMA Pilates', short_name: 'LÜMA', start_url: '/', scope: '/', display: 'standalone', background_color: '#f9f3e8', theme_color: '#f9f3e8' });
    expect(serviceWorker('marfil')).toContain("const ICON = '/reservas/icono-192-marfil.png';");
    expect(SERVICE_WORKER).toBe(serviceWorker('tierra'));
    const bitacora = (await db.select().from(auditLog).where(eq(auditLog.entity, 'icono'))).map((a) => a.summary);
    expect(bitacora).toEqual(['Cambió el ícono de la app: la Ü sobre marfil']);
    expect(bitacora[0]).not.toMatch(A_LA_ALUMNA);
  });

  it('solo una de las cuatro; la marca de antes choca y trae lo nuevo; el mismo no escribe', async () => {
    const l = await leerIcono(db, g);
    await expect(guardarIcono(db, g, { icono: 'rojo' as never, marca: l.marca }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'icono' });
    await expect(guardarIcono(db, g, { icono: 'Marfil' as never, marca: l.marca }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY))).toEqual([]);
    await guardarIcono(db, g, { icono: 'arena', marca: l.marca }, NOW);
    await expect(guardarIcono(db, g, { icono: 'carbon', marca: l.marca }, NOW)).rejects.toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { icono: 'arena' } });
    const l2 = await leerIcono(db, g);
    const [antes] = await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY));
    expect(await guardarIcono(db, g, { icono: 'arena', marca: l2.marca }, NOW)).toMatchObject({ icono: 'arena', cambio: false });
    const [despues] = await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY));
    expect(despues.version).toBe(antes.version);
    expect(await db.select().from(auditLog).where(eq(auditLog.entity, 'icono'))).toHaveLength(1);
  });

  it('Recepción y la coach no lo leen ni lo cambian', async () => {
    const l = await leerIcono(db, g);
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(leerIcono(db, e)).rejects.toThrow(SIN_PERMISO);
      await expect(guardarIcono(db, e, { icono: 'marfil', marca: l.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
  });

  it('lo guardado que no es una de las cuatro se sirve como tierra (y se anota)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'rojo' });
      expect(await iconoParaServir(db)).toBe('tierra');
      expect((await leerIcono(db, g)).icono).toBe('tierra');
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  // Revisión de la tarea 9, M-1 (punto b del M-5 de la 2.4): con la base caída, el worker y el ícono del iPhone dan el de
  // tierra en vez de un error 500. El manifiesto no: da 503 (M-3 de la 2.4, abajo).
  it('si la base no responde, se sirve el de tierra (y se anota)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(await iconoParaServir(caida as never)).toBe('tierra');
      expect(log).toHaveBeenCalledWith('[ícono] no se pudo leer el elegido; va el de tierra', expect.any(Error));
    } finally {
      log.mockRestore();
    }
  });
});

// Revisión de calidad de la tarea 2.4, M-3: si Chrome revisa el manifiesto justo con la base caída y le llega otro ícono
// (tierra), rehace la app instalada y le pregunta a la alumna si acepta el cambio. Con la base caída, el manifiesto no
// llega (503, sin caché) y Chrome se queda con el que tiene. El worker y el ícono del iPhone siguen dando tierra.
describe('la respuesta del manifiesto', () => {
  it('con la base sana: 200, el ícono elegido y una hora de caché', async () => {
    const l = await leerIcono(db, g);
    await guardarIcono(db, g, { icono: 'carbon', marca: l.marca }, NOW);
    const r = await respuestaManifiesto(db);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('application/manifest+json; charset=utf-8');
    expect(r.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(await r.json()).toEqual(manifiestoAlumna('carbon'));
  });

  it('sin ajuste o con lo guardado que no es una de las cuatro: 200 con tierra', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const sin = await respuestaManifiesto(db);
      expect(sin.status).toBe(200);
      expect(sin.headers.get('Cache-Control')).toBe('public, max-age=3600');
      expect(await sin.json()).toEqual(manifiestoAlumna('tierra'));
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'rojo' });
      const r = await respuestaManifiesto(db);
      expect(r.status).toBe(200);
      expect(r.headers.get('Cache-Control')).toBe('public, max-age=3600');
      expect(await r.json()).toEqual(manifiestoAlumna('tierra'));
    } finally {
      log.mockRestore();
    }
  });

  it('si la base no responde: 503 sin caché (y se anota), no el de tierra', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await respuestaManifiesto(caida as never);
      expect(r.status).toBe(503);
      expect(r.headers.get('Cache-Control')).toBe('no-store');
      expect(r.headers.get('Content-Type')).toBeNull();
      expect(await r.text()).toBe('');
      expect(log).toHaveBeenCalledWith(expect.stringContaining('[manifiesto]'), expect.any(Error));
    } finally {
      log.mockRestore();
    }
  });
});
