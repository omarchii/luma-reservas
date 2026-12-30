import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, photo, user } from '@/db/schema';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { anotarBajada, ultimasBajadas } from '@/lib/reportes/bajadas';
import { periodoDe, type Seleccion } from '@/lib/reportes/periodo-fechas';
import { at } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

vi.mock('server-only', () => ({}));

/* Las últimas veces que alguien bajó un archivo (spec de reportes, §10.3), para la hoja de «Bajar todo». */

const TODO: PermissionKey[] = ['reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver'];
/** Viernes 12 de marzo de 2027, 9:30 PM: en UTC ya es el 13. */
const NOW = at('2027-03-12', '21:30');

let db: Db;
let e: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  e = await makeEquipo(db, 'recepcion', { permissions: TODO });
});

type Archivo = Parameters<typeof anotarBajada>[2]['archivo'];
const vistas = new Set<string>();
/** Una bajada escrita por el código, con su hora puesta después. */
async function bajo(actorId: string, archivo: Archivo, cuando: Date, s?: Seleccion, hoy = '2027-03-12') {
  await anotarBajada(db, actorId, { archivo, periodo: s && periodoDe(s, hoy)! }, 3);
  const nueva = (await db.select({ id: auditLog.id }).from(auditLog)).find((f) => !vistas.has(f.id))!;
  vistas.add(nueva.id);
  await db.update(auditLog).set({ createdAt: cuando }).where(eq(auditLog.id, nueva.id));
}

const lista = async (now = NOW) => (await ultimasBajadas(db, e, now)).map((b) => b.que);

describe('la lista', () => {
  it('sin ninguna, vacía', async () => expect(await ultimasBajadas(db, e, NOW)).toEqual([]));

  it('las cinco más nuevas, de la más nueva a la más vieja, con quién, su foto y cuándo', async () => {
    const [foto] = await db.insert(photo).values({ purpose: 'cuenta', smallKey: 'fotos/chica.webp', largeKey: 'fotos/grande.webp', width: 10, height: 10 }).returning({ id: photo.id });
    const sofi = await makeMember(db, { name: 'Sofía Prueba' });
    await db.update(user).set({ photoId: foto.id }).where(eq(user.id, sofi.id));
    for (let h = 10; h <= 15; h++) await bajo(sofi.id, h === 15 ? 'todo' : 'alumnas', at('2027-03-12', `${h}:05`));
    const filas = await ultimasBajadas(db, e, NOW);
    expect(filas[0]).toEqual({ id: expect.any(String), quien: 'Sofía Prueba', foto: 'fotos/chica.webp', que: 'Todos los datos', cuando: 'Hoy, 3:05 PM' });
    expect(filas.map((f) => f.cuando)).toEqual(['Hoy, 3:05 PM', 'Hoy, 2:05 PM', 'Hoy, 1:05 PM', 'Hoy, 12:05 PM', 'Hoy, 11:05 AM']);
  });

  it('ni otra cosa de la bitácora', async () => {
    await db.insert(auditLog).values({ actorId: e.id, action: 'alumna.alta', entity: 'alumna', summary: 'x' });
    expect(await lista()).toEqual([]);
  });
});

describe('qué bajó', () => {
  it.each<[string, Archivo, Seleccion | undefined, string?]>([
    ['Todos los datos', 'todo', undefined],
    ['Alumnas', 'alumnas', undefined],
    ['Clases, febrero', 'clases', { tipo: 'mes', dia: '2027-02-10' }],
    // En curso cuando se bajó: no dice «este mes» ni «esta semana».
    ['Clases, marzo', 'clases', { tipo: 'mes', dia: '2027-03-12' }],
    ['Paquetes, 8 a 14 mar', 'paquetes', { tipo: 'semana', dia: '2027-03-12' }],
    // En lunes, la semana en curso también va con sus dos fechas.
    ['Clases, 8 a 14 mar', 'clases', { tipo: 'semana', dia: '2027-03-08' }, '2027-03-08'],
    ['Clases, 1 a 7 mar', 'clases', { tipo: 'semana', dia: '2027-03-03' }],
    ['Clases, 15 feb a 5 mar', 'clases', { tipo: 'fechas', desde: '2027-02-15', hasta: '2027-03-05' }],
    ['Clases, 5 mar', 'clases', { tipo: 'fechas', desde: '2027-03-05', hasta: '2027-03-05' }],
    ['Clases, 12 mar', 'clases', { tipo: 'fechas', desde: '2027-03-12', hasta: '2027-03-12' }],
    // El año, solo si no es el de hoy.
    ['Paquetes, diciembre de 2026', 'paquetes', { tipo: 'mes', dia: '2026-12-10' }],
    ['Clases, 7 a 13 dic 2026', 'clases', { tipo: 'semana', dia: '2026-12-10' }],
    ['Clases, 28 dic 2026 a 3 ene 2027', 'clases', { tipo: 'semana', dia: '2026-12-30' }],
  ])('«%s»', async (que, archivo, s, hoy) => {
    await bajo(e.id, archivo, at('2027-03-12', '10:00'), s, hoy);
    expect(await lista()).toEqual([que]);
  });

  it('al cambiar de año, lo de este año ya lleva el suyo', async () => {
    await bajo(e.id, 'clases', at('2027-03-12', '10:00'), { tipo: 'mes', dia: '2027-03-12' });
    expect(await lista(at('2027-12-31', '23:59'))).toEqual(['Clases, marzo']);
    expect(await lista(at('2028-01-01', '00:00'))).toEqual(['Clases, marzo de 2027']);
  });
});

describe('cuándo, a la hora de Cancún', () => {
  it.each([
    ['Hoy, 12:00 AM', at('2027-03-12', '00:00'), NOW],
    ['Ayer, 11:59 PM', at('2027-03-11', '23:59'), NOW],
    ['Ayer, 6:40 PM', at('2027-03-11', '18:40'), at('2027-03-12', '00:00')],
    ['10 de marzo', at('2027-03-10', '23:59'), NOW],
    ['Ayer, 9:00 PM', at('2026-12-31', '21:00'), at('2027-01-01', '08:00')],
    ['30 de diciembre de 2026', at('2026-12-30', '21:00'), at('2027-01-01', '08:00')],
  ])('«%s»', async (cuando, fue, now) => {
    await bajo(e.id, 'alumnas', fue);
    expect((await ultimasBajadas(db, e, now)).map((b) => b.cuando)).toEqual([cuando]);
  });
});

it('pide los cuatro permisos, antes de leer nada', async () => {
  const nadie = new Proxy({}, { get: () => { throw new Error('leyó la base'); } }) as Db;
  for (const falta of TODO) {
    const sin = await makeEquipo(db, 'recepcion', { permissions: TODO.filter((p) => p !== falta) });
    await expect(ultimasBajadas(nadie, sin, NOW), falta).rejects.toThrow(SIN_PERMISO);
  }
});
