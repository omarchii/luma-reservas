import { randomUUID } from 'node:crypto';
import { and, eq, isNull, like, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDb, createDb, type Db, type Tx } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLog, booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaDiferencia, nominaFrecuencia, nominaPago, nominaSueldoPeriodo, teamMember, user } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarCoach, cancelarClase } from '@/lib/equipo/clases';
import { pasarLista } from '@/lib/equipo/lista';
import { cambiarFrecuencia } from '@/lib/nomina/ajustes';
import { ponerBono } from '@/lib/nomina/bonos';
import { type AlCerrar, cerrarPeriodo } from '@/lib/nomina/cerrar';
import { decidirClase } from '@/lib/nomina/clases';
import { ponerCorreccion } from '@/lib/nomina/correcciones';
import { decidir, diferencias, noPagarla } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase, periodosAbiertos } from '@/lib/nomina/leer';
import { corregirPagada, marcarPagada, marcarTodas, quitarPagada } from '@/lib/nomina/pago';
import { escribirSueldoDePeriodo, ponerSueldo, quitarSueldoDePeriodo } from '@/lib/nomina/sueldos';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { removeTeamMember } from '@/lib/team/service';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeMember } from '../helpers/db';
import { makeEquipo } from '../helpers/equipo';
import { clase, empezado, escribirVisto, otraCoach, quienCobra, sueldo, tarifa } from '../helpers/nomina';
import { startRealPostgres, type RealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/*
 * Dos a la vez en el pago a coaches (spec 4c §7, §8.1 y §11; pruebas 10, 12, 14 y 16 de §12), con los servicios de verdad. Lo
 * que espera se comprueba en `pg_stat_activity` antes de soltar el candado (`overlap`); lo que no debe esperar corre completo
 * con el candado todavía tomado y con `lock_timeout`, así que si esperara, falla. La foto no se borra: cada caso, su base.
 */

const ENE1: PeriodoN = { desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena', corto: false };
const ENE2: PeriodoN = { ...ENE1, desde: '2027-01-16', hasta: '2027-01-31' };
const EL16 = at('2027-01-16', '10:00');
const MAS_TARDE = at('2027-01-16', '10:05');

let servidor: RealPostgres;
let ctx: RealPostgres;
let n = 0;
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);

async function baseNueva(nombre: string, molde?: string): Promise<{ db: Db; url: string }> {
  await servidor.db.execute(sql.raw(`create database "${nombre}"${molde ? ` template "${molde}"` : ''}`));
  const url = servidor.url.replace(/\/luma$/, `/${nombre}`);
  return { db: createDb(url), url };
}
beforeAll(async () => {
  servidor = await startRealPostgres();
  const { db, url } = await baseNueva('molde');
  await runMigrations(db, url);
  await closeDb(db);
});
afterAll(() => servidor?.stop());

let db: Db;
let st: Studio;
let gaby: string;
let ana: Equipo;
let beto: Equipo;
/** Quien corrige listas: sin ningún permiso del pago. */
let recepcion: Equipo;
beforeEach(async () => {
  const extras: Db[] = [];
  const { db: suya, url } = await baseNueva(`caso_${++n}`, 'molde');
  const abrir = (u: string) => {
    extras.push(createDb(u));
    return extras.at(-1)!;
  };
  const cerrarTodo = async () => void (await Promise.allSettled([suya, ...extras.splice(0)].map((d) => closeDb(d))));
  ctx = { db: suya, url, newDb: () => abrir(url), closeExtras: cerrarTodo, stop: cerrarTodo };
  sinEsperar = () => abrir(`${url}?options=${encodeURIComponent('-c lock_timeout=2000')}`);
  db = suya;
  st = await makeStudio(db);
  gaby = st.coachId;
  ana = await quienCobra(db, 'editar', 'Ana');
  beto = await quienCobra(db, 'editar', 'Beto');
  recepcion = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'lista.corregir'] });
});
afterEach(() => ctx.closeExtras());

/** Otra conexión que no aguanta un candado: a los 2 segundos falla. */
let sinEsperar: () => Db;
const candado = (tx: Tx) => tx.execute(sql`lock table nomina_cierre in share row exclusive mode`);
/** Detiene a quien cierra ya con todo leído y su primera fila escrita: no puede guardar a las coaches. */
const aMedioCerrar = (tx: Tx) => tx.execute(sql`lock table nomina_cierre_coach in share row exclusive mode`);

