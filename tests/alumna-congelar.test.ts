import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, freezeRequest, studentPackage } from '@/db/schema';
import { entendidoPausa, loadCongelar, loadPausas, pedirPausa, quitarPausa, retirarPausa } from '@/lib/alumna/congelar';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { pausaPreview, ultimoDiaPosible } from '@/lib/alumna/pausa';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
/** Del jueves 26 de noviembre al miércoles 2 de diciembre: 7 días. */
const PAUSA = { fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' };
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  // Del 23 de noviembre al 23 de diciembre.
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

const pedir = (over: Partial<typeof PAUSA> & { reasonNote?: string } = {}, now = NOW) => pedirPausa(db, sofia, { packageId: pkg, ...PAUSA, ...over }, now);

describe('la vista previa de la pausa', () => {
  const base = {
    pkg: { startsOn: '2026-11-23', expiresOn: '2026-12-23', pauses: [] },
    today: '2026-11-23',
    usedDays: 0,
    hasOpen: false,
    usada: false,
    enFila: false,
    reservas: [
      { bookingId: 'b1', date: '2026-11-27', time: '07:00' },
      { bookingId: 'b2', date: '2026-12-05', time: '18:00' },
    ],
  };

  it('cuántos días, cuándo vencería y qué clases regresan', () => {
    expect(pausaPreview({ ...base, from: '2026-11-26', to: '2026-12-02' }, R)).toEqual({
      ok: true,
      dias: 7,
      venceria: '2026-12-30',
      regresan: [{ bookingId: 'b1', date: '2026-11-27', time: '07:00' }],
    });
  });

  it('lo que no se puede, con el texto de la regla', () => {
    expect(pausaPreview({ ...base, from: '2026-11-26', to: '2026-12-11' }, R)).toEqual({ ok: false, problema: 'Puedes pausar hasta 15 días.' });
    expect(pausaPreview({ ...base, hasOpen: true, from: '2026-11-26', to: '2026-11-27' }, R)).toEqual({ ok: false, problema: 'Ya tienes una solicitud en revisión.' });
  });

  it('puede empezar hasta el día que vence y terminar después (lectura 17)', () => {
    // Vence el 23 de diciembre; viaje del 20 al 30: el vencimiento se recorre 11 días, al 3 de enero.
    expect(pausaPreview({ ...base, from: '2026-12-20', to: '2026-12-30' }, R)).toMatchObject({ ok: true, dias: 11, venceria: '2027-01-03' });
    expect(pausaPreview({ ...base, from: '2026-12-23', to: '2026-12-24' }, R)).toMatchObject({ ok: true, dias: 2 });
    expect(pausaPreview({ ...base, from: '2026-12-24', to: '2026-12-30' }, R)).toEqual({ ok: false, problema: 'La pausa tiene que empezar a más tardar el día que vence tu paquete.' });
  });

  it('hasta qué día puede llegar, según los días que le quedan', () => {
    expect(ultimoDiaPosible('2026-11-26', 15)).toBe('2026-12-10');
    expect(ultimoDiaPosible('2026-11-26', 1)).toBe('2026-11-26');
  });
});

describe('lo que pinta Congela tu paquete', () => {
  it('cada paquete vigente, con sus días y las clases que tiene reservadas', async () => {
    const cls = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    // Uno vencido no sale.
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-10-01' }, NOW);
    const paquetes = await loadCongelar(db, sofia, NOW);
    expect(paquetes).toHaveLength(1);
    expect(paquetes[0]).toMatchObject({
      id: pkg,
      name: '12 clases',
      startsOn: '2026-11-23',
      expiresOn: '2026-12-23',
      diasUsados: 0,
      diasQuedan: 15,
      pausa: null,
      problema: null,
      reservas: [{ bookingId: b.bookingId, date: '2026-11-27', time: '07:00' }],
    });
  });

  it('con dos paquetes vigentes, cada uno con lo suyo (lectura 13)', async () => {
    // Uno de 3 que empezó antes (vence el 10 dic) y el de 12 (vence el 23 dic): del que vence primero al último.
    const chico = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    await pedir();
    const paquetes = await loadCongelar(db, sofia, NOW);
    expect(paquetes.map((p) => [p.id, p.pausa?.estado ?? null, p.problema])).toEqual([
      [chico, null, null],
      [pkg, 'revision', 'Ya tienes una solicitud en revisión.'],
    ]);
  });

  it('en el mismo orden que Mis clases (regla 1): el que vence primero sin clases va después del que sí tiene', async () => {
    // El de 3 vence el 10 dic; sus tres clases se reservan con él (regla 1) y se queda en cero.
    const chico = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    for (const day of ['2026-11-24', '2026-11-25', '2026-11-26']) {
      await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, day, '07:00') }, NOW);
    }
    expect(await balanceOf(db, chico)).toBe(0);
    const paquetes = await loadCongelar(db, sofia, NOW);
    expect(paquetes.map((p) => p.id)).toEqual([pkg, chico]);
    expect(paquetes.map((p) => p.id)).toEqual((await loadMisClases(db, sofia, NOW)).paquetes.map((p) => p.id));
  });

  it('con una solicitud en revisión, dice por qué no puede pedir otra', async () => {
    await pedir();
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p.problema).toBe('Ya tienes una solicitud en revisión.');
    expect(p.pausa?.estado).toBe('revision');
  });

  it('con su pausa ya usada, también (una por paquete, H1)', async () => {
    const r = await pedir({ fromDate: '2026-11-24', toDate: '2026-12-08' });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const [p] = await loadCongelar(db, sofia, at('2026-12-10', '10:00'));
    expect(p).toMatchObject({ diasUsados: 15, diasQuedan: 0, usada: true, problema: 'Ya usaste la pausa de este paquete.' });
  });
});

