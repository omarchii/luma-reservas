import { randomUUID } from 'node:crypto';
import { asc, eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { TOPE_NOMINA_CENTS, auditLog, nominaFrecuencia, nominaRegla, setting, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { moverInicio } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { calendarioDe, cuentaDePeriodo, leerBase, periodoCerrado } from '@/lib/nomina/leer';
import { periodoEn } from '@/lib/nomina/periodos';
import { type ReglaNueva, borrarRegla, cambiarRegla, ponerRegla, quienLaLleva, terminarRegla } from '@/lib/nomina/reglas-guardar';
import type { Cada } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { EMPIEZA, cerrarDePrueba, clase, empezado, otraCoach, quienCobra, regla, sinCandado } from './helpers/nomina';

/* Escribir las reglas de bono (spec 4c §5.1 a §5.3 y §16, 35). El 1 de enero de 2027 es viernes. */

const EL5 = at('2027-01-05', '10:00');
const EL20 = at('2027-01-20', '10:00');

let db: Db;
let st: Studio;
let e: Equipo;
let gaby: string;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  e = await quienCobra(db);
});

const codigo = (c: CodigoNomina, datos?: unknown) => expect.objectContaining(datos === undefined ? { name: 'NominaError', codigo: c } : { codigo: c, datos });
const nueva = (x: Partial<ReglaNueva> = {}): ReglaNueva => ({ condicion: 'vinieron', n: 4, por: null, dias: [], horas: [], cents: 5000, coachIds: [], desde: EMPIEZA, ...x });
const nClases = (x: Partial<ReglaNueva> = {}) => nueva({ condicion: 'n_clases', n: 2, por: 'quincena', cents: 50000, desde: null, ...x });
const reglas = () => db.select().from(nominaRegla).orderBy(asc(nominaRegla.orden));
const fechas = async () => (await reglas()).map((r) => [r.cents, r.desde, r.hasta]);
const una = async (id: string) => (await reglas()).find((r) => r.id === id);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(asc(auditLog.createdAt))).map((r) => [r.action, r.entityId, r.summary]);
const frecuencia = (coachId: string | null, cada: Cada, desde: string | null = null) => db.insert(nominaFrecuencia).values({ coachId, cada, desde, por: 'Ana', porId: 'prueba', createdAt: EL5 });
async function cerrar(coachId: string | null, ...dias: string[]) {
  const cierres: string[] = [];
  for (const d of dias) cierres.push(await cerrarDePrueba(db, periodoEn(calendarioDe(await leerBase(db)), coachId, d)!));
  return cierres;
}
/** Lo que dan las reglas a una coach en su periodo de ese día. */
async function dan(coachId: string, dia: string) {
  const base = await leerBase(db);
  const c = await cuentaDePeriodo(db, base, periodoEn(calendarioDe(base), coachId, dia)!, EL20);
  return c.coaches.find((x) => x.coachId === coachId)?.reglasCents ?? 0;
}
const termina = (id: string, hasta: string | null, vioHasta: string | null = null, now = EL20) => terminarRegla(db, e, { id, hasta, vioHasta }, now);

describe('el permiso', () => {
  it('sin «editar» no se guarda nada; sin «ver» no se lee nada', async () => {
    await empezado(db);
    const id = await regla(db, 'vinieron', 5000, { n: 4 });
    const [ver, nada] = [await quienCobra(db, 'ver', 'Vero'), await quienCobra(db, 'nada', 'Nada')];
    for (const quien of [ver, nada]) {
      for (const f of [
        () => ponerRegla(db, quien, nueva({ cents: 1 }), EL5),
        () => cambiarRegla(db, quien, { id, nueva: nueva({ cents: 1 }) }, EL5),
        () => terminarRegla(db, quien, { id, hasta: '2027-01-10', vioHasta: null }, EL5),
        () => borrarRegla(db, quien, id, EL5),
      ]) await expect(f()).rejects.toThrow(UserFacingError);
    }
    await expect(quienLaLleva(db, nada, { n: 1, por: 'quincena', coachIds: [] }, EL5)).rejects.toThrow(UserFacingError);
    expect((await quienLaLleva(db, ver, { n: 1, por: 'quincena', coachIds: [] }, EL5)).length).toBe(1);
    expect([await fechas(), await bitacora()]).toEqual([[[5000, EMPIEZA, null]], []]);
  });
});