const vioDe = async () => Object.fromEntries((await cuentaDePeriodo(db, await leerBase(db), ENE1, EL16)).coaches.map((c) => [c.coachId, c.totalCents]));
const cerrar = (d: Db, e: Equipo, vio: Record<string, number>, now = EL16) => cerrarPeriodo(d, e, { id: randomUUID(), periodo: ENE1, vio }, now);
/** Ya cerrado, sin nadie más: la escena de lo que viene después. */
async function cerrado(): Promise<string> {
  const r = await cerrar(db, ana, await vioDe());
  if (r.estado !== 'cerrado') throw new Error(`No se cerró: ${JSON.stringify(r)}`);
  return r.cierreId;
}
const reservaDe = async (claseId: string) => (await db.select().from(booking).where(eq(booking.classId, claseId)))[0];
/** Se corrige la lista: su única alumna sí vino. */
async function siVino(claseId: string): Promise<(d: Db) => Promise<unknown>> {
  const { id } = await reservaDe(claseId);
  return (d) => pasarLista(d, recepcion, { bookingId: id, mark: 'llego' }, EL16);
}
const fotoDe = () => db.select({ cents: nominaCierreRenglon.cents, claseId: nominaCierreRenglon.claseId }).from(nominaCierreRenglon);
const bitacora = async (accion = 'nomina.%') => (await db.select({ accion: auditLog.action }).from(auditLog).where(like(auditLog.action, accion))).map((x) => x.accion);
const difs = async () => (await diferencias(db, await leerBase(db), EL16)).map((d) => ({ coachId: d.coachId, cents: d.cents, claves: d.causas.map((c) => c.clave) }));
const bien = (r: PromiseSettledResult<unknown>) => expect(reason(r)).toBeNull();
const con = (r: PromiseSettledResult<unknown>, codigo: string) => expect(reason(r)).toMatchObject({ codigo });

describe('dos cierran', () => {
  it('uno cierra y el otro ve quién, a qué hora, con cuánto y lo que él veía; una sola foto', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    const vio = await vioDe();
    const [a, b] = await overlap<AlCerrar>(candado, [() => cerrar(ctx.newDb(), ana, vio), () => cerrar(ctx.newDb(), beto, { [gaby]: 20000 }, MAS_TARDE)], { inOrder: true });
    expect(a).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 25000 } });
    const cierres = await db.select().from(nominaCierre);
    expect(cierres).toMatchObject([{ por: 'Ana', totalCents: 25000 }]);
    expect(b).toEqual({ status: 'fulfilled', value: { estado: 'ya_cerrado', cierreId: cierres[0].id, por: 'Ana', cuando: EL16.toISOString(), totalCents: 25000, vioCents: 20000 } });
    expect(await db.select().from(nominaCierreCoach)).toHaveLength(1);
    expect(await fotoDe()).toHaveLength(1);
    expect(await bitacora()).toEqual(['nomina.cerrar']);
  });

  it('el mismo envío dos veces a la vez: los dos «cerrado», y una sola foto', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    const envio = { id: randomUUID(), periodo: ENE1, vio: await vioDe() };
    const rs = await overlap<AlCerrar>(candado, [1, 2].map(() => () => cerrarPeriodo(ctx.newDb(), ana, envio, EL16)));
    for (const r of rs) expect(r).toEqual({ status: 'fulfilled', value: { estado: 'cerrado', cierreId: envio.id, totalCents: 25000 } });
    expect(await fotoDe()).toHaveLength(1);
    expect(await bitacora()).toEqual(['nomina.cerrar']);
  });
});

describe('un bono mientras se cierra', () => {
  const bono = (d: Db) => ponerBono(d, beto, { id: randomUUID(), coachId: gaby, periodo: ENE1, cents: 10000, motivo: 'Apoyo' }, EL16);
  beforeEach(async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
  });

  it('guardado mientras el cierre espera el candado: el cierre lo ve y no cierra', async () => {
    const vio = await vioDe();
    const [b, c] = await overlap<unknown>(candado, [() => bono(ctx.newDb()), () => cerrar(ctx.newDb(), ana, vio)], { inOrder: true });
    bien(b);
    expect(c).toEqual({ status: 'fulfilled', value: { estado: 'cambio', totalCents: 35000, coaches: [{ coachId: gaby, nombre: 'Gaby', antes: 25000, ahora: 35000 }] } });
    expect(await db.select().from(nominaCierre)).toEqual([]);
  });

  it('el que llega después del cierre no se guarda', async () => {
    const vio = await vioDe();
    const [c, b] = await overlap<unknown>(candado, [() => cerrar(ctx.newDb(), ana, vio), () => bono(ctx.newDb())], { inOrder: true });
    expect(c).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 25000 } });
    con(b, 'PERIODO_CERRADO');
    expect(await db.select().from(nominaBono)).toEqual([]);
  });
});

