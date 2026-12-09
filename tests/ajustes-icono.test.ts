import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { ICONOS_APP, ICONO_APP_KEY, ICONO_DE_INICIO, archivosIcono, iconoParaServir, type IconoApp } from '@/lib/ajustes/icono';
import { respuestaIcono } from '@/lib/alumna/icono-archivo';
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

/** Fondo y letra de cada opción (D-59, 2026-12-09). La L es la del logo, en carbón sobre marfil. */
const COLORES: Record<IconoApp, [fondo: string, letra: string]> = {
  'marfil-carbon': ['#f9f3e8', '#2c2c2c'],
  marfil: ['#f9f3e8', '#9c5449'],
  tierra: ['#9c5449', '#fffdf8'],
  carbon: ['#2c2c2c', '#f9f3e8'],
  ele: ['#f9f3e8', '#2c2c2c'],
};
const publico = (src: string) => readFileSync(path.join(process.cwd(), 'public', src));
/** Los tamaños de las imágenes de un ICO (byte 0 de cada entrada; 0 quiere decir 256). */
const tamanosIco = (ico: Buffer) => Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico.readUInt8(6 + 16 * i));

describe('los archivos de cada opción', () => {
  it('cinco opciones, la de inicio la Ü en carbón sobre marfil; arena salió (D-59)', () => {
    expect(ICONOS_APP).toEqual(['marfil-carbon', 'marfil', 'tierra', 'carbon', 'ele']);
    expect(ICONO_DE_INICIO).toBe('marfil-carbon');
    for (const tam of ['192', '512', 'maskable-512', 'apple']) expect(existsSync(path.join(process.cwd(), 'public', `/reservas/icono-${tam}-arena.png`)), tam).toBe(false);
  });

  it('tierra conserva sus nombres de siempre; las otras llevan el suyo; todos existen con su tamaño', () => {
    expect(archivosIcono('tierra')).toEqual({
      i192: '/reservas/icono-192.png', i512: '/reservas/icono-512.png', maskable: '/reservas/icono-maskable-512.png', apple: '/reservas/icono-apple.png',
      pestana: '/reservas/pestana-tierra.svg', favicon: '/reservas/pestana-tierra.ico',
    });
    expect(archivosIcono('carbon').maskable).toBe('/reservas/icono-maskable-512-carbon.png');
    expect(archivosIcono('marfil-carbon').i192).toBe('/reservas/icono-192-marfil-carbon.png');
    for (const i of ICONOS_APP) {
      const a = archivosIcono(i);
      expect(medidas(a.i192), a.i192).toEqual([192, 192]);
      expect(medidas(a.i512), a.i512).toEqual([512, 512]);
      expect(medidas(a.maskable), a.maskable).toEqual([512, 512]);
      expect(medidas(a.apple), a.apple).toEqual([180, 180]);
      expect(tamanosIco(publico(a.favicon)), a.favicon).toEqual([16, 32, 48]);
    }
  });

  it('la pestaña de cada opción: su fondo con esquinas y su letra; la Ü gruesa, o la L engrosada', () => {
    for (const i of ICONOS_APP) {
      const svg = publico(archivosIcono(i).pestana).toString('utf8');
      const [fondo, letra] = COLORES[i];
      expect(svg, i).toContain(`<rect width="512" height="512" rx="112" fill="${fondo}"/>`);
      if (i === 'ele') expect(svg, i).toMatch(new RegExp(`<path fill="${letra}" stroke="${letra}" stroke-width="[\\d.]+" stroke-linejoin="round"`));
      else expect(svg, i).toContain(`<path d="M160 226v80a96 96 0 0 0 192 0v-80" fill="none" stroke="${letra}" stroke-width="54"`);
    }
  });

  it('la pestaña del panel es la Ü gruesa en marfil sobre carbón', () => {
    const app = (n: string) => readFileSync(path.join(process.cwd(), 'src', 'app', n));
    expect(app('icon.svg').equals(publico(archivosIcono('carbon').pestana))).toBe(true);
    expect(app('favicon.ico').equals(publico(archivosIcono('carbon').favicon))).toBe(true);
    expect(app('apple-icon.png').equals(publico(archivosIcono('carbon').apple))).toBe(true);
  });
});

