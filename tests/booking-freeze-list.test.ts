import { inArray } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, freezeRequest } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { countPendingFreezes, listFreezeRequests } from '@/lib/booking/freeze-list';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;
let mariana: string;
let pSofia: string;
let pMariana: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  mariana = await makeStudent(db, 'Mariana');
  pSofia = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  pMariana = await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
});

const pedir = (studentId: string, packageId: string, fromDate: string, toDate: string, now = NOW) =>
  requestFreeze(db, alumna(studentId), { studentId, packageId, fromDate, toDate, reason: 'viaje' }, now);

describe('las solicitudes de pausa, para el panel', () => {
  it('por omisión, las que esperan respuesta, de la más vieja a la más nueva, con lo que hace falta para contestar', async () => {
    const dentro = await makeClass(db, studio, '2026-11-27', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: dentro }, NOW);
    const rs = await pedir(sofia, pSofia, '2026-11-26', '2026-12-02');
    const rm = await pedir(mariana, pMariana, '2026-12-05', '2026-12-06', at('2026-11-23', '11:00'));
    // Una en revisión por paquete.
    await expect(pedir(sofia, pSofia, '2026-12-10', '2026-12-11')).rejects.toThrow('Ya tienes una solicitud en revisión.');

    const list = await listFreezeRequests(db, NOW);
    expect(list.map((x) => x.id)).toEqual([rs.requestId, rm.requestId]);
    expect(list[0]).toMatchObject({
      status: 'en_revision',
      reason: 'viaje',
      reasonNote: null,
      student: { id: sofia, name: 'Sofía', lastName: '', phone: null },
      package: { id: pSofia, name: '12 clases', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
      from: '2026-11-26',
      to: '2026-12-02',
      dias: 7,
      diasUsados: 0,
      diasQuedan: 15,
      teamNote: null,
      alAceptar: { from: '2026-11-26', to: '2026-12-02', dias: 7, venceria: '2026-12-30', regresan: 1 },
      noSePuede: null,
    });
    expect(await countPendingFreezes(db)).toBe(2);
  });

  it('si se acepta tarde, dice lo que de verdad pasaría (desde hoy); si ya pasó entera, por qué no', async () => {
    const r = await pedir(sofia, pSofia, '2026-11-26', '2026-12-02');
    expect((await listFreezeRequests(db, at('2026-11-28', '10:00')))[0].alAceptar).toEqual({ from: '2026-11-28', to: '2026-12-02', dias: 5, venceria: '2026-12-28', regresan: 0 });
    expect((await listFreezeRequests(db, at('2026-12-03', '10:00')))[0]).toMatchObject({ alAceptar: null, noSePuede: 'Esas fechas ya pasaron.' });
    expect((await listFreezeRequests(db, NOW))[0].id).toBe(r.requestId);
  });

  it('si el paquete venció antes de contestar, dice que ya no se puede, igual que al tocar «Aceptar» (lectura 17)', async () => {
    // Vence el 23 de diciembre; pide del 20 al 30 y el equipo contesta el 24.
    const r = await pedir(sofia, pSofia, '2026-12-20', '2026-12-30');
    const el24 = at('2026-12-24', '10:00');
    expect((await listFreezeRequests(db, el24))[0]).toMatchObject({ alAceptar: null, noSePuede: 'Ese paquete ya venció.' });
    await expect(resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, el24)).rejects.toThrow('Ese paquete ya venció.');
  });

  it('«regresan» cuenta sus reservas de esos días de cualquier paquete, como al aceptar (tarea 29)', async () => {
    // pSofia vence el 23 de diciembre; el siguiente espera en fila y empieza el 24. Pausa de pSofia del 22 al 26.
    const siguiente = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const r = await pedir(sofia, pSofia, '2026-12-22', '2026-12-26');
    const el20 = at('2026-12-20', '10:00');
    const b22 = await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-22', '07:00') }, el20);
    const b24 = await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-12-24', '07:00') }, el20);
    expect([b22.packageId, b24.packageId]).toEqual([pSofia, siguiente]);
    // La de Mariana esos días no cuenta.
    await book(db, alumna(mariana), { studentId: mariana, classId: await makeClass(db, studio, '2026-12-23', '07:00') }, el20);

    expect((await listFreezeRequests(db, el20)).find((x) => x.id === r.requestId)!.alAceptar).toMatchObject({ regresan: 2 });
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, el20);
    const estados = await db.select({ id: booking.id, status: booking.status }).from(booking).where(inArray(booking.id, [b22.bookingId, b24.bookingId]));
    expect(estados.map((x) => x.status)).toEqual(['cancelada', 'cancelada']);
  });

  it('las ya contestadas, con su nota, y los días que lleva usados el paquete', async () => {
    const b = await pedir(sofia, pSofia, '2026-12-05', '2026-12-06');
    await resolveFreeze(db, SISTEMA, { requestId: b.requestId, accept: false, note: 'Escríbenos y lo vemos.' }, NOW);
    const a = await pedir(sofia, pSofia, '2026-11-26', '2026-11-28');
    await resolveFreeze(db, SISTEMA, { requestId: a.requestId, accept: true }, NOW);
    expect(await listFreezeRequests(db, NOW)).toEqual([]);
    const [no] = await listFreezeRequests(db, NOW, { status: ['no_aceptada'] });
    expect(no).toMatchObject({ id: b.requestId, teamNote: 'Escríbenos y lo vemos.', diasUsados: 3, diasQuedan: 0, alAceptar: null, noSePuede: null });
    expect(no.decidedAt).toEqual(NOW);
    expect(await countPendingFreezes(db)).toBe(0);
  });

  it('dos pedidas a la misma hora salen siempre en el mismo orden (por la solicitud)', async () => {
    const r1 = '00000000-0000-4000-8000-000000000001';
    const r2 = '00000000-0000-4000-8000-000000000002';
    const misma = { fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje', createdAt: NOW };
    // Entra primero la del id mayor: el orden no debe depender de cómo quedaron guardadas.
    await db.insert(freezeRequest).values({ id: r2, studentId: mariana, packageId: pMariana, ...misma });
    await db.insert(freezeRequest).values({ id: r1, studentId: sofia, packageId: pSofia, ...misma });
    expect((await listFreezeRequests(db, NOW)).map((x) => x.id)).toEqual([r1, r2]);
    expect((await listFreezeRequests(db, NOW)).map((x) => x.id)).toEqual([r1, r2]);
  });

  it('con «Otro», el equipo ve lo que escribió', async () => {
    await requestFreeze(db, alumna(mariana), { studentId: mariana, packageId: pMariana, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'otro', reasonNote: 'Exámenes finales' }, NOW);
    expect((await listFreezeRequests(db, NOW))[0]).toMatchObject({ reason: 'otro', reasonNote: 'Exámenes finales' });
  });

  it('una pausa por paquete (H1): la quitada sale en la lista, el paquete ya no tiene días y una en revisión de más ya no se acepta', async () => {
    const a = await pedir(sofia, pSofia, '2026-11-26', '2026-11-28');
    await resolveFreeze(db, SISTEMA, { requestId: a.requestId, accept: true }, NOW);
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: a.requestId }, NOW);
    const [q] = await listFreezeRequests(db, NOW, { status: ['quitada'] });
    expect(q).toMatchObject({ id: a.requestId, status: 'quitada', diasUsados: 0, diasQuedan: 0 });
    // Una solicitud de antes de H1 que quedó en revisión (hoy `requestFreeze` ya no la deja pedir): el panel avisa y `resolveFreeze` no la acepta.
    const [vieja] = await db
      .insert(freezeRequest)
      .values({ studentId: sofia, packageId: pSofia, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje' })
      .returning({ id: freezeRequest.id });
    expect((await listFreezeRequests(db, NOW)).find((r) => r.id === vieja.id)).toMatchObject({ diasQuedan: 0, alAceptar: null, noSePuede: 'Ese paquete ya usó su pausa.' });
    await expect(resolveFreeze(db, SISTEMA, { requestId: vieja.id, accept: true }, NOW)).rejects.toThrow('Ese paquete ya usó su pausa.');
  });
});
