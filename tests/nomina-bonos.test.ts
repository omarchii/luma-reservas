import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaBono, nominaFrecuencia, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { ponerBono, quitarBono } from '@/lib/nomina/bonos';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { cerrarDePrueba, empezado, otraCoach, quienCobra } from './helpers/nomina';

/* Los bonos a mano (spec 4c §5.4). */

const Q = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'quincena', corto: false });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const EL5 = at('2027-01-05', '10:00');
const EL20 = at('2027-01-20', '10:00');

let db: Db;
let e: Equipo;
let gaby: string;
beforeEach(async () => {
  db = await createTestDb();
  gaby = (await makeStudio(db)).coachId;
  e = await quienCobra(db);
  await empezado(db);
});
const codigo = (c: CodigoNomina) => ({ name: 'NominaError', codigo: c });
const uno = (x: Partial<Parameters<typeof ponerBono>[2]> = {}) => ({ id: randomUUID(), coachId: gaby, periodo: ENE1, cents: 30000, motivo: 'Taller del sábado', ...x });
const bonos = () => db.select().from(nominaBono).orderBy(nominaBono.dia, nominaBono.cents);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(auditLog.createdAt)).map((r) => [r.action, r.entityId, r.summary, r.actorId]);

describe('poner un bono', () => {
  it('guarda el día de hoy, quién lo puso y su renglón en la bitácora, y se suma', async () => {
    const b = uno({ motivo: '  Taller del sábado \n' });
    await ponerBono(db, e, b, EL5);
    expect(await bonos()).toEqual([{ id: b.id, coachId: gaby, dia: '2027-01-05', cents: 30000, motivo: 'Taller del sábado', por: 'Ana', porId: e.id, createdAt: EL5 }]);
    expect(await bitacora()).toEqual([['nomina.bono', b.id, 'Le puso a Gaby un bono de $300 del 1 al 15 de enero: «Taller del sábado»', e.id]]);
    expect((await cuentaDePeriodo(db, await leerBase(db), ENE1, EL5)).coaches[0]).toMatchObject({ coachId: gaby, bonosCents: 30000, totalCents: 30000 });
  });

  it('el último día a las 11:59 PM de Cancún es de ese día; un minuto después, el periodo ya terminó y queda en su último día', async () => {
    await ponerBono(db, e, uno({ cents: 1 }), at('2027-01-15', '23:59'));
    await ponerBono(db, e, uno({ cents: 2 }), at('2027-01-16', '00:00'));
    await ponerBono(db, e, uno({ cents: 3 }), at('2027-02-20', '10:00'));
    await ponerBono(db, e, uno({ cents: 4, periodo: ENE2 }), at('2027-01-16', '00:00'));
    expect((await bonos()).map((b) => [b.cents, b.dia])).toEqual([[1, '2027-01-15'], [2, '2027-01-15'], [3, '2027-01-15'], [4, '2027-01-16']]);
  });

  it('el mismo envío otra vez no hace nada, también si ya terminó o se cerró su periodo; con otros datos, avisa', async () => {
    const b = uno();
    await ponerBono(db, e, b, EL5);
    await ponerBono(db, e, b, EL5);
    await ponerBono(db, e, { ...b, motivo: ` ${b.motivo}` }, EL20);
    const beto = await otraCoach(db, 'Beto');
    const otros = [{ cents: 30001 }, { motivo: 'Otro' }, { coachId: beto }, { periodo: ENE2 }];
    for (const x of otros) await expect(ponerBono(db, e, { ...b, ...x }, EL20)).rejects.toMatchObject(codigo('CAMBIO'));
    await cerrarDePrueba(db, ENE1);
    await ponerBono(db, e, b, EL20);
    expect(await bonos()).toHaveLength(1);
    expect(await bitacora()).toHaveLength(1);
  });

  it('dos envíos a la vez: uno solo', async () => {
    const b = uno();
    await Promise.all([ponerBono(db, e, b, EL5), ponerBono(db, e, b, EL5)]);
    expect([await bonos(), await bitacora()].map((x) => x.length)).toEqual([1, 1]);
  });

  it('va a un periodo abierto: ni cerrado, ni por empezar, ni uno que no es de esa coach', async () => {
    await cerrarDePrueba(db, ENE1);
    await expect(ponerBono(db, e, uno(), EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await expect(ponerBono(db, e, uno({ periodo: ENE2 }), at('2027-01-15', '23:59'))).rejects.toMatchObject(codigo('NO_HA_EMPEZADO'));
    // Gaby va por semana; las demás, por quincena.
    await db.insert(nominaFrecuencia).values({ coachId: gaby, cada: 'semana', desde: '2027-01-16', por: 'Ana', porId: 'x', createdAt: EL5 });
    await expect(ponerBono(db, e, uno({ periodo: ENE2 }), EL20)).rejects.toMatchObject(codigo('NO_EXISTE'));
    await ponerBono(db, e, uno({ periodo: { desde: '2027-01-18', hasta: '2027-01-24', cada: 'semana', corto: false } }), EL20);
    await ponerBono(db, e, uno({ coachId: await otraCoach(db, 'Beto'), periodo: ENE2 }), EL20);
    for (const x of [{ coachId: randomUUID() }, { coachId: 'x' }, { periodo: Q('2027-01-02', '2027-01-15') }, { periodo: Q('2026-12-16', '2026-12-31') }]) {
      await expect(ponerBono(db, e, uno({ periodo: ENE2, ...x }), EL20)).rejects.toBeInstanceOf(UserFacingError);
    }
    expect((await bonos()).map((b) => b.dia)).toEqual(['2027-01-20', '2027-01-20']);
  });

  it('a quien ya no está en el equipo también, si el periodo sigue abierto', async () => {
    await db.update(teamMember).set({ removedAt: EL5 }).where(eq(teamMember.id, gaby));
    await ponerBono(db, e, uno(), EL20);
    expect(await bonos()).toHaveLength(1);
  });

  it('cantidad mayor a cero, entera y con tope; motivo de 1 a 140 letras', async () => {
    for (const cents of [0, -100, 10.5, NaN, 9_999_901]) await expect(ponerBono(db, e, uno({ cents }), EL5)).rejects.toMatchObject(codigo('DATOS'));
    for (const motivo of ['', '   ', '\u200B']) await expect(ponerBono(db, e, uno({ motivo }), EL5)).rejects.toMatchObject(codigo('FALTA_MOTIVO'));
    await expect(ponerBono(db, e, uno({ motivo: 'a'.repeat(141) }), EL5)).rejects.toMatchObject(codigo('DATOS'));
    for (const x of [{ id: 'x' }, { periodo: Q('', '') }, { periodo: Q('2027-02-30', '2027-03-15') }]) await expect(ponerBono(db, e, uno(x), EL5)).rejects.toMatchObject(codigo('DATOS'));
    expect(await bonos()).toEqual([]);
    await ponerBono(db, e, uno({ cents: 1, motivo: 'a'.repeat(140) }), EL5);
    await ponerBono(db, e, uno({ cents: 9_999_900 }), EL5);
    expect((await bitacora()).map((r) => String(r[2]).slice(0, 40))).toEqual(['Le puso a Gaby un bono de $0.01 del 1 al', 'Le puso a Gaby un bono de $99,999 del 1 ']);
  });

  it('sin empezar no hay periodos', async () => {
    const otra = await createTestDb();
    const coachId = (await makeStudio(otra)).coachId;
    await expect(ponerBono(otra, await quienCobra(otra), uno({ coachId }), EL5)).rejects.toMatchObject(codigo('SIN_EMPEZAR'));
  });
});

describe('quitar un bono', () => {
  it('se borra, y lo que decía queda en la bitácora; otra vez no hace nada', async () => {
    const [b, queda] = [uno(), uno({ cents: 5 })];
    await ponerBono(db, e, b, EL5);
    await ponerBono(db, e, queda, EL5);
    await quitarBono(db, e, b.id, EL20);
    await quitarBono(db, e, b.id, EL20);
    expect((await bonos()).map((x) => x.id)).toEqual([queda.id]);
    expect((await bitacora()).slice(2)).toEqual([['nomina.quitar_bono', b.id, 'Le quitó a Gaby el bono de $300 del 5 de enero: «Taller del sábado»', e.id]]);
  });

  it('con su periodo cerrado, no; el del siguiente sí', async () => {
    const [b, c] = [uno(), uno({ periodo: ENE2 })];
    await ponerBono(db, e, b, EL5);
    await cerrarDePrueba(db, ENE1);
    await ponerBono(db, e, c, EL20);
    await expect(quitarBono(db, e, b.id, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await quitarBono(db, e, c.id, EL20);
    expect((await bonos()).map((x) => x.id)).toEqual([b.id]);
    await expect(quitarBono(db, e, 'x', EL20)).rejects.toMatchObject(codigo('DATOS'));
  });
});

it('sin permiso para cambiar, nada', async () => {
  const b = uno();
  await ponerBono(db, e, b, EL5);
  for (const que of ['nada', 'ver'] as const) {
    const x = await quienCobra(db, que);
    await expect(ponerBono(db, x, uno(), EL5)).rejects.toBeInstanceOf(UserFacingError);
    await expect(quitarBono(db, x, b.id, EL5)).rejects.toBeInstanceOf(UserFacingError);
  }
  expect((await bonos()).map((x) => x.id)).toEqual([b.id]);
});
