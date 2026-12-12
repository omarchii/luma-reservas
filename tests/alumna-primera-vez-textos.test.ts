import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/*
 * Revisión de los casos de Fable de la 2b (caso 6, importante): si los Términos cambian de fondo mientras una persona
 * nueva llena «¿Cómo te llamas?», queda anotada la versión que leyó y con textos pendientes. Eso no debe atorarla en
 * Conócete: los textos pendientes cuentan hasta que termina la primera vez; después, la app le pide aceptarlos.
 */

const g = globalThis as unknown as { __lumaDb?: Db };
const state = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({
  getAlumna: async () => (state.id ? (await import('@/lib/alumna/student')).loadAlumna((globalThis as unknown as { __lumaDb: Db }).__lumaDb, state.id) : null),
  alumnaSessionId: async () => null,
}));

const { saveProfileAction } = await import('@/app/alumna/_acciones/perfil');
const acciones = await import('@/app/alumna/_acciones/salud');
const { markAllNoticesReadAction } = await import('@/app/alumna/_acciones/avisos');

const DATOS = { name: 'Sofía', lastName: 'Martínez', phone: '998 214 5530', birthDate: '1995-03-14', aceptaTerminos: true };
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  state.id = randomUUID();
  await db.insert(student).values({ id: state.id, name: '', email: 'sofia@prueba.mx', emailVerified: true });
});
afterAll(() => {
  g.__lumaDb = undefined;
});

async function cambioDeFondo() {
  const e = await makeEquipo(db, 'duena');
  const d = (await leerTextos(db, e)).documentos.find((x) => x.documento === 'terminos')!;
  if (d.documento !== 'terminos') throw new Error('terminos');
  await guardarTexto(db, e, { documento: 'terminos', contenido: { intro: 'Cambió de fondo.', secciones: d.secciones }, tipo: 'fondo', marca: d.marca }, new Date());
}

describe('Conócete no se salta', () => {
  it('no hay acción para saltar lo de salud («Ahora no, se lo digo a mi coach»)', () => {
    expect(Object.keys(acciones)).not.toContain('skipHealthAction');
  });
});

describe('textos que cambian durante la primera vez', () => {
  it('termina Conócete y, ya en la app, le toca aceptar los textos nuevos', async () => {
    // Entrar enseñó la versión de hoy; mientras llenaba sus datos, Gerencia guardó un cambio de fondo.
    const vista = TERMS_VERSION;
    await cambioDeFondo();
    expect(await saveProfileAction({ ...DATOS, versionVista: vista })).toMatchObject({ ok: true });

    // Le falta Conócete: todavía no cuentan los textos pendientes, así que puede terminarla.
    const enConocete = (await loadAlumna(db, state.id!))!;
    expect(enConocete.firstTime?.key).toBe('conocete');
    expect(enConocete.textosPendientes).toBe(false);
    // Conócete se termina contestando lo de salud (ya no se puede saltar): «No», «No», la casilla y el contacto vacío.
    expect(await acciones.saveHealthAction({ hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consent: true })).toMatchObject({ ok: true });

    // Ya terminó la primera vez: ahora sí, primero acepta los textos que cambiaron.
    const yaAdentro = (await loadAlumna(db, state.id!))!;
    expect(yaAdentro.firstTime).toBeNull();
    expect(yaAdentro.textosPendientes).toBe(true);
    expect(await markAllNoticesReadAction()).toEqual({ ok: false, message: 'Primero acepta los textos que cambiaron.' });
  });
});
