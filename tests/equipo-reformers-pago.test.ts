import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { paymentHold, reformer, student } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { planReformerFuera, repartirApartados, sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { apartarLugarTx } from '@/lib/compra/lugar';
import { previaSacar, sacarDeUso, type PreviaSacar } from '@/lib/equipo/reformers';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { tipoId, ventaDePrueba } from './helpers/dinero-filas';
import { makeEquipo } from './helpers/equipo';

/*
 * T7 y arreglo 9 de la revisión del plan de las pantallas de la compra en el panel: al sacar un reformer de uso, los lugares
 * apartados mientras pagan se reparten con un solo cálculo (`repartirApartados`), el que usan la vista previa y la acción.
 * La hoja enseña solo los que no caben en otro reformer (`apartadosFuera`).
 */

describe('repartirApartados (puro)', () => {
  const enUso = [1, 2, 3, 4, 5].map((n) => ({ id: `r${n}`, number: n }));
  const ap = (id: string, classId: string, reformerId: string) => ({ id, classId, reformerId });
  const base = { reformerId: 'r1', enUso, cedidos: new Set<string>() };

  it('el del reformer que sale pasa al primero libre de su clase; los demás no se tocan', () => {
    const tomados = new Map([['c', new Set(['r1', 'r2'])]]);
    expect(repartirApartados([ap('a', 'c', 'r1'), ap('b', 'c', 'r2')], { ...base, tomados })).toEqual([{ apartado: ap('a', 'c', 'r1'), destino: { id: 'r3', number: 3 } }]);
  });

  it('el que tomó una reserva movida (cedido) también busca otro; sin libre, ninguno', () => {
    const tomados = new Map([['c', new Set(['r2', 'r3', 'r4', 'r5'])]]);
    expect(repartirApartados([ap('a', 'c', 'r2')], { ...base, tomados, cedidos: new Set(['c:r2']) })).toEqual([{ apartado: ap('a', 'c', 'r2'), destino: null }]);
  });

  it('dos de la misma clase: el primero ocupa su lugar nuevo y el segundo toma el siguiente', () => {
    const tomados = new Map([['c', new Set(['r1', 'r2', 'r3'])]]);
    const r = repartirApartados([ap('a', 'c', 'r1'), ap('b', 'c', 'r2')], { ...base, tomados, cedidos: new Set(['c:r2']) });
    expect(r.map((x) => [x.apartado.id, x.destino?.id ?? null])).toEqual([
      ['a', 'r4'],
      ['b', 'r5'],
    ]);
    // Lo que se le pasó no cambia.
    expect([...tomados.get('c')!]).toEqual(['r1', 'r2', 'r3']);
  });

  it('cada clase con lo suyo; el reformer que sale nunca es destino', () => {
    const tomados = new Map([
      ['c', new Set(['r2', 'r3', 'r4', 'r5'])],
      ['d', new Set<string>()],
    ]);
    expect(repartirApartados([ap('a', 'c', 'r1'), ap('b', 'd', 'r1')], { ...base, tomados }).map((x) => x.destino?.id ?? null)).toEqual([null, 'r2']);
  });
});

const NOW = at('2026-12-21', '10:00');
const mas = (min: number) => new Date(NOW.getTime() + min * 60_000);
let db: Db;
let studio: Studio;
let clase: string;
let tipo: string;
const R = (i: number) => studio.reformers[i].id;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  clase = await makeClass(db, studio, '2026-12-22', '09:00');
  tipo = await tipoId(db, '12');
});

async function apartar(nombre: string, apellido: string, reformerId: string, classId = clase) {
  const studentId = await makeStudent(db, nombre);
  await db.update(student).set({ lastName: apellido }).where(eq(student.id, studentId));
  const { saleId } = await db.transaction((tx) => ventaDePrueba(tx, { studentId, typeId: tipo, status: 'abierta' }));
  return inBookingTx(db, async (tx) => {
    const cls = (await lockClasses(tx, [classId])).get(classId)!;
    await lockStudent(tx, studentId);
    return (await apartarLugarTx(tx, { studentId, saleId, classId, reformerId, minutosApartado: 10, vistaA: cls.startsAt }, NOW))!;
  });
}
async function reservada(nombre: string, reformerId: string, classId = clase) {
  const studentId = await makeStudent(db, nombre);
  await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, NOW);
  await book(db, alumna(studentId), { studentId, classId, reformerId }, NOW);
}
const lugarDe = async (id: string) => (await db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];
const lista = (p: PreviaSacar) => {
  if (p.estado !== 'lista') throw new Error(p.estado);
  return p;
};

