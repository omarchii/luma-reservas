import { readFileSync, readdirSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { periodoDe } from '@/lib/reportes/periodo';
import { alumnasDeReportes, clasesDeReportes, mesesDeReportes, paquetesDeReportes } from '@/lib/reportes/puerta';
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
  { nombre: 'los meses de Clases', dato: 'clases.ver_todas', leer: (d, e) => mesesDeReportes(d, e, 'clases', NOW), trae: 'length' },
  { nombre: 'los meses de Paquetes', dato: 'alumnas.ver', leer: (d, e) => mesesDeReportes(d, e, 'paquetes', NOW), trae: 'length' },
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

describe('nadie se salta la puerta', () => {
  const DEFINEN = ['clases', 'alumnas', 'paquetes'].map((x) => `src/lib/reportes/${x}`);
  /** La puerta y la bajada, que pide `reportes.exportar`. */
  const PUEDEN = ['src/lib/reportes/puerta', 'src/lib/reportes/exportar'];
  const sinExtension = (ruta: string) => ruta.replace(/\.[cm]?[jt]sx?$/, '');
  /** El archivo que nombra un import, desde la raíz del proyecto y sin extensión. */
  const apunta = (a: string, desde: string) => sinExtension(posix.normalize(a.startsWith('@/') ? `src/${a.slice(2)}` : posix.join(posix.dirname(desde), a)));

  /**
   * Trae o reexporta un `reporteX` de donde se define: por su nombre, el archivo entero (`*`) o cargándolo después
   * (`import()`, `require()`). Los tipos sí se pueden traer. Un reexport se detecta en el archivo que lo hace.
   */
  function seSalta(texto: string, archivo: string): boolean {
    const define = (a: string) => DEFINEN.includes(apunta(a, archivo));
    const conNombres = [...texto.matchAll(/\b(?:import|export)\s*(?!\s*type\b)([\w\s{},*$]*?)\s*\bfrom\s*['"`]([^'"`]+)['"`]/g)];
    if (conNombres.some(([, nombres, a]) => define(a) && /\*|\breporte(Clases|Meses|Alumnas|Paquetes)\b/.test(nombres))) return true;
    return [...texto.matchAll(/\b(?:import|require)\s*\(\s*['"`]([^'"`]+)['"`]/g)].some(([, a]) => define(a));
  }

  it.each([
    ["import { reporteClases } from '@/lib/reportes/clases';"],
    ["import {\n  ocupacion,\n  reporteAlumnas as leer,\n} from '@/lib/reportes/alumnas';"],
    ["import { reporteClases } from '@/lib/reportes/clases.ts';"],
    ["import { reporteClases } from '../../../lib/reportes/clases';"],
    ["import * as r from '@/lib/reportes/paquetes';"],
    ["import * as r from '@/lib/reportes/paquetes.tsx';"],
    ["import { reporteMeses } from '@/lib/reportes/clases';"],
    ["export { reporteClases } from '@/lib/reportes/clases';"],
    ["export * from '../../../lib/reportes/alumnas';"],
    ["const { reportePaquetes } = await import('@/lib/reportes/paquetes');"],
    ["const r = await import(`@/lib/reportes/paquetes`);"],
    ["const r = require('../../../lib/reportes/clases.ts');"],
    ["import type { ReporteClases } from '@/lib/reportes/clases';\nimport { reporteClases } from '@/lib/reportes/clases';"],
  ])('reconoce %s', (mal) => expect(seSalta(mal, 'src/app/panel/reportes/page.tsx')).toBe(true));

  it.each([
    ["import { ocupacion, type ReporteClases } from '@/lib/reportes/clases';"],
    ["import type { ReporteAlumnas } from '@/lib/reportes/alumnas';"],
    ["import type * as r from '@/lib/reportes/alumnas';"],
    ["export type { ReporteAlumnas } from '@/lib/reportes/alumnas';"],
    ["export type * from '@/lib/reportes/alumnas';"],
    ["import { clasesDeReportes } from '@/lib/reportes/puerta';\nconst reporteClases = 1;"],
    ["import * as r from '@/lib/panel/clases';\nimport * as a from './alumnas';"],
  ])('deja pasar %s', (bien) => expect(seSalta(bien, 'src/app/panel/reportes/page.tsx')).toBe(false));

  it('en todo src, solo la puerta y la bajada traen un `reporteX`', () => {
    // Hay carpetas que acaban en «.js» (una ruta de la app): solo archivos.
    const archivos = readdirSync(join(process.cwd(), 'src'), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && /\.[cm]?[jt]sx?$/.test(f.name))
      .map((f) => relative(process.cwd(), join(f.parentPath, f.name)).replaceAll('\\', '/'));
    const saltan = archivos.filter((f) => !DEFINEN.includes(sinExtension(f)) && seSalta(readFileSync(join(process.cwd(), f), 'utf8'), f));
    // Que salgan estas dos prueba que el que busca sí las ve.
    expect(saltan.map(sinExtension).sort()).toEqual([...PUEDEN].sort());
  });
});
