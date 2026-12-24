import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

/*
 * T11 (R3 del plan de las pantallas, N1): Elegir lugar sabe si la compra en línea está encendida (`comprar.activo`, de
 * `cobrarEnLineaActivo`) y, si su paquete vence antes de la clase, el día legible en que vence («miércoles 2»). Apagada,
 * `Clase` no cambia de forma: no trae `comprar`. Solo con `conComprar` (la página de la clase): reservar y cambiar no lo
 * piden y no preguntan por «Cobrar en línea» (revisión de T11).
 */

let activo = false;
const preguntado = vi.fn();
vi.mock('@/lib/compra/encender', () => ({
  cobrarEnLineaActivo: async () => {
    preguntado();
    return activo;
  },
}));

const NOW = at('2026-11-30', '10:00');
const HOY = studioDate(NOW);
let db: Db;
let studio: Studio;
let ana: string;
beforeEach(async () => {
  activo = false;
  preguntado.mockClear();
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

describe('loadClase: comprar (T11)', () => {
  it('sin `conComprar` (reservar, cambiar): no trae `comprar` y ni pregunta si está encendida', async () => {
    activo = true;
    const cls = await makeClass(db, studio, addDays(HOY, 2), '18:00');
    expect('comprar' in (await loadClase(db, cls, ana, NOW))!).toBe(false);
    expect(preguntado).not.toHaveBeenCalled();
  });

  it('apagada: no trae `comprar` (la forma de hoy)', async () => {
    const cls = await makeClass(db, studio, addDays(HOY, 2), '18:00');
    expect('comprar' in (await loadClase(db, cls, ana, NOW, { conComprar: true }))!).toBe(false);
  });

  it('encendida y sin paquete: `{ activo: true }`, sin `vence`; el motivo sigue en `credit.reason`', async () => {
    activo = true;
    const cls = await makeClass(db, studio, addDays(HOY, 2), '18:00');
    const c = (await loadClase(db, cls, ana, NOW, { conComprar: true }))!;
    expect(c.comprar).toEqual({ activo: true });
    expect(c.credit).toMatchObject({ kind: 'sin', reason: 'nunca' });
  });

  it('encendida con su paquete que vence antes de la clase: `vence` es el día legible en que vence', async () => {
    activo = true;
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: HOY }, NOW);
    // El de 12 dura 30 días: vence el 2026-12-30, un miércoles; la clase es después.
    const cls = await makeClass(db, studio, '2027-01-04', '18:00');
    const c = (await loadClase(db, cls, ana, NOW, { conComprar: true }))!;
    expect(c.credit).toMatchObject({ kind: 'sin', reason: 'vence_antes', frase: 'Tu paquete vence el miércoles 30, antes de esta clase.' });
    expect(c.comprar).toEqual({ activo: true, vence: 'miércoles 30' });
  });

  it('encendida y con clases para esa fecha: `{ activo: true }`, sin `vence`', async () => {
    activo = true;
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: HOY }, NOW);
    const cls = await makeClass(db, studio, addDays(HOY, 2), '18:00');
    const c = (await loadClase(db, cls, ana, NOW, { conComprar: true }))!;
    expect(c.credit.kind).toBe('ok');
    expect(c.comprar).toEqual({ activo: true });
  });
});
