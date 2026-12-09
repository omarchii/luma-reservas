import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { pedirPausa } from '@/lib/alumna/congelar';
import { loadMisClases, paqueteActual, paquetesVigentes } from '@/lib/alumna/mis-clases';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { markAttendance } from '@/lib/booking/attendance';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import type { PackageView } from '@/lib/booking/decide';
import { resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { setting } from '@/db/schema';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-01', expiresOn: '2026-12-15', balance: 3, pauses: [], followsId: null, validityDays: 44, ...o });

describe('sus paquetes vigentes: primero los que sirven hoy, luego la regla 1 (lectura 6)', () => {
  it('primero los que tienen clases, del que vence primero; después los que ya no tienen; los vencidos no', () => {
    const lista = [p({ id: 'vacio', balance: 0, expiresOn: '2026-12-01' }), p({ id: 'largo', expiresOn: '2026-12-20' }), p({ id: 'corto', expiresOn: '2026-12-10' }), p({ id: 'viejo', expiresOn: '2026-11-20' })];
    expect(paquetesVigentes(lista, '2026-11-23').map((x) => x.id)).toEqual(['corto', 'largo', 'vacio']);
  });

  it('el que está usando es el primero', () => {
    expect(paqueteActual([p({ id: 'largo', expiresOn: '2026-12-20' }), p({ id: 'corto', expiresOn: '2026-12-10' })], '2026-11-23')?.id).toBe('corto');
    expect(paqueteActual([p({ id: 'vacio', balance: 0, expiresOn: '2026-12-01' }), p({ id: 'bueno' })], '2026-11-23')?.id).toBe('bueno');
    expect(paqueteActual([p({ id: 'ilimitado', classes: null, balance: 0 })], '2026-11-23')?.id).toBe('ilimitado');
  });

  it('si ninguno tiene clases, el vigente que vence primero; si no hay vigente, ninguno', () => {
    expect(paqueteActual([p({ id: 'x', balance: 0, expiresOn: '2026-12-20' }), p({ id: 'y', balance: 0, expiresOn: '2026-12-01' })], '2026-11-23')?.id).toBe('y');
    expect(paqueteActual([p({ expiresOn: '2026-11-20' })], '2026-11-23')).toBeNull();
    expect(paqueteActual([], '2026-11-23')).toBeNull();
  });

  it('uno que vence hoy todavía cuenta (los dos días cuentan)', () => {
    expect(paqueteActual([p({ id: 'hoy', expiresOn: '2026-11-23' })], '2026-11-23')?.id).toBe('hoy');
  });

  it('el que todavía no empieza va después del que sirve hoy, aunque venza antes', () => {
    const a = p({ id: 'A', classes: 10, balance: 10, startsOn: '2026-11-20', expiresOn: '2027-01-31' });
    const b = p({ id: 'B', classes: 4, balance: 4, startsOn: '2026-12-20', expiresOn: '2027-01-20' });
    expect(paquetesVigentes([b, a], '2026-12-05').map((x) => x.id)).toEqual(['A', 'B']);
    expect(paqueteActual([b, a], '2026-12-05')?.id).toBe('A');
  });

  it('el que hoy está en pausa va después del que sirve hoy, aunque venza antes', () => {
    const a = p({ id: 'A', expiresOn: '2027-01-31' });
    const b = p({ id: 'B', expiresOn: '2027-01-20', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] });
    expect(paquetesVigentes([b, a], '2026-12-05').map((x) => x.id)).toEqual(['A', 'B']);
    // Al otro día de su pausa vuelve a servir y, como vence antes, va primero.
    expect(paquetesVigentes([a, b], '2026-12-11').map((x) => x.id)).toEqual(['B', 'A']);
  });

  it('si ninguno sirve hoy, el orden de siempre: el que vence primero', () => {
    const a = p({ id: 'A', startsOn: '2026-12-20', expiresOn: '2027-01-31' });
    const b = p({ id: 'B', startsOn: '2026-12-15', expiresOn: '2027-01-20', pauses: [] });
    const c = p({ id: 'C', expiresOn: '2027-01-10', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] });
    expect(paquetesVigentes([a, b, c], '2026-12-05').map((x) => x.id)).toEqual(['C', 'B', 'A']);
  });

  it('los que ya no tienen clases siguen al final aunque sirvan hoy', () => {
    const vacio = p({ id: 'vacio', balance: 0, expiresOn: '2027-01-05' });
    const despues = p({ id: 'despues', startsOn: '2026-12-20', expiresOn: '2027-01-20' });
    const vacioDespues = p({ id: 'vacioDespues', balance: 0, startsOn: '2026-12-20', expiresOn: '2026-12-31' });
    expect(paquetesVigentes([vacioDespues, vacio, despues], '2026-12-05').map((x) => x.id)).toEqual(['despues', 'vacio', 'vacioDespues']);
  });
});

