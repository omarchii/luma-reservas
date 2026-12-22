import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, asc, eq, gt } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, teamMember } from '@/db/schema';
import { hasTakenClass } from '@/lib/alumna/precios';
import { loadTuPaquete } from '@/lib/alumna/tu-paquete';
import { book } from '@/lib/booking/book';
import { armarHorizonte } from '@/lib/booking/clock';
import { freeReformers, loadPackages } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { seedBooking } from '@/lib/booking/seed';
import { daysBetween, studioDate, studioTime } from '@/lib/booking/time';
import { seedContent } from '@/lib/content/seed';
import { prepararEscenaCompra, type DatosEscenaCompra } from '../scripts/e2e-datos-escena-compra';
import { alumna, at, makeStudent, SISTEMA } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * La escena de la compra como la arma la Red (H-RED): con CAPTURAS=1, e2e-prepare ya reservó lugares en las clases de las
 * 10:00 antes de la escena. Aquí se ocupan los mismos que midió la Red del 9 dic a las 11:00 (corrida 50923451394, en Linux):
 * jue 10 [2,3,4], vie 11 [2], sáb 12 [1,2,3,4], lun 14 [ninguno], mar 15 [2,3]. Con eso `clase` salía el vie 11, `claseVence`
 * era la misma clase (sus de relleno le tomaban el 1 y el 5) y en el teléfono `clase` quedaba llena: «otro reformer» no hallaba
 * el 4, Elige tu paquete no hallaba lugar y el aviso de sin clases salía como «Esta clase está llena».
 */
const AHORA = at('2026-12-09', '11:00');
const OCUPADOS: Record<string, number[]> = { '2026-12-10': [2, 3, 4], '2026-12-11': [2], '2026-12-12': [1, 2, 3, 4], '2026-12-15': [2, 3] };
let db: Db;
let datos: DatosEscenaCompra;
const fotos = mkdtempSync(path.join(tmpdir(), 'escena-compra-red-'));
const numeros = async (classId: string) => (await freeReformers(db, classId)).map((r) => r.number).sort();

beforeAll(async () => {
  vi.stubEnv('PHOTO_DIR', fotos);
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'e'.repeat(48));
  vi.stubEnv('PAGOS_SIMULADO_PANTALLA', 'embebido');
  db = await createTestDb({ compartida: true });
  await seedContent(db);
  await seedBooking(db);
  await armarHorizonte(db, AHORA);
  const reformers = await db.select({ id: reformer.id, number: reformer.number }).from(reformer);
  const clases = await db.select({ id: classSession.id, startsAt: classSession.startsAt }).from(classSession).where(gt(classSession.startsAt, AHORA)).orderBy(asc(classSession.startsAt));
  for (const c of clases.filter((x) => studioTime(x.startsAt) === '10:00')) {
    for (const n of OCUPADOS[studioDate(c.startsAt)] ?? []) {
      const studentId = await makeStudent(db, `Captura ${n}`);
      await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, AHORA);
      await book(db, alumna(studentId), { studentId, classId: c.id, reformerId: reformers.find((r) => r.number === n)!.id }, new Date(AHORA.getTime() - 3_600_000));
    }
  }
  datos = await prepararEscenaCompra(db, AHORA, { foto: true });
}, 120_000);
afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(fotos, { recursive: true, force: true });
});