describe('los estados de la pausa en Mis clases', () => {
  it('en revisión: fechas, días, motivo, cuándo vencería y qué clases regresarían', async () => {
    const r = await pedir();
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toEqual({
      estado: 'revision',
      requestId: r.requestId,
      from: '2026-11-26',
      to: '2026-12-02',
      dias: 7,
      motivo: 'viaje',
      motivoTexto: null,
      venceria: '2026-12-30',
      reservas: [],
    });
  });

  it('en revisión con «Otro»: también lo que escribió', async () => {
    await pedir({ reason: 'otro', reasonNote: 'Exámenes finales' });
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'revision', motivo: 'otro', motivoTexto: 'Exámenes finales' });
  });

  it('«vencería» es lo que pasaría si se acepta hoy: si ya empezó, cuenta desde hoy', async () => {
    await pedir();
    // El 28 ya pasaron el 26 y el 27: quedan 5 días (del 28 al 2), como haría `resolveFreeze`.
    expect((await loadPausas(db, sofia, at('2026-11-28', '10:00'))).get(pkg)).toMatchObject({ estado: 'revision', dias: 7, venceria: '2026-12-28' });
  });

  it('aceptada: en pausa hasta su último día, con el vencimiento ya recorrido', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    // El 2 de diciembre es su último día: si la quita, regresa ese día (vence el 29). Sigue el 3.
    expect((await loadPausas(db, sofia, at('2026-12-02', '10:00'))).get(pkg)).toEqual({
      estado: 'pausa',
      requestId: r.requestId,
      from: '2026-11-26',
      to: '2026-12-02',
      vence: '2026-12-30',
      sigue: '2026-12-03',
      venceSiQuita: '2026-12-29',
      reservas: [],
    });
    expect((await loadPausas(db, sofia, at('2026-12-03', '10:00'))).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', quitada: false });
  });

  it('nombra las clases de esas fechas: las que siguen reservadas y, ya aceptada, las que regresaron (lectura 12)', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const clase = [{ bookingId: b.bookingId, date: '2026-11-27', time: '07:00' }];
    const r = await pedir();
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'revision', reservas: clase });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa', reservas: clase });
  });

  it('no aceptada: sale con la nota del equipo hasta que toca «Entendido»', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false, note: 'Ya usaste tus 15 días.' }, NOW);
    const el30 = at('2026-11-30', '10:00');
    expect((await loadPausas(db, sofia, el30)).get(pkg)).toEqual({ estado: 'no', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', nota: 'Ya usaste tus 15 días.' });
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
    expect((await loadPausas(db, sofia, el30)).get(pkg)).toBeUndefined();
  });

  it('una solicitud nueva va antes que la que no se pudo', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    await pedir({ fromDate: '2026-12-05', toDate: '2026-12-06' }, at('2026-11-24', '10:00'));
    expect((await loadPausas(db, sofia, at('2026-11-24', '10:00'))).get(pkg)?.estado).toBe('revision');
  });

  it('retirarla deja todo como estaba', async () => {
    const r = await pedir();
    await retirarPausa(db, sofia, { requestId: r.requestId }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toBeUndefined();
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, pkg)))[0].expiresOn).toBe('2026-12-23');
  });
});

