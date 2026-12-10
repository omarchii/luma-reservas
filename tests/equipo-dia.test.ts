import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, setting, studentHealth, teamMember, waitlistEntry } from '@/db/schema';
import * as healthModule from '@/lib/alumna/health';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import * as coreModule from '@/lib/booking/core';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { cancelarClase, cerrarDia } from '@/lib/equipo/clases';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { memoryStorage } from '@/lib/photos/storage';
import { permisosDeSoporte } from '@/lib/permissions/reparto';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let ocho: string;
let nueve: string;
let llena: Filled[];
const NOW = at('2026-11-25', '07:00');
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ocho = await makeClass(db, studio, '2026-11-25', '08:00');
  nueve = await makeClass(db, studio, '2026-11-25', '09:00');
  llena = await fillClass(db, ocho, at('2026-11-23', '10:00'));
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Otra ficha de coach (Ross), sin cuenta ligada. */
const otraCoach = async () => (await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id }))[0].id;
/** Lo de salud de `llena[0]`: lesión, embarazo no y contacto, con el permiso en pie. */
const saludDeLaPrimera = () =>
  db.insert(studentHealth).values({ studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' });

describe('el día para el equipo', () => {
  it('Recepción ve las dos clases con sus lugares; sin salud', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const dia = await diaParaEquipo(db, recepcion, '2026-11-25', NOW, { storage });
    expect(dia.map((c) => [c.time, c.ocupados, c.lugares.length])).toEqual([['08:00', 5, 5], ['09:00', 0, 5]]);
    expect(dia[0].lugares[0].reserva?.salud).toBeNull();
    expect(dia[0].acceso).toMatchObject({ ver: true, reservar: true, cancelar: false, mover: false, cambiarCoach: false, salud: false });
  });

  it('una coach sin ficha ligada no ve nada; la de la clase ve las suyas', async () => {
    expect(await diaParaEquipo(db, await makeEquipo(db, 'coach'), '2026-11-25', NOW, { storage })).toEqual([]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await diaParaEquipo(db, jose, '2026-11-25', NOW, { storage })).toHaveLength(2);
  });

  it('marca «sin clases» a quien no le queda ninguna después de esta, y «vence ese día»', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, at('2026-10-26', '10:00')); // empieza el 26 oct + 30 días (`addDays`): vence el 25 nov
    await book(db, alumna(ana), { studentId: ana, classId: nueve }, at('2026-11-24', '10:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const [, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    const suya = n.lugares.find((l) => l.reserva?.alumna.id === ana)!.reserva!;
    expect(suya.marcas).toEqual({ sinClases: true, venceEseDia: true });
    expect(llena.length).toBe(5);
    const [o] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.lugares[0].reserva!.marcas).toEqual({ sinClases: false, venceEseDia: false });
  });

  it('con `sinMarcas` (el Inicio) no hay marcas, aunque esta clase le gaste la última', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, at('2026-10-26', '10:00'));
    await book(db, alumna(ana), { studentId: ana, classId: nueve }, at('2026-11-24', '10:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const suya = async (opts: { sinMarcas?: boolean }) =>
      (await diaParaEquipo(db, gerencia, '2026-11-25', NOW, opts))[1].lugares.find((l) => l.reserva?.alumna.id === ana)!.reserva!;
    const leePaquetes = vi.spyOn(coreModule, 'loadPackages');
    expect((await suya({})).marcas.sinClases).toBe(true);
    expect(leePaquetes.mock.calls.length).toBeGreaterThan(0);
    leePaquetes.mockClear();
    expect((await suya({ sinMarcas: true })).marcas).toEqual({ sinClases: false, venceEseDia: false });
    expect(leePaquetes).not.toHaveBeenCalled();
  });
});

