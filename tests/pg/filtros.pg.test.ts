import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { cuentasFiltros, datosDeFiltros } from '@/lib/equipo/filtros-datos';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';

/*
 * Los filtros de Alumnas (spec del panel, parte 2, sección 4) con Postgres real: `max` sobre una columna `date` (un día
 * 'YYYY-MM-DD', no un Date) y `selectDistinct` dan lo mismo que en PGlite (`tests/equipo-filtros.test.ts`, mismas
 * alumnas y mismos valores). `createTestDb` no corre aquí: pide el `globalSetup` de la batería de PGlite.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-12-07', '12:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

/** Muestra (tomó su muestra el 20 de noviembre), Vieja (su paquete de 12 venció el 1 de diciembre) y Con reserva (mañana). */
async function tresAlumnas(db: Db) {
  const studio = await makeStudio(db);
  const conClaseTomada = async (nombre: string, typeKey: string, dia: string) => {
    const id = await makeStudent(db, nombre);
    await db.update(student).set({ createdAt: at(dia, '07:00') }).where(eq(student.id, id));
    await grantPackage(db, SISTEMA, { studentId: id, typeKey }, at(dia, '07:00'));
    const cls = await makeClass(db, studio, dia, '08:00');
    const r = await book(db, alumna(id), { studentId: id, classId: cls }, at(dia, '07:30'));
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, r.bookingId));
    return id;
  };
  const muestra = await conClaseTomada('Muestra', 'muestra', '2026-11-20');
  const vieja = await conClaseTomada('Vieja', '12', '2026-11-01');
  const conReserva = await makeStudent(db, 'Con reserva');
  await db.update(student).set({ createdAt: NOW }).where(eq(student.id, conReserva));
  await grantPackage(db, SISTEMA, { studentId: conReserva, typeKey: '12' }, NOW);
  const manana = await makeClass(db, studio, '2026-12-08', '08:00');
  await book(db, alumna(conReserva), { studentId: conReserva, classId: manana }, NOW);
  const e = await makeEquipo(db, 'duena');
  const rows = await db.select({ id: student.id, createdAt: student.createdAt }).from(student);
  const datos = await datosDeFiltros(db, rows, NOW);
  return { cuentas: await cuentasFiltros(db, e, NOW), muestra: datos.get(muestra), vieja: datos.get(vieja), conReserva: datos.get(conReserva) };
}

describe('los filtros de Alumnas con Postgres real', () => {
  it('con tres alumnas, los datos y la cuenta por filtro dan lo mismo que en PGlite', async () => {
    const real = await tresAlumnas(ctx.db);
    expect(real.muestra).toMatchObject({ altaDia: '2026-11-20', ultimaClase: '2026-11-20', muestraTomada: '2026-11-20', otroPaquete: false, reservaPorVenir: false, seLeAcabo: null });
    expect(real.vieja).toMatchObject({ altaDia: '2026-11-01', ultimaClase: '2026-11-01', muestraTomada: null, otroPaquete: true, reservaPorVenir: false, seLeAcabo: { paquete: '12 clases', fin: '2026-12-01' } });
    expect(real.conReserva).toMatchObject({ altaDia: '2026-12-07', ultimaClase: null, muestraTomada: null, reservaPorVenir: true, otroPaquete: true, seLeAcabo: null });
    expect(real.cuentas).toEqual({ todas: 3, sin_clases: 2, vencen_pronto: 0, sin_venir: 0, no_han_vuelto: 0, solo_muestra: 1, en_pausa: 0, nuevas: 2 });
  });
});