describe('confirmar lo escrito a mano mientras otra persona cambia el sueldo', () => {
  const poner = (d: Db, cents: number) => ponerSueldo(d, beto, { coachId: gaby, cada: 'quincena', cents, desde: ENE1.desde }, EL16);
  const VIO = { deCents: 500000, fuera: '', incompleto: false, escrito: { cents: 400000, motivo: 'Faltó' } };
  const confirmar = (d: Db) => escribirSueldoDePeriodo(d, ana, { coachId: gaby, periodo: ENE1, cents: 400000, motivo: 'Faltó', vio: VIO }, EL16);
  const frenos = async () => (await cuentaDePeriodo(db, await leerBase(db), ENE1, EL16)).coaches.flatMap((c) => c.frenos);
  beforeEach(async () => {
    // Escrita sobre $6,000; el sueldo ya va en $5,000 y Ana la va a confirmar.
    await empezado(db);
    await sueldo(db, gaby, 600000);
    await escribirVisto(db, ana, { coachId: gaby, periodo: ENE1, cents: 400000, motivo: 'Faltó' }, EL16);
    await poner(db, 500000);
  });

  it('gana el sueldo: la confirmación, que veía $5,000, no se guarda y trae los $600', async () => {
    const [s, c] = await overlap<unknown>(candado, [() => poner(ctx.newDb(), 60000), () => confirmar(ctx.newDb())], { inOrder: true });
    bien(s);
    expect(reason(c)).toMatchObject({ codigo: 'CAMBIO', datos: { deCents: 60000, fuera: '' } });
    expect(await frenos()).toMatchObject([{ tipo: 'falta_cuanto', porConfirmar: { escrito: { cents: 400000, deCents: 600000 }, ahora: { deCents: 60000 } } }]);
  });

  it('gana la confirmación: se guarda sobre los $5,000, y con los $600 se vuelve a pedir', async () => {
    const [c, s] = await overlap<unknown>(candado, [() => confirmar(ctx.newDb()), () => poner(ctx.newDb(), 60000)], { inOrder: true });
    bien(c);
    bien(s);
    expect(await frenos()).toMatchObject([{ tipo: 'falta_cuanto', porConfirmar: { escrito: { cents: 400000, deCents: 500000 }, ahora: { deCents: 60000 } } }]);
    expect(await cerrar(db, ana, { [gaby]: 400000 })).toMatchObject({ estado: 'frenado', frenos: [{ tipo: 'falta_cuanto' }] });
  });

  it('el cierre y el cambio de sueldo a la vez: nunca se cierra con la cantidad vieja', async () => {
    await confirmar(db);
    const [s, c] = await overlap<unknown>(candado, [() => poner(ctx.newDb(), 60000), () => cerrar(ctx.newDb(), ana, { [gaby]: 400000 })], { inOrder: true });
    bien(s);
    expect(c).toMatchObject({ status: 'fulfilled', value: { estado: 'frenado', frenos: [{ tipo: 'falta_cuanto' }] } });
    expect(await db.select().from(nominaCierre)).toEqual([]);
  });

  it('una la confirma y otra la cambia a la vez: gana la primera y la otra ve lo nuevo, en los dos órdenes', async () => {
    const cambiar = (d: Db) => escribirSueldoDePeriodo(d, beto, { coachId: gaby, periodo: ENE1, cents: 350000, motivo: 'Faltó', vio: VIO }, EL16);
    const quitar = (d: Db, id: string) => quitarSueldoDePeriodo(d, beto, { id, vio: VIO.escrito }, EL16);
    const [a, b] = await overlap<unknown>(candado, [() => cambiar(ctx.newDb()), () => confirmar(ctx.newDb())], { inOrder: true });
    bien(a);
    expect(reason(b)).toMatchObject({ codigo: 'CAMBIO', datos: { deCents: 500000, escrito: { cents: 350000 } } });
    expect(await frenos()).toEqual([]);
    const [{ id }] = await db.select({ id: nominaSueldoPeriodo.id }).from(nominaSueldoPeriodo);
    // Vuelve a los $4,000, y mientras otra los quita, Ana los cambia: lo que se quita ya no es lo que se veía.
    await escribirVisto(db, ana, { coachId: gaby, periodo: ENE1, cents: 400000, motivo: 'Faltó' }, EL16);
    const [c, q] = await overlap<unknown>(candado, [() => cambiar(ctx.newDb()), () => quitar(ctx.newDb(), id)], { inOrder: true });
    bien(c);
    con(q, 'CAMBIO');
    expect((await db.select().from(nominaSueldoPeriodo)).map((x) => x.cents)).toEqual([350000]);
  });

  it('dos la confirman a la vez: una sola confirmación en la bitácora', async () => {
    for (const r of await overlap<unknown>(candado, [() => confirmar(ctx.newDb()), () => confirmar(ctx.newDb())])) bien(r);
    expect(await frenos()).toEqual([]);
    expect(await bitacora('nomina.sueldo_periodo')).toHaveLength(2);
  });
});