describe('una clase para el equipo', () => {
  it('lo de salud: la coach de la clase y Gerencia; lesión y embarazo con permiso; el contacto, aunque lo haya retirado', async () => {
    const [a, b, c3, d] = llena;
    await db.insert(studentHealth).values([
      { studentId: a.studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' },
      // Retiró el permiso, sin contacto: nada.
      { studentId: b.studentId, hasInjury: true, injury: 'Hombro', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Retiró el permiso, con contacto: solo el contacto (decisión 7).
      { studentId: c3.studentId, hasInjury: true, injury: 'Espalda', pregnant: true, emergencyName: 'Rosa', emergencyPhone: '998 111 0000', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW },
      // Con permiso y todo en «No»: nada que enseñar.
      { studentId: d.studentId, hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consentAt: NOW, consentVersion: '1' },
    ]);
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const c = await claseParaEquipo(db, jose, ocho, NOW, { storage });
    const de = (id: string) => c.lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.salud;
    expect(de(a.studentId)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } });
    expect(de(b.studentId)).toBeNull();
    expect(de(c3.studentId)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Rosa', telefono: '998 111 0000' } });
    expect(de(d.studentId)).toBeNull();
    expect(de(llena[4].studentId)).toBeNull(); // nunca la llenó
    const gerencia = await makeEquipo(db, 'duena');
    expect((await claseParaEquipo(db, gerencia, ocho, NOW, { storage })).lugares.find((l) => l.reserva?.alumna.id === a.studentId)!.reserva!.salud).not.toBeNull();
    const recepcion = await makeEquipo(db, 'recepcion');
    expect((await claseParaEquipo(db, recepcion, ocho, NOW, { storage })).lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('el día (la vista corta) nunca trae lo de salud, ni a Gerencia', async () => {
    await db.insert(studentHealth).values({ studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: NOW, consentVersion: '1' });
    const [o] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    expect(o.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('trae la fila en su orden, la nota y la hora original si se movió', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: ocho }, at('2026-11-24', '10:00'));
    await db.update(classSession).set({ staffNote: 'Ana viene lesionada', movedFrom: at('2026-11-25', '07:00'), movedAt: NOW }).where(eq(classSession.id, ocho));
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), ocho, NOW, { storage });
    expect(c.fila.map((f) => [f.alumna.name, f.status])).toEqual([['Sofía', 'esperando']]);
    expect(c).toMatchObject({ nota: 'Ana viene lesionada', movidaDe: '07:00' });
  });

  it('una clase que no puede ver no existe para ella', async () => {
    await expect(claseParaEquipo(db, await makeEquipo(db, 'coach'), ocho, NOW, { storage })).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('lo de salud, sin huecos', () => {
  it('una coach con «Ver todas las clases» y «salud en sus clases» abre la de otra: sin salud y sin leerla', async () => {
    await saludDeLaPrimera();
    const ross = await makeEquipo(db, 'coach', { coachId: await otraCoach(), permissions: ['clases.ver_todas', 'clases.ver_propias', 'salud.ver_propias'] });
    const lee = vi.spyOn(healthModule, 'getHealthMany');
    const c = await claseParaEquipo(db, ross, ocho, NOW, { storage });
    expect(c.acceso).toMatchObject({ ver: true, esSuya: false, salud: false });
    expect(c.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
    // Se cuentan las llamadas (no `toHaveBeenCalled`): si falla, el mensaje no vuelca la base que va en los argumentos.
    expect(lee.mock.calls.length).toBe(0);
    // El espía sí ve la lectura cuando hay permiso (si no, la prueba de arriba no diría nada).
    await claseParaEquipo(db, await makeEquipo(db, 'duena'), ocho, NOW, { storage });
    expect(lee.mock.calls.length).toBe(1);
  });

  it('Soporte ve la clase, nunca lo de salud', async () => {
    await saludDeLaPrimera();
    const soporte = await makeEquipo(db, 'duena', { permissions: permisosDeSoporte() });
    const c = await claseParaEquipo(db, soporte, ocho, NOW, { storage });
    expect(c.ocupados).toBe(5);
    expect(c.acceso.salud).toBe(false);
    expect(c.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
  });

  it('con la coach cambiada ese día, la anterior ya no la ve y la nueva sí, con la salud', async () => {
    await saludDeLaPrimera();
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const rossId = await otraCoach();
    const ross = await makeEquipo(db, 'coach', { coachId: rossId });
    await db.update(classSession).set({ coachId: rossId }).where(eq(classSession.id, ocho));
    await expect(claseParaEquipo(db, jose, ocho, NOW, { storage })).rejects.toThrow('No encontramos esa clase.');
    const c = await claseParaEquipo(db, ross, ocho, NOW, { storage });
    expect(c.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.salud).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Luis', telefono: '998 000 0000' } });
  });

  it('una coach quitada del equipo ya no ve su clase', async () => {
    await db.update(teamMember).set({ removedAt: NOW }).where(eq(teamMember.id, studio.coachId));
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(claseParaEquipo(db, jose, ocho, NOW, { storage })).rejects.toThrow('No encontramos esa clase.');
  });

  it('Gerencia, con una alumna que retiró el permiso y dejó contacto: solo el contacto', async () => {
    await db.insert(studentHealth).values({ studentId: llena[1].studentId, hasInjury: true, injury: 'Espalda', pregnant: true, emergencyName: 'Rosa', emergencyPhone: '998 111 0000', consentAt: NOW, consentVersion: '1', consentWithdrawnAt: NOW });
    const c = await claseParaEquipo(db, await makeEquipo(db, 'duena'), ocho, NOW, { storage });
    expect(c.lugares.find((l) => l.reserva?.alumna.id === llena[1].studentId)!.reserva!.salud).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Rosa', telefono: '998 111 0000' } });
  });
});

describe('las marcas, con fila, Ilimitado y pausa', () => {
  /** Le da un paquete de 3 y otro detrás en fila; gasta los 3 (el último, en la de las 9:00 del 25). */
  const conFila = async (nombre: string, detras: string) => {
    const id = await makeStudent(db, nombre);
    const cuando = at('2026-11-20', '10:00');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '3' }, cuando);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: detras }, cuando);
    for (const [fecha, hora] of [['2026-11-21', '10:00'], ['2026-11-22', '10:00']]) {
      const otra = await makeClass(db, studio, fecha, hora);
      await book(db, alumna(id), { studentId: id, classId: otra }, cuando);
    }
    await book(db, alumna(id), { studentId: id, classId: nueve }, cuando);
    return id;
  };
  const marcasDe = async (id: string) => {
    const [, n] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    return n.lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.marcas;
  };

  it('un Ilimitado en fila detrás de un paquete gastado: no es «sin clases»', async () => {
    expect(await marcasDe(await conFila('Ana', 'ilimitado'))).toEqual({ sinClases: false, venceEseDia: false });
  });

  it('un paquete de clases en fila: no es «sin clases»', async () => {
    expect(await marcasDe(await conFila('Bea', '12'))).toEqual({ sinClases: false, venceEseDia: false });
  });

  it('un Ilimitado vigente: no es «sin clases»', async () => {
    const id = await makeStudent(db, 'Caro');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado' }, at('2026-11-20', '10:00'));
    await book(db, alumna(id), { studentId: id, classId: nueve }, at('2026-11-24', '10:00'));
    expect(await marcasDe(id)).toEqual({ sinClases: false, venceEseDia: false });
  });

  it('con una pausa aceptada, «vence ese día» mira la fecha ya alargada', async () => {
    const id = await makeStudent(db, 'Dani');
    // Empieza el 23 oct y vencía el 22 nov; la pausa del 2 al 4 nov (3 días) lo pasa al 25 nov.
    const pkg = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-10-23', '10:00'));
    const r = await requestFreeze(db, alumna(id), { studentId: id, packageId: pkg, fromDate: '2026-11-02', toDate: '2026-11-04', reason: 'viaje' }, at('2026-11-01', '10:00'));
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, at('2026-11-01', '11:00'));
    await book(db, alumna(id), { studentId: id, classId: nueve }, at('2026-11-24', '10:00'));
    expect(await marcasDe(id)).toEqual({ sinClases: false, venceEseDia: true });
  });

  it('«vence ese día» no sale si ya tiene otro paquete detrás, como en su app (`haySiguiente`; casos de Fable del panel, 8)', async () => {
    const id = await makeStudent(db, 'Eli');
    // Empieza el 26 oct y vence el 25 nov, el día de la clase; el segundo espera en fila detrás.
    const pkg = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-10-26', '10:00'));
    await book(db, alumna(id), { studentId: id, classId: nueve }, at('2026-11-24', '10:00'));
    const sinOtro = await marcasDe(id);
    expect(sinOtro.venceEseDia).toBe(true);
    const otro = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-11-24', '11:00'));
    expect(otro).not.toBe(pkg);
    expect(await marcasDe(id)).toEqual({ sinClases: false, venceEseDia: false });
  });
});

describe('una sola marca (decisión del usuario, 2026-12-06; casos de Fable del panel, 7)', () => {
  const marcasEn = async (classId: string, id: string, now = NOW) =>
    (await claseParaEquipo(db, await makeEquipo(db, 'duena'), classId, now, { storage })).lugares.find((l) => l.reserva?.alumna.id === id)!.reserva!.marcas;

  it('paquete de 3 con tres reservas en tres días: «sin clases» sale solo en la tercera', async () => {
    const id = await makeStudent(db, 'Fer');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '3' }, at('2026-11-20', '10:00'));
    const clases = [nueve, await makeClass(db, studio, '2026-11-26', '09:00'), await makeClass(db, studio, '2026-11-27', '09:00')];
    for (const c of clases) await book(db, alumna(id), { studentId: id, classId: c }, at('2026-11-21', '10:00'));
    expect((await Promise.all(clases.map((c) => marcasEn(c, id)))).map((m) => m.sinClases)).toEqual([false, false, true]);
  });

  it('en una clase que ya terminó no sale ninguna', async () => {
    const id = await makeStudent(db, 'Gina');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'muestra' }, at('2026-10-26', '10:00')); // vence el 25 nov
    await book(db, alumna(id), { studentId: id, classId: nueve }, at('2026-11-24', '10:00'));
    expect(await marcasEn(nueve, id)).toEqual({ sinClases: true, venceEseDia: true });
    // Ya terminó (sin que el reloj la cierre todavía) y al día siguiente: sin marcas.
    expect(await marcasEn(nueve, id, at('2026-11-25', '09:55'))).toEqual({ sinClases: false, venceEseDia: false });
    expect(await marcasEn(nueve, id, at('2026-11-26', '08:00'))).toEqual({ sinClases: false, venceEseDia: false });
  });
});

