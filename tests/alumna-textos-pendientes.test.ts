import type { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { aceptarTextos, hayTextosPendientes, textosPendientes, MIENTRAS_LO_LEIAS } from '@/lib/alumna/textos-pendientes';
import type { Equipo } from '@/lib/equipo/acceso';
import { guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const ANTES = at('2026-12-01', '10:00');
const NOW = at('2026-12-08', '10:00');
let db: Db;
let g: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

async function alumna(nombre: string, acepto = true) {
  const id = await makeStudent(db, nombre);
  await db
    .update(student)
    .set({ lastName: 'Prueba', phone: '+529981234567', birthDate: '1995-04-02', ...(acepto ? { termsAcceptedAt: ANTES, termsVersion: TERMS_VERSION, healthAskedAt: ANTES } : {}) })
    .where(eq(student.id, id));
  return id;
}
async function fondo(documento: 'terminos' | 'privacidad', intro: string, now = NOW) {
  const d = (await leerTextos(db, g)).documentos.find((x) => x.documento === documento)! as Extract<Awaited<ReturnType<typeof leerTextos>>['documentos'][number], { documento: 'terminos' | 'privacidad' }>;
  return guardarTexto(db, g, { documento, contenido: { intro, secciones: d.secciones }, tipo: 'fondo', marca: d.marca }, now);
}

describe('lo que la alumna tiene que aceptar (bloque 6, textos6)', () => {
  it('sin cambios de fondo, nada; después de uno, la app lo sabe al cargarla', async () => {
    const ana = await alumna('Ana');
    expect(await textosPendientes(db, ana)).toEqual({ version: TERMS_VERSION, pendientes: [] });
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(false);
    await fondo('terminos', 'Nueva.');
    expect((await loadAlumna(db, ana))!.textosPendientes).toBe(true);
    expect(await hayTextosPendientes(db, TERMS_VERSION)).toBe(true);
    expect(await hayTextosPendientes(db, '2026-12-08')).toBe(false);
  });

  it('quien aún no acepta nada (le falta «¿Cómo te llamas?») no tiene pendientes: Tus datos se lo pide', async () => {
    const eli = await alumna('Eli', false);
    await fondo('terminos', 'Nueva.');
    expect((await textosPendientes(db, eli)).pendientes).toEqual([]);
    expect((await loadAlumna(db, eli))!.textosPendientes).toBe(false);
  });

  it('«Acepto los dos»: guarda la versión vigente y cuándo; ya no tiene pendientes', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    await fondo('privacidad', 'Dos.', at('2026-12-08', '11:00'));
    const p = await textosPendientes(db, ana);
    expect(p.pendientes.map((x) => x.documento)).toEqual(['terminos', 'privacidad']);
    const cuando = at('2026-12-08', '12:00');
    expect(await aceptarTextos(db, ana, { version: p.version, documentos: ['terminos', 'privacidad'] }, cuando)).toEqual({ aceptados: ['terminos', 'privacidad'] });
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s).toMatchObject({ termsVersion: '2026-12-08.2', termsAcceptedAt: cuando });
    expect((await textosPendientes(db, ana)).pendientes).toEqual([]);
    // Otra vez (doble toque): nada que aceptar, no falla.
    expect(await aceptarTextos(db, ana, { version: p.version, documentos: ['terminos', 'privacidad'] }, cuando)).toEqual({ aceptados: [] });
  });

  it('al aceptar, la alumna se bloquea con «no key update», como en el resto de la app: no frena lo que apunta a ella (menor 10)', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    const p = await textosPendientes(db, ana);
    const consultas: string[] = [];
    const client = (db as unknown as { $client: PGlite }).$client;
    const conRegistro = drizzle({ client, schema, logger: { logQuery: (q) => void consultas.push(q) } }) as unknown as Db;
    expect(await aceptarTextos(conRegistro, ana, { version: p.version, documentos: ['terminos'] }, NOW)).toEqual({ aceptados: ['terminos'] });
    const bloqueos = consultas.filter((q) => /from "student".* for /.test(q));
    expect(bloqueos).toHaveLength(1);
    expect(bloqueos[0]).toMatch(/ for no key update$/);
  });

  it('si mientras lo leía cambió algo más, no se acepta: lo vuelve a leer', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    const leyo = await textosPendientes(db, ana);
    await fondo('privacidad', 'Dos.', at('2026-12-08', '11:00'));
    await expect(aceptarTextos(db, ana, { version: leyo.version, documentos: ['terminos'] }, NOW)).rejects.toThrow(MIENTRAS_LO_LEIAS);
    // Con la versión nueva pero sin la Privacidad, tampoco: acepta todo lo que ve.
    await expect(aceptarTextos(db, ana, { version: '2026-12-08.2', documentos: ['terminos'] }, NOW)).rejects.toThrow(MIENTRAS_LO_LEIAS);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s.termsVersion).toBe(TERMS_VERSION);
  });

  it('dos cambios de fondo seguidos sin aceptar el primero: las partes de los dos, juntas y sin repetir, desde la versión que aceptó', async () => {
    const ana = await alumna('Ana');
    const bea = await alumna('Bea');
    await fondo('terminos', 'Uno.', at('2026-12-07', '10:00'));
    // Ana aceptó el de ayer; Bea se quedó en la de arranque.
    await aceptarTextos(db, ana, { version: '2026-12-07', documentos: ['terminos'] }, at('2026-12-07', '12:00'));
    const cambiar = async (i: number, texto: string, now: Date) => {
      const d = (await leerTextos(db, g)).documentos.find((x) => x.documento === 'terminos')! as Extract<Awaited<ReturnType<typeof leerTextos>>['documentos'][number], { documento: 'terminos' | 'privacidad' }>;
      const secciones = d.secciones.map((s, j) => (j === i ? { ...s, bloques: [{ tipo: 'parrafo' as const, texto }] } : s));
      await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: d.intro, secciones }, tipo: 'fondo', marca: d.marca }, now);
      return d.secciones[i].titulo;
    };
    const a = await cambiar(0, 'Primero.', NOW);
    const b = await cambiar(1, 'Segundo.', at('2026-12-08', '18:00'));
    // La sección 0 cambia otra vez: no se repite.
    await cambiar(0, 'Primero, otra vez.', at('2026-12-08', '19:00'));
    expect((await textosPendientes(db, ana)).pendientes).toMatchObject([{ documento: 'terminos', desde: '2026-12-08', partes: [a, b] }]);
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([{ documento: 'terminos', partes: ['Introducción', a, b] }]);
    // Aceptar el primero de los dos ya no vale: tiene que ser la versión vigente.
    await expect(aceptarTextos(db, ana, { version: '2026-12-08', documentos: ['terminos'] }, NOW)).rejects.toThrow(MIENTRAS_LO_LEIAS);
    expect(await aceptarTextos(db, ana, { version: '2026-12-08.3', documentos: ['terminos'] }, NOW)).toEqual({ aceptados: ['terminos'] });
  });

  it('la tarjeta no nombra la introducción de Términos si después se quitó', async () => {
    const bea = await alumna('Bea');
    await fondo('terminos', 'Nueva.');
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([{ partes: ['Introducción'] }]);
    await fondo('terminos', '', at('2026-12-08', '18:00'));
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([{ documento: 'terminos', partes: [], texto: { intro: '' } }]);
  });

  it('la tarjeta no nombra una parte que un cambio de fondo posterior quitó', async () => {
    const bea = await alumna('Bea');
    const guardar = async (cambiar: (s: { titulo: string; bloques: unknown[] }[]) => unknown[], now: Date) => {
      const d = (await leerTextos(db, g)).documentos.find((x) => x.documento === 'terminos')! as Extract<Awaited<ReturnType<typeof leerTextos>>['documentos'][number], { documento: 'terminos' | 'privacidad' }>;
      await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: d.intro, secciones: cambiar(d.secciones) }, tipo: 'fondo', marca: d.marca } as never, now);
      return d.secciones;
    };
    const s = await guardar((xs) => xs.map((x, i) => (i === 0 || i === 1 ? { ...x, bloques: [{ tipo: 'parrafo', texto: `Nuevo ${i}.` }] } : x)), NOW);
    await guardar((xs) => xs.filter((_, i) => i !== 1), at('2026-12-08', '18:00'));
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([{ documento: 'terminos', partes: [s[0].titulo] }]);
  });

  it('lo que llega mal no se guarda', async () => {
    const ana = await alumna('Ana');
    await fondo('terminos', 'Uno.');
    for (const raw of [{ version: '', documentos: ['terminos'] }, { version: '2026-12-08', documentos: [] }, { version: '2026-12-08', documentos: ['permisoSalud'] }]) {
      await expect(aceptarTextos(db, ana, raw as never, NOW)).rejects.toThrow('Revisa los datos.');
    }
  });
});
