import { randomUUID } from 'node:crypto';
import { asc, eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaFrecuencia, nominaSalida, nominaSueldo, nominaSueldoPeriodo, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { cambiarFrecuencia, empezar, moverInicio, quitarCambio, verQuitarCambio } from '@/lib/nomina/ajustes';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { calendarioDe, cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import { periodoEn } from '@/lib/nomina/periodos';
import { escribirSueldoDePeriodo, ponerSueldo, quitarSueldo, quitarSueldoDePeriodo, sinSueldoDesde } from '@/lib/nomina/sueldos';
import type { Cada, PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { EMPIEZA, cambiarVisto, cerrarDePrueba, empezado, escribirVisto, otraCoach, quienCobra, quitarVisto, seVeSueldo, sueldo } from './helpers/nomina';

/* Escribir sueldos (spec 4c §4.1 y §4.3; prueba 9 de §12 y lecturas 20, 27, 31 a 33 y 37 de §16). El 1 de enero de 2027 es viernes. */

const P = (desde: string, hasta: string, cada: Cada, corto = false): PeriodoN => ({ desde, hasta, cada, corto });
const ENE1 = P('2027-01-01', '2027-01-15', 'quincena');
const ENE2 = P('2027-01-16', '2027-01-31', 'quincena');
const FEB1 = P('2027-02-01', '2027-02-15', 'quincena');
/** Con el cambio a semana desde el 16, que es sábado. */
const CORTO = P('2027-01-16', '2027-01-17', 'semana', true);
const SEM = P('2027-01-18', '2027-01-24', 'semana');
const EL5 = at('2027-01-05', '10:00');
const EL20 = at('2027-01-20', '10:00');
const quien = { por: 'Ana', porId: 'prueba', createdAt: EL5 };
const VIO = { deCents: 300000, fuera: '', incompleto: false, escrito: null };

let db: Db;
let gaby: string;
let e: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  gaby = (await makeStudio(db)).coachId;
  e = await quienCobra(db);
});

const falla = (codigo: string) => expect.objectContaining({ codigo });
const sueldos = async () => (await db.select().from(nominaSueldo).orderBy(asc(nominaSueldo.orden))).map((s) => [s.cents, s.cada, s.desde]);
const escritos = async () => (await db.select().from(nominaSueldoPeriodo).orderBy(asc(nominaSueldoPeriodo.desde))).map((w) => [w.cents, w.motivo, w.desde, w.hasta, w.cada]);
const idEscrito = async (desde: string) => (await db.select().from(nominaSueldoPeriodo)).find((w) => w.desde === desde)!.id;
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(asc(auditLog.createdAt))).map((a) => [a.action, a.summary]);
/** El sueldo de ese día: la cantidad, «falta» el nuevo, «cuánto» toca, o null si no lleva. */
async function lleva(dia: string, coachId = gaby) {
  const base = await leerBase(db);
  const c = (await cuentaDePeriodo(db, base, periodoEn(calendarioDe(base), coachId, dia)!, EL20)).coaches.find((x) => x.coachId === coachId);
  if (c?.frenos.some((f) => f.tipo === 'falta_sueldo')) return 'falta';
  if (c?.frenos.some((f) => f.tipo === 'falta_cuanto')) return 'cuánto';
  return c?.renglones.some((r) => r.tipo === 'sueldo') ? c.sueldoCents : null;
}
const poner = (cents: number, x: { cada?: Cada; desde?: string; coachId?: string } = {}, now = EL5) => ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents, ...x }, now);
const sin = (desde: string, now = EL5) => sinSueldoDesde(db, e, { coachId: gaby, desde }, now);
const escribir = (periodo: PeriodoN, cents: number, motivo: string | null = null, now = EL20) => escribirVisto(db, e, { coachId: gaby, periodo, cents, motivo }, now);
const aSemana = (desde = '2027-01-16') => db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana', desde });
const salio = (dia: string) => db.update(teamMember).set({ removedAt: at(dia, '09:00') }).where(eq(teamMember.id, gaby));

describe('el permiso', () => {
  it('sin «editar» no se guarda nada', async () => {
    await empezado(db);
    const id = await sueldo(db, gaby, 300000);
    for (const x of [await quienCobra(db, 'ver', 'Vero'), await quienCobra(db, 'nada', 'Nada')]) {
      for (const f of [
        () => ponerSueldo(db, x, { coachId: gaby, cada: 'quincena', cents: 350000, desde: '2027-01-16' }, EL5),
        () => sinSueldoDesde(db, x, { coachId: gaby, desde: '2027-01-16' }, EL5),
        () => quitarSueldo(db, x, id, EL5),
        () => escribirSueldoDePeriodo(db, x, { coachId: gaby, periodo: ENE1, cents: 1, motivo: 'x', vio: VIO }, EL5),
        () => quitarSueldoDePeriodo(db, x, { id: randomUUID(), vio: { cents: 1, motivo: null } }, EL5),
      ]) await expect(f()).rejects.toThrow(UserFacingError);
    }
    expect([await sueldos(), await escritos(), await bitacora()]).toEqual([[[300000, 'quincena', null]], [], []]);
  });
});