describe('poner una regla', () => {
  it('las seis condiciones, con quién la puso y su renglón en la bitácora', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    const casos: [ReglaNueva, string][] = [
      [nueva(), '«Vinieron 4 o más»: $50 por clase, para todas las coaches, desde el 1 de enero'],
      [nueva({ condicion: 'por_alumna', cents: 2050, coachIds: [beto] }), '«Cada alumna desde la 4.ª»: $20.50 por alumna, para Beto, desde el 1 de enero'],
      [nueva({ condicion: 'se_lleno', n: null, coachIds: [gaby, beto, gaby] }), '«La clase se llenó»: $50 por clase, para Beto y Gaby, desde el 1 de enero'],
      [nueva({ condicion: 'dia_hora', n: null, dias: [5, 0, 5], horas: ['18:00', '08:00'], desde: '2027-02-03' }), '«Lunes y sábado, 8:00 AM y 6:00 PM»: $50 por clase, para todas las coaches, desde el 3 de febrero'],
      [nueva({ condicion: 'cubrio', n: null }), '«Cubrió a otra coach»: $50 por clase, para todas las coaches, desde el 1 de enero'],
      [nClases(), '«2 clases o más en la quincena»: $500 por quincena, para todas las coaches, desde el primer periodo'],
    ];
    const ids: string[] = [];
    for (const [r] of casos) ids.push((await ponerRegla(db, e, r, EL5)).id);
    const guardadas = await reglas();
    expect(guardadas.map((r) => r.id)).toEqual(ids);
    expect(guardadas[0]).toMatchObject({ condicion: 'vinieron', n: 4, por: null, dias: [], horas: [], cents: 5000, coachIds: [], desde: EMPIEZA, hasta: null, porQuien: 'Ana', porId: e.id, createdAt: EL5 });
    expect([guardadas[2].coachIds, guardadas[3].dias, guardadas[3].horas, guardadas[5].desde, guardadas[5].por]).toEqual([[gaby, beto].sort(), [0, 5], ['08:00', '18:00'], null, 'quincena']);
    expect(await bitacora()).toEqual(casos.map(([, dice], i) => ['nomina.regla', ids[i], `Puso la regla ${dice}`]));
  });

  it('se paga desde su día, y no antes', async () => {
    await empezado(db);
    for (const dia of ['2027-01-04', '2027-01-05']) await clase(db, st, dia, '08:00', { vinieron: 4 });
    await ponerRegla(db, e, nueva({ desde: '2027-01-05' }), EL20);
    expect(await dan(gaby, EMPIEZA)).toBe(5000);
  });

  it('datos que no son: los mismos que rechaza la base, y más', async () => {
    await empezado(db);
    const malas: Partial<ReglaNueva>[] = [
      { cents: 0 }, { cents: -1 }, { cents: 10.5 }, { cents: TOPE_NOMINA_CENTS + 1 }, { n: null }, { n: 0 }, { n: 1.5 }, { n: 2 ** 31 }, { por: 'semana' }, { dias: [1] }, { horas: ['08:00'] },
      { desde: null }, { desde: '2027-02-30' }, { desde: '' }, { coachIds: ['x'] }, { coachIds: [null as unknown as string] }, { condicion: 'otra' as 'cubrio' },
      { condicion: 'por_alumna', n: null }, { condicion: 'por_alumna', horas: ['08:00'] },
      { condicion: 'se_lleno' }, { condicion: 'cubrio' }, { condicion: 'cubrio', n: null, dias: [1] }, { condicion: 'se_lleno', n: null, por: 'semana' },
      { condicion: 'dia_hora', n: null }, { condicion: 'dia_hora', dias: [1] }, { condicion: 'dia_hora', n: null, dias: [7] }, { condicion: 'dia_hora', n: null, dias: [-1] },
      { condicion: 'dia_hora', n: null, horas: ['8:00'] }, { condicion: 'dia_hora', n: null, horas: ['24:00'] }, { condicion: 'dia_hora', n: null, horas: [''] }, { condicion: 'dia_hora', n: null, horas: ['08:00,09:00'] },
      { condicion: 'n_clases' }, { condicion: 'n_clases', por: 'quincena', n: null }, { condicion: 'n_clases', por: 'mes' as Cada }, { condicion: 'n_clases', por: 'quincena', dias: [1] },
    ];
    for (const x of malas) await expect(ponerRegla(db, e, nueva(x), EL5), JSON.stringify(x)).rejects.toEqual(codigo('DATOS'));
    for (const x of [null, undefined, {}]) await expect(ponerRegla(db, e, x as unknown as ReglaNueva, EL5)).rejects.toEqual(codigo('DATOS'));
    await ponerRegla(db, e, nueva({ cents: 1 }), EL5);
    await ponerRegla(db, e, nueva({ cents: TOPE_NOMINA_CENTS }), EL5);
    expect(await reglas()).toHaveLength(2);
  });

  it('más de dos años adelante no se guarda, y se contesta antes de tomar el candado; a dos justos, o más vieja, sí', async () => {
    await empezado(db);
    for (const desde of ['2029-01-06', '9999-01-01']) {
      for (const r of [nueva({ desde }), nClases({ desde })]) {
        await expect(ponerRegla(sinCandado, e, r, EL5), desde).rejects.toEqual(codigo('DATOS'));
        await expect(cambiarRegla(sinCandado, e, { id: randomUUID(), nueva: r }, EL5), desde).rejects.toEqual(codigo('DATOS'));
      }
      await expect(terminarRegla(sinCandado, e, { id: randomUUID(), hasta: desde, vioHasta: null }, EL5), desde).rejects.toEqual(codigo('DATOS'));
    }
    const { id } = await ponerRegla(db, e, nueva({ desde: '2024-12-01' }), EL5);
    await terminarRegla(db, e, { id, hasta: '2024-12-31', vioHasta: null }, EL5);
    await terminarRegla(db, e, { id, hasta: '2029-01-05', vioHasta: '2024-12-31' }, EL5);
    await cambiarRegla(db, e, { id, nueva: nueva({ desde: '2029-01-05' }) }, EL5);
    expect(await fechas()).toEqual([[5000, '2024-12-01', '2029-01-04'], [5000, '2029-01-05', null]]);
  });

  it('para algunas: tienen que ser instructoras que existen; una que ya salió, también', async () => {
    await empezado(db);
    const salio = await otraCoach(db, 'Sara', { removedAt: EL5 });
    const fundadora = await otraCoach(db, 'Rita', { kind: 'fundadora' });
    for (const id of [randomUUID(), fundadora]) await expect(ponerRegla(db, e, nueva({ coachIds: [gaby, id] }), EL5)).rejects.toEqual(codigo('NO_EXISTE'));
    await ponerRegla(db, e, nueva({ coachIds: [salio] }), EL5);
    expect(await reglas()).toHaveLength(1);
  });

  it('el mismo guardado dos veces no deja dos iguales', async () => {
    await empezado(db);
    for (const r of [nueva({ condicion: 'dia_hora', n: null, dias: [0, 5] }), nClases()]) await ponerRegla(db, e, r, EL5);
    await expect(ponerRegla(db, e, nueva({ condicion: 'dia_hora', n: null, dias: [5, 0] }), EL5)).rejects.toEqual(codigo('SIN_CAMBIOS'));
    await expect(ponerRegla(db, e, nClases({ desde: EMPIEZA }), EL5)).rejects.toEqual(codigo('SIN_CAMBIOS'));
    // Otra cantidad, otro día u otra coach sí es otra.
    for (const x of [{ cents: 6000 }, { desde: '2027-01-02' }, { coachIds: [gaby] }]) await ponerRegla(db, e, nueva({ condicion: 'dia_hora', n: null, dias: [5, 0], ...x }), EL5);
    expect([(await reglas()).length, (await bitacora()).length]).toEqual([5, 5]);
  });
});