describe('la escena de la compra con los lugares que ya reservó la siembra de las capturas (la Red)', () => {
  it('en `clase` quedan libres el 2 y el 4, con el 3 de `porPagarConLugar` y el 5 y el 1 de «Se acabó el tiempo»', async () => {
    expect(await numeros(datos.clases.clase.id)).toEqual([2, 4]);
    expect(datos.cuentas.porPagarConLugar).toMatchObject({ classId: datos.clases.clase.id, reformer: 3 });
    expect(datos.cuentas['acaboHorario-telefono']).toMatchObject({ classId: datos.clases.clase.id, reformer: 5 });
    expect(datos.cuentas['acaboHorario-computadora']).toMatchObject({ classId: datos.clases.clase.id, reformer: 1 });
    expect(datos.sinSembrar.join('\n')).not.toMatch(/acabo/);
  });

  it('`claseVence` no es `clase` ni ninguna otra de la escena, y deja libres el 2, el 3 y el 4', async () => {
    const otras = (['clase', 'clase2', 'llena', 'llena2'] as const).map((k) => datos.clases[k].id);
    expect(otras).not.toContain(datos.clases.claseVence.id);
    expect(await numeros(datos.clases.claseVence.id)).toEqual([2, 3, 4]);
  });

  it('`porPagarEnFila` aparta el 3 a las 10:00 exactas, en otro día que `clase` y que `claseVence`', async () => {
    const fila = datos.cuentas.porPagarEnFila;
    expect(fila.reformer).toBe(3);
    const [c] = await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, fila.classId!));
    expect(studioTime(c.startsAt)).toBe('10:00');
    const dia = studioDate(c.startsAt);
    expect(dia).not.toBe(studioDate(new Date(datos.clases.clase.startsAt)));
    expect(dia).not.toBe(studioDate(new Date(datos.clases.claseVence.startsAt)));
  });

  it('el día de `clase` (el de las fotos del Horario) no trae clases propias de la escena que salgan en el Horario', async () => {
    const dia = studioDate(new Date(datos.clases.clase.startsAt));
    const delDia = await db.select({ startsAt: classSession.startsAt }).from(classSession).where(and(eq(classSession.localDate, dia), eq(classSession.status, 'programada')));
    expect(delDia.map((c) => studioTime(c.startsAt)).filter((h) => !h.endsWith(':00'))).toEqual([]);
  });

  it('las fotos de Pago que el dibujo trae a las 10:00 con Mary Tere: su hora, su coach, un lugar cada una y el Reformer 3 para «sin saldo»', async () => {
    const claves = ['noPasoFondos', 'noPasoDatos', 'noPasoVencida', 'noPasoVerificacion', 'noPasoBanco', 'noPasoTecnico', 'muchosIntentos', 'sinAbrir', 'irAPagar'];
    const [mary] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Mary Tere'));
    const dias = [datos.cuentas.porPagarConLugar, datos.cuentas['acaboClase-telefono']].map((c) => c.classId!);
    const ajenos = new Set<string>();
    for (const id of dias) ajenos.add((await db.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, id)))[0].localDate);
    const otras = (['clase', 'claseVence', 'llena', 'llena2'] as const).map((k) => datos.clases[k].id);
    const lugares = new Set<string>();
    for (const k of claves) {
      const cuenta = datos.cuentas[k];
      expect(cuenta.saleId, k).toBeTruthy();
      const [c] = await db.select({ startsAt: classSession.startsAt, localDate: classSession.localDate, coachId: classSession.coachId }).from(classSession).where(eq(classSession.id, cuenta.classId!));
      expect(studioTime(c.startsAt), k).toBe('10:00');
      expect(c.coachId, k).toBe(mary.id);
      expect(ajenos.has(c.localDate), k).toBe(false);
      expect(daysBetween(studioDate(AHORA), c.localDate), k).toBeLessThanOrEqual(7);
      expect(otras, k).not.toContain(cuenta.classId);
      lugares.add(`${cuenta.classId}:${cuenta.reformer}`);
    }
    expect(lugares.size).toBe(claves.length);
    expect(datos.cuentas.noPasoFondos.reformer).toBe(3);
    expect(datos.sinSembrar.join('\n')).not.toMatch(/10:00 en sus días/);
  });

  it('`sinPaquete`: ya vino y no tiene ningún paquete («Aún sin paquete», sin la clase muestra)', async () => {
    const id = datos.cuentas.sinPaquete.studentId;
    expect(await loadPackages(db, id)).toEqual([]);
    expect(await hasTakenClass(db, id)).toBe(true);
    expect((await loadTuPaquete(db, id, AHORA)).vista).toMatchObject({ big: 0, titulo: 'Aún sin paquete', sub: 'Elige el tuyo' });
  });
});