describe('una lista corregida mientras se cierra: ninguna falla ni espera, y sale como diferencia', () => {
  let vacia: string;
  let vio: Record<string, number>;
  beforeEach(async () => {
    await empezado(db, { pagarVacias: false });
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-04', '08:00', { vinieron: 1 });
    vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
    vio = await vioDe();
  });
  const comoQueda = async (cierre: PromiseSettledResult<unknown>) => {
    expect(cierre).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 25000 } });
    expect((await fotoDe()).find((r) => r.claseId === vacia)?.cents ?? 0).toBe(0);
    expect(await reservaDe(vacia)).toMatchObject({ status: 'tomada', attendance: 'llego' });
    expect(await difs()).toEqual([{ coachId: gaby, cents: 25000, claves: [`clase:${vacia}`] }]);
  };

  it('la lista se guarda completa a medio cierre, que ya había leído', async () => {
    const lista = await siVino(vacia);
    const [cierre] = await conCambioEnMedio<unknown>(aMedioCerrar, [() => cerrar(ctx.newDb(), ana, vio)], () => lista(sinEsperar()), []);
    await comoQueda(cierre);
  });

  it('el cierre pasa completo a media lista, con su clase bloqueada', async () => {
    const lista = await siVino(vacia);
    const { studentId } = await reservaDe(vacia);
    let cierre: AlCerrar | undefined;
    const [r] = await conCambioEnMedio(holdStudent(studentId), [() => lista(ctx.newDb())], async () => (cierre = await cerrar(sinEsperar(), ana, vio)), []);
    bien(r);
    await comoQueda({ status: 'fulfilled', value: cierre });
  });
});

/*
 * Una clase ya terminada se cancela solo hasta que acaba su día: la que se cruza con el cierre es la del último día, pedida
 * antes de la medianoche en que ya se puede cerrar.
 */
describe('una clase cancelada mientras se cierra: ninguna falla ni espera, y sale como diferencia', () => {
  const POCO_ANTES = at('2027-01-15', '23:59');
  const MEDIANOCHE = at('2027-01-16', '00:00');
  let ultima: string;
  let vio: Record<string, number>;
  let quita: Equipo;
  beforeEach(async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-04', '08:00', { vinieron: 1 });
    ultima = await clase(db, st, '2027-01-15', '19:00', { vinieron: 1 });
    vio = await vioDe();
    quita = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.cancelar'] });
  });
  const cancelar = (d: Db) => cancelarClase(d, quita, { classId: ultima }, POCO_ANTES);
  const comoQueda = async (cierre: PromiseSettledResult<unknown>) => {
    expect(cierre).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 50000 } });
    expect((await fotoDe()).find((r) => r.claseId === ultima)?.cents).toBe(25000);
    expect((await db.select().from(classSession).where(eq(classSession.id, ultima)))[0]).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase' });
    expect((await reservaDe(ultima)).status).toBe('cancelada');
    expect(await difs()).toEqual([{ coachId: gaby, cents: -25000, claves: [`clase:${ultima}`] }]);
  };

  it('se cancela completa a medio cierre, que ya había leído', async () => {
    const [cierre] = await conCambioEnMedio<unknown>(aMedioCerrar, [() => cerrar(ctx.newDb(), ana, vio, MEDIANOCHE)], () => cancelar(sinEsperar()), []);
    await comoQueda(cierre);
  });

  it('el cierre pasa completo a media cancelación, con su clase bloqueada', async () => {
    const { studentId } = await reservaDe(ultima);
    let cierre: AlCerrar | undefined;
    const [r] = await conCambioEnMedio<unknown>(holdStudent(studentId), [() => cancelar(ctx.newDb())], async () => (cierre = await cerrar(sinEsperar(), ana, vio, MEDIANOCHE)), []);
    bien(r);
    await comoQueda({ status: 'fulfilled', value: cierre });
  });
});

