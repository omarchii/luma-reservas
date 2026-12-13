import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { contarPausas, contestarPausa, leerPausa, listarPausas } from '@/lib/equipo/pausas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
/** Al equipo no se le habla como a la alumna (como en `equipo-reservas.test.ts`). */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
let db: Db;
let sofia: string;
let requestId: string;
let studio: Studio;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  ({ requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje' }, NOW));
});

const solicitud = async () => (await db.select().from(freezeRequest).where(eq(freezeRequest.id, requestId)))[0];

describe('pausas para el equipo', () => {
  it('Recepción lista, cuenta y contesta «No» con nota; queda quién contestó', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await listarPausas(db, recepcion, NOW)).map((x) => x.id)).toEqual([requestId]);
    expect(await contarPausas(db, recepcion)).toBe(1);
    expect(await contestarPausa(db, recepcion, { requestId, accept: false, note: '  Tu paquete vence antes; escríbenos.  ' }, NOW)).toEqual({ status: 'no_aceptada' });
    expect(await solicitud()).toMatchObject({ status: 'no_aceptada', decidedBy: recepcion.id, teamNote: 'Tu paquete vence antes; escríbenos.' });
    expect(await contarPausas(db, recepcion)).toBe(0);
    expect(await listarPausas(db, recepcion, NOW, ['no_aceptada'])).toHaveLength(1);
  });

  it('Gerencia acepta; queda quién contestó', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    expect(await contestarPausa(db, gerencia, { requestId, accept: true }, NOW)).toEqual({ status: 'aceptada', regresaron: 0 });
    expect(await solicitud()).toMatchObject({ status: 'aceptada', decidedBy: gerencia.id });
  });

  it('la nota del «No» va hasta 280 letras (decisión 13)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(contestarPausa(db, recepcion, { requestId, accept: false, note: 'x'.repeat(281) }, NOW)).rejects.toThrow('Es muy larga. Usa hasta 280 letras.');
    expect((await solicitud()).status).toBe('en_revision');
    await expect(contestarPausa(db, recepcion, { requestId, accept: false, note: '😀'.repeat(281) }, NOW)).rejects.toThrow('Es muy larga. Usa hasta 280 letras.');
    expect((await solicitud()).status).toBe('en_revision');
    await contestarPausa(db, recepcion, { requestId, accept: false, note: 'x'.repeat(280) }, NOW);
    expect((await solicitud()).teamNote).toHaveLength(280);
  });

  it('el tope cuenta letras y no espacios de los lados: un emoji es una letra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await contestarPausa(db, recepcion, { requestId, accept: false, note: '😀'.repeat(280) }, NOW);
    expect([...(await solicitud()).teamNote!]).toHaveLength(280);
  });

  it('con espacios a los lados se guarda recortada, con sus 280 letras', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await contestarPausa(db, recepcion, { requestId, accept: false, note: '  ' + 'x'.repeat(280) + '  ' }, NOW);
    expect((await solicitud()).teamNote).toBe('x'.repeat(280));
  });

  it('al aceptar la nota no se usa: una de 300 letras no impide aceptar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await contestarPausa(db, recepcion, { requestId, accept: true, note: 'x'.repeat(300) }, NOW)).toEqual({ status: 'aceptada', regresaron: 0 });
    expect(await solicitud()).toMatchObject({ status: 'aceptada', teamNote: null });
  });

  it('al aceptar dice cuántas clases regresaron de verdad, aunque reservó otra después de que se leyó la lista (casos de Fable del panel, 13)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const luego = at('2026-11-29', '10:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-05', '08:00') }, luego);
    const [antes] = await listarPausas(db, recepcion, luego);
    expect(antes.alAceptar?.regresan).toBe(1);
    // Mientras Recepción ve «regresa 1», ella reserva otra clase en esos días.
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-06', '08:00') }, luego);
    expect(await contestarPausa(db, recepcion, { requestId, accept: true }, luego)).toEqual({ status: 'aceptada', regresaron: 2 });
  });

  it('el texto del motivo sale solo en las que esperan respuesta; en el historial, solo el tipo (decisión del usuario, 2026-12-06; casos de Fable del panel, 4)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const bea = await makeStudent(db, 'Bea');
    const hace60 = at('2026-09-24', '10:00');
    const vieja = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, hace60);
    const r = await requestFreeze(db, alumna(bea), { studentId: bea, packageId: vieja, fromDate: '2026-10-01', toDate: '2026-10-03', reason: 'otro', reasonNote: 'Me operan de la rodilla' }, hace60);
    await contestarPausa(db, gerencia, { requestId: r.requestId, accept: true }, hace60);
    const carla = await makeStudent(db, 'Carla');
    const nueva = await grantPackage(db, SISTEMA, { studentId: carla, typeKey: '12' }, NOW);
    const r2 = await requestFreeze(db, alumna(carla), { studentId: carla, packageId: nueva, fromDate: '2026-12-01', toDate: '2026-12-02', reason: 'otro', reasonNote: 'Viaje de trabajo' }, NOW);
    for (const quien of [gerencia, await makeEquipo(db, 'recepcion')]) {
      const historial = await listarPausas(db, quien, NOW, ['aceptada']);
      expect(historial.find((x) => x.id === r.requestId)).toMatchObject({ reason: 'otro', reasonNote: null });
      const pendientes = await listarPausas(db, quien, NOW);
      expect(pendientes.find((x) => x.id === r2.requestId)).toMatchObject({ reason: 'otro', reasonNote: 'Viaje de trabajo' });
    }
  });

  it('abrir una: solo la que se abre y lo que la hoja usa, sin teléfono ni nada de las demás', async () => {
    const carla = await makeStudent(db, 'Carla');
    const packageId = await grantPackage(db, SISTEMA, { studentId: carla, typeKey: '12' }, NOW);
    await requestFreeze(db, alumna(carla), { studentId: carla, packageId, fromDate: '2026-12-01', toDate: '2026-12-02', reason: 'otro', reasonNote: 'Me operan de la rodilla' }, NOW);
    await db.update(student).set({ phone: '+52 998 333 4444' });
    const recepcion = await makeEquipo(db, 'recepcion');
    const p = await leerPausa(db, recepcion, requestId, NOW);
    expect(Object.keys(p!).sort()).toEqual(['alAceptar', 'createdAt', 'dias', 'from', 'noSePuede', 'package', 'reason', 'reasonNote', 'to']);
    expect(Object.keys(p!.package).sort()).toEqual(['expiresOn', 'name']);
    expect(p).toMatchObject({ reason: 'viaje', reasonNote: null, from: '2026-12-05', to: '2026-12-06', dias: 2, noSePuede: null, alAceptar: { regresan: 0 } });
    const todo = JSON.stringify(p);
    for (const ajeno of ['998', 'Carla', 'rodilla', carla, sofia]) expect(todo).not.toContain(ajeno);
  });

  it('abrir una que ya no espera respuesta (contestada, o que no existe): nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await contestarPausa(db, recepcion, { requestId, accept: false }, NOW);
    expect(await leerPausa(db, recepcion, requestId, NOW)).toBeNull();
    expect(await leerPausa(db, recepcion, '00000000-0000-4000-8000-000000000000', NOW)).toBeNull();
    expect(await leerPausa(db, recepcion, 'no-es-uuid', NOW)).toBeNull();
  });

  it('el tope de la nota cuenta las letras que se ven, como el campo: una familia o una é suelta es una', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const letra = '👨‍👩‍👧';
    await expect(contestarPausa(db, recepcion, { requestId, accept: false, note: letra.repeat(281) }, NOW)).rejects.toThrow('Es muy larga. Usa hasta 280 letras.');
    await contestarPausa(db, recepcion, { requestId, accept: false, note: `${letra.repeat(140)}${'e\u0301'.repeat(140)}` }, NOW);
    expect((await solicitud()).status).toBe('no_aceptada');
  });

  it('la coach no ve, no cuenta ni contesta', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(leerPausa(db, coach, requestId, NOW)).rejects.toThrow('No tienes permiso');
    await expect(listarPausas(db, coach, NOW)).rejects.toThrow('No tienes permiso');
    await expect(contarPausas(db, coach)).rejects.toThrow('No tienes permiso');
    await expect(contestarPausa(db, coach, { requestId, accept: false }, NOW)).rejects.toThrow('No tienes permiso');
    expect((await solicitud()).status).toBe('en_revision');
  });

  it('los errores del servicio de la alumna le llegan al equipo en tercera persona', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    // `lockStudent` le dice a la alumna «No encontramos tu cuenta.»; al equipo, de ella.
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    const err = await contestarPausa(db, recepcion, { requestId, accept: false }, NOW).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe('No encontramos a esa alumna.');
    expect((err as Error).message).not.toMatch(A_LA_ALUMNA);
    expect((await solicitud()).status).toBe('en_revision');

    // Los demás textos de `resolveFreeze` ya hablan del paquete o la solicitud, no de «tú».
    await db.update(student).set({ active: true }).where(eq(student.id, sofia));
    await contestarPausa(db, recepcion, { requestId, accept: false }, NOW);
    const otra = await contestarPausa(db, recepcion, { requestId, accept: true }, NOW).catch((e: Error) => e);
    expect((otra as Error).message).toBe('Esa solicitud ya no está en revisión.');
    const rara = await contestarPausa(db, recepcion, { requestId: 'no-es-uuid', accept: true }, NOW).catch((e: Error) => e);
    expect((rara as Error).message).toBe('No encontramos esa solicitud.');
  });
});