describe('poner un sueldo', () => {
  it('antes de empezar va sin día, y en el primer periodo también: se mueve con el inicio', async () => {
    await expect(poner(300000, { desde: '2027-01-01' })).rejects.toEqual(falla('SIN_EMPEZAR'));
    await poner(300000);
    await empezar(db, e, { inicio: '2027-01-16', cada: 'quincena' }, EL20);
    await poner(310000, { desde: '2027-01-16' }, EL20);
    await poner(350000, { desde: '2027-02-01' }, EL20);
    expect(await sueldos()).toEqual([[300000, 'quincena', null], [310000, 'quincena', null], [350000, 'quincena', '2027-02-01']]);
    await moverInicio(db, e, { inicio: '2027-01-01', vio: '2027-01-16' }, EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20'), await lleva('2027-02-05')]).toEqual([310000, 310000, 350000]);
    expect((await bitacora()).filter(([a]) => a === 'nomina.sueldo').map(([, s]) => s)).toEqual([
      'Le puso a Gaby un sueldo de $3,000 por quincena desde el primer periodo; antes, sin sueldo',
      'Le puso a Gaby un sueldo de $3,100 por quincena desde el primer periodo; antes, $3,000 por quincena',
      'Le puso a Gaby un sueldo de $3,500 por quincena desde el 1 de febrero; antes, $3,100 por quincena',
    ]);
  });

  it('con el inicio movido más allá de un aumento, el que se escribe después en el primer periodo sí vale', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await poner(350000, { desde: '2027-01-16' });
    await moverInicio(db, e, { inicio: '2027-02-01', vio: EMPIEZA }, EL5);
    expect(await lleva('2027-02-05')).toBe(350000);
    await poner(400000, { desde: '2027-02-01' });
    expect(await lleva('2027-02-05')).toBe(400000);
    await sin('2027-02-01');
    expect(await lleva('2027-02-05')).toBe(null);
    await poner(410000, { desde: '2027-02-01' });
    // De regreso, cada quien en su periodo.
    await moverInicio(db, e, { inicio: '2027-01-01', vio: '2027-02-01' }, EL5);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20'), await lleva('2027-02-05')]).toEqual([300000, 350000, 410000]);
  });

  it('un aumento desde un periodo abierto, también uno que ya terminó; en uno cerrado, no', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await cerrarDePrueba(db, ENE1);
    const { id } = await poner(350000, { desde: '2027-01-16' }, at('2027-02-03', '10:00'));
    expect((await db.select().from(nominaSueldo).where(eq(nominaSueldo.id, id)))[0]).toMatchObject({ coachId: gaby, por: 'Ana', porId: e.id, createdAt: at('2027-02-03', '10:00') });
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([300000, 350000]);
    for (const desde of ['2027-01-01', '2027-01-08']) {
      await expect(poner(360000, { desde })).rejects.toEqual(falla('PERIODO_CERRADO'));
      await expect(sin(desde)).rejects.toEqual(falla('PERIODO_CERRADO'));
    }
  });

  it('solo el primer día de un periodo de su frecuencia', async () => {
    await empezado(db);
    await aSemana();
    for (const [cada, desde] of [['quincena', '2027-01-02'], ['quincena', '2026-12-16'], ['semana', '2027-01-01'], ['quincena', '2027-01-16'], ['semana', '2027-01-25x'], ['quincena', undefined]] as const) {
      await expect(poner(300000, { cada, desde })).rejects.toEqual(falla(desde === '2027-01-25x' ? 'DATOS' : 'NO_ES_INICIO'));
    }
    // Uno por venir, de un cambio pendiente, sí.
    await poner(150000, { cada: 'semana', desde: '2027-01-18' });
    expect([await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([null, 150000]);
    for (const desde of ['2027-01-17', '2026-12-31']) await expect(sin(desde)).rejects.toEqual(falla('NO_ES_INICIO'));
  });

  it('datos que no son, y una coach que no está', async () => {
    await empezado(db);
    for (const cents of [0, -1, 9_999_901, 1.5, Number.NaN]) await expect(poner(cents, { desde: '2027-01-01' })).rejects.toEqual(falla('DATOS'));
    await expect(poner(1, { cada: 'mes' as Cada, desde: '2027-01-01' })).rejects.toEqual(falla('DATOS'));
    await expect(poner(1, { coachId: randomUUID(), desde: '2027-01-01' })).rejects.toEqual(falla('NO_EXISTE'));
    await poner(9_999_900, { desde: '2027-01-01' });
    expect(await sueldos()).toEqual([[9_999_900, 'quincena', null]]);
  });

  it('un año mal escrito se rechaza antes del candado: hasta dos años después de hoy', async () => {
    const sinBase = {} as Db;
    for (const desde of ['2029-01-21', '9999-01-01']) {
      await expect(ponerSueldo(sinBase, e, { coachId: gaby, cada: 'quincena', cents: 1, desde }, EL20)).rejects.toEqual(falla('DATOS'));
      await expect(sinSueldoDesde(sinBase, e, { coachId: gaby, desde }, EL20)).rejects.toEqual(falla('DATOS'));
      await expect(escribirSueldoDePeriodo(sinBase, e, { coachId: gaby, periodo: P(desde, desde, 'quincena'), cents: 1, motivo: null, vio: VIO }, EL20)).rejects.toEqual(falla('DATOS'));
    }
    await empezado(db);
    const EL16 = at('2027-01-16', '10:00');
    await poner(300000, { desde: '2029-01-16' }, EL16);
    expect((await sin('2029-01-16', EL16)).despues).toEqual([]);
    await expect(escribir(P('2029-01-16', '2029-01-31', 'quincena'), 1, null, EL16)).rejects.toEqual(falla('NO_HA_EMPEZADO'));
  });

  it('dos toques: el mismo desde el mismo periodo no se guarda otra vez; con otra cantidad, vale el último', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-16' });
    await expect(poner(300000, { desde: '2027-01-16' })).rejects.toEqual(falla('SIN_CAMBIOS'));
    await poner(310000, { desde: '2027-01-16' });
    await poner(300000, { desde: '2027-01-16' });
    expect(await lleva('2027-01-20')).toBe(300000);
    await sin('2027-01-16');
    await expect(sin('2027-01-16')).rejects.toEqual(falla('SIN_CAMBIOS'));
    await poner(300000, { desde: '2027-01-16' });
    expect([await lleva('2027-01-20'), (await sueldos()).length]).toEqual([300000, 5]);
  });

  it('puesto con el periodo ya empezado: el primer día cuenta completo; desde el segundo se pide cuánto toca, y puede ser $0', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await poner(300000, { desde: '2027-01-16' }, at('2027-01-16', '23:59'));
    await poner(300000, { desde: '2027-01-16', coachId: beto }, at('2027-01-17', '00:00'));
    expect([await lleva('2027-01-20'), await lleva('2027-01-20', beto)]).toEqual([300000, 'cuánto']);
    await escribirVisto(db, e, { coachId: beto, periodo: ENE2, cents: 0, motivo: null }, EL20);
    expect([await lleva('2027-01-20', beto), await lleva('2027-02-01', beto)]).toEqual([0, 300000]);
  });
});