describe('los lugares de cada clase', () => {
  it('un reformer fuera de uso sale solo en la clase donde está reservado', async () => {
    const fuera = llena[4].reformerId;
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, fuera));
    const [o, n] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW, { storage });
    expect(o.lugares.map((l) => l.reformer.id)).toContain(fuera);
    expect(o.lugares.find((l) => l.reformer.id === fuera)!.reserva?.alumna.id).toBe(llena[4].studentId);
    expect(n.lugares.map((l) => l.reformer.id)).not.toContain(fuera);
    expect(n.lugares).toHaveLength(4);
  });

  it('una oferta vencida que el reloj aún no barre no aparta ni sale ofrecida; la que sigue en pie, sí', async () => {
    const vencida = await makeStudent(db, 'Vencida');
    const enPie = await makeStudent(db, 'En pie');
    const [r1, r2] = studio.reformers;
    await db.insert(waitlistEntry).values([
      { classId: nueve, studentId: vencida, status: 'ofrecida', reformerId: r1.id, offeredAt: NOW, offerExpiresAt: new Date(NOW.getTime() - 60_000) },
      { classId: nueve, studentId: enPie, status: 'ofrecida', reformerId: r2.id, offeredAt: NOW, offerExpiresAt: new Date(NOW.getTime() + 10 * 60_000) },
    ]);
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), nueve, NOW, { storage });
    expect(c.lugares.find((l) => l.reformer.id === r1.id)!.apartado).toBe(false);
    expect(c.lugares.find((l) => l.reformer.id === r2.id)!.apartado).toBe(true);
    expect(c.fila.map((f) => [f.alumna.name, f.status])).toEqual([['En pie', 'ofrecida']]);
    const [, n] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-11-25', NOW, { storage });
    expect(n.lugares.filter((l) => l.apartado).map((l) => l.reformer.id)).toEqual([r2.id]);
  });
});