describe('pedir, retirar y «Entendido» desde la app', () => {
  it('pide con su paquete, sus fechas y su motivo', async () => {
    expect(await pedir()).toMatchObject({ days: 7, newExpiry: '2026-12-30' });
  });

  it('no con un motivo que no existe ni con el paquete de otra', async () => {
    await expect(pedir({ reason: 'flojera' })).rejects.toThrow('Elige un motivo.');
    const mariana = await makeStudent(db, 'Mariana');
    await expect(pedirPausa(db, mariana, { packageId: pkg, ...PAUSA }, NOW)).rejects.toThrow('No encontramos ese paquete.');
    await expect(pedirPausa(db, sofia, { nada: 1 }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    expect(await db.select().from(freezeRequest)).toEqual([]);
  });

  it('con «Otro», nos cuenta por qué en pocas palabras (lectura 16)', async () => {
    const nota = async () => (await db.select({ n: freezeRequest.reasonNote }).from(freezeRequest))[0]?.n;
    await expect(pedir({ reason: 'otro' })).rejects.toThrow('Cuéntanos en pocas palabras por qué.');
    await expect(pedir({ reason: 'otro', reasonNote: '   ' })).rejects.toThrow('Cuéntanos en pocas palabras por qué.');
    await expect(pedir({ reason: 'otro', reasonNote: 'x'.repeat(141) })).rejects.toThrow('Escríbelo en 140 letras o menos.');
    expect(await db.select().from(freezeRequest)).toEqual([]);
    await pedir({ reason: 'otro', reasonNote: '  Exámenes finales  ' });
    expect(await nota()).toBe('Exámenes finales');
  });

  it('con «Viaje» o «Enfermedad» no se guarda texto aunque llegue', async () => {
    await pedir({ reason: 'enfermedad', reasonNote: 'Me operan de la rodilla' });
    expect((await db.select({ n: freezeRequest.reasonNote }).from(freezeRequest))[0].n).toBeNull();
  });

  it('«Entendido» solo en una suya que no se aceptó', async () => {
    const r = await pedir();
    await expect(entendidoPausa(db, sofia, { requestId: r.requestId }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await expect(entendidoPausa(db, mariana, { requestId: r.requestId }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await expect(entendidoPausa(db, sofia, { requestId: 'nada' }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    // Tocarlo dos veces no falla.
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
    await entendidoPausa(db, sofia, { requestId: r.requestId }, NOW);
  });

  it('«Entendido» tocado dos veces guarda la hora de la primera', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: false }, NOW);
    const primera = at('2026-11-24', '09:15');
    const visto = async () => (await db.select({ s: freezeRequest.seenAt }).from(freezeRequest).where(eq(freezeRequest.id, r.requestId)))[0].s;
    await entendidoPausa(db, sofia, { requestId: r.requestId }, primera);
    expect(await visto()).toEqual(primera);
    await entendidoPausa(db, sofia, { requestId: r.requestId }, at('2026-11-25', '18:40'));
    expect(await visto()).toEqual(primera);
    // Con el id de otra alumna o uno que no existe, igual que siempre.
    const mariana = await makeStudent(db, 'Mariana');
    await expect(entendidoPausa(db, mariana, { requestId: r.requestId }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await expect(entendidoPausa(db, sofia, { requestId: crypto.randomUUID() }, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    expect(await visto()).toEqual(primera);
  });

  it('aceptada: las clases de esos días regresan al saldo y el vencimiento se recorre', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    const fuera = await makeClass(db, studio, '2026-11-25', '07:00');
    const b1 = await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const b2 = await book(db, alumna(sofia), { studentId: sofia, classId: fuera }, NOW);
    expect(await balanceOf(db, pkg)).toBe(10);
    const r = await pedir();
    // En revisión, nada cambia.
    expect(await balanceOf(db, pkg)).toBe(10);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect(await balanceOf(db, pkg)).toBe(11);
    const status = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;
    expect(await status(b1.bookingId)).toBe('cancelada');
    expect(await status(b2.bookingId)).toBe('reservada');
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p).toMatchObject({ expiresOn: '2026-12-30', diasUsados: 7, diasQuedan: 0, usada: true });
  });
});

describe('quitar la pausa desde la app', () => {
  it('antes de que empiece: se quita entera, vence como antes y el paquete queda «usada»', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa', sigue: '2026-12-03', venceSiQuita: '2026-12-23' });
    expect(await quitarPausa(db, sofia, { requestId: r.requestId }, NOW)).toEqual({ ok: true, newExpiry: '2026-12-23' });
    // La quitó antes de que empezara (revisión C10): Congelar lo dice así, no «Este lo congelaste…».
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-12-02', quitada: true });
    const [p] = await loadCongelar(db, sofia, NOW);
    expect(p).toMatchObject({ expiresOn: '2026-12-23', diasQuedan: 0, usada: true, problema: 'Ya usaste la pausa de este paquete.' });
  });

  it('ya empezada: termina ayer y lo dice así', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const el28 = at('2026-11-28', '10:00');
    expect((await loadPausas(db, sofia, el28)).get(pkg)).toMatchObject({ estado: 'pausa', venceSiQuita: '2026-12-25' });
    expect(await quitarPausa(db, sofia, { requestId: r.requestId }, el28)).toEqual({ ok: true, newExpiry: '2026-12-25' });
    expect((await loadPausas(db, sofia, el28)).get(pkg)).toEqual({ estado: 'usada', requestId: r.requestId, from: '2026-11-26', to: '2026-11-27', quitada: false });
  });

  it('si la fecha que vio ya no es la que queda, no la quita y le dice la nueva; con la nueva, sí', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect(await quitarPausa(db, sofia, { requestId: r.requestId, expectedExpiry: '2026-12-22' }, NOW)).toEqual({ ok: false, reason: 'fecha_cambio', newExpiry: '2026-12-23' });
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa', vence: '2026-12-30' });
    expect(await quitarPausa(db, sofia, { requestId: r.requestId, expectedExpiry: '2026-12-23' }, NOW)).toEqual({ ok: true, newExpiry: '2026-12-23' });
  });

  it('una fecha que no es fecha no se acepta y el mensaje no la repite', async () => {
    const r = await pedir();
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    for (const expectedExpiry of ['mañana <b>', '2026-02-30', '2026-12-3', 20261223]) {
      const err = await quitarPausa(db, sofia, { requestId: r.requestId, expectedExpiry }, NOW).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(UserFacingError);
      expect((err as Error).message).toBe('No encontramos esa solicitud.');
    }
    expect((await loadPausas(db, sofia, NOW)).get(pkg)).toMatchObject({ estado: 'pausa' });
  });

  it('sin datos o con una que no es suya, lo dice en español', async () => {
    await expect(quitarPausa(db, sofia, {}, NOW)).rejects.toThrow('No encontramos esa solicitud.');
    await expect(quitarPausa(db, sofia, { requestId: '00000000-0000-4000-8000-000000000000' }, NOW)).rejects.toThrow('Esa pausa ya no está en curso.');
  });
});
