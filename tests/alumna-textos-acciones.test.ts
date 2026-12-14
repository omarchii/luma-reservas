import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import type { Equipo } from '@/lib/equipo/acceso';
import { guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean; textosPendientes: boolean } }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna, alumnaSessionId: async () => null }));

const g = globalThis as unknown as { __lumaDb?: Db };
const { aceptarTextosAction, textosPendientesAction } = await import('@/app/alumna/_acciones/textos');
const { markAllNoticesReadAction } = await import('@/app/alumna/_acciones/avisos');

const ANTES = at('2026-12-01', '10:00');
let db: Db;
let gerencia: Equipo;
let ana: string;

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  gerencia = await makeEquipo(db, 'duena');
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ termsAcceptedAt: ANTES, termsVersion: TERMS_VERSION }).where(eq(student.id, ana));
  state.alumna = { id: ana, profileComplete: true, textosPendientes: true };
});
afterAll(() => {
  g.__lumaDb = undefined;
});

/** Un cambio de fondo de los Términos, como lo guarda Ajustes › Textos. Devuelve la versión nueva. */
async function fondoDeTerminos(intro: string) {
  const d = (await leerTextos(db, gerencia)).documentos.find((x) => x.documento === 'terminos')!;
  if (d.documento !== 'terminos') throw new Error('terminos');
  const r = await guardarTexto(db, gerencia, { documento: 'terminos', contenido: { intro, secciones: d.secciones }, tipo: 'fondo', marca: d.marca }, new Date());
  return r.texto.version;
}

describe('la pantalla de aceptar los textos (bloque 6, textos6)', () => {
  it('lee lo que cambió de fondo, aunque tenga textos pendientes', async () => {
    const version = await fondoDeTerminos('Nueva introducción.');
    expect(await textosPendientesAction()).toMatchObject({ ok: true, data: { version, pendientes: [{ documento: 'terminos' }] } });
  });

  it('«Acepto» guarda la versión que leyó', async () => {
    const version = await fondoDeTerminos('Nueva introducción.');
    expect(await aceptarTextosAction({ version, documentos: ['terminos'] })).toEqual({ ok: true, data: { aceptados: ['terminos'] } });
    const [s] = await db.select({ v: student.termsVersion }).from(student).where(eq(student.id, ana));
    expect(s.v).toBe(version);
  });

  it('con una versión vieja, que lo vuelva a leer; con datos raros, «Revisa los datos.»', async () => {
    await fondoDeTerminos('Nueva introducción.');
    expect(await aceptarTextosAction({ version: TERMS_VERSION, documentos: ['terminos'] })).toEqual({ ok: false, message: 'Mientras lo leías cambiamos algo más. Revísalo otra vez.' });
    expect(await aceptarTextosAction({ version: '', documentos: [] })).toEqual({ ok: false, message: 'Revisa los datos.' });
    expect(await aceptarTextosAction(null as never)).toEqual({ ok: false, message: 'Revisa los datos.' });
  });

  it('mientras no acepte, las demás acciones se niegan; sin sesión, lo mismo que las demás', async () => {
    expect(await markAllNoticesReadAction()).toEqual({ ok: false, message: 'Primero acepta los textos que cambiaron.' });
    state.alumna = null;
    const sinSesion = await markAllNoticesReadAction();
    expect(sinSesion).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(await textosPendientesAction()).toEqual(sinSesion);
    expect(await aceptarTextosAction({ version: TERMS_VERSION, documentos: ['terminos'] })).toEqual(sinSesion);
  });
});
