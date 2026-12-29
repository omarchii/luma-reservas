import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { periodoDe } from '@/lib/reportes/periodo';
import { alumnasDeReportes, clasesDeReportes, paquetesDeReportes } from '@/lib/reportes/puerta';
import type { PanelSession } from '@/lib/view-as';
import { at, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/* La puerta de las pantallas de Reportes (spec 4b §8): `reportes.ver` y, además, el permiso del dato. */

const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, db: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({ requirePanelSession: async () => state.session }));
vi.mock('@/db', () => ({
  get db() {
    return state.db;
  },
}));
const { runEquipoRead } = await import('@/lib/equipo/sesion');

const NOW = at('2027-03-12', '11:20');
const marzo = periodoDe({ tipo: 'mes', dia: '2027-03-12' }, '2027-03-12')!;
type Puerta = { nombre: string; dato: PermissionKey; leer: (db: Db, e: Equipo) => Promise<object>; trae: string };
const PUERTAS: Puerta[] = [
  { nombre: 'clases', dato: 'clases.ver_todas', leer: (d, e) => clasesDeReportes(d, e, marzo, NOW), trae: 'porCoach' },
  { nombre: 'alumnas', dato: 'alumnas.ver', leer: (d, e) => alumnasDeReportes(d, e, NOW), trae: 'noHanVuelto' },
  { nombre: 'paquetes', dato: 'alumnas.ver', leer: (d, e) => paquetesDeReportes(d, e, marzo, NOW), trae: 'renovacion' },
];

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  state.db = db;
  await makeStudio(db);
});

describe.each(PUERTAS)('$nombre', ({ dato, leer, trae }) => {
  /** Se niega sin tocar la base. */
  async function niega(permissions: PermissionKey[]) {
    const toca = vi.fn();
    const sinBase = new Proxy({}, { get: toca }) as Db;
    await expect(leer(sinBase, await makeEquipo(db, 'recepcion', { permissions }))).rejects.toThrow(SIN_PERMISO);
    expect(toca).not.toHaveBeenCalled();
  }

  it('sin `reportes.ver` se niega, aunque pueda ver el dato en el panel', () => niega(['clases.ver_todas', 'alumnas.ver', 'reportes.exportar']));
  it('con `reportes.ver` y sin el permiso del dato, también', () => niega(['reportes.ver', dato === 'alumnas.ver' ? 'clases.ver_todas' : 'alumnas.ver']));
  it('con los dos, lee', async () => {
    expect(await leer(db, await makeEquipo(db, 'recepcion', { permissions: ['reportes.ver', dato] }))).toHaveProperty(trae);
  });

  it('«Ver como»: manda lo que puede la persona vista, no la que entró', async () => {
    const persona = async (...permissions: PermissionKey[]) => {
      const e = await makeEquipo(db, 'recepcion', { permissions });
      return { id: e.id, name: e.name, role: e.role, permissions: e.permissions } as Member;
    };
    const puedeTodo = await persona('reportes.ver', dato);
    const mira = (real: Member, viewed: Member) => {
      state.session = { real, viewed, viewAsEnded: false, sessionId: 's' };
      return runEquipoRead((e) => leer(db, e), 'reportes.prueba');
    };
    expect(await mira(puedeTodo, await persona('reportes.ver'))).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await mira(puedeTodo, await persona(dato))).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await mira(await persona(), puedeTodo)).toMatchObject({ ok: true, data: { [trae]: expect.anything() } });
  });
});

describe('ninguna página se salta la puerta', () => {
  const REPORTE = String.raw`\breporte(Clases|Alumnas|Paquetes)\b`;
  const ARCHIVO = String.raw`['"][^'"]*reportes/(clases|alumnas|paquetes)['"]`;
  /** Trae un `reporteX` por su nombre, trae el archivo entero (`* as`) o lo carga después (`import()`). */
  const SE_SALTA = new RegExp(`import\\s(?!type\\b)[^;]*${REPORTE}[^;]*from\\s|import\\s+\\*\\s+as\\s+\\w+\\s+from\\s+${ARCHIVO}|import\\(\\s*${ARCHIVO}|export\\s[^;]*from\\s+${ARCHIVO}`);

  it('el que busca reconoce cada forma', () => {
    for (const mal of [
      "import { reporteClases } from '@/lib/reportes/clases';",
      "import {\n  ocupacion,\n  reporteAlumnas as leer,\n} from '@/lib/reportes/alumnas';",
      "import * as r from '@/lib/reportes/paquetes';",
      "const { reportePaquetes } = await import('@/lib/reportes/paquetes');",
    ]) expect(SE_SALTA.test(mal), mal).toBe(true);
    for (const bien of [
      "import { ocupacion, type ReporteClases } from '@/lib/reportes/clases';",
      "import { clasesDeReportes } from '@/lib/reportes/puerta';\nconst reporteClases = 1;",
      "import type { ReporteAlumnas } from '@/lib/reportes/alumnas';",
    ]) expect(SE_SALTA.test(bien), bien).toBe(false);
  });

  it('nadie en src/app importa `reporteClases`, `reporteAlumnas` ni `reportePaquetes`', () => {
    const APP = join(process.cwd(), 'src/app');
    const archivos = readdirSync(APP, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(archivos.length).toBeGreaterThan(50);
    expect(archivos.filter((f) => SE_SALTA.test(readFileSync(join(APP, f), 'utf8')))).toEqual([]);
  });
});
