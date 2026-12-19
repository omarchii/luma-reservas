import { and, eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { acuityImportBooking, acuityImportPackage, acuityImportRun, booking, classSession, reformer, student, waitlistEntry } from '@/db/schema';
import { fotoDeLaBase, type FotoBase } from '@/lib/acuity/foto';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { generateSessions } from '@/lib/booking/clock';
import { freeReformers, inBookingTx, loadPackages, lockStudentRow } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { getBookingRules } from '@/lib/booking/rules';
import { normalizePhone } from '@/lib/phone';
import { writeState } from '@/lib/system-state';
import { SISTEMA, at, idDeAlumna, makeSlots, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * La foto de la base del importador de Acuity (plan, T7 paso 1, y apéndice R: R11, R13, R18, R21, R24 y R25). Una sola
 * base para todo el archivo: el reloj creó las clases hasta el 2027-01-03 (`clases_hasta`); del 4 en adelante salen del
 * horario de siempre, sin `classId`. Todas las alumnas y correos son inventados.
 */

const AHORA = at('2026-12-28', '10:00');
const CORTE = '2026-12-30';
const HASTA = '2027-01-10';
const CLASES_HASTA = '2027-01-03';
const key = (fecha: string, hora: string) => at(fecha, hora).toISOString();

let db: Db;
let studio: Studio;
let ana: string; // guardada como ANA@ejemplo.mx, con Ilimitado y reserva el 31 a las 8
let anaIlimitado: string;
let anaAnulado: string;
let bea: string; // muestra tomada, con celular
let caro: string; // muestra anulada
let dani: string; // con una oferta en pie
let reformerOferta: string;
let foto: FotoBase;

async function alumnaCon(v: { email: string; name: string; lastName?: string; phone?: string; active?: boolean }): Promise<string> {
  const id = idDeAlumna();
  await db.insert(student).values({ id, lastName: '', ...v });
  return id;
}

const anular = (packageId: string, studentId: string) =>
  inBookingTx(db, async (tx) => {
    await lockStudentRow(tx, studentId);
    return anularPaqueteTx(tx, SISTEMA, { packageId, motivo: 'Prueba' }, AHORA);
  });

async function claseId(fecha: string, hora: string): Promise<string> {
  const [r] = await db.select({ id: classSession.id }).from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.startsAt, at(fecha, hora))));
  return r.id;
}

const tomar = () => fotoDeLaBase(db, ['ana@ejemplo.mx', ' Bea@Ejemplo.mx ', 'nadie@ejemplo.mx', 'dani@ejemplo.mx'], CORTE, HASTA, AHORA);

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  studio = await makeStudio(db);
  // Todos los días a las 8 y a las 9.
  await makeSlots(
    db,
    [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
      { weekday, startTime: '08:00', coachId: studio.coachId },
      { weekday, startTime: '09:00', coachId: studio.coachId },
    ]),
  );
  await generateSessions(db, AHORA, { hasta: CLASES_HASTA });
  await writeState(db, 'reservas.clases_hasta', CLASES_HASTA);

  ana = await alumnaCon({ email: 'ANA@ejemplo.mx', name: 'Ana' });
  anaIlimitado = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, AHORA);
  anaAnulado = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, AHORA);
  await anular(anaAnulado, ana);
  await book(db, SISTEMA, { studentId: ana, classId: await claseId('2026-12-31', '08:00') }, AHORA);
  // Una reserva cancelada no le ocupa la clase.
  const cancelada = await book(db, SISTEMA, { studentId: ana, classId: await claseId('2027-01-01', '09:00') }, AHORA);
  await db.update(booking).set({ status: 'cancelada', cancelledAt: AHORA }).where(eq(booking.id, cancelada.bookingId));

  bea = await alumnaCon({ email: 'bea@ejemplo.mx', name: 'José', lastName: 'Pérez  Núñez', phone: '+52 998 111 5530' });
  await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'muestra' }, AHORA);

  caro = await alumnaCon({ email: 'Caro.Lopez+luma@Gmail.com', name: 'Caro', phone: '+52 998 222 6640' });
  const muestraCaro = await grantPackage(db, SISTEMA, { studentId: caro, typeKey: 'muestra' }, AHORA);
  await anular(muestraCaro, caro);
  await db.update(student).set({ active: false }).where(eq(student.id, caro));

  dani = await alumnaCon({ email: 'dani@ejemplo.mx', name: 'Dani' });
  reformerOferta = studio.reformers[2].id;
  await db.insert(waitlistEntry).values({ classId: await claseId('2027-01-02', '08:00'), studentId: dani, status: 'ofrecida', reformerId: reformerOferta, offeredAt: AHORA, offerExpiresAt: at('2027-01-01', '08:00') });
  // Esperando sin oferta: no aparta nada.
  await db.insert(waitlistEntry).values({ classId: await claseId('2027-01-02', '09:00'), studentId: dani, status: 'esperando' });

  // Cancelada en LÜMA.
  await db.update(classSession).set({ status: 'cancelada', cancelledAt: AHORA }).where(eq(classSession.id, await claseId('2027-01-01', '08:00')));

  // Una corrida anterior: aplicada el 2 de enero a las 23:30 de Cancún (ya el 3 en UTC).
  const [{ id: run }] = await db
    .insert(acuityImportRun)
    .values({ planHash: 'hash-anterior', corte: '2026-12-29', exportAt: AHORA, appliedAt: at('2027-01-02', '23:30'), conteos: {} })
    .returning({ id: acuityImportRun.id });
  await db.insert(acuityImportPackage).values({ runId: run, packageId: anaIlimitado, code: 'P-9', product: 'Ilimitado', remaining: null, bookingsFromCut: 0, expectedBalance: 0, acuityExpiresOn: null });
  await db.insert(acuityImportBooking).values({ runId: run, acuityId: 'A-77', studentId: null, packageId: null, bookingId: null, outcome: 'no_entro', reason: 'sin_pago' });

  foto = await tomar();
});