/*
 * Hoy ningún servicio cambia la coach de una clase que ya cerró el reloj, y con una sin cerrar no se cierra el periodo: las dos
 * cosas no se cruzan. Falta el caso de «Corregir quién dio la clase» (spec 4c §6), que sí podrá, cuando exista.
 */
it('cambiar la coach de una clase del periodo a medio cierre: contesta que ya terminó, sin esperar, y el cierre sigue', async () => {
  await empezado(db);
  await tarifa(db, gaby, 25000);
  const cami = await otraCoach(db, 'Cami');
  const ultima = await clase(db, st, '2027-01-15', '19:00', { vinieron: 1 });
  const vio = await vioDe();
  const cambia = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.coach'] });
  const [cierre] = await conCambioEnMedio<unknown>(
    aMedioCerrar,
    [() => cerrar(ctx.newDb(), ana, vio)],
    // Pedido cuando la clase todavía no acababa: aun así ya la cerró el reloj.
    () => expect(cambiarCoach(sinEsperar(), cambia, { classId: ultima, coachId: cami }, at('2027-01-15', '19:30'))).rejects.toThrow('Esta clase ya terminó.'),
    [],
  );
  expect(cierre).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 25000 } });
  expect((await db.select().from(classSession).where(eq(classSession.id, ultima)))[0].coachId).toBe(gaby);
  expect(await difs()).toEqual([]);
});

describe('quitar a una coach del equipo mientras se cierra', () => {
  it.each([{ cuenta: true }, { cuenta: false }])('con cuenta: $cuenta, el cierre se repite solo una vez y cierra con ella', async ({ cuenta }) => {
    await empezado(db);
    const cami = await otraCoach(db, 'Cami');
    if (cuenta) await db.update(teamMember).set({ userId: (await makeMember(db, { name: 'Cami' })).id }).where(eq(teamMember.id, cami));
    await tarifa(db, cami, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1, coachId: cami });
    const quita = await makeMember(db, { permissions: [] });
    const vio = await vioDe();

    let vueltas = 0;
    const suya = ctx.newDb();
    const contada = { transaction: ((...a: Parameters<Db['transaction']>) => (vueltas++, suya.transaction(...a))) as Db['transaction'] } as Db;
    const [r] = await conCambioEnMedio<AlCerrar>(
      aMedioCerrar,
      [() => cerrar(contada, ana, vio)],
      () => removeTeamMember(sinEsperar(), { ...quita, permissions: new Set(['equipo.editar'] as const) }, cami, { expectedVersion: 1, now: EL16 }),
      [],
    );
    expect(r).toMatchObject({ status: 'fulfilled', value: { estado: 'cerrado', totalCents: 25000 } });
    expect(vueltas).toBe(2);
    expect((await db.select().from(teamMember).where(eq(teamMember.id, cami)))[0]).toMatchObject({ removedAt: expect.any(Date), userId: null });
    // Gaby está en $0: sin renglones, no va en la foto.
    expect(await db.select({ coachId: nominaCierreCoach.coachId, total: nominaCierreCoach.totalCents }).from(nominaCierreCoach)).toEqual([{ coachId: cami, total: 25000 }]);
    expect(await bitacora()).toEqual(['nomina.cerrar']);
  });
});

