import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, student, studentPackage } from '@/db/schema';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { hasTakenClass } from '@/lib/alumna/precios';
import { markNoClassesNotice, noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { NO_PAQUETE, anularPaqueteTx } from '@/lib/booking/anular';
import { dueExpiryNotices } from '@/lib/booking/clock';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { muestraConMismoCelular } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { datosDeFiltros } from '@/lib/equipo/filtros-datos';
import { leerPaquetes } from '@/lib/equipo/paquetes';
import { paquetesParaVender } from '@/lib/equipo/para-vender';
import { CAMBIO_DESPUES, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/*
 * Un paquete anulado no cuenta como vigente en ningún lado (spec del dinero, §3.9 y §17); lo que enseña el pasado (Tus
 * movimientos, la ficha) lo sigue viendo. La lista de lectores es la del plan del 3a, tarea D2.
 */
const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  gerencia = await makeEquipo(db, 'duena');
});
const dar = (typeKey: string, startsOn?: string, studentId = sofia) => grantPackage(db, SISTEMA, { studentId, typeKey, ...(startsOn ? { startsOn } : {}) }, NOW);
const anular = (packageId: string, studentId = sofia) =>
  inBookingTx(db, async (tx) => {
    await lockStudentRow(tx, studentId);
    return anularPaqueteTx(tx, SISTEMA, { packageId, motivo: 'Prueba' }, NOW);
  });

describe('la muestra', () => {
  it('para vender y «¿Primera vez?»: una muestra anulada ya no la apaga', async () => {
    const m = await dar('muestra');
    const muestra = async () => (await paquetesParaVender(db, gerencia, sofia)).paquetes.find((p) => p.key === 'muestra')!;
    expect((await muestra()).yaLaTomo).toBe(true);
    expect(await hasTakenClass(db, sofia)).toBe(true);
    await anular(m);
    expect((await muestra()).yaLaTomo).toBe(false);
    expect(await hasTakenClass(db, sofia)).toBe(false);
  });

  it('por celular: la muestra anulada de otra cuenta ya no cuenta', async () => {
    const otra = await makeStudent(db, 'Otra');
    await db.update(student).set({ phone: '+52 998 111 5530' }).where(eq(student.id, sofia));
    await db.update(student).set({ phone: '529981115530' }).where(eq(student.id, otra));
    const m = await dar('muestra');
    expect(await muestraConMismoCelular(db, otra)).toMatchObject({ id: sofia });
    await anular(m);
    expect(await muestraConMismoCelular(db, otra)).toBeNull();
    await dar('muestra', undefined, otra);
  });
});

describe('lo que cuenta paquetes vigentes', () => {
  it('«Tu paquete vence»: un Ilimitado anulado no recibe el aviso', async () => {
    const il = await dar('ilimitado', '2026-10-27'); // vence el 26 nov
    expect((await dueExpiryNotices(db, NOW, { venceAvisoDias: 5 })).map((r) => r.id)).toEqual([il]);
    await anular(il);
    expect(await dueExpiryNotices(db, NOW, { venceAvisoDias: 5 })).toEqual([]);
  });

  it('Ajustes › Paquetes: un anulado no cuenta en «alumnas»', async () => {
    const doce = await dar('12');
    const alumnas = async (nombre: string) => (await leerPaquetes(db, gerencia, NOW)).paquetes.find((p) => p.nombre === nombre)!.alumnas;
    expect(await alumnas('12 clases')).toBe(1);
    await anular(doce);
    expect(await alumnas('12 clases')).toBe(0);
    // El Ilimitado no tiene saldo que se vaya a 0: solo `voided_at` lo deja fuera.
    const il = await dar('ilimitado', '2026-11-23');
    expect(await alumnas('Ilimitado')).toBe(1);
    await anular(il);
    expect(await alumnas('Ilimitado')).toBe(0);
  });

  it('los filtros: un paquete anulado no cuenta como «otro paquete»', async () => {
    const tres = await dar('3');
    const otro = async () => (await datosDeFiltros(db, [{ id: sofia, createdAt: NOW }], NOW)).get(sofia)!.otroPaquete;
    expect(await otro()).toBe(true);
    await anular(tres);
    expect(await otro()).toBe(false);
  });

  it('el aviso de «sin clases»: un paquete anulado no lo vuelve a sacar', async () => {
    const uno = await dar('3');
    await db.update(studentPackage).set({ createdAt: at('2026-11-20', '10:00') }).where(eq(studentPackage.id, uno));
    expect(await markNoClassesNotice(db, sofia, at('2026-11-21', '10:00'))).toBe(true);
    const dos = await dar('3');
    await db.update(studentPackage).set({ createdAt: at('2026-11-22', '10:00') }).where(eq(studentPackage.id, dos));
    expect(await noClassesNoticeDue(db, sofia)).toBe(true);
    await anular(dos);
    expect(await noClassesNoticeDue(db, sofia)).toBe(false);
  });
});

