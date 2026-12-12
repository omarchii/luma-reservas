import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, diaAbierto, setting } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { rowsFromWeek, type Semana, type Turno } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at, makeClass, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

// `ventana.ts` lleva `import 'server-only'`: Vitest no lo resuelve sin esto (como `tests/equipo-nota.test.ts`).
vi.mock('server-only', () => ({}));
const { DIAS_ATRAS, ventanaDeDias } = await import('@/lib/panel/clases/ventana');

let db: Db;
// Miércoles 9 de diciembre de 2026, como el dibujo. Con `abreDias` 7 (de arranque), las alumnas ven hasta el 16.
const NOW = at('2026-12-09', '08:52');
beforeEach(async () => {
  db = await createTestDb();
});

describe('la ventana de días de Clases (spec 6.2, «Los días en celular»)', () => {
  it('de hoy − 30 a lo que el reloj ya armó; las alumnas ven hasta hoy + abreDias', async () => {
    await writeState(db, 'reservas.clases_hasta', '2026-12-20');
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(DIAS_ATRAS).toBe(30);
    expect(v).toMatchObject({ hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', armadoHasta: '2026-12-20', abiertosAntes: [], listaAbreMinutos: 30 });
  });

  it('si el reloj nunca armó nada, hasta hoy + abreDias + 7', async () => {
    const v = await ventanaDeDias(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(v.armadoHasta).toBe('2026-12-23');
  });

  it('si lo armado se quedó antes de lo que ven las alumnas, la misma cuenta; justo en ese día, lo armado', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await writeState(db, 'reservas.clases_hasta', '2026-12-15');
    expect((await ventanaDeDias(db, gerencia, NOW)).armadoHasta).toBe('2026-12-23');
    await writeState(db, 'reservas.clases_hasta', '2026-12-16');
    expect((await ventanaDeDias(db, gerencia, NOW)).armadoHasta).toBe('2026-12-16');
  });

  it('de noche, hoy es el día de Cancún (a las 9:00 PM en UTC ya es mañana)', async () => {
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), at('2026-12-09', '21:00'));
    expect(v).toMatchObject({ hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16' });
  });

  it('los abiertos antes son los que pasan de lo que ven, en orden', async () => {
    await db.insert(diaAbierto).values([{ localDate: '2026-12-19' }, { localDate: '2026-12-18' }, { localDate: '2026-12-12' }]);
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(v.abiertosAntes).toEqual(['2026-12-18', '2026-12-19']);
  });

  it('descansa: los días de la semana sin horario de atención (0 lunes … 6 domingo)', async () => {
    // De lunes a sábado abierto, el domingo cerrado (como `tests/equipo-semana.test.ts`).
    const turnos: Turno[] = [['06:00', '11:00'], ['17:00', '22:00']];
    const atencion: Semana = [turnos, turnos, turnos, turnos, turnos, turnos, []];
    await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(atencion) } });
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(v.descansa).toEqual([6]);
  });

  it('descansosConClase: los días de descanso que aún no ven y tienen clase en pie (una agregada), hasta lo armado', async () => {
    const turnos: Turno[] = [['06:00', '11:00'], ['17:00', '22:00']];
    // Cerrado sábado y domingo.
    const atencion: Semana = [turnos, turnos, turnos, turnos, turnos, [], []];
    await db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(atencion) } });
    await writeState(db, 'reservas.clases_hasta', '2027-01-02');
    const s = await makeStudio(db);
    await makeClass(db, s, '2026-12-13', '09:00'); // ya lo ven
    await makeClass(db, s, '2026-12-18', '09:00'); // viernes: no descansa
    await makeClass(db, s, '2026-12-20', '09:00');
    await makeClass(db, s, '2026-12-20', '10:00');
    const cancelada = await makeClass(db, s, '2026-12-26', '09:00');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    await makeClass(db, s, '2027-01-02', '09:00');
    await makeClass(db, s, '2027-01-03', '09:00'); // después de lo armado
    const v = await ventanaDeDias(db, await makeEquipo(db, 'duena'), NOW);
    expect(v.descansosConClase).toEqual(['2026-12-20', '2027-01-02']);
    // Sin días de descanso no hay nada que buscar.
    await db.delete(setting);
    expect((await ventanaDeDias(db, await makeEquipo(db, 'recepcion'), NOW)).descansosConClase).toEqual([]);
  });

  it('descansa: sin horario guardado, o si no se entiende, ningún día (no se sabe cuáles)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    expect((await ventanaDeDias(db, gerencia, NOW)).descansa).toEqual([]);
    await db.insert(setting).values({ key: 'horario', value: { renglones: 'x' } });
    expect((await ventanaDeDias(db, gerencia, NOW)).descansa).toEqual([]);
  });

  it('sin ver clases no se lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'recepcion', { permissions: [] }), NOW)).rejects.toThrow(SIN_PERMISO);
  });

  it('la coach (solo sus clases) sí la lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'coach'), NOW)).resolves.toMatchObject({ hoy: '2026-12-09' });
  });
});