it('con el candado del pago tomado y otro formado detrás, corregir una lista, pasarla, reservar y leer no esperan', async () => {
  await empezado(db);
  await tarifa(db, gaby, 25000);
  const vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
  await decidirClase(db, ana, { claseId: vacia, pagar: false, motivo: 'No avisó', vio: { coachId: gaby, estado: 'vacia', decisionId: null } }, EL16);
  const porDar = await clase(db, st, '2027-01-16', '09:50', { queda: 'por_dar', vinieron: 1 });
  await db.update(booking).set({ attendance: null, attendanceAt: null }).where(eq(booking.classId, porDar));
  const manana = await makeClass(db, st, '2027-01-17', '08:00');
  const sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, EL16);
  await db.insert(user).values({ id: 'cuenta-gaby', name: 'Gaby', email: 'gaby@prueba.mx', emailVerified: true, role: 'coach' });
  const coach = { id: 'cuenta-gaby', name: 'Gaby', permissions: new Set(['clases.ver_propias', 'lista.pasar'] as const), coachId: gaby, role: 'coach' } as Equipo;
  const { id: enPorDar } = await reservaDe(porDar);
  const lista = await siVino(vacia);

  const [b] = await conCambioEnMedio(
    candado,
    [() => ponerBono(ctx.newDb(), ana, { id: randomUUID(), coachId: gaby, periodo: ENE1, cents: 10000, motivo: 'Apoyo' }, EL16)],
    async () => {
      const d = sinEsperar();
      await lista(d);
      await pasarLista(d, coach, { bookingId: enPorDar, mark: 'llego' }, EL16);
      await book(d, alumna(sofia), { studentId: sofia, classId: manana }, EL16);
      expect(await periodosAbiertos(d, ana, EL16)).toHaveLength(2);
      expect(await diferencias(d, await leerBase(d), EL16)).toEqual([]);
      // Ya quedó guardado, con el candado todavía tomado y el bono esperando.
      expect(await db.select().from(nominaBono)).toEqual([]);
      expect((await reservaDe(vacia)).status).toBe('tomada');
      expect((await reservaDe(porDar)).attendance).toBe('llego');
      expect((await reservaDe(manana)).status).toBe('reservada');
      expect(await db.select().from(nominaClase).where(isNull(nominaClase.anuladaAt))).toEqual([]);
    },
    [],
  );
  bien(b);
  expect(await db.select().from(nominaBono)).toHaveLength(1);
});

describe('dos deciden la misma diferencia', () => {
  let cierreId: string;
  let vio: Record<string, number>;
  beforeEach(async () => {
    await empezado(db, { pagarVacias: false });
    await tarifa(db, gaby, 25000);
    const vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
    cierreId = await cerrado();
    await (await siVino(vacia))(db);
    vio = { [`clase:${vacia}`]: 25000 };
  });
  const una = (e: Equipo, que: 'paso' | 'asi', lote = randomUUID()) => () => decidir(ctx.newDb(), e, { lote, cierreId, coachId: gaby, que, pasaA: ENE2, vio, vioCorrecciones: [] }, EL16);

  it.each([
    ['paso', 'paso'],
    ['paso', 'asi'],
    ['asi', 'paso'],
  ] as const)('%s y %s: gana la primera, con una fila; la otra, que cambió', async (primera, segunda) => {
    const [a, b] = await overlap(candado, [una(ana, primera), una(beto, segunda)], { inOrder: true });
    bien(a);
    con(b, 'CAMBIO');
    expect(await db.select().from(nominaDiferencia)).toMatchObject([{ que: primera, cents: 25000, por: 'Ana' }]);
    expect(await bitacora('nomina.%_diferencia')).toHaveLength(1);
    expect(await difs()).toEqual([]);
  });

  it('un doble toque: las dos bien, una fila y un renglón en la bitácora', async () => {
    const lote = randomUUID();
    const rs = await overlap(candado, [una(ana, 'paso', lote), una(ana, 'paso', lote)]);
    rs.forEach(bien);
    expect(await db.select().from(nominaDiferencia)).toHaveLength(1);
    expect(await bitacora('nomina.%_diferencia')).toHaveLength(1);
  });
});

describe('una pasa la diferencia mientras otra escribe una corrección por la misma clase', () => {
  let cierreId: string;
  let vio: Record<string, number>;
  beforeEach(async () => {
    await empezado(db);
    const cami = await otraCoach(db, 'Cami');
    for (const c of [gaby, cami]) await tarifa(db, c, 25000);
    const [perdida] = [await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 }), await clase(db, st, '2027-01-06', '08:00', { vinieron: 1 }), await clase(db, st, '2027-01-07', '08:00', { vinieron: 1 })];
    cierreId = await cerrado();
    await db.update(classSession).set({ coachId: cami }).where(eq(classSession.id, perdida));
    vio = { [`clase:${perdida}`]: -25000 };
  });
  const pasar = (e: Equipo) => () => decidir(ctx.newDb(), e, { lote: randomUUID(), cierreId, coachId: gaby, que: 'paso', pasaA: ENE2, vio, vioCorrecciones: [] }, EL16);
  const corregir = (e: Equipo) => () => ponerCorreccion(ctx.newDb(), e, { id: randomUUID(), cierreId, coachId: gaby, cents: -25000, motivo: 'La dio otra', entraA: ENE2, vio, vioCorrecciones: [] }, EL16);
  /** Lo que se le quitó en total, por un lado o por el otro. */
  const quitado = async () => [...(await db.select().from(nominaDiferencia)), ...(await db.select().from(nominaCorreccion))].map((x) => x.cents);

  it.each([
    ['pasarla y corregir', pasar, corregir],
    ['corregir y pasarla', corregir, pasar],
    ['dos correcciones', corregir, corregir],
  ] as const)('%s: gana la primera, y a la otra, que cambió', async (_, primera, segunda) => {
    const [a, b] = await overlap(candado, [primera(ana), segunda(beto)], { inOrder: true });
    bien(a);
    con(b, 'CAMBIO');
    expect(await quitado()).toEqual([-25000]);
  });

  it('el mismo envío de una corrección dos veces a la vez: las dos bien, y una fila', async () => {
    const id = randomUUID();
    const una = () => ponerCorreccion(ctx.newDb(), ana, { id, cierreId, coachId: gaby, cents: -25000, motivo: 'La dio otra', entraA: ENE2, vio, vioCorrecciones: [] }, EL16);
    (await overlap(candado, [una, una])).forEach(bien);
    expect(await quitado()).toEqual([-25000]);
  });
});

