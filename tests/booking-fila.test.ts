import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, student, studentNotification, studentPackage } from '@/db/schema';
import { loadCongelar } from '@/lib/alumna/congelar';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { acomodarTrasPausas, dueExpiryNotices, runBookingTick } from '@/lib/booking/clock';
import { enFila, haySiguiente, pickPackageAfterHolds, pocasQuedan, porQueNoSirve, ventaLeSirve, type PackageView, type PaqueteNuevo } from '@/lib/booking/decide';
import { filaFechas, paquetesAlSoltar, ultimoDeLaFila } from '@/lib/booking/fila';
import { liftFreeze, requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES as R } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const HOY = '2026-11-23';
/** A: el que está usando, del 1 al 30 de noviembre. B: espera a A, del 1 al 31 de diciembre. */
const A: PackageView = { id: 'A', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-11-30', balance: 5, pauses: [], followsId: null, validityDays: 29 };
const B: PackageView = { id: 'B', classes: 12, startsOn: '2026-12-01', expiresOn: '2026-12-31', balance: 12, pauses: [], followsId: 'A', validityDays: 30 };
const C: PackageView = { id: 'C', classes: 12, startsOn: '2027-01-01', expiresOn: '2027-01-31', balance: 12, pauses: [], followsId: 'B', validityDays: 30 };
const fechas = (pkgs: PackageView[], booked: Record<string, string[]> = {}) => filaFechas(pkgs, HOY, booked);

describe('las fechas de la fila (regla 1)', () => {
  it('el de la fila empieza el día siguiente al vencimiento del de adelante y vence a los días de su vigencia', () => {
    expect(fechas([A, B])).toEqual([{ id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' }]);
  });

  it('si al de adelante se le acaban las clases, el de la fila empieza hoy y vence antes', () => {
    expect(fechas([{ ...A, balance: 0 }, B])).toEqual([{ id: 'B', startsOn: '2026-11-23', expiresOn: '2026-12-23' }]);
  });

  it('un Ilimitado adelante no se acaba: espera a que venza', () => {
    expect(fechas([{ ...A, classes: null, balance: 0 }, B])).toEqual([{ id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' }]);
  });

  it('una pausa del de adelante (que ya recorrió su vencimiento) lo recorre', () => {
    const conPausa = { ...A, expiresOn: '2026-12-05', pauses: [{ from: '2026-11-25', to: '2026-11-29' }] };
    expect(fechas([conPausa, B])).toEqual([{ id: 'B', startsOn: '2026-12-06', expiresOn: '2027-01-05' }]);
  });

  it('si esa pausa lo alcanza, empieza el día de su primera clase reservada', () => {
    const conPausa = { ...A, expiresOn: '2026-12-05' };
    expect(fechas([conPausa, B], { B: ['2026-12-04', '2026-12-03'] })).toEqual([{ id: 'B', startsOn: '2026-12-03', expiresOn: '2027-01-02' }]);
  });

  it('nunca vence antes de sus clases ya reservadas', () => {
    const corto = { ...B, validityDays: 5 };
    expect(fechas([{ ...A, balance: 0 }, corto], { B: ['2026-11-30'] })).toEqual([{ id: 'B', startsOn: '2026-11-23', expiresOn: '2026-11-30' }]);
  });

  it('con tres, cada uno espera al de adelante, en orden', () => {
    expect(fechas([C, B, A])).toEqual([
      { id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
      { id: 'C', startsOn: '2027-01-01', expiresOn: '2027-01-31' },
    ]);
    expect(fechas([{ ...A, balance: 0 }, B, C])).toEqual([
      { id: 'B', startsOn: '2026-11-23', expiresOn: '2026-12-23' },
      { id: 'C', startsOn: '2026-12-24', expiresOn: '2027-01-23' },
    ]);
  });

  it('el que ya empezó no se mueve, y el que lo sigue cuenta desde su vencimiento', () => {
    const empezado = { ...B, startsOn: '2026-11-20', expiresOn: '2026-12-20' };
    expect(fechas([{ ...A, balance: 3 }, empezado, C])).toEqual([{ id: 'C', startsOn: '2026-12-21', expiresOn: '2027-01-20' }]);
  });

  it('si el de la fila ya no tiene clases antes de empezar, el que lo sigue empieza cuando empiece ese, no antes', () => {
    expect(fechas([A, { ...B, classes: 1, balance: 0 }, C])).toEqual([
      { id: 'B', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
      { id: 'C', startsOn: '2026-12-01', expiresOn: '2026-12-31' },
    ]);
  });

  it('uno que empieza después sin esperar a nadie, o que espera a uno que no está, no se toca', () => {
    expect(fechas([A, { ...B, followsId: null }])).toEqual([]);
    expect(fechas([{ ...B, followsId: 'X' }])).toEqual([]);
  });

  it('está en fila mientras espera y no ha empezado', () => {
    expect(enFila(B, HOY)).toBe(true);
    expect(enFila({ ...B, startsOn: HOY }, HOY)).toBe(false);
    expect(enFila({ ...B, followsId: null }, HOY)).toBe(false);
  });
});

describe('si tiene otro paquete detrás que todavía le sirve (haySiguiente, los avisos de la regla 1)', () => {
  it('uno que todavía espera en fila, o que ya empezó y le quedan clases (o es Ilimitado) y no ha vencido', () => {
    expect(haySiguiente([A, B], 'A', HOY)).toBe(true);
    expect(haySiguiente([A, { ...B, startsOn: '2026-11-20', balance: 3 }], 'A', HOY)).toBe(true);
    expect(haySiguiente([A, { ...B, startsOn: '2026-11-20', classes: null, balance: 0 }], 'A', HOY)).toBe(true);
  });

  it('uno que ya empezó y se le acabaron las clases, o ya venció, no cuenta; tampoco sin ninguno detrás', () => {
    expect(haySiguiente([A, { ...B, startsOn: '2026-11-20', balance: 0 }], 'A', HOY)).toBe(false);
    expect(haySiguiente([A, { ...B, startsOn: '2026-10-20', expiresOn: '2026-11-22', balance: 3 }], 'A', HOY)).toBe(false);
    expect(haySiguiente([A], 'A', HOY)).toBe(false);
    expect(haySiguiente([A, B], 'B', HOY)).toBe(false);
  });

  it('también uno más atrás en la fila: el de en medio ya se gastó pero el siguiente todavía espera', () => {
    const gastado = { ...B, startsOn: '2026-11-20', balance: 0 };
    expect(haySiguiente([A, gastado, { ...C, startsOn: '2026-12-24' }], 'A', HOY)).toBe(true);
  });
});

describe('cuántas le quedan para «Te quedan pocas clases» (pocasQuedan, decidido por el usuario el 2026-12-04)', () => {
  it('suma todos sus paquetes de clases vigentes, el que usa y los de la fila; la clave es el que vence al último', () => {
    expect(pocasQuedan([A, B], HOY)).toEqual({ quedan: 17, packageId: 'B' });
    expect(pocasQuedan([A, B, C], HOY)).toEqual({ quedan: 29, packageId: 'C' });
  });

  it('no cuenta los vencidos ni los que ya no tienen clases; sin clases, null', () => {
    const vencido = { ...A, id: 'V', expiresOn: '2026-11-22', balance: 4 };
    expect(pocasQuedan([{ ...A, balance: 0 }, B, vencido], HOY)).toEqual({ quedan: 12, packageId: 'B' });
    expect(pocasQuedan([{ ...A, balance: 0 }], HOY)).toBeNull();
    expect(pocasQuedan([], HOY)).toBeNull();
  });

  // Revisión del 2026-12-04 (M1): la clave sale del último que vence aunque ya no tenga clases. Si no, al gastarse el de
  // la fila la clave regresaba al primero (ya avisado) y el aviso no salía aunque la suma volviera a bajar.
  it('la clave es el último vigente aunque ya no le queden clases; la suma sigue sin él', () => {
    expect(pocasQuedan([{ ...A, balance: 2 }, { ...B, balance: 0 }], HOY)).toEqual({ quedan: 2, packageId: 'B' });
    expect(pocasQuedan([{ ...A, balance: 0 }, { ...B, balance: 0 }], HOY)).toBeNull();
  });

  it('con un Ilimitado vigente, en uso o en fila, nunca son pocas; uno vencido no cuenta', () => {
    expect(pocasQuedan([{ ...A, balance: 2 }, { ...B, classes: null, balance: 0 }], HOY)).toBeNull();
    expect(pocasQuedan([{ ...A, classes: null, balance: 0 }, { ...B, balance: 2 }], HOY)).toBeNull();
    expect(pocasQuedan([{ ...A, id: 'I', classes: null, balance: 0, expiresOn: '2026-11-22' }, { ...B, balance: 2 }], HOY)).toEqual({ quedan: 2, packageId: 'B' });
  });
});

describe('a quién sigue un paquete nuevo', () => {
  it('al último de la fila: el vigente con clases (o Ilimitado) que vence más tarde', () => {
    expect(ultimoDeLaFila([A], HOY)?.id).toBe('A');
    expect(ultimoDeLaFila([A, B], HOY)?.id).toBe('B');
    // Revisión del 2026-12-05 (N3): si vencen el mismo día, el último en el orden de la regla 1 (el más nuevo), no el id.
    const viejo = { ...A, id: 'z', expiresOn: '2026-12-23' };
    const nuevo = { ...A, id: 'a', startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: 'z' };
    expect(ultimoDeLaFila([viejo, nuevo], HOY)?.id).toBe('a');
    expect(ultimoDeLaFila([nuevo, viejo], HOY)?.id).toBe('a');
    expect(ultimoDeLaFila([{ ...A, classes: null, balance: 0 }], HOY)?.id).toBe('A');
  });

  it('a nadie si el suyo venció o ya no tiene clases', () => {
    expect(ultimoDeLaFila([{ ...A, expiresOn: '2026-11-22' }], HOY)).toBeNull();
    expect(ultimoDeLaFila([{ ...A, balance: 0 }], HOY)).toBeNull();
    expect(ultimoDeLaFila([], HOY)).toBeNull();
  });

  it('uno en fila que ya reservó todas sus clases sigue siendo el último', () => {
    expect(ultimoDeLaFila([A, { ...B, balance: 0 }], HOY)?.id).toBe('B');
  });
});

describe('por qué su paquete no le sirve ese día (`porQueNoSirve`, caso 11 del dinero, 2026-12-12)', () => {
  const ilim = { ...A, classes: null, balance: 0 };
  it('el Ilimitado que cubre ese día (con cuántas por día); la pausa; uno que empieza después, con el día que empieza', () => {
    expect(porQueNoSirve([ilim], HOY, HOY, R)).toEqual({ tipo: 'ilimitado', porDia: R.ilimitadoPorDia });
    expect(porQueNoSirve([ilim], HOY, HOY, { ilimitadoPorDia: 2 })).toEqual({ tipo: 'ilimitado', porDia: 2 });
    expect(porQueNoSirve([{ ...A, pauses: [{ from: HOY, to: HOY }] }], HOY, HOY, R)).toEqual({ tipo: 'pausa' });
    expect(porQueNoSirve([{ ...B, followsId: null }, { ...C, followsId: null, startsOn: '2026-12-10' }], HOY, HOY, R)).toEqual({ tipo: 'empieza', desde: '2026-12-01' });
  });
  it('los vencidos y los que ya no tienen clases no cuentan; sin ninguno de los tres, null', () => {
    expect(porQueNoSirve([], HOY, HOY, R)).toBeNull();
    expect(porQueNoSirve([{ ...A, expiresOn: '2026-11-20' }], HOY, HOY, R)).toBeNull();
    expect(porQueNoSirve([{ ...B, balance: 0, followsId: null }], HOY, HOY, R)).toBeNull();
    expect(porQueNoSirve([{ ...A, pauses: [{ from: HOY, to: HOY }], balance: 0 }], HOY, HOY, R)).toBeNull();
  });
});

describe('¿venderle un paquete le sirve para una clase de ese día? (`ventaLeSirve`, caso 2 del dinero, 2026-12-12)', () => {
  const DOCE: PaqueteNuevo = { classes: 12, validityDays: 30, isTrial: false };
  const ILIM: PaqueteNuevo = { classes: null, validityDays: 30, isTrial: false };
  const MUESTRA: PaqueteNuevo = { classes: 1, validityDays: 15, isTrial: true };
  const sirve = (pkgs: PackageView[], nuevo = DOCE, fecha = HOY, usadas: Record<string, number> = {}) => ventaLeSirve(pkgs, nuevo, fecha, HOY, usadas, R);
  it('sin paquetes, o con uno vencido o sin clases: el nuevo empieza hoy y le sirve', () => {
    expect(sirve([])).toBe(true);
    expect(sirve([{ ...A, expiresOn: '2026-11-20' }])).toBe(true);
    expect(sirve([{ ...A, balance: 0 }])).toBe(true);
    expect(sirve([{ ...A, balance: 0 }], ILIM)).toBe(true);
  });
  it('el Ilimitado ya usado ese día: el nuevo espera a que venza (de clases o Ilimitado) y no le sirve', () => {
    const ilim = { ...A, classes: null, balance: 0 };
    expect(sirve([ilim], DOCE, HOY, { A: 1 })).toBe(false);
    expect(sirve([ilim], ILIM, HOY, { A: 1 })).toBe(false);
  });
  it('en pausa ese día, o uno que todavía no empieza: el nuevo espera detrás y no le sirve', () => {
    expect(sirve([{ ...A, pauses: [{ from: HOY, to: HOY }] }])).toBe(false);
    expect(sirve([{ ...A, startsOn: '2026-11-28', expiresOn: '2026-12-28', followsId: null }])).toBe(false);
  });
  it('si la clase cae después de que vence el de adelante, el nuevo ya le sirve; la muestra no hace fila', () => {
    const pausa = { ...A, pauses: [{ from: HOY, to: HOY }] };
    expect(sirve([pausa], DOCE, '2026-12-01')).toBe(true);
    expect(sirve([pausa], MUESTRA)).toBe(true);
  });
  it('si el de adelante se queda sin clases con sus reservas, el de la fila se adelanta (como `acomodarFila`)', () => {
    // A en pausa hoy, pero ya sin clases: el nuevo empieza hoy.
    expect(sirve([{ ...A, balance: 0, pauses: [{ from: HOY, to: HOY }] }])).toBe(true);
  });
});

describe('al soltar una clase para cambiarse (regla 5)', () => {
  it('a su paquete de clases le regresa una; al Ilimitado no le cambia nada; no toca lo que recibe', () => {
    const pkgs = [A, B];
    expect(paquetesAlSoltar(pkgs, { packageId: 'A', date: '2026-11-25' }, HOY, {}).find((p) => p.id === 'A')?.balance).toBe(6);
    expect(A.balance).toBe(5);
    const ili = { ...A, classes: null, balance: 0 };
    expect(paquetesAlSoltar([ili], { packageId: 'A', date: '2026-11-25' }, HOY, {})[0].balance).toBe(0);
  });

  it('la fila se vuelve a calcular sin esa fecha: si era la que adelantaba al de la fila, regresa a su lugar', () => {
    // A vence el 5 de diciembre por una pausa; B empezaba el 3 por su clase de ese día. Si suelta esa clase, B empieza el 6.
    const conPausa = { ...A, expiresOn: '2026-12-05' };
    const b = { ...B, balance: 11, startsOn: '2026-12-03', expiresOn: '2027-01-02' };
    expect(paquetesAlSoltar([conPausa, b], { packageId: 'B', date: '2026-12-03' }, HOY, { B: ['2026-12-03'] }).find((p) => p.id === 'B')).toMatchObject({
      balance: 12,
      startsOn: '2026-12-06',
      expiresOn: '2027-01-05',
    });
  });
});

describe('con lo que ya tiene apartado (regla 7), la fila', () => {
  it('si lo apartado le acaba las clases al de adelante, el de la fila empieza hoy y le sirve', () => {
    const uno = { ...A, balance: 1 };
    expect(pickPackageAfterHolds([uno, B], '2026-11-25', {}, ['2026-11-24'], R, HOY)?.id).toBe('B');
    // Sin la fila, no tendría clase para el 25.
    expect(pickPackageAfterHolds([uno, { ...B, followsId: null }], '2026-11-25', {}, ['2026-11-24'], R, HOY)).toBeNull();
  });

  it('con tres, si lo apartado le acaba las clases al primero, toda la fila se adelanta (también el tercero)', () => {
    // B ya reservó todas sus clases y C espera detrás de B. La oferta del 24 le acaba las clases a A: B y C empiezan hoy.
    const pkgs = [{ ...A, balance: 1 }, { ...B, balance: 0 }, C];
    expect(pickPackageAfterHolds(pkgs, '2026-11-25', {}, ['2026-11-24'], R, HOY)?.id).toBe('C');
  });

  it('como `filaFechas`: el que sigue empieza cuando empieza el de adelante (no antes) o el día de su primera clase reservada', () => {
    // A está en pausa del 25 al 29 (vence el 5 de diciembre); B empieza el 6 y le queda una clase; C espera a B.
    // Lo apartado del 7 le acaba las clases a B: C empieza cuando B, el 6, y no antes.
    const conPausa = { ...A, expiresOn: '2026-12-05', pauses: [{ from: '2026-11-25', to: '2026-11-29' }] };
    const pkgs = [conPausa, { ...B, startsOn: '2026-12-06', expiresOn: '2027-01-05', balance: 1 }, { ...C, startsOn: '2027-01-06', expiresOn: '2027-02-05' }];
    expect(pickPackageAfterHolds(pkgs, '2026-12-06', {}, ['2026-12-07'], R, HOY)?.id).toBe('C');
    expect(pickPackageAfterHolds(pkgs, '2026-11-28', {}, ['2026-12-07'], R, HOY)).toBeNull();
    // Con una clase de C ya reservada el 27, C empieza ese día y le sirve el 28.
    expect(pickPackageAfterHolds(pkgs, '2026-11-28', {}, ['2026-12-07'], R, HOY, { C: ['2026-11-27'] })?.id).toBe('C');
  });
});

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;

const fechasDe = async (id: string) => {
  const [p] = await db.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn, followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.id, id));
  return p;
};
const dar = (typeKey: string, now = NOW, startsOn?: string) => grantPackage(db, SISTEMA, { studentId: sofia, typeKey, ...(startsOn ? { startsOn } : {}) }, now);
const reservar = async (date: string, time: string, now = NOW) => book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, date, time) }, now);

describe('la fila, con la base', () => {
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
  });

  it('el segundo espera al primero; el tercero, al segundo', async () => {
    const a = await dar('12'); // 23 nov al 23 dic
    const b = await dar('12');
    const c = await dar('3');
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-12-24', expiresOn: '2027-01-23', followsId: a });
    expect(await fechasDe(c)).toEqual({ startsOn: '2027-01-24', expiresOn: '2027-02-23', followsId: b });
  });

  it('la clase muestra no espera en fila: empieza hoy aunque tenga otro paquete (revisión, menor 4)', async () => {
    await dar('12');
    const m = await dar('muestra');
    expect(await fechasDe(m)).toMatchObject({ startsOn: '2026-11-23', followsId: null });
  });

  /**
   * El de la fila adelantado por una clase que el primero no puede tomar después de su pausa (tarea 29): A es Ilimitado,
   * vence el 23 y su pausa del 21 al 25 lo lleva al 28. B tenía dos clases el 26: la de las 7 pasa a A y la de las 7 PM
   * ya no cabe en el día de A, así que B empieza el 26. Devuelve la clase de las 7 PM.
   */
  async function adelantadoPorLaPausa(el20: Date) {
    const a = await dar('ilimitado');
    const b = await dar('12');
    const manana = await makeClass(db, studio, '2026-12-26', '07:00');
    const noche = await makeClass(db, studio, '2026-12-26', '19:00');
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: manana }, el20)).packageId).toBe(b);
    expect((await book(db, alumna(sofia), { studentId: sofia, classId: noche }, el20)).packageId).toBe(b);
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-25', reason: 'viaje' }, el20);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el20);
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-26', expiresOn: '2027-01-25' });
    return { a, b, noche };
  }

  it('el estudio cancela la clase que había adelantado al de la fila: regresa a su lugar (revisión C2)', async () => {
    const el20 = at('2026-12-20', '10:00');
    const { b, noche } = await adelantadoPorLaPausa(el20);
    await cancelClass(db, SISTEMA, { classId: noche }, el20);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
  });

  it('con una alumna dada de baja, el estudio cancela la clase igual y su fila se acomoda', async () => {
    const el20 = at('2026-12-20', '10:00');
    const { b, noche: cls } = await adelantadoPorLaPausa(el20);
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    expect(await cancelClass(db, SISTEMA, { classId: cls }, el20)).toEqual({ returned: 1, avisadas: 1 });
    // Si la vuelven a activar, su fila ya está al día.
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
  });

  it('con el suyo vencido o sin clases, o con fecha fija, empieza ya', async () => {
    await dar('12', NOW, '2026-10-01'); // venció el 31 de octubre
    const b = await dar('12');
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: null });
    const c = await dar('3', NOW, '2026-11-25');
    expect(await fechasDe(c)).toMatchObject({ startsOn: '2026-11-25', followsId: null });
  });

  it('al reservar la última clase del primero, el de la fila empieza hoy; si después regresa una, ya no se mueve', async () => {
    const a = await dar('3');
    const b = await dar('12');
    await reservar('2026-11-24', '07:00');
    await reservar('2026-11-25', '07:00');
    const ultima = await reservar('2026-11-26', '07:00');
    expect(ultima.packageId).toBe(a);
    expect(await fechasDe(b)).toEqual({ startsOn: '2026-11-23', expiresOn: '2026-12-23', followsId: a });
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: ultima.bookingId, expected: 'a_tiempo' }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-11-23', expiresOn: '2026-12-23' });
  });

  it('una clase después del vencimiento del primero se reserva con el de la fila', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    const r = await reservar('2026-12-24', '07:00', el20);
    expect(r.packageId).toBe(b);
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-23' });
  });

  it('una pausa del primero que lo alcanza (tarea 29): su clase de esos días regresa al de la fila, que se recorre detrás del vencimiento nuevo', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const el20 = at('2026-12-20', '10:00');
    const r = await reservar('2026-12-24', '07:00', el20);
    expect(r.packageId).toBe(b);
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-21', toDate: '2026-12-25', reason: 'viaje' }, el20);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el20);
    // El primero vence el 28; la clase del 24 se canceló y regresó a B, que empieza el 29.
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-28' });
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    expect((await db.select({ s: booking.status }).from(booking).where(eq(booking.id, r.bookingId)))[0].s).toBe('cancelada');
  });

  it('la clase que el primero no puede tomar tras su pausa adelanta al de la fila; al cancelarla, regresa a su lugar', async () => {
    const el20 = at('2026-12-20', '10:00');
    const { b, noche } = await adelantadoPorLaPausa(el20);
    const [r] = await db.select({ id: booking.id }).from(booking).where(eq(booking.classId, noche));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.id, expected: 'a_tiempo' }, el20);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
  });

  it('al aceptar la pausa del primero se recorre, y al quitarla regresa', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-29', expiresOn: '2027-01-28' });
    await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p.requestId }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-24', expiresOn: '2027-01-23' });
  });

  it('al quitar la pausa con una clase reservada después (el tope), el de la fila empieza al día siguiente de esa clase', async () => {
    // El primero vence el 11 de diciembre; la pausa del 8 al 12 lo recorre al 16 y el de la fila empieza el 17.
    const a = await dar('12', NOW, '2026-11-11');
    const b = await dar('12');
    expect(await fechasDe(b)).toMatchObject({ followsId: a, startsOn: '2026-12-12' });
    const el5 = at('2026-12-05', '10:00');
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-12-08', toDate: '2026-12-12', reason: 'viaje' }, el5);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, el5);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-17' });
    expect((await reservar('2026-12-14', '07:00', at('2026-12-09', '08:00'))).packageId).toBe(a);
    // Sin el tope el primero regresaría al 12 y el de la fila empezaría el 13; con la clase del 14, vence el 14.
    expect(await liftFreeze(db, alumna(sofia), { studentId: sofia, requestId: p.requestId }, at('2026-12-09', '10:00'))).toEqual({ ok: true, newExpiry: '2026-12-14' });
    expect(await fechasDe(a)).toMatchObject({ expiresOn: '2026-12-14' });
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-15', expiresOn: '2027-01-14' });
  });

  it('el de la fila no se congela hasta que empieza', async () => {
    await dar('12');
    const b = await dar('12');
    await expect(
      requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: b, fromDate: '2026-12-26', toDate: '2026-12-28', reason: 'viaje' }, NOW),
    ).rejects.toThrow('Tu paquete todavía no empieza: lo puedes congelar cuando empiece.');
    const [, enLaFila] = await loadCongelar(db, sofia, NOW);
    expect(enLaFila).toMatchObject({ id: b, enFila: true, problema: 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.' });
  });

  it('Mis clases: el primero es el que está usando y el de la fila lo dice', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const { paquetes } = await loadMisClases(db, sofia, NOW);
    expect(paquetes.map((p) => [p.id, p.enFila, p.puedeCongelar])).toEqual([
      [a, false, true],
      [b, true, false],
    ]);
  });

  it('con uno en fila no salen «Te quedan pocas clases» ni «Tu paquete vence»', async () => {
    const a = await dar('3');
    await dar('12');
    await reservar('2026-11-24', '07:00'); // le quedan 2
    expect(await db.select().from(studentNotification).where(eq(studentNotification.kind, 'pocas_clases'))).toEqual([]);
    const ids = (await dueExpiryNotices(db, at('2026-12-19', '10:00'), { venceAvisoDias: 5 })).map((p) => p.id);
    expect(ids).not.toContain(a);
  });

  it('el reloj: cuando una pausa del primero termina, la fila se acomoda; correrlo otra vez no cambia nada', async () => {
    const a = await dar('12');
    const b = await dar('12');
    const p = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: a, fromDate: '2026-11-24', toDate: '2026-11-26', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, NOW);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    // Como si algo la hubiera dejado mal: el reloj la endereza el día después de la pausa.
    await db.update(studentPackage).set({ startsOn: '2027-02-01', expiresOn: '2027-03-03' }).where(eq(studentPackage.id, b));
    const el27 = at('2026-11-27', '00:05');
    expect(await acomodarTrasPausas(db, el27)).toBe(1);
    expect(await fechasDe(b)).toMatchObject({ startsOn: '2026-12-27', expiresOn: '2027-01-26' });
    expect(await acomodarTrasPausas(db, el27)).toBe(0);
    expect(await runBookingTick(db, el27)).toMatchObject({ pausas: 0 });
  });
});