describe('«Falta su sueldo»', () => {
  const casos = [['antes', at('2027-01-10', '10:00')], ['durante', at('2027-01-17', '10:00')], ['después', at('2027-01-27', '10:00')]] as const;
  it.each(casos)('escrito %s del corto, el servidor pone el día y no acepta otro; solo el corto pide cuánto toca', async (_, now) => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await aSemana();
    expect([await lleva('2027-01-15'), await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([300000, 'falta', 'falta']);
    await expect(poner(150000, { cada: 'semana', desde: '2027-01-18' }, now)).rejects.toEqual(falla('NO_ES_INICIO'));
    // La de antes no la pide.
    await expect(poner(310000, {}, now)).rejects.toEqual(falla('NO_ES_INICIO'));
    await poner(150000, { cada: 'semana' }, now);
    expect((await sueldos()).at(-1)).toEqual([150000, 'semana', '2027-01-16']);
    expect([await lleva('2027-01-15'), await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([300000, 'cuánto', 150000]);
    expect((await bitacora()).at(-1)![1]).toBe('Le puso a Gaby un sueldo de $1,500 por semana desde el 16 de enero; antes, faltaba escribirlo');
    await escribir(CORTO, 40000, null, now >= at('2027-01-16', '00:00') ? now : EL20);
    expect([await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([40000, 150000]);
    // Ya no falta: un aumento sí lleva su día.
    await expect(poner(160000, { cada: 'semana' }, now)).rejects.toEqual(falla('NO_ES_INICIO'));
    await poner(160000, { cada: 'semana', desde: '2027-01-25' }, now);
    expect([await lleva('2027-01-18'), await lleva('2027-01-25')]).toEqual([150000, 160000]);
  });

  it('con el mismo día puesto a mano también se acepta, y un aumento de la frecuencia de antes sigue pudiéndose', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await aSemana();
    await poner(320000, { desde: '2027-01-01' });
    await poner(150000, { cada: 'semana', desde: '2027-01-16' });
    expect([await lleva('2027-01-05'), await lleva('2027-01-18')]).toEqual([320000, 150000]);
  });

  it('todo cambiado a semana desde el inicio: el nuevo va sin día, como el de antes', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await cambiarVisto(db, e, { coachId: null, cada: 'semana', desde: 'inicio' }, EL5);
    expect(await lleva('2027-01-05')).toBe('falta');
    await poner(150000, { cada: 'semana' });
    expect((await sueldos()).at(-1)).toEqual([150000, 'semana', null]);
    // Va por semana desde el viernes 1: el primero es corto.
    expect([await lleva('2027-01-01'), await lleva('2027-01-05')]).toEqual(['cuánto', 150000]);
  });

  it('uno que cayó a media semana: falta desde esa semana', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-16' });
    await cambiarVisto(db, e, { coachId: null, cada: 'semana', desde: 'inicio' }, EL5);
    expect([await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual(['falta', 'falta']);
    await poner(150000, { cada: 'semana' });
    expect((await sueldos()).at(-1)).toEqual([150000, 'semana', '2027-01-11']);
    expect([await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([150000, 150000]);
  });

  it('uno por quincena y otro por semana desde el mismo primer periodo: cada quien es el suyo', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await cambiarVisto(db, e, { coachId: null, cada: 'semana', desde: 'inicio' }, EL5);
    await poner(150000, { cada: 'semana' });
    await cambiarVisto(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, EL5);
    await expect(poner(300000, { desde: '2027-01-01' })).rejects.toEqual(falla('SIN_CAMBIOS'));
    expect([await lleva('2027-01-05'), (await sueldos()).length]).toEqual([300000, 2]);
  });

  it('salió, cambió la frecuencia y regresó: vale desde el de su regreso, y en ese se pide cuánto toca', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await aSemana();
    await salio('2027-01-10');
    await expect(poner(150000, { cada: 'semana' }, EL20)).rejects.toEqual(falla('NO_ES_INICIO'));
    await db.update(teamMember).set({ removedAt: null }).where(eq(teamMember.id, gaby));
    await db.update(nominaSalida).set({ volvioAt: at('2027-01-20', '09:00') });
    expect([await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([null, 'falta']);
    await poner(150000, { cada: 'semana' }, EL20);
    expect((await sueldos()).at(-1)).toEqual([150000, 'semana', '2027-01-18']);
    expect([await lleva('2027-01-18'), await lleva('2027-01-25')]).toEqual(['cuánto', 150000]);
  });

  it('en uno ya cerrado no se busca: sale el primero abierto', async () => {
    await empezado(db);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana' });
    await cerrarDePrueba(db, P('2027-01-01', '2027-01-03', 'semana', true));
    await sueldo(db, gaby, 300000);
    await poner(150000, { cada: 'semana' });
    expect((await sueldos()).at(-1)).toEqual([150000, 'semana', '2027-01-04']);
  });

  it('se quita el cambio: se va el sueldo nuevo y vuelve el de antes', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await cambiarVisto(db, e, { coachId: null, cada: 'semana', desde: 'siguiente' }, EL5);
    const { id } = await poner(150000, { cada: 'semana' });
    const [cambio] = (await db.select().from(nominaFrecuencia)).filter((f) => f.desde !== null);
    expect((await verQuitarCambio(db, e, cambio.id, EL5)).sueldos).toEqual([{ id, coachId: gaby, nombre: 'Gaby', cents: 150000 }]);
    await quitarCambio(db, e, { frecuenciaId: cambio.id, vioSueldos: [id] }, EL5);
    expect([await sueldos(), await lleva('2027-01-20')]).toEqual([[[300000, 'quincena', null]], 300000]);
  });
});

describe('«Sin sueldo desde…»', () => {
  it('desde el primer día de un periodo; otro ya escrito para después sigue valiendo, y se dice', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await poner(350000, { desde: '2027-02-01' });
    await poner(360000, { desde: '2027-02-16' });
    expect(await sin('2027-02-16')).toMatchObject({ despues: [], frenan: [] });
    const { id, despues, frenan } = await sin('2027-01-16');
    expect([despues, frenan]).toEqual([['2027-02-01'], []]);
    expect((await sueldos()).at(-1)).toEqual([null, null, '2027-01-16']);
    expect((await bitacora()).at(-1)).toEqual(['nomina.sueldo', 'Dejó a Gaby sin sueldo desde el 16 de enero; antes, $3,000 por quincena. Después sigue el de $3,500 por quincena desde el 1 de febrero']);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20'), await lleva('2027-02-01'), await lleva('2027-02-16')]).toEqual([300000, null, 'cuánto', null]);
    await quitarSueldo(db, e, id, EL5);
    expect((await bitacora()).at(-1)).toEqual(['nomina.sueldo_quitar', 'Quitó el «Sin sueldo» de Gaby desde el 16 de enero']);
    expect(await lleva('2027-01-20')).toBe(300000);
  });

  it('dice desde qué periodo vale de verdad cada uno de después; el que deja un periodo en falta va aparte, con ese periodo', async () => {
    await empezado(db);
    const x = (cents: number, cada: Cada, desde: string) => sueldo(db, gaby, cents, { cada, desde });
    const [semanal] = [await x(150000, 'semana', '2027-01-18'), await x(300000, 'quincena', '2027-02-01')];
    // Uno a media quincena, cuando ya lleva otro, vale desde la que sigue; el que no llega a valer no se dice.
    await x(310000, 'quincena', '2027-02-08');
    await x(160000, 'semana', '2027-02-22');
    const { despues, frenan } = await sin('2027-01-16');
    expect(despues).toEqual(['2027-02-01', '2027-02-16']);
    expect(frenan).toEqual([{ sueldo: { id: semanal, cents: 150000, cada: 'semana', desde: '2027-01-18' }, periodo: ENE2 }]);
    expect((await bitacora()).at(-1)![1]).toBe(
      'Dejó a Gaby sin sueldo desde el 16 de enero; antes, faltaba escribirlo. Después sigue el de $3,000 por quincena desde el 1 de febrero y el de $3,100 por quincena desde el 16 de febrero. Falta su sueldo del 16 al 31 de enero, por el de $1,500 por semana desde el 18 de enero',
    );
  });

  it('el que frena desde el mismo periodo: no se promete que siga', async () => {
    await empezado(db, { cada: 'semana' });
    await poner(100000, { cada: 'semana', desde: '2027-01-01' });
    const { id } = await poner(150000, { cada: 'semana', desde: '2027-01-11' });
    await cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, EL5);
    expect(await sin('2027-01-01')).toMatchObject({ despues: [], frenan: [{ sueldo: { id }, periodo: ENE1 }] });
    expect((await bitacora()).at(-1)![1]).toBe('Dejó a Gaby sin sueldo desde el primer periodo; antes, faltaba escribirlo. Falta su sueldo del 1 al 15 de enero, por el de $1,500 por semana desde el 11 de enero');
  });

  it('con uno de la otra frecuencia para después: falta el suyo desde el periodo en que empieza, y al escribirlo se arregla', async () => {
    // Se empezó por semana; el sueldo por semana ya estaba para el lunes 25 cuando se cambió todo a quincena desde el inicio.
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await sueldo(db, gaby, 150000, { cada: 'semana', desde: '2027-01-25' });
    await sin('2027-01-16', EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20'), await lleva('2027-02-01')]).toEqual([300000, 'falta', 'falta']);
    // El primero que lo pide es el único que se acepta, y sin día escoge ese.
    await expect(poner(280000, { desde: '2027-02-01' }, EL20)).rejects.toEqual(falla('NO_ES_INICIO'));
    await poner(280000, {}, at('2027-01-16', '10:00'));
    expect((await sueldos()).at(-1)).toEqual([280000, 'quincena', '2027-01-16']);
    expect([await lleva('2027-01-20'), await lleva('2027-02-01')]).toEqual([280000, 280000]);
  });

  it('frenada por uno por semana después de «Sin sueldo»: el freno dice cuál, y se destraba quitándolo o escribiendo el suyo', async () => {
    const freno = async () => {
      const base = await leerBase(db);
      return (await cuentaDePeriodo(db, base, ENE1, EL20)).coaches.find((x) => x.coachId === gaby)?.frenos;
    };
    await empezado(db, { cada: 'semana' });
    await poner(100000, { cada: 'semana', desde: '2027-01-01' });
    const { id } = await poner(150000, { cada: 'semana', desde: '2027-01-11' });
    await cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, EL5);
    // Todavía sin «Sin sueldo»: falta el suyo por el cambio, no por ese.
    expect(await freno()).toEqual([{ tipo: 'falta_sueldo', coachId: gaby }]);
    await sin('2027-01-01');
    await expect(sin('2027-01-01')).rejects.toEqual(falla('SIN_CAMBIOS'));
    expect(await freno()).toEqual([{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 150000, cada: 'semana', desde: '2027-01-11' } }]);
    const { id: suyo } = await poner(280000);
    expect([await freno(), await lleva('2027-01-05')]).toEqual([[], 280000]);
    await quitarSueldo(db, e, suyo, EL20);
    expect(await lleva('2027-01-05')).toBe('falta');
    await quitarSueldo(db, e, id, EL20);
    expect([await freno(), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], null, null]);
  });

  /** Por semana, y con todo ya cambiado a quincena desde el inicio: lo que era por semana o de un corto queda a medio periodo. */
  const aQuincena = () => cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, EL5);
  const frenoDe = async (p: PeriodoN) => (await cuentaDePeriodo(db, await leerBase(db), p, EL20)).coaches.find((x) => x.coachId === gaby)?.frenos ?? [];

  it('quien nunca tuvo sueldo, con uno a medio periodo: falta, y se destraba escribiendo el suyo o quitando ese', async () => {
    await empezado(db, { cada: 'semana' });
    const { id } = await poner(150000, { cada: 'semana', desde: '2027-01-11' });
    await aQuincena();
    expect(await frenoDe(ENE1)).toEqual([{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 150000, cada: 'semana', desde: '2027-01-11' } }]);
    const suyo = await poner(280000);
    expect([await frenoDe(ENE1), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], 280000, 280000]);
    await quitarSueldo(db, e, suyo.id, EL20);
    await quitarSueldo(db, e, id, EL20);
    expect([await frenoDe(ENE1), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], null, null]);
  });

  it('uno por semana y después «Sin sueldo», los dos a media quincena: no se cierra en $0, y tiene las dos salidas', async () => {
    await empezado(db, { cada: 'semana' });
    const { id } = await poner(150000, { cada: 'semana', desde: '2027-01-04' });
    await sin('2027-01-11');
    await aQuincena();
    const freno = [{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 150000, cada: 'semana', desde: '2027-01-04' } }];
    expect(await frenoDe(ENE1)).toEqual(freno);
    expect(await cerrarPeriodo(db, e, { id: randomUUID(), periodo: ENE1, vio: { [gaby]: 0 } }, EL20)).toMatchObject({ estado: 'frenado', frenos: freno });
    const suyo = await poner(280000);
    expect([await frenoDe(ENE1), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], 280000, null]);
    await quitarSueldo(db, e, suyo.id, EL20);
    expect(await frenoDe(ENE1)).toEqual(freno);
    await quitarSueldo(db, e, id, EL20);
    expect([await frenoDe(ENE1), await lleva('2027-01-05')]).toEqual([[], null]);
  });

  it('si falta el de un periodo, se puede escribir desde uno anterior abierto si con eso deja de faltar; desde uno posterior, no', async () => {
    await empezado(db, { cada: 'semana' });
    await poner(150000, { cada: 'semana', desde: '2027-01-18' });
    await aQuincena();
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([null, 'falta']);
    await expect(poner(300000, { desde: '2027-02-01' })).rejects.toEqual(falla('NO_ES_INICIO'));
    const { id } = await poner(300000, { desde: '2027-01-01' });
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([300000, 300000]);
    await quitarSueldo(db, e, id, EL5);
    // Con «Sin sueldo» el 16, uno desde el 1 no llega a la 16-31: seguiría faltando.
    await sin('2027-01-16');
    await expect(poner(300000, { desde: '2027-01-01' })).rejects.toEqual(falla('NO_ES_INICIO'));
    await poner(290000);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([null, 290000]);
    await cerrarDePrueba(db, ENE1);
    await expect(poner(300000, { desde: '2027-01-01' }, EL20)).rejects.toEqual(falla('PERIODO_CERRADO'));
  });

  it('de su misma frecuencia, después de «Sin sueldo»: también falta, con las mismas dos salidas', async () => {
    await empezado(db, { cada: 'semana' });
    await sin('2027-01-04');
    // El cambio pendiente deja un corto del 11 al 15; al cambiarlo todo desde el inicio, el sueldo queda a medio periodo.
    await cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'siguiente', vioDesde: '2027-01-11' }, EL5);
    const { id } = await poner(300000, { desde: '2027-01-11' });
    await aQuincena();
    expect(await frenoDe(ENE1)).toEqual([{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 300000, cada: 'quincena', desde: '2027-01-11' } }]);
    const suyo = await poner(280000);
    expect([await frenoDe(ENE1), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], 280000, 300000]);
    await quitarSueldo(db, e, suyo.id, EL20);
    await quitarSueldo(db, e, id, EL20);
    expect([await frenoDe(ENE1), await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([[], null, null]);
  });

  it('«Sin sueldo» el 4 y uno por semana el 11: el quincenal destraba la 1-15, y la 16-31 lo vuelve a pedir', async () => {
    await empezado(db, { cada: 'semana' });
    await sin('2027-01-04');
    await poner(150000, { cada: 'semana', desde: '2027-01-11' });
    await aQuincena();
    await poner(280000);
    // El «Sin sueldo» del 4 es posterior al quincenal, que vale desde el 1.
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([280000, 'falta']);
    await cerrarDePrueba(db, ENE1);
    // Con la 1-15 cerrada, el del 11 ya no se quita: se escribe el de la 16-31, o se pone ahí «Sin sueldo».
    const [semanal] = (await db.select().from(nominaSueldo)).filter((x) => x.cada === 'semana');
    await expect(quitarSueldo(db, e, semanal.id, EL20)).rejects.toEqual(falla('PERIODO_CERRADO'));
    const no = await sin('2027-01-16', EL20);
    expect([await lleva('2027-01-20'), await frenoDe(ENE2)]).toEqual([null, []]);
    await quitarSueldo(db, e, no.id, EL20);
    await poner(290000, {}, EL20);
    expect([await lleva('2027-01-20'), await lleva('2027-02-01')]).toEqual([290000, 290000]);
  });

  it('en el primer periodo va sin día, y con «Falta su sueldo» también se puede', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await sin('2027-01-01');
    expect([(await sueldos()).at(-1), await lleva('2027-01-05')]).toEqual([[null, null, null], null]);
    await poner(300000, { desde: '2027-01-01' });
    await aSemana();
    expect(await lleva('2027-01-18')).toBe('falta');
    await sin('2027-01-16', EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-16'), await lleva('2027-01-18')]).toEqual([300000, null, null]);
    expect((await bitacora()).at(-1)![1]).toBe('Dejó a Gaby sin sueldo desde el 16 de enero; antes, faltaba escribirlo');
  });

  it('no borra lo escrito a mano: mientras no lleva sueldo no se usa ni frena, y si se deshace, vale otra vez', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await escribir(ENE1, 280000, 'Faltó un día');
    await escribir(ENE2, 100000, 'Media quincena');
    const todo = await escritos();
    const { id } = await sin('2027-01-16', EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20'), await escritos()]).toEqual([280000, null, todo]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.sueldo', 'Dejó a Gaby sin sueldo desde el 16 de enero; antes, $3,000 por quincena']);
    await quitarSueldo(db, e, id, EL20);
    expect([await lleva('2027-01-20'), await escritos()]).toEqual([100000, todo]);
  });
});