describe('salud solo en clases recientes (decisión del usuario, 2026-12-06)', () => {
  const salud = (c: Awaited<ReturnType<typeof claseParaEquipo>>) => c.lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.salud;

  it('la coach la ve hasta 2 días después de la clase; a los 3, la clase sí y la salud no (sin leerla); Gerencia siempre', async () => {
    await saludDeLaPrimera();
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(salud(await claseParaEquipo(db, jose, ocho, at('2026-11-27', '23:59'), { storage }))).not.toBeNull();
    const leer = vi.spyOn(healthModule, 'getHealthMany');
    const tarde = await claseParaEquipo(db, jose, ocho, at('2026-11-28', '00:00'), { storage });
    expect(tarde.acceso).toMatchObject({ ver: true, salud: false });
    expect(tarde.lugares.every((l) => !l.reserva || l.reserva.salud === null)).toBe(true);
    expect(leer).not.toHaveBeenCalled();
    expect(salud(await claseParaEquipo(db, await makeEquipo(db, 'duena'), ocho, at('2026-12-20', '10:00'), { storage }))).not.toBeNull();
  });

  it('la ventana cambia con el ajuste', async () => {
    await saludDeLaPrimera();
    const jose = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, saludDiasAtras: 0 } });
    expect(salud(await claseParaEquipo(db, jose, ocho, at('2026-11-25', '23:00'), { storage }))).not.toBeNull();
    expect(salud(await claseParaEquipo(db, jose, ocho, at('2026-11-26', '08:00'), { storage }))).toBeNull();
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, saludDiasAtras: 10 } });
    expect(salud(await claseParaEquipo(db, jose, ocho, at('2026-12-05', '08:00'), { storage }))).not.toBeNull();
  });
});