describe('la foto de la base', () => {
  it('1. las clases dentro de clases_hasta salen con su classId, programada y los libres de freeReformers', async () => {
    const id = await claseId('2026-12-31', '08:00');
    const c = foto.clases.get(key('2026-12-31', '08:00'));
    expect(c).toEqual({
      key: key('2026-12-31', '08:00'),
      classId: id,
      fecha: '2026-12-31',
      hora: '08:00',
      startsAt: key('2026-12-31', '08:00'),
      coach: 'Gaby',
      programada: true,
      libres: (await freeReformers(db, id)).length,
    });
    expect(c!.libres).toBe(4); // la reserva de Ana
    expect(foto.clases.get(key('2026-12-31', '09:00'))!.libres).toBe(5);
    expect(foto.clasesHasta).toBe(CLASES_HASTA);
    // Antes del corte no sale nada.
    expect([...foto.clases.values()].every((x) => x.fecha >= CORTE && x.fecha <= HASTA)).toBe(true);
    expect(foto.clases.has(key('2026-12-29', '08:00'))).toBe(false);
  });

  it('2. una clase cancelada sale con programada = false', () => {
    const c = foto.clases.get(key('2027-01-01', '08:00'))!;
    expect(c.classId).not.toBeNull();
    expect(c.programada).toBe(false);
  });

  it('3. después de clases_hasta salen de horasPara, sin classId y con los reformers en uso', async () => {
    const c = foto.clases.get(key('2027-01-05', '08:00'));
    expect(c).toEqual({ key: key('2027-01-05', '08:00'), classId: null, fecha: '2027-01-05', hora: '08:00', startsAt: key('2027-01-05', '08:00'), coach: 'Gaby', programada: true, libres: 5 });
    expect(foto.clases.has(key(HASTA, '09:00'))).toBe(true);
    expect(foto.clases.has(key('2027-01-11', '08:00'))).toBe(false);
    // Del 30 al 10: 12 días, dos clases cada uno.
    expect(foto.clases.size).toBe(24);
    // Un reformer fuera de uso baja los libres de las que no existen.
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, studio.reformers[4].id));
    try {
      const otra = await tomar();
      expect(otra.clases.get(key('2027-01-05', '08:00'))!.libres).toBe(4);
      expect(otra.clases.get(key('2026-12-31', '09:00'))!.libres).toBe(4);
    } finally {
      await db.update(reformer).set({ inUse: true }).where(eq(reformer.id, studio.reformers[4].id));
    }
  });

  it('4. existentes encuentra ANA@ejemplo.mx al buscar ana@ejemplo.mx, y limpia el correo pedido', () => {
    expect(foto.existentes.get('ana@ejemplo.mx')).toEqual({ id: ana, active: true });
    expect(foto.existentes.get('bea@ejemplo.mx')).toEqual({ id: bea, active: true });
    expect(foto.existentes.has('nadie@ejemplo.mx')).toBe(false);
    // Solo los correos pedidos.
    expect(foto.existentes.has('caro.lopez+luma@gmail.com')).toBe(false);
  });

  it('5. ocupadas trae las clases donde una existente tiene reserva en pie (no las canceladas)', () => {
    expect(foto.ocupadas.get('ana@ejemplo.mx')).toEqual(new Set([key('2026-12-31', '08:00')]));
    expect(foto.ocupadas.get('bea@ejemplo.mx')).toEqual(new Set());
    expect(foto.ocupadas.has('nadie@ejemplo.mx')).toBe(false);
  });

  it('6. solo lee: corre dentro de una transacción de solo lectura', async () => {
    // Que la transacción de verdad no deje escribir.
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql`set transaction read only`);
        await tx.update(student).set({ name: 'Otra' }).where(eq(student.id, ana));
      }),
    ).rejects.toThrow();
    const leida = await db.transaction(async (tx) => {
      await tx.execute(sql`set transaction read only`);
      return fotoDeLaBase(tx, ['ana@ejemplo.mx'], CORTE, HASTA, AHORA);
    });
    expect(leida.existentes.get('ana@ejemplo.mx')).toEqual({ id: ana, active: true });
    expect(leida.clases.size).toBe(24);
  });

  it('ahora, tipos y reglas', async () => {
    expect(foto.ahora).toBe(AHORA.toISOString());
    expect(foto.tipos.map((t) => t.key)).toEqual(['muestra', '12', '3', 'ilimitado']);
    expect(foto.tipos.find((t) => t.key === 'ilimitado')).toMatchObject({ name: 'Ilimitado', classes: null, validityDays: 30, isTrial: false });
    expect(foto.tipos.find((t) => t.key === 'muestra')).toMatchObject({ classes: 1, isTrial: true });
    expect(foto.reglas).toEqual(await getBookingRules(db));
  });

  it('parecidas (R11): todas las cuentas de alumna, por id, con nombre canónico y Gmail', () => {
    const ids = [ana, bea, caro, dani].sort();
    expect(foto.parecidas.map((p) => p.id)).toEqual(ids);
    expect(foto.parecidas.find((p) => p.id === bea)).toEqual({ id: bea, email: 'bea@ejemplo.mx', phone: '+52 998 111 5530', nombreCanonico: 'jose perez nunez', gmail: 'bea@ejemplo.mx', active: true });
    expect(foto.parecidas.find((p) => p.id === caro)).toEqual({ id: caro, email: 'Caro.Lopez+luma@Gmail.com', phone: '+52 998 222 6640', nombreCanonico: 'caro', gmail: 'carolopez@gmail.com', active: false });
    expect(foto.parecidas.find((p) => p.id === ana)!.email).toBe('ANA@ejemplo.mx');
  });

  it('muestras (R13, R18): por correo limpio y por celular; la anulada no cuenta', () => {
    expect(foto.muestras.correos).toEqual(new Set(['bea@ejemplo.mx']));
    expect(foto.muestras.celulares).toEqual(new Set([normalizePhone('9981115530')!.display]));
    expect(foto.muestras.celulares.has(normalizePhone('+52 998 222 6640')!.display)).toBe(false);
  });

  it('apartadas (R25): la oferta en pie aparta su reformer, y freeReformers lo cuenta como ocupado', async () => {
    const k = key('2027-01-02', '08:00');
    expect(foto.apartadas).toEqual(new Map([[k, new Map([[dani, reformerOferta]])]]));
    expect(foto.clases.get(k)!.libres).toBe(4);
    expect(foto.clases.get(k)!.libres).toBe((await freeReformers(db, await claseId('2027-01-02', '08:00'))).length);
    expect(foto.clases.get(key('2027-01-02', '09:00'))!.libres).toBe(5);
  });

  it('codigosImportados e idsImportados (R24): con el día de Cancún de su corrida', () => {
    expect(foto.codigosImportados).toEqual(new Map([['P-9', '2027-01-02']]));
    expect(foto.idsImportados).toEqual(new Map([['A-77', '2027-01-02']]));
  });

  it('paquetesLuma (R21) y usadasDia: los de una existente, sin anulados, y lo que ya usa cada día', async () => {
    const paquetes = foto.paquetesLuma.get('ana@ejemplo.mx')!;
    expect(paquetes).toEqual(await loadPackages(db, ana));
    expect(paquetes.map((p) => p.id)).toEqual([anaIlimitado]);
    expect(foto.paquetesLuma.get('bea@ejemplo.mx')!.length).toBe(1);
    expect(foto.paquetesLuma.has('nadie@ejemplo.mx')).toBe(false);
    expect(foto.usadasDia.get('ana@ejemplo.mx')).toEqual(new Map([['2026-12-31', { [anaIlimitado]: 1 }]]));
    expect(foto.usadasDia.get('bea@ejemplo.mx')).toEqual(new Map());
  });
});