describe('leer y guardar el ícono', () => {
  it('sin guardar, la de inicio; Gerencia elige otro y el manifiesto y los avisos usan el elegido', async () => {
    const l = await leerIcono(db, g);
    expect(l.icono).toBe('marfil-carbon');
    expect(l.opciones.map((o) => [o.icono, o.nombre, o.vista])).toEqual([
      ['marfil-carbon', 'la Ü en carbón sobre marfil', '/reservas/icono-192-marfil-carbon.png'],
      ['marfil', 'la Ü en tierra sobre marfil', '/reservas/icono-192-marfil.png'],
      ['tierra', 'la Ü sobre tierra', '/reservas/icono-192.png'],
      ['carbon', 'la Ü sobre carbón', '/reservas/icono-192-carbon.png'],
      ['ele', 'la L del logo', '/reservas/icono-192-ele.png'],
    ]);
    expect(manifiestoAlumna(await iconoParaServir(db)).icons.map((i) => i.src)).toEqual([
      '/reservas/icono-192-marfil-carbon.png', '/reservas/icono-512-marfil-carbon.png', '/reservas/icono-maskable-512-marfil-carbon.png',
    ]);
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
    expect(SERVICE_WORKER).toBe(serviceWorker('marfil-carbon'));
    const bitacora = (await db.select().from(auditLog).where(eq(auditLog.entity, 'icono'))).map((a) => a.summary);
    expect(bitacora).toEqual(['Cambió el ícono de la app: la Ü en tierra sobre marfil']);
    expect(bitacora[0]).not.toMatch(A_LA_ALUMNA);
  });

  it('solo una de las cinco (arena ya no); la marca de antes choca y trae lo nuevo; el mismo no escribe', async () => {
    const l = await leerIcono(db, g);
    await expect(guardarIcono(db, g, { icono: 'rojo' as never, marca: l.marca }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'icono' });
    await expect(guardarIcono(db, g, { icono: 'Marfil' as never, marca: l.marca }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(guardarIcono(db, g, { icono: 'arena' as never, marca: l.marca }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'icono' });
    expect(await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY))).toEqual([]);
    await guardarIcono(db, g, { icono: 'ele', marca: l.marca }, NOW);
    await expect(guardarIcono(db, g, { icono: 'carbon', marca: l.marca }, NOW)).rejects.toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { icono: 'ele' } });
    const l2 = await leerIcono(db, g);
    const [antes] = await db.select().from(setting).where(eq(setting.key, ICONO_APP_KEY));
    expect(await guardarIcono(db, g, { icono: 'ele', marca: l2.marca }, NOW)).toMatchObject({ icono: 'ele', cambio: false });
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

  it('lo guardado que no es una de las cinco se sirve como la de inicio (y se anota)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'rojo' });
      expect(await iconoParaServir(db)).toBe('marfil-carbon');
      expect((await leerIcono(db, g)).icono).toBe('marfil-carbon');
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  // Arena fue una de las opciones hasta el 2026-12-09 (D-59): guardada, cae en la de inicio sin anotarse como error.
  it('arena guardada se sirve como la de inicio, sin anotarse; elegir otra la reemplaza', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'arena' });
      expect(await iconoParaServir(db)).toBe('marfil-carbon');
      const l = await leerIcono(db, g);
      expect(l.icono).toBe('marfil-carbon');
      expect(log).not.toHaveBeenCalled();
      expect(await guardarIcono(db, g, { icono: 'tierra', marca: l.marca }, NOW)).toMatchObject({ icono: 'tierra', cambio: true });
      expect(await iconoParaServir(db)).toBe('tierra');
    } finally {
      log.mockRestore();
    }
  });

  // Revisión de la tarea 9, M-1 (punto b del M-5 de la 2.4): con la base caída, el worker y el ícono del iPhone dan el de
  // inicio en vez de un error 500. El manifiesto no: da 503 (M-3 de la 2.4, abajo).
  it('si la base no responde, se sirve la de inicio (y se anota)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(await iconoParaServir(caida as never)).toBe('marfil-carbon');
      expect(log).toHaveBeenCalledWith('[ícono] no se pudo leer el elegido; va el de inicio', expect.any(Error));
    } finally {
      log.mockRestore();
    }
  });
});

// Revisión de calidad de la tarea 2.4, M-3: si Chrome revisa el manifiesto justo con la base caída y le llega otro ícono
// (la de inicio), rehace la app instalada y le pregunta a la alumna si acepta el cambio. Con la base caída, el manifiesto no
// llega (503, sin caché) y Chrome se queda con el que tiene. El worker y el ícono del iPhone siguen dando la de inicio.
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

  it('sin ajuste o con lo guardado que no es una de las cinco: 200 con la de inicio', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const sin = await respuestaManifiesto(db);
      expect(sin.status).toBe(200);
      expect(sin.headers.get('Cache-Control')).toBe('public, max-age=3600');
      expect(await sin.json()).toEqual(manifiestoAlumna('marfil-carbon'));
      await db.insert(setting).values({ key: ICONO_APP_KEY, value: 'rojo' });
      const r = await respuestaManifiesto(db);
      expect(r.status).toBe(200);
      expect(r.headers.get('Cache-Control')).toBe('public, max-age=3600');
      expect(await r.json()).toEqual(manifiestoAlumna('marfil-carbon'));
    } finally {
      log.mockRestore();
    }
  });

  it('si la base no responde: 503 sin caché (y se anota), no la de inicio', async () => {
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

// La pestaña y el ícono del iPhone de la alumna: por su dirección, /icon.svg, /favicon.ico y /apple-icon.png (los que Next
// enlaza en todas las páginas) salen de src/app/alumna con la opción elegida (src/lib/alumna/host.ts).
describe('los íconos que se sirven por la dirección de la alumna', () => {
  const TIPOS = { pestana: 'image/svg+xml', favicon: 'image/x-icon', apple: 'image/png' } as const;

  it('cada uno, el de la opción elegida, con su tipo y sin guardarse en caché', async () => {
    for (const cual of ['pestana', 'favicon', 'apple'] as const) {
      const r = await respuestaIcono(db, cual);
      expect(r.status).toBe(200);
      expect(r.headers.get('Content-Type'), cual).toBe(TIPOS[cual]);
      expect(r.headers.get('Cache-Control'), cual).toBe('no-cache');
      expect(Buffer.from(await r.arrayBuffer()).equals(publico(archivosIcono('marfil-carbon')[cual])), cual).toBe(true);
    }
    const l = await leerIcono(db, g);
    await guardarIcono(db, g, { icono: 'ele', marca: l.marca }, NOW);
    for (const cual of ['pestana', 'favicon', 'apple'] as const) {
      const r = await respuestaIcono(db, cual);
      expect(Buffer.from(await r.arrayBuffer()).equals(publico(archivosIcono('ele')[cual])), cual).toBe(true);
    }
  });

  it('si la base no responde, la de inicio', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await respuestaIcono(caida as never, 'pestana');
      expect(r.status).toBe(200);
      expect(Buffer.from(await r.arrayBuffer()).equals(publico(archivosIcono('marfil-carbon').pestana))).toBe(true);
    } finally {
      log.mockRestore();
    }
  });
});