describe('decidir una clase vacía mientras alguien marca que sí vino', () => {
  const vivas = () => db.select().from(nominaClase).where(and(isNull(nominaClase.anuladaAt), eq(nominaClase.tipo, 'pago')));
  let vacia: string;

  describe('con decidirClase', () => {
    beforeEach(async () => {
      await empezado(db);
      await tarifa(db, gaby, 25000);
      vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
    });
    const decide = () => decidirClase(ctx.newDb(), ana, { claseId: vacia, pagar: false, motivo: 'No avisó', vio: { coachId: gaby, estado: 'vacia', decisionId: null } }, EL16);
    const queda = async () => {
      expect(await vivas()).toEqual([]);
      expect(await vioDe()).toEqual({ [gaby]: 25000 });
    };

    it('la lista primero: decidir contesta que cambió', async () => {
      const lista = await siVino(vacia);
      const [l, d] = await overlap<unknown>(holdClass(vacia), [() => lista(ctx.newDb()), decide], { inOrder: true });
      bien(l);
      con(d, 'CAMBIO');
      expect(await db.select().from(nominaClase)).toEqual([]);
      await queda();
    });

    it('la decisión primero: se guarda, y la lista la anula', async () => {
      const lista = await siVino(vacia);
      const [d, l] = await overlap<unknown>(holdClass(vacia), [decide, () => lista(ctx.newDb())], { inOrder: true });
      bien(d);
      bien(l);
      expect(await db.select().from(nominaClase)).toMatchObject([{ pagar: false, anuladaAt: expect.any(Date) }]);
      await queda();
    });
  });

  describe('con noPagarla', () => {
    let cierreId: string;
    let cami: string;
    beforeEach(async () => {
      await empezado(db);
      cami = await otraCoach(db, 'Cami');
      await tarifa(db, gaby, 25000);
      await tarifa(db, cami, 20000);
      vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1, coachId: cami });
      cierreId = await cerrado();
      // La dio Gaby: en su foto no está.
      await db.update(classSession).set({ coachId: gaby }).where(eq(classSession.id, vacia));
    });
    const noPagar = () => noPagarla(ctx.newDb(), ana, { lote: randomUUID(), cierreId, coachId: gaby, claseId: vacia, motivo: 'No avisó', vioCorrecciones: [] }, EL16);
    const queda = async () => {
      expect(await vivas()).toEqual([]);
      const claves = [`clase:${vacia}`];
      const lasDos = await difs();
      expect(lasDos).toHaveLength(2);
      expect(lasDos).toEqual(expect.arrayContaining([{ coachId: gaby, cents: 25000, claves }, { coachId: cami, cents: -20000, claves }]));
    };

    it('la lista primero: contesta que cambió y no guarda nada', async () => {
      const lista = await siVino(vacia);
      const [l, d] = await overlap<unknown>(holdClass(vacia), [() => lista(ctx.newDb()), noPagar], { inOrder: true });
      bien(l);
      con(d, 'CAMBIO');
      expect(await db.select().from(nominaDiferencia)).toEqual([]);
      await queda();
    });

    it('la decisión primero: se guarda, la lista la anula y la diferencia vuelve a salir', async () => {
      const lista = await siVino(vacia);
      const [d, l] = await overlap<unknown>(holdClass(vacia), [noPagar, () => lista(ctx.newDb())], { inOrder: true });
      bien(d);
      bien(l);
      expect(await db.select().from(nominaClase)).toMatchObject([{ coachId: gaby, pagar: false, anuladaAt: expect.any(Date) }]);
      await queda();
    });
  });
});

