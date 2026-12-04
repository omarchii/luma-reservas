import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, reformer, studentPackage, waitlistEntry } from '@/db/schema';
import { loadHecha, quedanDe } from '@/lib/alumna/hecha';
import { markNoClassesNotice, noClassesNoticeDue, readPreferences, saveScheduleView } from '@/lib/alumna/preferencias';
import { reservar } from '@/lib/alumna/reservar';
import { lastPackage, noClassesLead, palomitas, vencioTexto } from '@/lib/alumna/sin-clases';
import { book } from '@/lib/booking/book';
import { ClassFullError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-30', '07:12');
const storage = { url: (k: string) => k };
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
const reformerId = (n: number) => studio.reformers[n - 1].id;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-30', '10:00');
});

describe('reservar desde la app', () => {
  it('aparta el reformer que eligió', async () => {
    expect(await reservar(db, sofia, { classId: cls, reformerId: reformerId(4) }, NOW)).toEqual({ kind: 'hecha', classId: cls, reformerNumber: 4 });
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si alguien le ganó el lugar, regresa el salón de nuevo con otro sugerido', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: reformerId(3) }, NOW);
    const r = await reservar(db, sofia, { classId: cls, reformerId: reformerId(3) }, NOW);
    expect(r.kind).toBe('tomado');
    if (r.kind !== 'tomado') return;
    expect(r.seats.find((s) => s.number === 3)!.free).toBe(false);
    expect(r.suggestedId).toBe(reformerId(2));
    expect(r.llena).toBe(false);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si otra le ganó el último lugar, la clase queda llena', async () => {
    // `book` no dice «lugar tomado» sino «llena» (`ClassFullError`) cuando ya no queda ninguno libre.
    for (let n = 1; n <= 5; n++) {
      const id = await makeStudent(db, `Otra ${n}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW);
    }
    const r = await reservar(db, sofia, { classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r).toMatchObject({ kind: 'tomado', suggestedId: null, llena: true });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si la oferta de otra venció y hay alguien esperando, el lugar es de la que espera y la clase queda llena', async () => {
    for (let n = 1; n <= 4; n++) {
      const id = await makeStudent(db, `Otra ${n}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW);
    }
    // Ana tenía apartado el 5 y se le acaba de vencer; Bea espera en la fila y sí puede tomarlo.
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: reformerId(5), offeredAt: NOW, offerExpiresAt: new Date(NOW.getTime() - 60_000) });
    await db.insert(waitlistEntry).values({ classId: cls, studentId: bea, status: 'esperando' });
    const r = await reservar(db, sofia, { classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r).toMatchObject({ kind: 'tomado', suggestedId: null, llena: true });
    const [entry] = await db.select({ status: waitlistEntry.status, reformerId: waitlistEntry.reformerId }).from(waitlistEntry).where(eq(waitlistEntry.studentId, bea));
    expect(entry).toEqual({ status: 'ofrecida', reformerId: reformerId(5) });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si `book` dice «llena», manda aunque al releer ya se vea un lugar libre', async () => {
    // Una carrera: justo después de que `book` contestó «llena», otra cancela. La pantalla dice lo que dijo `book`.
    const filled: string[] = [];
    for (let n = 1; n <= 5; n++) {
      const id = await makeStudent(db, `Otra ${n}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      filled.push((await book(db, alumna(id), { studentId: id, classId: cls, reformerId: reformerId(n) }, NOW)).bookingId);
    }
    const racing = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === 'transaction') {
          return async (fn: Parameters<Db['transaction']>[0]) => {
            try {
              return await target.transaction(fn);
            } catch (err) {
              if (err instanceof ClassFullError) await target.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, filled[1]));
              throw err;
            }
          };
        }
        const v = Reflect.get(target, prop, receiver);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
    const r = await reservar(racing, sofia, { classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r).toMatchObject({ kind: 'tomado', suggestedId: null, llena: true });
    if (r.kind === 'tomado') expect(r.seats.find((s) => s.number === 2)!.free).toBe(true);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('un reformer que no existe o que no está en uso sale como lugar tomado, sin gastar clase', async () => {
    const inventado = await reservar(db, sofia, { classId: cls, reformerId: randomUUID() }, NOW);
    expect(inventado).toMatchObject({ kind: 'tomado', llena: false });
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId(5)));
    const fueraDeUso = await reservar(db, sofia, { classId: cls, reformerId: reformerId(5) }, NOW);
    expect(fueraDeUso).toMatchObject({ kind: 'tomado', llena: false });
    if (fueraDeUso.kind === 'tomado') expect(fueraDeUso.seats.some((s) => s.number === 5)).toBe(false);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('lo demás sale como error para la alumna, siempre en español', async () => {
    await expect(reservar(db, sofia, { nada: 1 }, NOW)).rejects.toThrow('Elige una clase.');
    await expect(reservar(db, sofia, null, NOW)).rejects.toThrow('Elige una clase.');
    await expect(reservar(db, sofia, { classId: cls, reformerId: 5 }, NOW)).rejects.toThrow('Elige un lugar.');
    await expect(reservar(db, sofia, { classId: cls, reformerId: '' }, NOW)).rejects.toThrow('Elige un lugar.');
    await expect(reservar(db, sofia, { classId: cls, reformerId: '' }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    const nora = await makeStudent(db, 'Nora');
    await expect(reservar(db, nora, { classId: cls }, NOW)).rejects.toThrow('No te quedan clases para este día.');
  });
});

describe('la reserva hecha', () => {
  it('su clase, su reformer, lo que le queda y si fue la primera', async () => {
    await reservar(db, sofia, { classId: cls, reformerId: reformerId(3) }, NOW);
    const h = await loadHecha(db, cls, sofia, NOW, { storage });
    expect(h).toMatchObject({
      classId: cls,
      date: '2026-11-30',
      time: '10:00',
      duration: 50,
      day: { long: 'Lunes 30 de noviembre' },
      coach: { short: 'Gaby' },
      reformer: 3,
      quedan: { label: 'Te quedan', value: '11 clases' },
      frase: 'Ya está en Mis clases. Te quedan 11 clases.',
      first: true,
      notas: ['Llega 10 minutos antes.', 'Trae calcetas antiderrapantes y agua.', 'Cancela sin costo hasta 6 horas antes.'],
      ejemplo: 'Tu clase es hoy a las 10:00 AM con Gaby. Reformer 3.',
      recordatorioHoras: 3,
    });
    const otra = await makeClass(db, studio, '2026-12-01', '08:00');
    await reservar(db, sofia, { classId: otra }, NOW);
    expect(await loadHecha(db, otra, sofia, NOW, { storage })).toMatchObject({ first: false, ejemplo: 'Tu clase es mañana a las 8:00 AM con Gaby. Reformer 3.' });
  });

  it('sin una reserva suya en pie, no hay reserva hecha', async () => {
    expect(await loadHecha(db, cls, sofia, NOW, { storage })).toBeNull();
    expect(await loadHecha(db, 'x', sofia, NOW, { storage })).toBeNull();
    // La reserva de otra en esa clase no es la suya.
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    expect(await loadHecha(db, cls, mariana, NOW, { storage })).not.toBeNull();
    expect(await loadHecha(db, cls, sofia, NOW, { storage })).toBeNull();
  });

  it.each([
    [{ kind: 'clases', quedan: 1, de: 8, vence: '2026-12-30' }, { label: 'Te quedan', value: '1 clase', frase: 'Te queda 1 clase.' }],
    [{ kind: 'ilimitado', vence: '2026-12-30' }, { label: 'Paquete', value: 'Ilimitado', frase: '' }],
    [{ kind: 'terminado' }, { label: 'Te quedan', value: '0 clases', frase: 'Era tu última clase.' }],
  ] as const)('lo que le queda: %j', (saldo, quedan) => {
    expect(quedanDe(saldo)).toEqual(quedan);
  });
});

describe('Día o Semana, y el aviso de «sin clases»', () => {
  it('Día o Semana se guarda; otra cosa no', async () => {
    expect(await readPreferences(db, sofia)).toEqual({ scheduleView: null, noClassesNoticeAt: null });
    await saveScheduleView(db, sofia, 'semana');
    expect((await readPreferences(db, sofia)).scheduleView).toBe('semana');
    await expect(saveScheduleView(db, sofia, 'mes')).rejects.toBeInstanceOf(UserFacingError);
    await expect(saveScheduleView(db, sofia, 'mes')).rejects.toThrow('Elige día o semana.');
    await expect(saveScheduleView(db, sofia, undefined)).rejects.toThrow('Elige día o semana.');
  });

  it('el aviso sale una vez cada vez que se le acaban las clases', async () => {
    // Los paquetes guardan la hora real en que se dieron (`created_at`): aquí se fija, para no depender del reloj.
    await db.update(studentPackage).set({ createdAt: at('2026-11-01', '09:00') }).where(eq(studentPackage.studentId, sofia));
    expect(await noClassesNoticeDue(db, sofia)).toBe(true);
    expect(await markNoClassesNotice(db, sofia, NOW)).toBe(true);
    expect(await noClassesNoticeDue(db, sofia)).toBe(false);
    // Dos pestañas a la vez: solo una lo anota.
    expect(await markNoClassesNotice(db, sofia, at('2026-12-01', '09:00'))).toBe(false);
    expect((await readPreferences(db, sofia)).noClassesNoticeAt?.toISOString()).toBe(NOW.toISOString());
    // Recibe otro paquete después del aviso: cuando se le acabe, le vuelve a salir.
    const otro = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, NOW);
    await db.update(studentPackage).set({ createdAt: at('2026-12-02', '09:00') }).where(eq(studentPackage.id, otro));
    expect(await noClassesNoticeDue(db, sofia)).toBe(true);
    expect(await markNoClassesNotice(db, sofia, at('2026-12-20', '09:00'))).toBe(true);
    expect(await noClassesNoticeDue(db, sofia)).toBe(false);
  });

  it('su último paquete, para el aviso', async () => {
    const lucia = await makeStudent(db, 'Lucía');
    expect(await lastPackage(db, lucia, NOW)).toBeNull();
    await grantPackage(db, SISTEMA, { studentId: lucia, typeKey: '3', startsOn: '2026-10-01' }, NOW);
    expect(await lastPackage(db, lucia, NOW)).toEqual({ name: '3 clases', classes: 3, used: 0, expired: true, expiresOn: expect.stringMatching(/^2026-\d\d-\d\d$/) });
  });

  it('«Tu paquete venció» solo si venció con clases sin usar', () => {
    const msg = 'Venció el 28 de noviembre. Elige el siguiente y aparta tu lugar.';
    expect(vencioTexto({ name: '8 clases', classes: 8, used: 3, expired: true, expiresOn: '2026-11-28' })).toBe(msg);
    expect(vencioTexto({ name: '8 clases', classes: 8, used: 8, expired: true, expiresOn: '2026-11-28' })).toBeNull();
    expect(vencioTexto({ name: 'Ilimitado', classes: null, used: 0, expired: true, expiresOn: '2026-11-28' })).toBe(msg);
    expect(vencioTexto({ name: '8 clases', classes: 8, used: 3, expired: false, expiresOn: '2026-12-28' })).toBeNull();
    expect(vencioTexto(null)).toBeNull();
  });

  it.each([
    [null, 'Todavía no tienes clases. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: '8 clases', classes: 8, used: 8, expired: false, expiresOn: '2026-11-28' }, 'Tu paquete de 8 clases se terminó. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: '8 clases', classes: 8, used: 5, expired: true, expiresOn: '2026-11-28' }, 'Tu paquete de 8 clases venció. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: 'Clase suelta', classes: 1, used: 1, expired: false, expiresOn: '2026-11-28' }, 'Ya tomaste tu clase. Cuando quieras compras más y apartas tu lugar.'],
    [{ name: 'Ilimitado', classes: null, used: 0, expired: true, expiresOn: '2026-11-28' }, 'Tu Ilimitado se terminó. Cuando quieras compras más y apartas tu lugar.'],
  ] as const)('el texto del aviso para %j', (last, text) => {
    expect(noClassesLead(last)).toBe(text);
  });

  it('las palomitas, solo con un paquete de 2 a 16 clases', () => {
    expect(palomitas({ name: '8 clases', classes: 8, used: 8, expired: false, expiresOn: '2026-11-28' })).toEqual({ total: 8, tomadas: 8 });
    expect(palomitas({ name: 'Ilimitado', classes: null, used: 0, expired: true, expiresOn: '2026-11-28' })).toBeNull();
    expect(palomitas({ name: 'Clase suelta', classes: 1, used: 1, expired: false, expiresOn: '2026-11-28' })).toBeNull();
    expect(palomitas(null)).toBeNull();
  });
});