/** Una falta suya del 20 nov con ese paquete (la clase ya pasó). */
async function faltaCon(packageId: string): Promise<string> {
  const classId = await makeClass(db, studio, '2026-11-20', '10:00');
  const [b] = await db.insert(booking).values({ studentId: sofia, classId, reformerId: studio.reformers[0].id, packageId, status: 'falta' }).returning({ id: booking.id });
  await db.insert(creditMovement).values({ packageId, studentId: sofia, delta: -1, reason: 'reserva', bookingId: b.id, actorKind: 'alumna', actorId: sofia });
  return b.id;
}

describe('lo que enseña lo que ya pasó', () => {
  it('la ficha: la clase perdida de un paquete anulado sigue saliendo, sin «Devolver»; Devolver la rechaza', async () => {
    const doce = await dar('12');
    const falta = await faltaCon(doce);
    const pasada = async () => (await fichaAlumna(db, gerencia, sofia, NOW)).clases.pasadas.find((c) => c.bookingId === falta)!;
    expect(await pasada()).toMatchObject({ puedeDevolver: true, delIlimitado: false, paqueteVencido: false });
    await anular(doce);
    expect(await pasada()).toMatchObject({ puedeDevolver: false, delIlimitado: false, paqueteVencido: false });
    await expect(devolverClase(db, gerencia, { studentId: sofia, bookingId: falta, motivo: 'se_enfermo' }, NOW)).rejects.toThrow(NO_PAQUETE);
  });

  it('Ajustar rechaza un anulado; Deshacer un ajuste de antes, también', async () => {
    const doce = await dar('12');
    const { adjustmentId } = await ajustarPaquete(db, gerencia, { studentId: sofia, packageId: doce, quedan: 10, motivo: 'correccion' }, NOW);
    await anular(doce);
    await expect(ajustarPaquete(db, gerencia, { studentId: sofia, packageId: doce, quedan: 5, motivo: 'correccion' }, NOW)).rejects.toThrow(NO_PAQUETE);
    await expect(deshacerCambio(db, gerencia, { studentId: sofia, adjustmentId }, NOW)).rejects.toThrow(CAMBIO_DESPUES);
  });

  it('Tus movimientos: el paquete anulado sigue, ya no «en uso»; su anulación, con el renglón por omisión', async () => {
    const tres = await dar('3');
    await anular(tres);
    const m = await loadMovimientos(db, sofia, NOW);
    expect(m.grupos.map((g) => g.id)).toEqual([tres]);
    expect(m.grupos[0].derecha).toBeNull();
    // Texto de Fable pendiente (3c): hasta su dibujo, el renglón que hoy sale por omisión.
    expect(m.grupos[0].filas[0]).toMatchObject({ icono: 'ajuste', titulo: 'El estudio ajustó tus clases', delta: -3 });
  });
});