describe('«Pagada», dos a la misma', () => {
  let cierreId: string;
  let cierreCoachId: string;
  beforeEach(async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    cierreId = await cerrado();
    [{ id: cierreCoachId }] = await db.select({ id: nominaCierreCoach.id }).from(nominaCierreCoach);
  });
  const escrito = (nota: string) => ({ fecha: '2027-01-16', como: { forma: 'transferencia' } as const, nota });
  const marcar = (e: Equipo) => () => marcarPagada(ctx.newDb(), e, { envio: randomUUID(), cierreCoachId, ...escrito(e.name) }, EL16);
  const pagos = () => db.select().from(nominaPago);

  it('dos la marcan: una guardada, y la otra, que cambió', async () => {
    const [a, b] = await overlap(candado, [marcar(ana), marcar(beto)], { inOrder: true });
    bien(a);
    con(b, 'CAMBIO');
    expect(await pagos()).toMatchObject([{ por: 'Ana', nota: 'Ana', transferenciaCents: 25000 }]);
    expect(await bitacora('nomina.pagada%')).toEqual(['nomina.pagada']);
  });

  it('una la marca sola y otra marca todas, en los dos órdenes', async () => {
    const todas = (e: Equipo) => () => marcarTodas(ctx.newDb(), e, { envio: randomUUID(), cierreId, fecha: '2027-01-16', coaches: [{ cierreCoachId, forma: 'efectivo' }] }, EL16);
    const [a, b] = await overlap(candado, [marcar(ana), todas(beto)], { inOrder: true });
    bien(a);
    con(b, 'CAMBIO');
    expect(await pagos()).toMatchObject([{ por: 'Ana', transferenciaCents: 25000, efectivoCents: null }]);
    await quitarPagada(db, ana, { cierreCoachId, vio: (await pagos())[0].envio }, EL16);
    const [c, d] = await overlap(candado, [todas(beto), marcar(ana)], { inOrder: true });
    bien(c);
    con(d, 'CAMBIO');
    expect(await pagos()).toMatchObject([{ por: 'Beto', transferenciaCents: null, efectivoCents: 25000 }]);
  });

  describe('una la quita mientras otra la corrige', () => {
    let vio: string;
    beforeEach(async () => {
      await marcar(ana)();
      [{ envio: vio }] = await pagos();
    });
    const quitar = () => quitarPagada(ctx.newDb(), ana, { cierreCoachId, vio }, EL16);
    const corregir = () => corregirPagada(ctx.newDb(), beto, { envio: randomUUID(), cierreCoachId, vio, ...escrito('Corregida') }, EL16);

    it('gana quitar: ya no hay nada que corregir', async () => {
      const [q, c] = await overlap(candado, [quitar, corregir], { inOrder: true });
      bien(q);
      con(c, 'CAMBIO');
      expect(await pagos()).toEqual([]);
      expect(await bitacora('nomina.pagada%')).toEqual(['nomina.pagada', 'nomina.pagada_quitar']);
    });

    it('gana corregir: no se borra lo que no vio', async () => {
      const [c, q] = await overlap(candado, [corregir, quitar], { inOrder: true });
      bien(c);
      con(q, 'CAMBIO');
      expect(await pagos()).toMatchObject([{ por: 'Ana', corregidaPor: 'Beto', nota: 'Corregida' }]);
      expect(await bitacora('nomina.pagada%')).toEqual(['nomina.pagada', 'nomina.pagada_corregir']);
    });
  });
});

it.each([{ de: 'todas' }, { de: 'una coach' }])('dos ponen el cambio de periodo de $de: uno, y el otro, que ya hay uno', async ({ de }) => {
  await empezado(db);
  const coachId = de === 'todas' ? null : gaby;
  const cambiar = (e: Equipo) => () => cambiarFrecuencia(ctx.newDb(), e, { coachId, cada: 'semana', desde: 'siguiente', vioDesde: '2027-01-16' }, at('2027-01-05', '10:00'));
  const [a, b] = await overlap(candado, [cambiar(ana), cambiar(beto)], { inOrder: true });
  expect(a).toEqual({ status: 'fulfilled', value: { desde: '2027-01-16' } });
  con(b, 'YA_HAY_CAMBIO');
  expect(await db.select().from(nominaFrecuencia).where(eq(nominaFrecuencia.desde, '2027-01-16'))).toMatchObject([{ coachId, cada: 'semana', por: 'Ana' }]);
  expect(await bitacora()).toEqual(['nomina.frecuencia']);
});
