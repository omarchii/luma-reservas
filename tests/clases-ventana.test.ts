import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { diaAbierto, setting } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { rowsFromWeek, type Semana, type Turno } from '@/lib/settings/hours';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { at } from './helpers/booking';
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
    expect(v).toMatchObject({ hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', armadoHasta: '2026-12-20', abiertosAntes: [] });
  });

  it('si el reloj nunca armó nada, hasta hoy + abreDias + 7', async () => {
    const v = await ventanaDeDias(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(v.armadoHasta).toBe('2026-12-23');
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

  it('sin ver clases no se lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'recepcion', { permissions: [] }), NOW)).rejects.toThrow(SIN_PERMISO);
  });

  it('la coach (solo sus clases) sí la lee', async () => {
    await expect(ventanaDeDias(db, await makeEquipo(db, 'coach'), NOW)).resolves.toMatchObject({ hoy: '2026-12-09' });
  });
});