describe('quién canceló y cómo (spec 11; plan de Hoy y Clases, B1)', () => {
  it('una clase cancelada sola dice «clase» y quién la canceló; las demás, null; igual en la clase abierta', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await cancelarClase(db, gerencia, { classId: nueve }, NOW);
    const [o, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.cancelada).toBeNull();
    expect(n.cancelada).toEqual({ origen: 'clase', por: gerencia.name });
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).cancelada).toEqual({ origen: 'clase', por: gerencia.name });
  });

  it('cerrar la tarde deja «tarde» en sus clases y no toca la mañana', async () => {
    const seis = await makeClass(db, studio, '2026-11-25', '18:00');
    const gerencia = await makeEquipo(db, 'duena');
    await cerrarDia(db, gerencia, { date: '2026-11-25', parte: 'tarde' }, NOW);
    const dia = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(dia.find((c) => c.id === seis)!.cancelada).toEqual({ origen: 'tarde', por: gerencia.name });
    expect(dia.find((c) => c.id === nueve)!.cancelada).toBeNull();
  });

  it('una cancelada de antes de la 0023 (sin origen ni quién) cuenta como cancelada sola y sin nombre', async () => {
    await db.update(classSession).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(classSession.id, nueve));
    const [, n] = await diaParaEquipo(db, await makeEquipo(db, 'duena'), '2026-11-25', NOW, { storage });
    expect(n.cancelada).toEqual({ origen: 'clase', por: null });
  });

  it('si la canceló Soporte, sale sin nombre (Soporte no se enseña al estudio)', async () => {
    const gerencia = await makeEquipo(db, 'duena'); // antes: llena la tabla `permission`
    const soporte = await makeMember(db, { support: true });
    await cancelClass(db, { kind: 'equipo', id: soporte.id }, { classId: nueve }, NOW);
    const [, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(n.cancelada).toEqual({ origen: 'clase', por: null });
  });
});

// Revisión de B8-B9, n.º 2: «Su lugar pasa a …, primera en espera.» solo es verdad si el lugar va por turnos (`modoEspera`).
describe('si el lugar que se libera pasa a la primera de la fila (regla 7; plan de Hoy y Clases, B8)', () => {
  it('por turnos mientras falten más de `esperaDejaDeOfrecerMinutos` (60); después, o sin turnos, no', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    // NOW es 07:00: a la de las 8:00 le faltan 60 min (no más de 60) y a la de las 9:00, 120.
    const [o, n] = await diaParaEquipo(db, gerencia, '2026-11-25', NOW, { storage });
    expect(o.ofreceLugar).toBe(false);
    expect(n.ofreceLugar).toBe(true);
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).ofreceLugar).toBe(true);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } });
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).ofreceLugar).toBe(false);
  });

  it('con la reserva ya cerrada no se ofrece, aunque falte más de `esperaDejaDeOfrecerMinutos`', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    // A la de las 9:00 le faltan 2 h: con el cierre a las 3 h ya nadie toma lugar (como `offerFreePlaces`).
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 180 } });
    expect((await claseParaEquipo(db, gerencia, nueve, NOW, { storage })).ofreceLugar).toBe(false);
  });
});