describe('desde cuándo vale', () => {
  it('sin nada cerrado, cualquier día, también uno de antes del inicio', async () => {
    await empezado(db);
    await ponerRegla(db, e, nueva({ desde: '2026-12-01' }), EL5);
    expect(await fechas()).toEqual([[5000, '2026-12-01', null]]);
  });

  it('después del último día cerrado de todas sus coaches; con «todas», de cualquiera', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    // Gaby va por semana, cerrada hasta el 17; las demás, hasta el 15.
    await frecuencia(gaby, 'semana');
    await cerrar(gaby, '2027-01-01', '2027-01-04', '2027-01-11');
    await cerrar(beto, '2027-01-01');
    for (const [coachIds, cerrado, abierto] of [[[], '2027-01-17', '2027-01-18'], [[gaby, beto], '2027-01-17', '2027-01-18'], [[gaby], '2027-01-17', '2027-01-18'], [[beto], '2027-01-15', '2027-01-16']] as [string[], string, string][]) {
      await expect(ponerRegla(db, e, nueva({ coachIds, desde: cerrado }), EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
      await ponerRegla(db, e, nueva({ coachIds, desde: abierto }), EL20);
    }
    await expect(ponerRegla(db, e, nueva({ desde: '2026-12-01' }), EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    expect((await fechas()).map((f) => f[1])).toEqual(['2027-01-18', '2027-01-18', '2027-01-18', '2027-01-16']);
  });

  it('con «todas», lo cerrado de una que ya salió del equipo también cuenta', async () => {
    await empezado(db);
    const sara = await otraCoach(db, 'Sara');
    await frecuencia(sara, 'semana');
    await cerrar(sara, '2027-01-01', '2027-01-04', '2027-01-11');
    await cerrar(null, '2027-01-01');
    await db.update(teamMember).set({ removedAt: EL20 }).where(eq(teamMember.id, sara));
    await expect(ponerRegla(db, e, nueva({ desde: '2027-01-16' }), EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    await ponerRegla(db, e, nueva({ desde: '2027-01-18' }), EL20);
  });

  it('«N clases o más» para todas vale para las que lleguen después, aunque las de hoy vayan por la otra', async () => {
    await empezado(db);
    await frecuencia(gaby, 'semana');
    await ponerRegla(db, e, nClases({ desde: '2027-01-16' }), EL5);
    const beto = await otraCoach(db, 'Beto');
    for (const hora of ['08:00', '09:00']) await clase(db, st, '2027-01-20', hora, { coachId: beto, vinieron: 1 });
    expect(await dan(beto, '2027-01-20')).toBe(50000);
  });

  it('«N clases o más» empieza con un periodo de los suyos; en el primero de todos, sin día', async () => {
    await empezado(db);
    await frecuencia(gaby, 'semana');
    const beto = await otraCoach(db, 'Beto');
    for (const x of [
      { desde: '2027-01-02' }, { desde: '2027-01-15' }, { desde: '2026-12-16' }, { desde: '2027-01-18' }, { desde: '2027-01-17', por: 'semana' }, { desde: '2027-01-16', por: 'semana' },
      // Ella no va por quincena, ni él por semana: no la ganarían nunca.
      { desde: '2027-01-16', coachIds: [gaby] }, { desde: '2027-01-18', por: 'semana', coachIds: [beto] }, { desde: null, por: 'semana', coachIds: [beto] },
    ] as Partial<ReglaNueva>[]) await expect(ponerRegla(db, e, nClases(x), EL5), JSON.stringify(x)).rejects.toEqual(codigo('NO_ES_INICIO'));
    await ponerRegla(db, e, nClases({ cents: 1, desde: EMPIEZA }), EL5);
    await ponerRegla(db, e, nClases({ cents: 2, desde: '2027-01-16' }), EL5);
    await ponerRegla(db, e, nClases({ cents: 3, desde: '2027-01-18', por: 'semana' }), EL5);
    await ponerRegla(db, e, nClases({ cents: 4, por: 'semana', coachIds: [gaby] }), EL5);
    expect(await fechas()).toEqual([[1, null, null], [2, '2027-01-16', null], [3, '2027-01-18', null], [4, null, null]]);
  });

  it('«N clases o más» también desde un cambio de periodo que todavía no llega, con su corto', async () => {
    await empezado(db);
    await frecuencia(null, 'semana', '2027-01-16');
    await ponerRegla(db, e, nClases({ por: 'semana', desde: '2027-01-16' }), EL5);
    await expect(ponerRegla(db, e, nClases({ desde: '2027-01-16' }), EL5)).rejects.toEqual(codigo('NO_ES_INICIO'));
    await clase(db, st, '2027-01-16', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-16', '09:00', { vinieron: 1 });
    expect(await dan(gaby, '2027-01-16')).toBe(50000);
  });

  it('con el primer periodo ya cerrado, «desde el primer periodo» es un día cerrado', async () => {
    await empezado(db);
    await cerrar(null, EMPIEZA);
    for (const desde of [null, EMPIEZA]) await expect(ponerRegla(db, e, nClases({ desde }), EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    await ponerRegla(db, e, nClases({ desde: '2027-01-16' }), EL20);
  });

  it('la que empieza con el primer periodo se mueve con el inicio', async () => {
    await empezado(db, { inicio: '2027-01-16' });
    await ponerRegla(db, e, nClases({ desde: '2027-01-16' }), EL20);
    for (const hora of ['08:00', '09:00']) await clase(db, st, '2027-01-05', hora, { vinieron: 1 });
    await moverInicio(db, e, { inicio: EMPIEZA, vio: '2027-01-16' }, EL20);
    expect(await dan(gaby, '2027-01-05')).toBe(50000);
  });

  it('sin empezar se guardan las de por clase y la que empieza con el primer periodo', async () => {
    const { id } = await ponerRegla(db, e, nueva(), EL5);
    const n = await ponerRegla(db, e, nClases(), EL5);
    await expect(ponerRegla(db, e, nClases({ desde: EMPIEZA }), EL5)).rejects.toEqual(codigo('SIN_EMPEZAR'));
    await expect(termina(n.id, '2027-01-15')).rejects.toEqual(codigo('SIN_EMPEZAR'));
    const otra = await cambiarRegla(db, e, { id: n.id, nueva: nClases({ cents: 60000 }) }, EL5);
    await termina(id, '2027-01-10');
    expect(await fechas()).toEqual([[5000, EMPIEZA, '2027-01-10'], [60000, null, null]]);
    await borrarRegla(db, e, otra.id, EL5);
    expect(await quienLaLleva(db, e, { n: 1, por: 'quincena', coachIds: [] }, EL5)).toEqual([]);
  });

  it('con el día de inicio roto y algo cerrado no se guarda nada: no se sabe qué está cerrado', async () => {
    await empezado(db);
    const id = await regla(db, 'vinieron', 5000, { n: 4 });
    await cerrar(null, EMPIEZA);
    await db.update(setting).set({ value: { inicio: null, contarFaltas: false, pagarVacias: true } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    for (const f of [() => ponerRegla(db, e, nueva(), EL20), () => cambiarRegla(db, e, { id, nueva: nueva({ cents: 1 }) }, EL20), () => termina(id, '2027-01-05'), () => borrarRegla(db, e, id, EL20)]) await expect(f()).rejects.toEqual(codigo('SIN_EMPEZAR'));
    expect(await fechas()).toEqual([[5000, EMPIEZA, null]]);
  });
});

describe('terminar una regla', () => {
  it('una por clase: su último día cuenta y el siguiente no; se deshace', async () => {
    await empezado(db);
    for (const dia of ['2027-01-05', '2027-01-06']) await clase(db, st, dia, '08:00', { vinieron: 4 });
    const { id } = await ponerRegla(db, e, nueva(), EL5);
    await termina(id, '2027-01-05');
    expect(await dan(gaby, EMPIEZA)).toBe(5000);
    await termina(id, null, '2027-01-05');
    expect([await dan(gaby, EMPIEZA), await fechas()]).toEqual([10000, [[5000, EMPIEZA, null]]]);
    expect((await bitacora()).slice(1)).toEqual([
      ['nomina.regla_terminar', id, 'La regla «Vinieron 4 o más»: $50 por clase, para todas las coaches, desde el 1 de enero, termina el 5 de enero; antes, sin último día'],
      ['nomina.regla_terminar', id, 'La regla «Vinieron 4 o más»: $50 por clase, para todas las coaches, desde el 1 de enero, ya no tiene último día; antes, terminaba el 5 de enero'],
    ]);
  });

  it('nunca antes del último día cerrado; en ese mismo sí, y lo cerrado no cambia', async () => {
    await empezado(db);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 4 });
    const { id } = await ponerRegla(db, e, nueva(), EL5);
    const [cierre] = await cerrar(null, EMPIEZA);
    const foto = await periodoCerrado(db, e, cierre);
    for (const hasta of ['2027-01-14', '2026-12-01']) await expect(termina(id, hasta)).rejects.toEqual(codigo('DIA_CERRADO'));
    await termina(id, '2027-01-15');
    expect([await fechas(), (await periodoCerrado(db, e, cierre))]).toEqual([[[5000, EMPIEZA, '2027-01-15']], foto]);
  });

  it('con una excepción cerrada más tarde que la de todas, manda la más tarde', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await frecuencia(gaby, 'semana');
    const todas = await regla(db, 'vinieron', 1, { n: 4 });
    const suya = await regla(db, 'vinieron', 2, { n: 4, coachIds: [beto] });
    await cerrar(gaby, '2027-01-01', '2027-01-04', '2027-01-11');
    await cerrar(beto, '2027-01-01');
    await expect(termina(todas, '2027-01-16')).rejects.toEqual(codigo('DIA_CERRADO'));
    await termina(todas, '2027-01-17');
    await termina(suya, '2027-01-15');
    expect(await fechas()).toEqual([[1, EMPIEZA, '2027-01-17'], [2, EMPIEZA, '2027-01-15']]);
  });

  it('una que terminó dentro de lo cerrado no se vuelve a abrir ni se alarga', async () => {
    await empezado(db);
    const id = await regla(db, 'vinieron', 5000, { n: 4, hasta: '2027-01-10' });
    await cerrar(null, EMPIEZA);
    for (const hasta of [null, '2027-01-20']) await expect(termina(id, hasta, '2027-01-10')).rejects.toEqual(codigo('DIA_CERRADO'));
    const justo = await regla(db, 'vinieron', 6000, { n: 4, hasta: '2027-01-15' });
    await termina(justo, null, '2027-01-15');
    expect(await fechas()).toEqual([[5000, EMPIEZA, '2027-01-10'], [6000, EMPIEZA, null]]);
  });

  it('antes de su primer día, se borra; en ese mismo día, no', async () => {
    await empezado(db);
    const [a, b] = [await regla(db, 'vinieron', 1, { n: 4, desde: '2027-01-10' }), await regla(db, 'vinieron', 2, { n: 4, desde: '2027-01-10' })];
    await termina(a, '2027-01-09');
    await termina(b, '2027-01-10');
    expect(await fechas()).toEqual([[2, '2027-01-10', '2027-01-10']]);
    expect((await bitacora())[0]).toEqual(['nomina.regla_borrar', a, 'Borró la regla «Vinieron 4 o más»: $0.01 por clase, para todas las coaches, desde el 10 de enero']);
  });

  it('«N clases o más»: este periodo es el último, o en este ya no cuenta', async () => {
    await empezado(db);
    for (const dia of ['2027-01-05', '2027-01-06', '2027-01-18', '2027-01-19']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    const { id } = await ponerRegla(db, e, nClases(), EL5);
    for (const hasta of ['2027-01-20', '2027-01-30', '2027-01-16']) await expect(termina(id, hasta)).rejects.toEqual(codigo('NO_ES_INICIO'));
    const van = async () => [await dan(gaby, '2027-01-05'), await dan(gaby, '2027-01-18')];
    await termina(id, '2027-01-31');
    expect(await van()).toEqual([50000, 50000]);
    await termina(id, '2027-01-15', '2027-01-31');
    expect(await van()).toEqual([50000, 0]);
    await termina(id, null, '2027-01-15');
    expect(await van()).toEqual([50000, 50000]);
  });

  it('«N clases o más» que empezó en este periodo: «ya no cuenta» la borra', async () => {
    await empezado(db);
    const primera = await ponerRegla(db, e, nClases(), EL5);
    await termina(primera.id, '2026-12-31', null, EL5);
    const segunda = await ponerRegla(db, e, nClases({ desde: '2027-01-16' }), EL20);
    await termina(segunda.id, '2027-01-15');
    expect(await reglas()).toEqual([]);
    // Una de antes de que se moviera el inicio tampoco contó nunca.
    const movida = await regla(db, 'n_clases', 1, { n: 1, por: 'quincena', desde: '2027-01-16' });
    await moverInicio(db, e, { inicio: '2027-02-01', vio: EMPIEZA }, EL20);
    await termina(movida, '2027-01-31');
    expect(await una(movida)).toBeUndefined();
  });

  it('«N clases o más» por semana, ya en quincena: hasta el periodo de antes, aunque sea de la otra frecuencia', async () => {
    await empezado(db, { inicio: '2027-01-04', cada: 'semana' });
    await frecuencia(null, 'quincena', '2027-01-18');
    const id = await regla(db, 'n_clases', 50000, { n: 1, por: 'semana', desde: null });
    // Del 18 al 31 es su quincena corta: ahí la regla no cuenta, así que terminar con ella no le quita nada a nadie.
    await expect(termina(id, '2027-01-24')).rejects.toEqual(codigo('NO_ES_INICIO'));
    await termina(id, '2027-01-31');
    expect((await fechas())[0][2]).toBe('2027-01-31');
  });

  it('para todas, no la corta a medio periodo de una por el fin del de otra', async () => {
    await empezado(db);
    await otraCoach(db, 'Beto');
    await frecuencia(gaby, 'semana');
    const id = await regla(db, 'n_clases', 50000, { n: 1, por: 'quincena', desde: null });
    await expect(termina(id, '2027-01-10')).rejects.toEqual(codigo('NO_ES_INICIO'));
    // El primer corto de Gaby por quincena empieza el 25: el 24 acaba su semana, a media quincena de las demás.
    await frecuencia(gaby, 'quincena', '2027-01-25');
    await expect(termina(id, '2027-01-24')).rejects.toEqual(codigo('NO_ES_INICIO'));
    await termina(id, '2027-01-31');
  });

  it('cambiada mientras se veía, ya así, una que no está y datos que no son', async () => {
    await empezado(db);
    const id = await regla(db, 'vinieron', 5000, { n: 4, hasta: '2027-01-10' });
    await expect(termina(id, '2027-01-12')).rejects.toEqual(codigo('CAMBIO', { hasta: '2027-01-10' }));
    await expect(termina(id, '2027-01-10', '2027-01-10')).rejects.toEqual(codigo('SIN_CAMBIOS'));
    await expect(termina(randomUUID(), '2027-01-10')).rejects.toEqual(codigo('NO_EXISTE'));
    await expect(termina('x', '2027-01-10')).rejects.toEqual(codigo('DATOS'));
    for (const hasta of ['2027-02-30', '', undefined as unknown as string]) await expect(termina(id, hasta, '2027-01-10')).rejects.toEqual(codigo('DATOS'));
    expect([await fechas(), await bitacora()]).toEqual([[[5000, EMPIEZA, '2027-01-10']], []]);
  });
});

describe('cambiar una regla', () => {
  it('la de antes termina el día anterior y empieza la otra, en un solo renglón de la bitácora', async () => {
    await empezado(db);
    for (const dia of ['2027-01-05', '2027-01-06']) await clase(db, st, dia, '08:00', { vinieron: 5 });
    const { id } = await ponerRegla(db, e, nueva(), EL5);
    const otra = await cambiarRegla(db, e, { id, nueva: nueva({ n: 5, cents: 8000, desde: '2027-01-06' }) }, EL20);
    expect(await reglas()).toMatchObject([{ id, cents: 5000, hasta: '2027-01-05' }, { id: otra.id, n: 5, cents: 8000, desde: '2027-01-06', hasta: null, createdAt: EL20 }]);
    expect(await dan(gaby, EMPIEZA)).toBe(13000);
    expect((await bitacora()).slice(1)).toEqual([['nomina.regla_cambiar', otra.id, 'Cambió la regla «Vinieron 4 o más»: $50 por clase, para todas las coaches, desde el 1 de enero, que termina el 5 de enero, por «Vinieron 5 o más»: $80 por clase, para todas las coaches, desde el 6 de enero']]);
  });

  it('si nunca valió, la de antes se borra', async () => {
    await empezado(db);
    for (const desde of ['2027-01-10', '2027-01-09']) {
      const { id } = await ponerRegla(db, e, nueva({ desde: '2027-01-10' }), EL5);
      const otra = await cambiarRegla(db, e, { id, nueva: nueva({ cents: 6000, desde }) }, EL5);
      expect((await reglas()).map((r) => [r.id, r.desde])).toEqual([[otra.id, desde]]);
      expect((await bitacora()).at(-1)![2]).toContain('desde el 10 de enero, que se borró, por ');
      await borrarRegla(db, e, otra.id, EL5);
    }
  });

  it('no toca lo cerrado, ni por las coaches de la nueva ni por las de la de antes; y si falla, no queda nada a medias', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await frecuencia(gaby, 'semana');
    const suya = await regla(db, 'vinieron', 5000, { n: 4, coachIds: [gaby] });
    await cerrar(gaby, '2027-01-01', '2027-01-04', '2027-01-11');
    await cerrar(beto, '2027-01-01');
    for (const [coachIds, desde] of [[[beto], '2027-01-17'], [[gaby], '2027-01-17'], [[beto], '2027-01-15']] as [string[], string][]) await expect(cambiarRegla(db, e, { id: suya, nueva: nueva({ coachIds, desde }) }, EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    expect([await fechas(), await bitacora()]).toEqual([[[5000, EMPIEZA, null]], []]);
    await cambiarRegla(db, e, { id: suya, nueva: nueva({ coachIds: [beto], desde: '2027-01-18' }) }, EL20);
    expect(await fechas()).toEqual([[5000, EMPIEZA, '2027-01-17'], [5000, '2027-01-18', null]]);
  });

  it('una usada en un cierre se queda, y su foto también', async () => {
    await empezado(db);
    for (const hora of ['08:00', '09:00']) await clase(db, st, '2027-01-05', hora, { vinieron: 1 });
    const { id } = await ponerRegla(db, e, nClases(), EL5);
    const [cierre] = await cerrar(null, EMPIEZA);
    const foto = await periodoCerrado(db, e, cierre);
    await cambiarRegla(db, e, { id, nueva: nClases({ cents: 60000, desde: '2027-01-16' }) }, EL20);
    expect([await fechas(), await periodoCerrado(db, e, cierre)]).toEqual([[[50000, null, '2027-01-15'], [60000, '2027-01-16', null]], foto]);
    expect(foto.coaches[0].reglasCents).toBe(50000);
  });

  it('«N clases o más» no se corta a medio periodo, tampoco al cambiarla por otra condición', async () => {
    await empezado(db);
    const { id } = await ponerRegla(db, e, nClases(), EL5);
    await expect(cambiarRegla(db, e, { id, nueva: nueva({ desde: '2027-01-10' }) }, EL5)).rejects.toEqual(codigo('NO_ES_INICIO'));
    await cambiarRegla(db, e, { id, nueva: nueva({ desde: '2027-01-16' }) }, EL5);
    expect(await fechas()).toEqual([[50000, null, '2027-01-15'], [5000, '2027-01-16', null]]);
  });

  it('la que empieza con el primer periodo, por otra desde el mismo: se cambia sin dejar la de antes', async () => {
    await empezado(db);
    const { id } = await ponerRegla(db, e, nClases(), EL5);
    await cambiarRegla(db, e, { id, nueva: nClases({ n: 3 }) }, EL5);
    expect((await reglas()).map((r) => [r.n, r.desde])).toEqual([[3, null]]);
  });

  it('una con último día: si ya terminaba antes, no se alarga', async () => {
    await empezado(db);
    const id = await regla(db, 'vinieron', 5000, { n: 4, hasta: '2027-01-10' });
    await cambiarRegla(db, e, { id, nueva: nueva({ cents: 6000, desde: '2027-01-20' }) }, EL5);
    expect(await fechas()).toEqual([[5000, EMPIEZA, '2027-01-10'], [6000, '2027-01-20', null]]);
    const otra = await regla(db, 'vinieron', 7000, { n: 4, hasta: '2027-01-30' });
    await cambiarRegla(db, e, { id: otra, nueva: nueva({ cents: 8000, desde: '2027-01-20' }) }, EL5);
    expect((await fechas()).slice(2)).toEqual([[7000, EMPIEZA, '2027-01-19'], [8000, '2027-01-20', null]]);
  });

  it('sin cambiar nada, dos veces, una que no está y datos que no son', async () => {
    await empezado(db);
    const { id } = await ponerRegla(db, e, nueva(), EL5);
    for (const desde of [EMPIEZA, '2027-01-10']) await expect(cambiarRegla(db, e, { id, nueva: nueva({ desde }) }, EL5)).rejects.toEqual(codigo('SIN_CAMBIOS'));
    await expect(cambiarRegla(db, e, { id, nueva: nueva({ cents: 0 }) }, EL5)).rejects.toEqual(codigo('DATOS'));
    await expect(cambiarRegla(db, e, { id: 'x', nueva: nueva() }, EL5)).rejects.toEqual(codigo('DATOS'));
    await expect(cambiarRegla(db, e, { id: randomUUID(), nueva: nueva() }, EL5)).rejects.toEqual(codigo('NO_EXISTE'));
    const a = { id, nueva: nueva({ cents: 6000, desde: '2027-01-10' }) };
    await cambiarRegla(db, e, a, EL5);
    await expect(cambiarRegla(db, e, a, EL5)).rejects.toEqual(codigo('SIN_CAMBIOS'));
    expect(await fechas()).toEqual([[5000, EMPIEZA, '2027-01-09'], [6000, '2027-01-10', null]]);
  });
});

describe('borrar una regla', () => {
  it('una que no entró en ningún cierre; la segunda vez ya está', async () => {
    await empezado(db);
    const { id } = await ponerRegla(db, e, nClases(), EL5);
    await borrarRegla(db, e, id, EL5);
    await borrarRegla(db, e, id, EL5);
    await expect(borrarRegla(db, e, 'x', EL5)).rejects.toEqual(codigo('DATOS'));
    expect([await reglas(), (await bitacora()).slice(1)]).toEqual([[], [['nomina.regla_borrar', id, 'Borró la regla «2 clases o más en la quincena»: $500 por quincena, para todas las coaches, desde el primer periodo']]]);
  });

  it('una ya usada en un cierre no se borra: ni con día, ni desde el primer periodo, ni de antes del inicio', async () => {
    await empezado(db);
    const usadas = [await regla(db, 'vinieron', 1, { n: 4, desde: '2027-01-15' }), await regla(db, 'n_clases', 2, { n: 1, por: 'quincena', desde: null }), await regla(db, 'vinieron', 3, { n: 4, desde: '2026-12-01' })];
    const abierta = await regla(db, 'vinieron', 4, { n: 4, desde: '2027-01-16' });
    await cerrar(null, EMPIEZA);
    for (const id of usadas) await expect(borrarRegla(db, e, id, EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    await borrarRegla(db, e, abierta, EL20);
    expect((await fechas()).map((f) => f[0])).toEqual([1, 2, 3]);
  });

  it('con una excepción cerrada más tarde, la de todas ya entró en ese cierre', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await frecuencia(gaby, 'semana');
    const [todas, suya] = [await regla(db, 'vinieron', 1, { n: 4, desde: '2027-01-16' }), await regla(db, 'vinieron', 2, { n: 4, desde: '2027-01-16', coachIds: [beto] })];
    await cerrar(gaby, '2027-01-01', '2027-01-04', '2027-01-11');
    await cerrar(beto, '2027-01-01');
    await expect(borrarRegla(db, e, todas, EL20)).rejects.toEqual(codigo('DIA_CERRADO'));
    await borrarRegla(db, e, suya, EL20);
    expect((await fechas()).map((f) => f[0])).toEqual([1]);
  });
});

describe('cuántas lleva cada una', () => {
  it('en su periodo de hoy, solo quien va con esa frecuencia, por nombre: N − 1, N y N + 1', async () => {
    await empezado(db);
    const [ana, beto, cleo] = [await otraCoach(db, 'Ana Paula'), await otraCoach(db, 'Beto'), await otraCoach(db, 'Cleo')];
    await frecuencia(cleo, 'semana');
    // De la quincena de antes no cuenta ninguna; una cancelada y una por dar, tampoco.
    await clase(db, st, '2027-01-15', '08:00', { coachId: ana, vinieron: 1 });
    const horas = ['06:00', '07:00', '08:00', '09:00'];
    for (const [coachId, van, dia] of [[ana, 1, '2027-01-18'], [beto, 2, '2027-01-18'], [gaby, 3, '2027-01-19'], [cleo, 4, '2027-01-19']] as [string, number, string][])
      for (let i = 0; i < van; i++) await clase(db, st, dia, `${coachId === beto || coachId === cleo ? '1' : '0'}${horas[i].slice(1)}`, { coachId, vinieron: 1 });
    await clase(db, st, '2027-01-19', '20:00', { coachId: ana, queda: 'cancelada' });
    await clase(db, st, '2027-01-25', '08:00', { coachId: ana, queda: 'por_dar' });
    expect(await quienLaLleva(db, e, { n: 2, por: 'quincena', coachIds: [] }, EL20)).toEqual([
      { coachId: ana, nombre: 'Ana Paula', van: 1, ganada: false },
      { coachId: beto, nombre: 'Beto', van: 2, ganada: true },
      { coachId: gaby, nombre: 'Gaby', van: 3, ganada: true },
    ]);
    expect(await quienLaLleva(db, e, { n: 5, por: 'semana', coachIds: [] }, EL20)).toEqual([{ coachId: cleo, nombre: 'Cleo', van: 4, ganada: false }]);
    expect((await quienLaLleva(db, e, { n: 1, por: 'quincena', coachIds: [beto, cleo] }, EL20)).map((x) => x.nombre)).toEqual(['Beto']);
    for (const r of [{ n: 0, por: 'quincena' }, { n: null, por: 'quincena' }, { n: 1, por: null }] as { n: number | null; por: Cada | null }[]) await expect(quienLaLleva(db, e, { ...r, coachIds: [] }, EL20)).rejects.toEqual(codigo('DATOS'));
  });

  it('antes del día de inicio, nadie', async () => {
    await empezado(db, { inicio: '2027-02-01' });
    expect(await quienLaLleva(db, e, { n: 1, por: 'quincena', coachIds: [] }, EL20)).toEqual([]);
  });
});