describe('la vista previa de sacar un reformer y los lugares en pago', () => {
  it('con otro libre, el apartado pasa a ese: la hoja no lo enseña', async () => {
    await apartar('Sofía', 'Martínez', R(0));
    const p = lista(await previaSacar(db, await makeEquipo(db, 'duena'), R(0), NOW));
    expect(p.apartadosFuera).toEqual([]);
    expect(p.reservas).toBe(0);
  });

  it('sin otro libre, la hoja lo enseña con el nombre de la lista («Sofía M.») y hasta qué hora, sin su clase; los números no lo cuentan', async () => {
    const h = await apartar('Sofía', 'Martínez', R(0));
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const p = lista(await previaSacar(db, await makeEquipo(db, 'duena'), R(0), NOW));
    expect(p.apartadosFuera).toEqual([{ id: h.id, alumna: 'Sofía M.', hasta: (await lugarDe(h.id)).expiresAt }]);
    expect([p.reservas, p.pasan, p.cancelan]).toEqual([0, 0, 0]);
  });

  it('con un puesto que cambia los reformers pero no ve alumnas, sin nombre, como las reservas que no caben', async () => {
    await apartar('Sofía', 'Martínez', R(0));
    await reservada('Bety', R(1));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    // En otra clase llena, la reserva en el que sale no cabe: así la lista también trae una reserva que no cabe.
    const llena = await makeClass(db, studio, '2026-12-22', '19:00');
    for (let i = 0; i <= 4; i++) await reservada(`L${i}`, R(i), llena);
    const horario = await makeEquipo(db, 'duena', { permissions: ['horario.editar'] });
    const p = lista(await previaSacar(db, horario, R(0), NOW));
    expect(p.noCaben.map((x) => x.alumna)).toEqual([null]);
    expect(p.apartadosFuera.map((x) => x.alumna)).toEqual([null]);
    const conVer = lista(await previaSacar(db, await makeEquipo(db, 'duena', { permissions: ['horario.editar', 'alumnas.ver'] }), R(0), NOW));
    expect(conVer.apartadosFuera.map((x) => x.alumna)).toEqual(['Sofía M.']);
  });

  it('dos apartados en la misma clase: el del reformer que sale toma el libre y no el de la otra; sin libre, se suelta y la otra se queda', async () => {
    const ana = await apartar('Ana', 'López', R(0));
    const cris = await apartar('Cris', 'Pech', R(1));
    for (let i = 2; i <= 3; i++) await reservada(`B${i}`, R(i));
    await inBookingTx(db, (tx) => sacarReformerEnTx(tx, SISTEMA, R(0), mas(1)));
    expect(await lugarDe(ana.id)).toMatchObject({ status: 'apartado', reformerId: R(4) });
    expect(await lugarDe(cris.id)).toMatchObject({ status: 'apartado', reformerId: R(1) });
  });

  it('dos apartados en la misma clase sin libre: la vista previa enseña solo el que se suelta y la acción hace eso', async () => {
    const ana = await apartar('Ana', 'López', R(0));
    const cris = await apartar('Cris', 'Pech', R(1));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const e = await makeEquipo(db, 'duena');
    const p = lista(await previaSacar(db, e, R(0), NOW));
    expect(p.apartadosFuera.map((x) => [x.id, x.alumna])).toEqual([[ana.id, 'Ana L.']]);
    await sacarDeUso(db, e, { reformerId: R(0), visto: p.visto }, mas(1));
    expect(await lugarDe(ana.id)).toMatchObject({ status: 'soltado', closeReason: 'reformer_fuera' });
    expect(await lugarDe(cris.id)).toMatchObject({ status: 'apartado', reformerId: R(1) });
  });

  it('el plan dice lo mismo que hace la acción (un solo cálculo)', async () => {
    // Bety en R1 (el que sale) solo cabe en R2, que aparta Ana: se lo gana y Ana se queda sin lugar. Cris aparta R1 en otra
    // clase con lugar: pasa a R2 de esa clase.
    const otra = await makeClass(db, studio, '2026-12-22', '19:00');
    await reservada('Bety', R(0));
    for (let i = 2; i <= 4; i++) await reservada(`B${i}`, R(i));
    const ana = await apartar('Ana', 'López', R(1));
    const cris = await apartar('Cris', 'Pech', R(0), otra);
    const plan = await planReformerFuera(db, R(0), NOW);
    // Las dos se apartaron a la misma hora: el orden entre ellas es el de su id, que es al azar.
    expect(new Map(plan.apartados.map((x) => [x.apartado.id, x.destino?.id ?? null]))).toEqual(
      new Map([
        [ana.id, null],
        [cris.id, R(1)],
      ]),
    );
    const e = await makeEquipo(db, 'duena');
    const p = lista(await previaSacar(db, e, R(0), NOW));
    expect(p.apartadosFuera.map((x) => x.alumna)).toEqual(['Ana L.']);
    await sacarDeUso(db, e, { reformerId: R(0), visto: p.visto }, mas(1));
    expect(await lugarDe(ana.id)).toMatchObject({ status: 'soltado', closeReason: 'reformer_fuera' });
    expect(await lugarDe(cris.id)).toMatchObject({ status: 'apartado', reformerId: R(1) });
  });

  it('si aparece un apartado que no cabe mientras se ve la hoja, «Alguien cambió esto mientras lo veías.» y no se escribe nada', async () => {
    for (let i = 1; i <= 4; i++) await reservada(`B${i}`, R(i));
    const e = await makeEquipo(db, 'duena');
    const antes = lista(await previaSacar(db, e, R(0), NOW));
    await apartar('Sofía', 'Martínez', R(0));
    const err = await sacarDeUso(db, e, { reformerId: R(0), visto: antes.visto }, mas(1)).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect((err as CambioMientrasError).message).toBe(MIENTRAS_LO_VEIAS);
    expect((await db.select({ inUse: reformer.inUse }).from(reformer).where(eq(reformer.id, R(0))))[0].inUse).toBe(true);
  });
});