describe('quitar un sueldo', () => {
  it('el de un periodo abierto se quita y lo escrito para él se queda sin usarse; una que ya no está cuenta como quitada', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await sueldo(db, beto, 200000);
    const { id } = await poner(300000, { desde: '2027-01-01' });
    await escribir(ENE1, 280000, 'Faltó un día');
    await escribirVisto(db, e, { coachId: beto, periodo: ENE1, cents: 1, motivo: 'x' }, EL20);
    await quitarSueldo(db, e, id, EL20);
    await quitarSueldo(db, e, id, EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-05', beto), (await escritos()).map((x) => x[0]).sort()]).toEqual([null, 1, [1, 280000]]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.sueldo_quitar', 'Quitó el sueldo de Gaby de $3,000 por quincena desde el primer periodo']);
    await expect(quitarSueldo(db, e, 'no', EL20)).rejects.toEqual(falla('DATOS'));
  });

  it('al quitar un aumento vuelve el de antes', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    const { id } = await poner(350000, { desde: '2027-01-16' });
    expect(await lleva('2027-01-20')).toBe(350000);
    await quitarSueldo(db, e, id, EL20);
    expect([await lleva('2027-01-20'), await lleva('2027-02-01')]).toEqual([300000, 300000]);
  });

  it('si vuelve a faltar el de la frecuencia nueva, lo escrito espera: con el mismo vale, con otro se confirma', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await aSemana();
    const { id } = await poner(150000, { cada: 'semana' });
    await escribir(CORTO, 40000);
    await quitarSueldo(db, e, id, EL20);
    expect([await lleva('2027-01-16'), (await escritos()).length]).toEqual(['falta', 1]);
    const otra = await poner(150000, { cada: 'semana' }, EL20);
    expect(await lleva('2027-01-16')).toBe(40000);
    await quitarSueldo(db, e, otra.id, EL20);
    await poner(160000, { cada: 'semana' }, EL20);
    expect(await lleva('2027-01-16')).toBe('cuánto');
  });

  it('quitado y vuelto a poner: igual, vale lo escrito; con otra cantidad u otros días fuera, se confirma', async () => {
    await empezado(db);
    let { id } = await poner(300000, { desde: '2027-01-01' });
    await escribir(ENE1, 280000, 'Faltó un día');
    const otraVez = async (cents: number) => {
      await quitarSueldo(db, e, id, EL20);
      expect(await lleva('2027-01-05')).toBe(null);
      ({ id } = await poner(cents, { desde: '2027-01-01' }, EL20));
    };
    await otraVez(300000);
    expect(await lleva('2027-01-05')).toBe(280000);
    const cuenta = async () => {
      const base = await leerBase(db);
      return (await cuentaDePeriodo(db, base, ENE1, EL20)).coaches.find((c) => c.coachId === gaby)!;
    };
    await otraVez(310000);
    expect(await cuenta()).toMatchObject({ totalCents: 0, frenos: [{ tipo: 'falta_cuanto', porConfirmar: { escrito: { cents: 280000, deCents: 300000 }, ahora: { deCents: 310000 } } }] });
    await otraVez(300000);
    expect(await cuenta()).toMatchObject({ totalCents: 280000, frenos: [] });
    await quitarSueldo(db, e, id, EL20);
    await salio('2027-01-10');
    await poner(300000, { desde: '2027-01-01' }, EL20);
    expect(await cuenta()).toMatchObject({ totalCents: 0, frenos: [{ tipo: 'falta_cuanto', porConfirmar: { ahora: { deCents: 300000, fuera: '2027-01-10..2027-01-15' } } }] });
  });

  it('vuelto a poner con el periodo ya empezado: de completo pasa a incompleto, y al revés; las dos se confirman', async () => {
    await empezado(db);
    const { id } = await poner(300000, { desde: '2027-01-16' });
    await escribir(ENE2, 280000, 'Faltó un día');
    await quitarSueldo(db, e, id, EL20);
    const tarde = await poner(300000, { desde: '2027-01-16' }, EL20);
    expect(await seVeSueldo(db, gaby, ENE2)).toMatchObject({ deCents: 300000, fuera: '', escrito: { cents: 280000 } });
    expect(await lleva('2027-01-20')).toBe('cuánto');
    // Confirmada sin motivo, ya como incompleto. Puesto desde el primer periodo, la segunda quincena es completa.
    await escribir(ENE2, 280000);
    expect(await lleva('2027-01-20')).toBe(280000);
    await quitarSueldo(db, e, tarde.id, EL20);
    await poner(300000, { desde: '2027-01-01' }, EL20);
    expect([await lleva('2027-01-05'), await lleva('2027-01-20')]).toEqual([300000, 'cuánto']);
    await escribir(ENE2, 280000, 'Faltó un día');
    expect(await lleva('2027-01-20')).toBe(280000);
  });

  it('el que ya entró en un cierre, no: el del primer periodo cuenta como el día de inicio. Lo escrito en lo cerrado no se toca', async () => {
    await empezado(db);
    const primero = await sueldo(db, gaby, 300000);
    await escribir(ENE1, 280000, 'Faltó un día');
    await cerrarDePrueba(db, ENE1);
    await expect(quitarSueldo(db, e, primero, EL20)).rejects.toEqual(falla('PERIODO_CERRADO'));
    await expect(quitarVisto(db, e, await idEscrito('2027-01-01'), EL20)).rejects.toEqual(falla('PERIODO_CERRADO'));
    const { id } = await poner(350000, { desde: '2027-01-16' });
    await sin('2027-01-16', EL20);
    await quitarSueldo(db, e, id, EL20);
    expect([(await sueldos()).map((s) => s[0]), await escritos()]).toEqual([[300000, null], [[280000, 'Faltó un día', '2027-01-01', '2027-01-15', 'quincena']]]);
  });

  it('lo escrito en un periodo cerrado no se borra, aunque ahí no llevara sueldo', async () => {
    await empezado(db);
    await db.insert(nominaSueldoPeriodo).values({ ...quien, coachId: gaby, desde: ENE1.desde, hasta: ENE1.hasta, cada: 'quincena', cents: 5000, motivo: 'x', deCents: 300000, fuera: '' });
    await cerrarDePrueba(db, ENE1);
    const { id } = await poner(300000, { desde: '2027-01-16' }, EL20);
    await quitarSueldo(db, e, id, EL20);
    expect(await escritos()).toHaveLength(1);
  });

  it('antes de empezar también se quita', async () => {
    const { id } = await poner(300000);
    await quitarSueldo(db, e, id, EL5);
    expect(await sueldos()).toEqual([]);
  });
});