describe('Mis clases', () => {
  let db: Db;
  let studio: Studio;
  let sofia: string;
  let pkg: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
    pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  });

  it('sin clases reservadas: su paquete, su camino en cero y lo que pide la ventana de cancelar', async () => {
    expect(await loadMisClases(db, sofia, NOW)).toMatchObject({
      proximas: [],
      paquetes: [{ id: pkg, name: '12 clases', classes: 12, quedan: 12, expiresOn: '2026-12-23', pausa: null, pausaUsada: null, puedeCongelar: true }],
      sinPaquete: null,
      reglas: { cancelarHoras: 6 },
      camino: { tomadas: 0, siguiente: 1, faltan: 1 },
    });
  });

  it('sin paquete vigente: dice si nunca tuvo o si se le venció', async () => {
    const nora = await makeStudent(db, 'Nora');
    expect(await loadMisClases(db, nora, NOW)).toMatchObject({ paquetes: [], sinPaquete: 'nunca' });
    const ana = await makeStudent(db, 'Ana');
    // Del 1 al 31 de octubre.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-01' }, NOW);
    expect(await loadMisClases(db, ana, NOW)).toMatchObject({ paquetes: [], sinPaquete: 'vencido' });
  });

  it('con dos paquetes vigentes, cada uno con su saldo y el estado de su pausa (lectura 6)', async () => {
    // Uno de 3 que empezó antes (vence el 10 dic) y el de 12 (vence el 23 dic). Pide congelar el de 12: también se ve.
    const chico = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-12-15', toDate: '2026-12-20', reason: 'viaje' }, NOW);
    const m = await loadMisClases(db, sofia, NOW);
    expect(m.paquetes.map((x) => [x.id, x.quedan, x.pausa?.estado ?? null, x.puedeCongelar])).toEqual([
      [chico, 3, null, true],
      [pkg, 12, 'revision', false],
    ]);
  });

  it('sus próximas, en orden, sin las canceladas ni las de otras', async () => {
    const manana = await makeClass(db, studio, '2026-11-24', '07:00');
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const cancelo = await makeClass(db, studio, '2026-11-25', '07:00');
    const elEstudio = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: manana }, NOW);
    const b = await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    const c = await book(db, alumna(sofia), { studentId: sofia, classId: cancelo }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: c.bookingId }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: elEstudio }, NOW);
    await cancelClass(db, SISTEMA, { classId: elEstudio }, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: hoy }, NOW);

    const m = await loadMisClases(db, sofia, NOW);
    expect(m.proximas.map((x) => [x.date, x.time])).toEqual([
      ['2026-11-23', '18:00'],
      ['2026-11-24', '07:00'],
    ]);
    expect(m.proximas[0]).toMatchObject({ bookingId: b.bookingId, classId: hoy, duration: 50, coachId: studio.coachId, coachName: 'Gaby', reformer: b.reformerNumber });
    expect(m.paquetes[0].quedan).toBe(10);
  });

  it('qué puede hacer con cada una, según la hora', async () => {
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW);
    const en = async (time: string) => (await loadMisClases(db, sofia, at('2026-11-23', time))).proximas[0];
    expect((await en('10:00')).cambiaHasta).toEqual(at('2026-11-23', '12:00'));
    expect((await en('12:00')).puede).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' });
    // Tarde: el lugar sí se cambia hasta que empieza (lectura 4).
    expect((await en('12:01')).puede).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' });
    // Ya empezó: sigue en la lista, sin nada que hacer.
    expect((await en('18:10')).puede).toEqual({ cambiarLugar: false, cambiarClase: false, cancelar: null });
    // Ya terminó: ya no es próxima.
    expect(await en('18:50')).toBeUndefined();
  });

  it('marcada como que llegó, ya no se le ofrece cancelar; cambiar de clase, solo si el estudio la movió (decisión del 2026-12-08)', async () => {
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const bookingId = (await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW)).bookingId;
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    const en = async (time: string) => (await loadMisClases(db, sofia, at('2026-11-23', time))).proximas[0].puede;
    const llego = async (time: string) => (await loadMisClases(db, sofia, at('2026-11-23', time))).proximas[0].llego;
    expect(await llego('17:39')).toBe(false);
    await markAttendance(db, equipo, { bookingId, mark: 'llego' }, at('2026-11-23', '17:40'));
    expect(await en('17:45')).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: null });
    // `llego`: «Tu clase» dice por qué ya no se cancela (no las horas).
    expect(await llego('17:45')).toBe(true);
    // Desmarcada, vuelve a ofrecerse (y es tarde).
    await markAttendance(db, equipo, { bookingId, mark: 'sin_marcar' }, at('2026-11-23', '17:46'));
    expect(await en('17:47')).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' });
    // El estudio la mueve y se vuelve a marcar a la hora nueva: cambiar de clase sigue (sin costo), cancelar no.
    await moveClass(db, SISTEMA, { classId: hoy, time: '19:00' }, at('2026-11-23', '17:50'));
    await markAttendance(db, equipo, { bookingId, mark: 'llego' }, at('2026-11-23', '18:40'));
    expect(await en('18:45')).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: null });
  });

  it('marcada como que llegó y todavía a tiempo (cancelar sin costo hasta que empiece): cambiar de clase solo si el estudio la movió', async () => {
    const reglas = { ...DEFAULT_BOOKING_RULES, cancelarHoras: 0 };
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: reglas }).onConflictDoUpdate({ target: setting.key, set: { value: reglas } });
    const hoy = await makeClass(db, studio, '2026-11-23', '18:00');
    const bookingId = (await book(db, alumna(sofia), { studentId: sofia, classId: hoy }, NOW)).bookingId;
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    const en = async (time: string) => (await loadMisClases(db, sofia, at('2026-11-23', time))).proximas[0].puede;
    expect(await en('17:39')).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' });
    await markAttendance(db, equipo, { bookingId, mark: 'llego' }, at('2026-11-23', '17:40'));
    expect(await en('17:45')).toEqual({ cambiarLugar: true, cambiarClase: false, cancelar: null });
    await moveClass(db, SISTEMA, { classId: hoy, time: '19:00' }, at('2026-11-23', '17:50'));
    await markAttendance(db, equipo, { bookingId, mark: 'llego' }, at('2026-11-23', '18:40'));
    expect(await en('18:45')).toEqual({ cambiarLugar: true, cambiarClase: true, cancelar: null });
  });

  it('con una solicitud en revisión, su paquete lo dice y ya no ofrece congelar', async () => {
    await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-11-26', toDate: '2026-12-02', reason: 'viaje' }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0]).toMatchObject({ pausa: { estado: 'revision', venceria: '2026-12-30' }, puedeCongelar: false });
  });

  it('con una pausa aceptada ya no puede pedir otra (una por paquete, H1)', async () => {
    const r = await pedirPausa(db, sofia, { packageId: pkg, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0]).toMatchObject({
      pausa: { estado: 'pausa', sigue: '2026-12-06' },
      pausaUsada: { from: '2026-12-01', to: '2026-12-05', quitada: false },
      puedeCongelar: false,
    });
  });

  it('lo que piden los textos: el ajuste del Ilimitado y el aviso de vencer', async () => {
    expect((await loadMisClases(db, sofia, NOW)).reglas).toEqual({ cancelarHoras: 6, ilimitadoTardeGastaDia: true, venceAvisoDias: 5, ilimitadoPorDia: 1, abreDias: 7 });
  });

  it('por vencer: los días que le quedan si vence dentro del aviso; si no, null (H4)', async () => {
    // El de Sofía vence el 23 de diciembre: lejos.
    expect((await loadMisClases(db, sofia, NOW)).paquetes[0].porVencer).toBeNull();
    const ana = await makeStudent(db, 'Ana');
    // Del 27 de octubre al 26 de noviembre: le quedan 3 días.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    expect((await loadMisClases(db, ana, NOW)).paquetes[0].porVencer).toBe(3);
    expect((await loadMisClases(db, ana, at('2026-11-26', '10:00'))).paquetes[0].porVencer).toBe(0);
  });

  it('se le venció: el día que venció el último (H4)', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-09-01' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-01' }, NOW);
    expect(await loadMisClases(db, ana, NOW)).toMatchObject({ sinPaquete: 'vencido', vencio: '2026-10-31' });
    expect((await loadMisClases(db, sofia, NOW)).vencio).toBeNull();
    const nora = await makeStudent(db, 'Nora');
    expect((await loadMisClases(db, nora, NOW)).vencio).toBeNull();
  });

  it('cada clase dice si es del Ilimitado (la ventana de cancelar cambia, H9)', async () => {
    const cls = await makeClass(db, studio, '2026-11-25', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect((await loadMisClases(db, sofia, NOW)).proximas[0].ilimitado).toBe(false);
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    expect((await loadMisClases(db, vero, NOW)).proximas[0].ilimitado).toBe(true);
  });

  it('con uno en fila detrás, el de adelante no dice que vence (como los avisos `paqueteVence`)', async () => {
    const ana = await makeStudent(db, 'Ana');
    // Del 27 de octubre al 26 de noviembre: le quedan 3 días, pero el segundo espera en fila detrás de él.
    const a = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const { paquetes } = await loadMisClases(db, ana, NOW);
    expect(paquetes.find((p) => p.id === a)?.porVencer).toBeNull();
    expect(paquetes.find((p) => p.id !== a)?.enFila).toBe(true);
  });

  it('por vencer: sin clases que le queden no se avisa (como el aviso `paqueteVence`, regla 13); el Ilimitado sí', async () => {
    const ana = await makeStudent(db, 'Ana');
    // Del 27 de octubre al 26 de noviembre, de 3 clases: las reserva las tres.
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3', startsOn: '2026-10-27' }, NOW);
    for (const d of ['2026-11-24', '2026-11-25']) await book(db, alumna(ana), { studentId: ana, classId: await makeClass(db, studio, d, '18:00') }, NOW);
    expect((await loadMisClases(db, ana, NOW)).paquetes[0].porVencer).toBe(3);
    await book(db, alumna(ana), { studentId: ana, classId: await makeClass(db, studio, '2026-11-26', '18:00') }, NOW);
    expect((await loadMisClases(db, ana, NOW)).paquetes[0]).toMatchObject({ quedan: 0, porVencer: null });
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado', startsOn: '2026-10-27' }, NOW);
    expect((await loadMisClases(db, vero, NOW)).paquetes[0].porVencer).toBe(3);
  });
});