describe('el sueldo de un periodo', () => {
  it('el de un corto: la víspera se rechaza y su primer día ya se puede', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await aSemana();
    await poner(150000, { cada: 'semana' });
    await expect(escribir(CORTO, 40000, null, at('2027-01-15', '23:59'))).rejects.toEqual(falla('NO_HA_EMPEZADO'));
    expect(await escritos()).toEqual([]);
    await escribir(CORTO, 40000, null, at('2027-01-16', '00:00'));
    expect([await lleva('2027-01-16'), await escritos()]).toEqual([40000, [[40000, null, '2027-01-16', '2027-01-17', 'semana']]]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.sueldo_periodo', 'Escribió cuánto le toca a Gaby del 16 al 17 de enero, de su sueldo de $1,500 por semana: $400; antes, sin escribir']);
  });

  it('en uno completo, con su motivo y más de $0; también cuando ya empezó, no antes', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    for (const motivo of [null, '', '  \n']) await expect(escribir(ENE2, 250000, motivo)).rejects.toEqual(falla('FALTA_MOTIVO'));
    await expect(escribir(ENE2, 250000, 'a'.repeat(141))).rejects.toEqual(falla('DATOS'));
    await expect(escribir(ENE2, 0, 'Nada')).rejects.toEqual(falla('DATOS'));
    await expect(escribir(FEB1, 250000, 'Pronto')).rejects.toEqual(falla('NO_HA_EMPEZADO'));
    await escribir(ENE2, 250000, ' Faltó dos días ');
    expect([await lleva('2027-01-20'), await lleva('2027-02-01')]).toEqual([250000, 300000]);
    expect((await bitacora()).at(-1)![1]).toBe('Cambió el sueldo de Gaby del 16 al 31 de enero a $2,500: «Faltó dos días»; antes, $3,000');
    await escribir(ENE2, 260000, 'Faltó un día');
    expect(await escritos()).toEqual([[260000, 'Faltó un día', '2027-01-16', '2027-01-31', 'quincena']]);
    expect((await bitacora()).at(-1)![1]).toBe('Cambió el sueldo de Gaby del 16 al 31 de enero a $2,600: «Faltó un día»; antes, $2,500 («Faltó dos días»)');
    // Dos toques: ni otra fila ni otro renglón.
    await escribir(ENE2, 260000, 'Faltó un día');
    expect(await bitacora()).toHaveLength(2);
  });

  it('si pasa de completo a incompleto, o al revés, mientras alguien escribe: «Cambió», con lo de ahora, y no «Escribe el motivo»', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    // Puesto tarde, pero ya tenía uno: es un aumento, y la 16-31 va completa.
    await poner(350000, { desde: '2027-01-16' }, EL20);
    const guarda = (vio: Awaited<ReturnType<typeof seVeSueldo>>, motivo: string | null) => escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: ENE2, cents: 260000, motivo, vio }, EL20);
    const cambio = (incompleto: boolean) => expect.objectContaining({ codigo: 'CAMBIO', datos: { deCents: 350000, fuera: '', incompleto, escrito: null } });
    const completo = await seVeSueldo(db, gaby, ENE2);
    expect(completo).toEqual({ deCents: 350000, fuera: '', incompleto: false, escrito: null });
    const { id } = await sin('2027-01-01', EL20);
    await expect(guarda(completo, 'Faltó')).rejects.toEqual(cambio(true));
    const incompleto = await seVeSueldo(db, gaby, ENE2);
    await quitarSueldo(db, e, id, EL20);
    await expect(guarda(incompleto, null)).rejects.toEqual(cambio(false));
    // Sin que nada cambiara, el completo sigue pidiendo su motivo.
    await expect(guarda(completo, null)).rejects.toEqual(falla('FALTA_MOTIVO'));
    expect(await escritos()).toEqual([]);
  });

  it('de completo a incompleto: se escribe otra vez, sin motivo, en la misma fila', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await escribir(ENE2, 250000, 'Faltó dos días');
    await salio('2027-01-20');
    expect(await lleva('2027-01-20')).toBe('cuánto');
    // Uno incompleto va sin motivo.
    await expect(escribir(ENE2, 200000, 'Faltó dos días')).rejects.toEqual(falla('CAMBIO'));
    await escribir(ENE2, 100000);
    expect([await lleva('2027-01-20'), await escritos()]).toEqual([100000, [[100000, null, '2027-01-16', '2027-01-31', 'quincena']]]);
    expect((await bitacora()).at(-1)![1]).toBe('Escribió cuánto le toca a Gaby del 16 al 31 de enero, de su sueldo de $3,000 por quincena: $1,000; antes, $2,500 («Faltó dos días»)');
  });

  /** El freno de lo escrito que ya no vale, con lo viejo y lo de hoy. */
  const porConfirmar = async (p: PeriodoN) => {
    const base = await leerBase(db);
    const c = (await cuentaDePeriodo(db, base, p, EL20)).coaches.find((x) => x.coachId === gaby)!;
    const f = c.frenos.find((x) => x.tipo === 'falta_cuanto');
    return f?.porConfirmar ? [c.sueldoCents, f.porConfirmar.escrito.cents, f.porConfirmar.escrito.motivo, f.porConfirmar.escrito.deCents, f.porConfirmar.ahora.deCents] : null;
  };

  it('un completo escrito sobre $6,000, con el sueldo ya en $600: no se paga ni se cierra; confirmarlo guarda lo de hoy', async () => {
    await empezado(db);
    await poner(600000, { desde: '2027-01-01' });
    await escribir(ENE1, 400000, 'Faltó unos días');
    const { id } = await poner(60000, { desde: '2027-01-01' });
    expect([await lleva('2027-01-05'), await porConfirmar(ENE1)]).toEqual(['cuánto', [0, 400000, 'Faltó unos días', 600000, 60000]]);
    // Lo que se manda viendo todavía los $6,000 no se guarda.
    const viendo = (vio: { deCents: number; fuera: string }, cents = 400000) => escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: ENE1, cents, motivo: 'Faltó unos días', vio: { ...vio, incompleto: false, escrito: { cents: 400000, motivo: 'Faltó unos días' } } }, EL20);
    for (const vio of [{ deCents: 600000, fuera: '' }, { deCents: 60000, fuera: '2027-01-10..2027-01-15' }]) {
      for (const cents of [400000, 50000]) await expect(viendo(vio, cents)).rejects.toEqual(expect.objectContaining({ codigo: 'CAMBIO', datos: { deCents: 60000, fuera: '', incompleto: false, escrito: expect.objectContaining({ cents: 400000 }) } }));
    }
    expect(await escritos()).toEqual([[400000, 'Faltó unos días', '2027-01-01', '2027-01-15', 'quincena']]);
    // Si el sueldo vuelve a ser el de antes, vale otra vez sola; y si cambia de nuevo, se vuelve a pedir.
    await quitarSueldo(db, e, id, EL20);
    expect([await lleva('2027-01-05'), await porConfirmar(ENE1)]).toEqual([400000, null]);
    await poner(60000, { desde: '2027-01-01' });
    await viendo({ deCents: 60000, fuera: '' });
    const n = (await bitacora()).length;
    await viendo({ deCents: 60000, fuera: '' });
    expect(await bitacora()).toHaveLength(n);
    expect([await lleva('2027-01-05'), await porConfirmar(ENE1), (await escritos()).length]).toEqual([400000, null, 1]);
    expect((await bitacora()).at(-1)).toEqual([
      'nomina.sueldo_periodo', 'Confirmó $4,000 para Gaby del 1 al 15 de enero, de su sueldo de $600 por quincena: «Faltó unos días»; antes, $4,000 («Faltó unos días»), de $6,000 por quincena',
    ]);
  });

  it('por confirmar también se cambia por otra cantidad, o se quita para pagar su sueldo normal', async () => {
    await empezado(db);
    await poner(600000, { desde: '2027-01-01' });
    await escribir(ENE1, 400000, 'Faltó unos días');
    await poner(60000, { desde: '2027-01-01' });
    await escribir(ENE1, 50000, 'Faltó un día');
    expect([await lleva('2027-01-05'), (await bitacora()).at(-1)![1]]).toEqual([50000, 'Cambió el sueldo de Gaby del 1 al 15 de enero a $500: «Faltó un día»; antes, $4,000 («Faltó unos días»)']);
    await poner(70000, { desde: '2027-01-01' });
    expect(await lleva('2027-01-05')).toBe('cuánto');
    await quitarVisto(db, e, await idEscrito('2027-01-01'), EL20);
    expect([await lleva('2027-01-05'), await porConfirmar(ENE1)]).toEqual([70000, null]);
  });

  it('dos con la misma pantalla: la que confirma lo viejo no tapa lo que la otra ya cambió o quitó', async () => {
    await empezado(db);
    await poner(300000, { desde: '2027-01-01' });
    await escribir(ENE1, 250000, 'Faltó');
    await poner(400000, { desde: '2027-01-01' });
    const vio = await seVeSueldo(db, gaby, ENE1);
    expect(vio).toEqual({ deCents: 400000, fuera: '', incompleto: false, escrito: { id: await idEscrito('2027-01-01'), cents: 250000, motivo: 'Faltó' } });
    const guarda = (cents: number, motivo = 'Faltó') => escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: ENE1, cents, motivo, vio }, EL20);
    const cambio = (escrito: unknown) => expect.objectContaining({ codigo: 'CAMBIO', datos: { deCents: 400000, fuera: '', incompleto: false, escrito } });
    // Un doble toque: la segunda vez ya está guardado, aunque lo que se veía sea lo de antes.
    await guarda(350000);
    const n = (await bitacora()).length;
    await guarda(350000);
    expect([await lleva('2027-01-05'), (await bitacora()).length]).toEqual([350000, n]);
    const id = await idEscrito('2027-01-01');
    for (const cents of [250000, 260000]) await expect(guarda(cents)).rejects.toEqual(cambio({ id, cents: 350000, motivo: 'Faltó' }));
    // Solo cambió el motivo: también es otra cosa.
    await escribir(ENE1, 250000, 'Otro motivo');
    await expect(guarda(250000)).rejects.toEqual(cambio({ id, cents: 250000, motivo: 'Otro motivo' }));
    await quitarVisto(db, e, id, EL20);
    await expect(guarda(250000)).rejects.toEqual(cambio(null));
    expect([await lleva('2027-01-05'), await escritos()]).toEqual([400000, []]);
  });

  it('no había nada escrito y otra persona ya escribió: tampoco la tapa', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    const vio = await seVeSueldo(db, gaby, ENE1);
    await escribir(ENE1, 250000, 'Faltó');
    await expect(escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: ENE1, cents: 100000, motivo: 'Faltó', vio }, EL20)).rejects.toEqual(falla('CAMBIO'));
    expect(await lleva('2027-01-05')).toBe(250000);
  });

  it('quitar no se lleva una cantidad distinta de la que se veía; dos toques, sí cuenta como quitada', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await escribir(ENE1, 250000, 'Faltó');
    const id = await idEscrito('2027-01-01');
    const quitar = (cents: number, motivo: string | null) => quitarSueldoDePeriodo(db, e, { id, vio: { cents, motivo } }, EL20);
    await escribir(ENE1, 280000, 'Faltó medio día');
    for (const [cents, motivo] of [[250000, 'Faltó'], [280000, 'Faltó'], [250000, 'Faltó medio día'], [280000, null]] as const) {
      await expect(quitar(cents, motivo)).rejects.toEqual(expect.objectContaining({ codigo: 'CAMBIO', datos: { escrito: { id, cents: 280000, motivo: 'Faltó medio día' } } }));
    }
    expect(await lleva('2027-01-05')).toBe(280000);
    await quitar(280000, 'Faltó medio día');
    await quitar(280000, 'Faltó medio día');
    expect([await lleva('2027-01-05'), (await bitacora()).filter((x) => x[0] === 'nomina.sueldo_periodo_quitar').length]).toEqual([300000, 1]);
  });

  it('volvió después de escribir cuánto le tocaba: se confirma con sus días de hoy', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await salio('2027-01-20');
    await escribir(ENE2, 100000);
    expect(await lleva('2027-01-20')).toBe(100000);
    await db.update(teamMember).set({ removedAt: null, updatedAt: at('2027-01-25', '09:00') }).where(eq(teamMember.id, gaby));
    expect([await lleva('2027-01-20'), await porConfirmar(ENE2)]).toEqual(['cuánto', [0, 100000, null, 300000, 300000]]);
    await escribir(ENE2, 100000);
    expect(await lleva('2027-01-20')).toBe(100000);
    expect((await bitacora()).at(-1)![1]).toBe(
      'Confirmó $1,000 para Gaby del 16 al 31 de enero, de su sueldo de $3,000 por quincena, con los días fuera del equipo del 20 al 24 de enero; antes, $1,000, de $3,000 por quincena, con los días fuera del equipo del 20 al 31 de enero',
    );
  });

  it('el periodo dejó de existir al mover el inicio y volvió: con el mismo sueldo vale, con otro se confirma', async () => {
    const CORTO1 = P('2027-01-08', '2027-01-15', 'quincena', true);
    await empezado(db, { inicio: '2027-01-08' });
    await sueldo(db, gaby, 300000);
    await escribir(CORTO1, 160000);
    const mover = (inicio: string, vio: string) => moverInicio(db, e, { inicio, vio }, EL20);
    await mover('2027-01-01', '2027-01-08');
    expect([await lleva('2027-01-08'), await porConfirmar(ENE1)]).toEqual([300000, null]);
    await mover('2027-01-08', '2027-01-01');
    expect(await lleva('2027-01-08')).toBe(160000);
    await mover('2027-01-01', '2027-01-08');
    await poner(200000, { desde: '2027-01-01' });
    await mover('2027-01-08', '2027-01-01');
    expect([await lleva('2027-01-08'), await porConfirmar(CORTO1)]).toEqual(['cuánto', [0, 160000, null, 300000, 200000]]);
  });

  it('sin sueldo, si falta el nuevo, cerrado, o un periodo que no es de ella', async () => {
    await empezado(db);
    await expect(escribir(ENE1, 1000)).rejects.toEqual(falla('NO_LLEVA_SUELDO'));
    await sueldo(db, gaby, 300000);
    await aSemana();
    await expect(escribir(SEM, 1000)).rejects.toEqual(falla('FALTA_SUELDO'));
    for (const p of [ENE2, P('2027-01-01', '2027-01-14', 'quincena', true), P('2027-01-01', '2027-01-15', 'semana')]) await expect(escribir(p, 1000)).rejects.toEqual(falla('NO_EXISTE'));
    await expect(escribirVisto(db, e, { coachId: randomUUID(), periodo: ENE1, cents: 1000, motivo: 'x' }, EL20)).rejects.toEqual(falla('NO_EXISTE'));
    for (const [p, cents] of [[ENE1, -1], [ENE1, 9_999_901], [ENE1, 0.5], [{ ...ENE1, desde: 'x' }, 1]] as const) await expect(escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: p, cents, motivo: 'x', vio: VIO }, EL20)).rejects.toEqual(falla('DATOS'));
    await cerrarDePrueba(db, ENE1);
    await expect(escribir(ENE1, 1000, 'Tarde')).rejects.toEqual(falla('PERIODO_CERRADO'));
    expect([await escritos(), await bitacora()]).toEqual([[], []]);
  });

  it('se quita: el completo regresa a su sueldo y el incompleto se vuelve a pedir', async () => {
    await empezado(db, { inicio: '2027-01-08' });
    await sueldo(db, gaby, 300000);
    await escribir(P('2027-01-08', '2027-01-15', 'quincena', true), 160000);
    await escribir(ENE2, 250000, 'Faltó dos días');
    for (const desde of ['2027-01-08', '2027-01-16']) {
      const id = await idEscrito(desde);
      await quitarVisto(db, e, id, EL20);
      await quitarVisto(db, e, id, EL20);
    }
    expect([await lleva('2027-01-08'), await lleva('2027-01-20')]).toEqual(['cuánto', 300000]);
    expect((await bitacora()).slice(2)).toEqual([
      ['nomina.sueldo_periodo_quitar', 'Quitó lo escrito para Gaby del 8 al 15 de enero, $1,600'],
      ['nomina.sueldo_periodo_quitar', 'Quitó lo escrito para Gaby del 16 al 31 de enero, $2,500 («Faltó dos días»)'],
    ]);
    await expect(quitarSueldoDePeriodo(db, e, { id: 'no', vio: { cents: 1, motivo: null } }, EL20)).rejects.toEqual(falla('DATOS'));
  });

  it('sin empezar', async () => {
    await expect(escribir(ENE1, 1000)).rejects.toEqual(falla('SIN_EMPEZAR'));
    await expect(sin('2027-01-01')).rejects.toEqual(falla('SIN_EMPEZAR'));
  });
});
