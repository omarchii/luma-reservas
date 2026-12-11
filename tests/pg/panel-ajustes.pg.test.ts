import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import {
  booking,
  classSession,
  creditMovement,
  diaAbierto,
  notification,
  studentNotification,
  packageAdjustment,
  reformer,
  scheduleSlot,
  scheduleVersion,
  setting,
  teamMember,
  waitlistEntry,
} from '@/db/schema';
import { deliverableUntil } from '@/lib/avisos/vigencia';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { candadoDeDias } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { YA_HAY_OTRA, candadoDelDia } from '@/lib/booking/class-move';
import { alguienAbrio } from '@/lib/booking/clase-extra';
import { FUERA_DE_HORA } from '@/lib/booking/huecos';
import { closeFinishedClasses, generateSessionsIfDue } from '@/lib/booking/clock';
import { cancelBooking } from '@/lib/booking/cancel';
import { PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { grantPackage } from '@/lib/booking/packages';
import { candadoReformers, type ReformerFuera } from '@/lib/booking/reformer-fuera';
import { BOOKING_RULES_KEY, seedBookingRules } from '@/lib/booking/rules';
import { acceptOffer, joinWaitlist } from '@/lib/booking/waitlist';
import { abrirClaseEquipo, abrirDiaEquipo, abrirSemanaEquipo, deshacerClaseExtraEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import type { Equipo } from '@/lib/equipo/acceso';
import { avisarExtras } from '@/lib/equipo/avisos-coach';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase, reabrirDia } from '@/lib/equipo/clases';
import { ULTIMO_EN_USO, agregarReformer, leerReformers, previaSacar, sacarDeUso, volverAUsar, type ChoqueSacar } from '@/lib/equipo/reformers';
import { cancelarTardeYRegresar } from '@/lib/equipo/reservas';
import { UserFacingError } from '@/lib/errors';
import { rowsFromWeek, type Semana, type Turno as TurnoAtencion } from '@/lib/settings/hours';
import { SISTEMA, alumna, at, fillClass, makeClass, makeSlots, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';
import { studioTime } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import { guardarAbreDias, guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { writeState } from '@/lib/system-state';

/*
 * Tarea 16 con Postgres real: lo de la semana y de Ajustes del panel que se encima. Cada caso dice su `hold`: otra conexión
 * toma ese candado, las operaciones se forman detrás y, con `inOrder`, Postgres las deja pasar en el orden del arreglo.
 * La base es una sola: cada caso usa sus propios días, turnos, reformers y alumnas.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00'); // lunes: las alumnas ven hasta el 30; las clases se arman hasta el 7 de diciembre
/** El horario de atención (Estudio): de lunes a sábado de 6 a 11 y de 5 a 10; el domingo, cerrado. */
const TURNOS: TurnoAtencion[] = [
  ['06:00', '11:00'],
  ['17:00', '22:00'],
];
const ATENCION: Semana = [TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, TURNOS, []];

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  await ctx.db.insert(setting).values({ key: 'horario', value: { renglones: rowsFromWeek(ATENCION) } });
  // Lo que el reloj ya armó (decisión 6): abrir una clase o un día solo llega hasta ahí (`armadoHasta`, tarea 6), y guardar
  // el horario solo toca hasta ahí (por eso el caso 1, de paso, crea la clase del martes 1 de diciembre en la mañana). Los
  // casos 3, 8 y 9 lo vuelven a escribir para no depender del orden.
  await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
const valor = <T>(r: PromiseSettledResult<unknown>) => (r as PromiseFulfilledResult<T>).value;

async function withPackage(name: string, typeKey = '12') {
  const id = await makeStudent(ctx.db, name);
  const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey }, NOW);
  return { id, pkg };
}

/** Reservas en pie en un reformer fuera de uso, en clases en pie que aún no empiezan: nunca debe haber. */
const enReformerFuera = () =>
  ctx.db
    .select({ id: booking.id })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(reformer.inUse, false), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, NOW)));

/** El `visto` de la hoja «¿Sacar de uso…?» de ese reformer en este momento (su vista previa): lo que se manda al confirmar. */
async function vistoAlSacar(reformerId: string): Promise<string> {
  const p = await previaSacar(ctx.db, gerencia, reformerId, NOW);
  if (p.estado !== 'lista') throw new Error(`Sin vista previa: ${p.estado}`);
  return p.visto;
}
const sacarConVisto = (db: Db, reformerId: string, visto: string) => sacarDeUso(db, gerencia, { reformerId, visto }, NOW);
/**
 * «Sí, sacarlo…» como la hoja: si choca porque lo que pasaría ya no es lo que se vio (entró o se fue una reserva, cambiaron
 * los lugares; estado h), se confirma otra vez con la vista previa que trae el choque. Hasta 3 veces: entre un choque y el
 * siguiente intento solo cabe lo que otra operación del caso termine en medio, y ningún caso tiene más de dos. `choco`
 * dice si chocó alguna vez.
 */
async function sacarComoLaHoja(db: Db, reformerId: string, visto: string): Promise<ReformerFuera & { marca: string; choco: boolean }> {
  let lo = visto;
  for (let intento = 0; ; intento++) {
    try {
      return { ...(await sacarConVisto(db, reformerId, lo)), choco: intento > 0 };
    } catch (err) {
      if (intento >= 3 || !(err instanceof CambioMientrasError) || err.message !== MIENTRAS_LO_VEIAS) throw err;
      const { previa } = err.actual as ChoqueSacar;
      if (previa.estado !== 'lista') throw err;
      lo = previa.visto;
    }
  }
}
const choco = (r: PromiseSettledResult<unknown>) => valor<{ choco: boolean }>(r).choco;

/** La marca de un turno, como la lee la pantalla del horario (`leerHorario`, tarea 11). */
const marcaDel = async (weekday: number, turno: 'manana' | 'tarde') =>
  (await leerHorario(ctx.db, gerencia, NOW)).turnos.find((t) => t.weekday === weekday && t.turno === turno)!.marca;
/** El candado de aviso que `guardarHorario` toma antes que nada (tarea 12): con él tomado, los dos guardados llegan juntos. */
const holdHorario = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
/** El candado de los días abiertos (tarea 7), que toman «Abrir ya» y `guardarHorario` (después de `luma:horario`). */
const holdDias = (tx: Tx) => candadoDeDias(tx);
/**
 * Que las alumnas aún no vean esas fechas (regla del 2026-12-08: el horario solo cambia lo que no ven): quita lo que otro
 * caso haya abierto antes (el 5 abre la semana del 30 y la del 7), para no depender del orden.
 */
const sinAbrir = (...fechas: string[]) => ctx.db.delete(diaAbierto).where(inArray(diaAbierto.localDate, fechas));

describe('la semana y Ajustes del panel con Postgres real', () => {
  it('1. dos guardados del mismo turno con la misma marca: uno guarda y el otro recibe «Alguien cambió esto mientras lo veías.» con lo nuevo', async () => {
    const marca = await marcaDel(1, 'manana');
    const guardar = (hora: string) => () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday: 1, turno: 'manana', desde: '2026-12-01', coachId: studio.coachId, horas: [hora], marca }, NOW);
    const r = await overlap<unknown>(holdHorario, [guardar('08:00'), guardar('09:00')]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const perdio = reason(r.find((x) => x.status === 'rejected')!);
    expect(perdio).toBeInstanceOf(CambioMientrasError);
    expect(perdio).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((perdio as CambioMientrasError).actual).toBeDefined();
    // Queda solo lo de quien guardó primero: un solo cambio desde el martes 1, con su hora.
    const gano = r[0].status === 'fulfilled' ? '08:00' : '09:00';
    const turno = (await leerHorario(ctx.db, gerencia, NOW)).turnos.find((t) => t.weekday === 1 && t.turno === 'manana')!;
    expect(turno.cambios.map((c) => ({ desde: c.desde, horas: c.horas.map((h) => h.time) }))).toEqual([{ desde: '2026-12-01', horas: [gano] }]);
  });

  it('2. sacar un reformer de uso mientras una alumna lo reserva, en los dos órdenes: nadie queda en un reformer fuera de uso', async () => {
    // Si la reserva entra después de abrir la hoja y antes de confirmar, sacar choca (entró otra reserva) y, con lo de
    // ahora, termina (plan del reformer, T5).
    for (const [primero, time] of [
      ['sacar', '18:00'],
      ['reservar', '19:00'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, '2026-11-25', time);
      // Uno nuevo (el que sigue) para no tocar los 5 de los demás casos: al final queda fuera de uso.
      const v = await leerReformers(ctx.db, gerencia, NOW);
      const nuevo = await agregarReformer(ctx.db, gerencia, { label: `junto al espejo ${primero}`, numero: v.siguiente }, NOW);
      const s = await withPackage(`Reformer ${primero}`);
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarComoLaHoja(ctx.newDb(), nuevo.reformerId, visto);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'sacar' ? [sacar, reservar] : [reservar, sacar], { inOrder: true });
      const [rSacar, rReservar] = primero === 'sacar' ? r : [r[1], r[0]];
      expect(reason(rSacar), primero).toBeNull();
      expect((await ctx.db.select().from(reformer).where(eq(reformer.id, nuevo.reformerId)))[0].inUse, primero).toBe(false);
      expect(await enReformerFuera(), primero).toEqual([]);
      const suyas = await ctx.db.select().from(booking).where(and(eq(booking.studentId, s.id), eq(booking.classId, cls)));
      if (primero === 'sacar') {
        // Llegó cuando ya no estaba en uso: ese lugar ya no existe y no se guarda nada.
        expect(reason(rReservar)).toBeInstanceOf(PlaceTakenError);
        expect(suyas).toEqual([]);
        expect(choco(rSacar)).toBe(false);
      } else {
        // Reservó primero: al sacarlo, su reserva pasó a otro reformer libre de su clase.
        expect(reason(rReservar)).toBeNull();
        expect(choco(rSacar)).toBe(true);
        expect(valor<ReformerFuera>(rSacar)).toMatchObject({ movidas: 1, canceladas: 0 });
        expect(suyas).toHaveLength(1);
        expect(suyas[0]).toMatchObject({ status: 'reservada' });
        expect(suyas[0].reformerId).not.toBe(nuevo.reformerId);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('3. guardar el horario (mueve una clase y quita otra) mientras el equipo le reserva a una alumna la que se quitaría, en los dos órdenes', async () => {
    // Las fechas ya creadas por el reloj (decisión 6): sin `clases_hasta`, guardar solo guarda y no toca clases. El lunes 7
    // de diciembre las alumnas aún no lo ven (ven hasta el 30): solo el equipo puede reservar ahí (decisión 5).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-07');
    // Las dos vueltas en el lunes 7 en la tarde. En la primera (guarda primero): 6 PM pasa a 8 PM y 7 PM se quita. En la
    // segunda hay otra vez 6 y 7 PM (la de 7 de antes quedó cancelada) y la de 7 ya tiene alumna: se queda; 8 PM se queda y
    // 6 PM pasa a 9 PM.
    for (const [primero, horas, nuevaHora] of [
      ['guardar', ['20:00'], '20:00'],
      ['reservar', ['20:00', '21:00'], '21:00'],
    ] as const) {
      const mueve = await makeClass(ctx.db, studio, '2026-12-07', '18:00');
      const quita = await makeClass(ctx.db, studio, '2026-12-07', '19:00');
      const s = await withPackage(`Horario ${primero}`);
      const marca = await marcaDel(0, 'tarde');
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 0, turno: 'tarde', desde: '2026-12-07', coachId: studio.coachId, horas: [...horas], marca }, NOW);
      const reservar = () => book(ctx.newDb(), { kind: 'equipo', id: gerencia.id }, { studentId: s.id, classId: quita }, NOW);
      const r = await overlap<unknown>(holdClass(quita), primero === 'guardar' ? [guardar, reservar] : [reservar, guardar], { inOrder: true });
      const [rGuardar, rReservar] = primero === 'guardar' ? r : [r[1], r[0]];
      expect(reason(rGuardar), primero).toBeNull();
      const clase = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];
      const movida = await clase(mueve);
      expect(movida.status, primero).toBe('programada');
      expect(studioTime(movida.startsAt), primero).toBe(nuevaHora);
      const suyas = await ctx.db.select().from(booking).where(and(eq(booking.studentId, s.id), eq(booking.classId, quita)));
      if (primero === 'guardar') {
        // Llegó con la clase ya quitada: no se guarda nada.
        expect(await clase(quita)).toMatchObject({ status: 'cancelada', cancelOrigen: 'horario' });
        expect(motivo(rReservar)).toBe('El estudio canceló esta clase.');
        expect(suyas).toEqual([]);
      } else {
        // Reservó primero: la clase ya tiene alumna y el horario no la toca.
        expect(reason(rReservar)).toBeNull();
        expect(await clase(quita)).toMatchObject({ status: 'programada', cancelOrigen: null });
        expect(suyas.map((b) => b.status)).toEqual(['reservada']);
        expect(await balanceOf(ctx.db, s.pkg)).toBe(11);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
  });

  it('4. dos «Abrir una clase» a la misma hora a la vez, con dos coaches: se abre una sola', async () => {
    const date = '2026-11-26';
    const [mary] = await ctx.db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    const abrir = (coachId: string) => () => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time: '07:00', coachId, durationMinutes: 50 }, NOW);
    // Las dos esperan el candado del día (el de mover, abrir y volver a abrir), como si llegaran juntas.
    const r = await overlap<unknown>((tx) => candadoDelDia(tx, date), [abrir(studio.coachId), abrir(mary.id)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(alguienAbrio('07:00'));
    const clases = await ctx.db
      .select()
      .from(classSession)
      .where(and(eq(classSession.localDate, date), eq(classSession.startsAt, at(date, '07:00')), eq(classSession.status, 'programada')));
    expect(clases).toHaveLength(1);
    expect(clases[0]).toMatchObject({ extra: true });
  });

  it('5. «Deshacer» de la semana mientras una alumna reserva ese día, en los dos órdenes: o abierto con su reserva o cerrado sin ella', async () => {
    // El «Deshacer» pone al día con el horario de siempre los días que cierra (caso 1 de Fable de la 2b, decisión del
    // usuario del 2026-12-08): una clase del horario (no extra) que el horario vigente no tiene, sin alumnas, se cancela.
    // En producción cada clase del horario viene de su renglón; aquí `makeClass` no tiene ninguno, así que cada clase lleva
    // el suyo (su día y su turno, desde esa fecha) y al cerrar se queda igual. Se borran al final para no tocar a los demás.
    const versiones: string[] = [];
    for (const [primero, lunes, fecha, time, weekday] of [
      ['deshacer', '2026-11-30', '2026-12-02', '18:00', 2],
      ['reservar', '2026-12-07', '2026-12-07', '09:00', 0],
    ] as const) {
      const [slotId] = await makeSlots(ctx.db, [{ weekday, startTime: time, coachId: studio.coachId, desde: fecha }]);
      versiones.push((await ctx.db.select({ v: scheduleSlot.versionId }).from(scheduleSlot).where(eq(scheduleSlot.id, slotId)))[0].v);
      const cls = await makeClass(ctx.db, studio, fecha, time);
      const { lote, dias } = await abrirSemanaEquipo(ctx.db, gerencia, { lunes }, NOW);
      expect(dias, primero).toContain(fecha);
      const s = await withPackage(`Semana ${primero}`);
      const deshacer = () => deshacerSemanaEquipo(ctx.newDb(), gerencia, { lote }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s.id), { studentId: s.id, classId: cls }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'deshacer' ? [deshacer, reservar] : [reservar, deshacer], { inOrder: true });
      const abierto = (await diasAbiertos(ctx.db, '2026-11-23')).has(fecha);
      const reservas = await ctx.db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
      // Nunca una reserva en un día que la alumna ya no ve, ni un día abierto por una reserva que no quedó.
      expect(abierto, primero).toBe(reservas.length === 1);
      if (primero === 'deshacer') {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
        expect(motivo(r[1])).toBe('Esta clase se abre 7 días antes.');
        expect(abierto).toBe(false);
        // El horario sí la tiene: poner al día la deja en pie, como estaba.
        expect((await ctx.db.select().from(classSession).where(eq(classSession.id, cls)))[0].status).toBe('programada');
      } else {
        expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
        expect(abierto).toBe(true);
        // Desde el caso 1 también dice qué hora no entró y qué día no se puso al día: aquí no cerró ninguno, nada.
        expect(valor(r[1])).toEqual({ cerrados: [], siguenAbiertos: [fecha], horasQueNoEntraron: [], diasSinPonerAlDia: [] });
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
    // Sus versiones (y con ellas sus renglones; las clases se quedan sin renglón): los casos de después no cuentan con ellas.
    await ctx.db.delete(scheduleVersion).where(inArray(scheduleVersion.id, versiones));
  });

  it('6. «Cancelar tarde y regresar» dos veces a la vez: una entra y la otra no; una sola devolución', async () => {
    const s = await withPackage('Tarde dos veces');
    const cls = await makeClass(ctx.db, studio, '2026-11-23', '12:00'); // en dos horas: ya es tarde (6 horas)
    const { bookingId } = await book(ctx.db, alumna(s.id), { studentId: s.id, classId: cls }, NOW);
    const regresar = () => cancelarTardeYRegresar(ctx.newDb(), recepcion, { studentId: s.id, bookingId, motivo: 'se_enfermo' }, NOW);
    const r = await overlap<unknown>(holdClass(cls), [regresar, regresar]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(valor<{ kind: string }>(r.find((x) => x.status === 'fulfilled')!).kind).toBe('tarde');
    // La otra es un error para el equipo (la reserva ya no está en pie), no un choque de transacciones ni un error raro.
    expect(reason(r.find((x) => x.status === 'rejected')!)).toBeInstanceOf(UserFacingError);
    expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
    expect(await ctx.db.select().from(packageAdjustment).where(eq(packageAdjustment.bookingId, bookingId))).toHaveLength(1);
    const movs = await ctx.db.select({ reason: creditMovement.reason }).from(creditMovement).where(eq(creditMovement.bookingId, bookingId));
    expect(movs.map((m) => m.reason).sort()).toEqual(['cancelacion_tarde', 'devolucion', 'reserva']);
    expect(await invariantesReservas(ctx.db, s.id, NOW)).toEqual([]);
  });

  it('7. sacar un reformer de uso mientras el equipo mueve o cancela una clase con una reserva en él, en los dos órdenes: las dos terminan y nadie queda en el reformer fuera de uso', async () => {
    // Mover y cancelar bloquean la clase y después la escriben. Si ya la tenían bloqueada cuando sacar toma la tabla de
    // clases (`SHARE ROW EXCLUSIVE`), sacar espera esa clase y ellas esperan la tabla: es un interbloqueo, Postgres corta una
    // (40P01) e `inBookingTx` la repite (tarea 14). En el otro orden, sacar termina primero y la otra después, sin repetir.
    // Todo el viernes 27: cada vuelta con su clase, su alumna y un reformer nuevo (el que sigue), que queda fuera de uso.
    // La hoja se abrió con la reserva en pie. Mover no cambia lo que se vio (la reserva sigue pasando a otro reformer);
    // cancelar sí: si la cancelación termina antes de que sacar compare, sacar choca y, con lo de ahora, termina (T5 del
    // plan del reformer). Cuál de las dos corta Postgres en el interbloqueo no se fija, así que ahí se aceptan los dos caminos.
    const casos = [
      ['mover', 'otra', '06:00', '08:00'],
      ['mover', 'sacar', '07:00', '09:00'],
      ['cancelar', 'otra', '18:00', null],
      ['cancelar', 'sacar', '19:00', null],
    ] as const;
    for (const [que, primero, time, nuevaHora] of casos) {
      const nombre = `${que}, primero ${primero}`;
      const cls = await makeClass(ctx.db, studio, '2026-11-27', time);
      const v = await leerReformers(ctx.db, gerencia, NOW);
      const nuevo = await agregarReformer(ctx.db, gerencia, { label: `junto a la ventana ${v.siguiente}`, numero: v.siguiente }, NOW);
      const s = await withPackage(`Choque ${nombre}`);
      const { bookingId } = await book(ctx.db, alumna(s.id), { studentId: s.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarComoLaHoja(ctx.newDb(), nuevo.reformerId, visto);
      const otra = () =>
        nuevaHora ? moverClase(ctx.newDb(), gerencia, { classId: cls, time: nuevaHora }, NOW) : cancelarClase(ctx.newDb(), gerencia, { classId: cls }, NOW);
      // Las dos esperan la clase (la tiene otra conexión); con `inOrder`, la primera del arreglo la toma primero.
      const r = await overlap<unknown>(holdClass(cls), primero === 'otra' ? [otra, sacar] : [sacar, otra], { inOrder: true });
      expect(r.map((x) => reason(x)), nombre).toEqual([null, null]);
      if (nuevaHora || primero === 'sacar') expect(choco(primero === 'otra' ? r[1] : r[0]), nombre).toBe(false);
      expect((await ctx.db.select().from(reformer).where(eq(reformer.id, nuevo.reformerId)))[0].inUse, nombre).toBe(false);
      expect(await enReformerFuera(), nombre).toEqual([]);
      const [suya] = await ctx.db.select().from(booking).where(eq(booking.id, bookingId));
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      if (nuevaHora) {
        // Movida con su reserva, que ya no está en el reformer que salió.
        expect(clase.status, nombre).toBe('programada');
        expect(studioTime(clase.startsAt), nombre).toBe(nuevaHora);
        expect(suya.status, nombre).toBe('reservada');
        expect(suya.reformerId, nombre).not.toBe(nuevo.reformerId);
      } else {
        // Cancelada a mano, con la clase de regreso en su paquete una sola vez.
        expect(clase, nombre).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase' });
        expect(suya.status, nombre).not.toBe('reservada');
        expect(await balanceOf(ctx.db, s.pkg), nombre).toBe(12);
      }
      expect(await invariantesReservas(ctx.db, s.id, NOW), nombre).toEqual([]);
    }
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('8. el reloj crea una fecha nueva mientras se guarda el horario de ese turno, en los dos órdenes: una sola clase por hora, con la versión que ganó', async () => {
    // Los dos toman `luma:horario` antes que nada (decisión 6; tareas 4 y 12) y leen `reservas.clases_hasta` ya con él. Cada
    // vuelta, un turno de la tarde con su versión de antes (6 PM con Gaby) y la fecha que el reloj crea a esa hora: el martes
    // 8 de diciembre a las 6:00 AM del martes 24, y el miércoles 9 a las 6:00 AM del miércoles 25. Las dos, 14 días después
    // de ese día: las alumnas aún no las ven (regla del 2026-12-08).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-08', '2026-12-09');
    for (const [primero, weekday, desde, fecha, now] of [
      ['reloj', 1, '2026-11-24', '2026-12-08', at('2026-11-24', '06:00')],
      ['guardar', 2, '2026-11-25', '2026-12-09', at('2026-11-25', '06:00')],
    ] as const) {
      const [antes] = await ctx.db.insert(scheduleVersion).values({ weekday, turno: 'tarde', desde }).returning({ id: scheduleVersion.id });
      await ctx.db.insert(scheduleSlot).values({ versionId: antes.id, weekday, startTime: '18:00', coachId: studio.coachId, durationMinutes: 50 });
      const marca = await marcaDel(weekday, 'tarde');
      const reloj = () => generateSessionsIfDue(ctx.newDb(), now);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, now);
      const r = await overlap<unknown>(holdHorario, primero === 'reloj' ? [reloj, guardar] : [guardar, reloj], { inOrder: true });
      const [rReloj, rGuardar] = primero === 'reloj' ? r : [r[1], r[0]];
      expect(reason(rReloj), primero).toBeNull();
      expect(reason(rGuardar), primero).toBeNull();
      // Si el reloj llegó primero, creó la de las 6 con la versión de antes y el guardado la movió a las 7; si no, el guardado
      // solo guardó (la fecha aún no estaba creada) y el reloj la creó con la versión nueva.
      expect(valor<{ cambios: unknown; soloSeGuarda: boolean }>(rGuardar), primero).toMatchObject(
        primero === 'reloj' ? { cambios: { mover: 1, coach: 0, cancelar: 0, crear: 0 }, soloSeGuarda: false } : { soloSeGuarda: true },
      );
      const tarde = (await ctx.db.select().from(classSession).where(eq(classSession.localDate, fecha))).filter((c) => studioTime(c.startsAt) >= '14:00');
      const enPie = tarde.filter((c) => c.status === 'programada');
      expect(enPie.map((c) => studioTime(c.startsAt)), primero).toEqual(['19:00']);
      const [nueva] = await ctx.db
        .select({ id: scheduleSlot.id })
        .from(scheduleSlot)
        .innerJoin(scheduleVersion, eq(scheduleVersion.id, scheduleSlot.versionId))
        .where(and(eq(scheduleVersion.weekday, weekday), eq(scheduleVersion.turno, 'tarde'), eq(scheduleVersion.desde, fecha)));
      expect(enPie[0].slotId, primero).toBe(nueva.id);
    }
  });

  it('9. cancelar una clase a mano mientras se guarda el horario de su turno, en los dos órdenes: la cancelada a mano no se toca', async () => {
    // Los dos bloquean la clase: uno espera al otro. Sábado 5 y jueves 3 de diciembre en la tarde (días que las alumnas aún
    // no ven; regla del 2026-12-08): una clase de las 6 PM sin reservas (con una, el horario no la tocaría); el horario
    // nuevo de ese turno, desde ese día, es 7 PM. La semana siguiente ya pasa de lo creado: solo se guarda.
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-05', '2026-12-03');
    for (const [primero, weekday, fecha] of [
      ['cancelar', 5, '2026-12-05'],
      ['guardar', 3, '2026-12-03'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, fecha, '18:00');
      const marca = await marcaDel(weekday, 'tarde');
      const cancelar = () => cancelarClase(ctx.newDb(), gerencia, { classId: cls }, NOW);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'cancelar' ? [cancelar, guardar] : [guardar, cancelar], { inOrder: true });
      const [rCancelar, rGuardar] = primero === 'cancelar' ? r : [r[1], r[0]];
      expect(reason(rCancelar), primero).toBeNull();
      expect(reason(rGuardar), primero).toBeNull();
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      expect(clase, primero).toMatchObject({ status: 'cancelada', cancelOrigen: 'clase', cancelledBy: gerencia.id });
      const enPie = (await ctx.db.select().from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))).map((c) =>
        studioTime(c.startsAt),
      );
      if (primero === 'cancelar') {
        // Ya cancelada a mano: el horario no la toca (sigue a las 6, cancelada) ni se queda con las 7; la hora nueva crea su
        // clase (decisión 4 con la respuesta del usuario a P2-I3).
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 1 });
        expect(studioTime(clase.startsAt)).toBe('18:00');
        expect(enPie).toEqual(['19:00']);
      } else {
        // El horario la movió a las 7 (sin reservas, no hay a quién avisar); después se canceló a mano, ya a las 7.
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
        expect(studioTime(clase.startsAt)).toBe('19:00');
        expect(enPie).toEqual([]);
      }
    }
  });

  it('10. «Abrir ya» un día mientras se guarda el horario desde ese mismo día, en los dos órdenes: o se abre y el horario no entra, o el horario entra y el día se abre ya acomodado', async () => {
    // Regla del 2026-12-08: el horario nuevo empieza en una fecha que las alumnas aún no ven. Los dos toman `candadoDeDias`
    // (guardar, después de `luma:horario`) y el guardado lee lo que ven ya con él: «Abrir ya» no se le cuela. Viernes 4 de
    // diciembre en la tarde (las alumnas ven hasta el 30), una clase de las 6 PM sin reservas; el horario nuevo es 7 PM.
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    const fecha = '2026-12-04';
    const cls = await makeClass(ctx.db, studio, fecha, '18:00');
    for (const primero of ['abrir', 'guardar'] as const) {
      await sinAbrir(fecha);
      const marca = await marcaDel(4, 'tarde');
      const abrir = () => abrirDiaEquipo(ctx.newDb(), gerencia, { fecha, conIntermedios: false }, NOW);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 4, turno: 'tarde', desde: fecha, coachId: studio.coachId, horas: ['19:00'], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdDias, primero === 'abrir' ? [abrir, guardar] : [guardar, abrir], { inOrder: true });
      const [rAbrir, rGuardar] = primero === 'abrir' ? r : [r[1], r[0]];
      expect(reason(rAbrir), primero).toBeNull();
      expect((await diasAbiertos(ctx.db, '2026-11-23')).has(fecha), primero).toBe(true);
      const [clase] = await ctx.db.select().from(classSession).where(eq(classSession.id, cls));
      expect(clase.status, primero).toBe('programada');
      if (primero === 'abrir') {
        // El día ya se ve: el horario no entra y dice desde cuándo puede empezar (el viernes 11, el primero que no ven).
        expect(motivo(rGuardar)).toBe('Las alumnas ya ven ese día; el horario nuevo puede empezar desde el vie 11 dic.');
        expect(studioTime(clase.startsAt)).toBe('18:00');
      } else {
        // Entró antes: cuando el día se abrió, la clase ya estaba a las 7.
        expect(valor<{ cambios: unknown }>(rGuardar).cambios).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
        expect(studioTime(clase.startsAt)).toBe('19:00');
      }
    }
  });

  it('11. abrir una clase a cualquier hora en punto de 6:00 AM a 9:00 PM, también el domingo que el estudio no atiende; a otra hora, no (D-50)', async () => {
    const date = '2026-11-29';
    const abrir = (time: string) => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time, coachId: studio.coachId, durationMinutes: 50 }, NOW);
    await expect(abrir('06:00')).resolves.toMatchObject({ classId: expect.any(String) });
    await expect(abrir('21:00')).resolves.toMatchObject({ classId: expect.any(String) });
    for (const time of ['05:00', '22:00', '18:30']) await expect(abrir(time)).rejects.toThrow(FUERA_DE_HORA);
    const clases = await ctx.db.select().from(classSession).where(eq(classSession.localDate, date));
    expect(clases.map((c) => [studioTime(c.startsAt), c.extra]).sort()).toEqual([['06:00', true], ['21:00', true]]);
  });
});

/*
 * Lo que pidieron las revisiones de calidad de las tareas 6b, 7, 12, 13 y 14 para esta tarea (research/revisiones/2b-ejecucion).
 * Corre después de los casos del plan, en la misma base: cada caso usa sus propios días, turnos y reformers.
 *
 * | Caso | Días y piezas |
 * |---|---|
 * | 12 | Las reglas (`abreDias`): 7 → 8 o 9; se regresan a 7 |
 * | 13 | Sábado 28: 7 AM (120 min) y 8 AM; 6 PM (120 min) y 7 PM |
 * | 14 | Jueves 26, 6 PM: una extra de Ross (aviso pendiente) |
 * | 15 | Martes 24: 6 y 7 AM (extras de Ross con una reserva en un reformer nuevo) |
 * | 16 | Lunes 23: 6 y 7 AM (ya terminaron); martes 24: 8 y 9 AM (llenas) |
 * | 17 | Martes 24: 6 y 7 PM (cambiar la coach), 8 y 9 PM (extras que se deshacen) y 12 y 1 PM (sus vecinas); lunes 30 (cerrar la mañana y la tarde); viernes 4 de dic en la mañana (el horario) |
 * | 18 | Miércoles 25: 8 y 9 AM (llenas, con lista de espera) |
 * | 19 | Miércoles 25: 10 y 11 AM (llenas) |
 * | 20 | Viernes 27: 12 y 1 PM (se abren) |
 * | 21 | Solo los reformers (agregar, sacar y volver a usar) |
 * | 22 | Miércoles 2 de dic en la mañana: extras a las 7 y a las 8 y la del horario |
 * | 23 | Jueves 3 y 10 de dic en la mañana (el 10, abierto antes; solo aquí las clases se arman hasta el 10) |
 * | 24 | Sábado 5 de dic en la mañana (24a) y miércoles 2 de dic en la tarde (24b) |
 * | 25 | Domingo 6 de dic, mañana (25a) y tarde (25b) |
 * | 26 | Jueves 3 de dic en la tarde: extras de Ross a las 8 y 9 PM |
 * | 27 | La semana del 30 (el lote) y extras del martes 1 de dic a las 12 y 1 PM |
 * | 28 | La semana del 30 con `abreDias` en 9 (el 1 y el 2 ya se ven); se regresa a 7 |
 * | 29 | Jueves 26, 10 AM (llena) y tres reformers nuevos |
 * | 30 | Al final: solo dos reformers en uso |
 */
describe('lo que pidieron las revisiones (Postgres real)', () => {
  let ross: string;
  let rossEquipo: Equipo;
  /** Seis minutos después de NOW: el reloj ya le avisa a la coach de una extra abierta a NOW (`ESPERA_AVISO_EXTRA_MIN`). */
  const LUEGO = new Date(NOW.getTime() + 6 * 60_000);
  /** La tabla de clases en modo SHARE: quien escribe una clase (crear, mover, marcar) espera; leer y bloquear filas, no. */
  const holdEscribirClases = (tx: Tx) => tx.execute(sql`lock table class_session in share mode`);
  /** La fila de las reglas de reservas. */
  const holdReglas = (tx: Tx) => tx.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
  // Las reglas se siembran antes (`seedBookingRules`): sin su fila, el `update` no hace nada y el caso 28, corrido solo, se
  // quedaba con los 7 de siempre (bajar no anotaba nada y la semana se llevaba el 1 y el 2 en su lote).
  const abreDiasEn = async (n: number) => {
    await seedBookingRules(ctx.db);
    return ctx.db
      .update(setting)
      .set({ value: sql`jsonb_set(${setting.value}, '{abreDias}', ${String(n)}::jsonb)` })
      .where(eq(setting.key, BOOKING_RULES_KEY));
  };
  const claseDe = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];
  const reservaDe = async (id: string) => (await ctx.db.select().from(booking).where(eq(booking.id, id)))[0];
  const avisosDeRoss = () => ctx.db.select().from(notification).where(eq(notification.userId, rossEquipo.id));
  /** Las horas de las clases en pie de ese día (o de ese turno), en orden. */
  const enPieDel = async (fecha: string, turno?: 'manana' | 'tarde') =>
    (await ctx.db.select().from(classSession).where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada'))))
      .map((c) => studioTime(c.startsAt))
      .filter((t) => !turno || turnoDe(t) === turno)
      .sort();
  /** Un reformer nuevo (el que sigue), en uso: los casos lo sacan y queda fuera; los 5 de siempre no se tocan. */
  const reformerNuevo = async (label: string) => {
    const v = await leerReformers(ctx.db, gerencia, NOW);
    return agregarReformer(ctx.db, gerencia, { label, numero: v.siguiente }, NOW);
  };
  /** Otra conexión que cuenta cuántas transacciones abre: cada repetición de `inBookingTx` abre otra. */
  const contando = () => {
    const db = ctx.newDb();
    const veces = { n: 0 };
    const envuelta = Object.create(db) as Db;
    envuelta.transaction = ((...args: Parameters<Db['transaction']>) => {
      veces.n++;
      return db.transaction(...args);
    }) as Db['transaction'];
    return { db: envuelta, veces };
  };
  /** Le avisa a la coach de las extras que ya estaban pendientes, para que cada caso cuente solo las suyas. */
  const sinExtrasPendientes = () => avisarExtras(ctx.db, LUEGO);

  beforeAll(async () => {
    const [r] = await ctx.db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    ross = r.id;
    rossEquipo = await makeEquipo(ctx.db, 'coach', { coachId: ross });
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
  });

  it('12. dos cambios a la vez de los días que ven las alumnas, con la misma marca: uno guarda y el otro recibe lo nuevo (tarea 13)', async () => {
    // Sin la fila de las reglas, la siembra; igual que ahora no cambia nada.
    await guardarAbreDias(ctx.db, gerencia, { abreDias: 7, marca: marcaDe(7) }, NOW);
    const subir = (n: number) => () => guardarAbreDias(ctx.newDb(), gerencia, { abreDias: n, marca: marcaDe(7) }, NOW);
    // Otra conexión tiene la fila de las reglas: los dos llegan juntos. El candado de los días y el `for update` de la fila
    // los forman uno detrás del otro (cualquiera de los dos basta); el segundo lee lo que guardó el primero.
    const r = await overlap<unknown>(holdReglas, [subir(8), subir(9)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    const gano = r[0].status === 'fulfilled' ? 8 : 9;
    const perdio = reason(r.find((x) => x.status === 'rejected')!);
    expect(perdio).toBeInstanceOf(CambioMientrasError);
    expect((perdio as CambioMientrasError).actual).toMatchObject({ valor: gano, marca: marcaDe(gano) });
    expect((await leerHorario(ctx.db, gerencia, NOW)).abreDias.valor).toBe(gano);
    await abreDiasEn(7);
  });

  it('13. dos «Abrir una clase» a la vez que se enciman sin empezar a la misma hora: se abre una sola (tarea 6b)', async () => {
    // El índice de una clase por hora no las frena (empiezan a distinta hora): solo el candado del día. Las dos esperan para
    // escribir la clase (otra conexión tiene la tabla en modo SHARE): sin el candado, las dos ya habrían leído el día libre.
    const date = '2026-11-28';
    for (const [primero, larga, corta] of [
      ['larga', '07:00', '08:00'],
      ['corta', '18:00', '19:00'],
    ] as const) {
      const abrirLarga = () => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time: larga, coachId: studio.coachId, durationMinutes: 120 }, NOW);
      const abrirCorta = () => abrirClaseEquipo(ctx.newDb(), gerencia, { date, time: corta, coachId: ross, durationMinutes: 50 }, NOW);
      const r = await overlap<unknown>(holdEscribirClases, primero === 'larga' ? [abrirLarga, abrirCorta] : [abrirCorta, abrirLarga], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      // La corta, si llega segunda, choca con la que alguien acaba de abrir; la larga solo choca por su duración.
      expect(motivo(r[1]), primero).toBe(primero === 'larga' ? alguienAbrio(corta) : YA_HAY_OTRA);
      expect(await enPieDel(date, turnoDe(larga)), primero).toEqual([primero === 'larga' ? larga : corta]);
    }
  });

  it('14. dos pasos del reloj que avisan de las extras, a la vez: a la coach le llega un solo aviso', async () => {
    await sinExtrasPendientes();
    const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-11-26', time: '18:00', coachId: ross }, NOW);
    expect((await claseDe(classId)).avisoCoachAt).toBeNull();
    const antes = (await avisosDeRoss()).length;
    // Otra conexión tiene la extra: los dos pasos esperan. El primero la marca; el segundo, al soltarse, ya no la encuentra
    // sin aviso (Postgres vuelve a revisar el `where` con la fila nueva).
    const r = await overlap<number>(holdClass(classId), [() => avisarExtras(ctx.newDb(), LUEGO), () => avisarExtras(ctx.newDb(), LUEGO)]);
    expect(r.map((x) => reason(x))).toEqual([null, null]);
    expect(r.map((x) => valor<number>(x)).sort()).toEqual([0, 1]);
    expect((await avisosDeRoss()).length - antes).toBe(1);
    expect((await claseDe(classId)).avisoCoachAt).toEqual(LUEGO);
  });

  it('15. sacar un reformer de uso mientras el reloj avisa de una extra con una reserva en él, en los dos órdenes: los dos terminan (tarea 14, M2)', async () => {
    // El reloj bloquea la extra y luego la escribe (`aviso_coach_at`): si sacar ya tiene la tabla y espera la extra, es un
    // interbloqueo y `inBookingTx` repite una de las dos (tres transacciones en total). Si sacar va primero, solo espera.
    for (const [primero, time] of [
      ['reloj', '06:00'],
      ['sacar', '07:00'],
    ] as const) {
      await sinExtrasPendientes();
      const nuevo = await reformerNuevo(`junto a la puerta ${primero}`);
      const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-11-24', time, coachId: ross }, NOW);
      const s = await withPackage(`Extra ${primero}`);
      const { bookingId } = await book(ctx.db, alumna(s.id), { studentId: s.id, classId, reformerId: nuevo.reformerId }, NOW);
      const visto = await vistoAlSacar(nuevo.reformerId);
      const a = contando();
      const b = contando();
      const reloj = () => avisarExtras(a.db, LUEGO);
      const sacar = () => sacarConVisto(b.db, nuevo.reformerId, visto); // avisar no cambia lo que se vio: no choca
      const r = await overlap<unknown>(holdClass(classId), primero === 'reloj' ? [reloj, sacar] : [sacar, reloj], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      expect(a.veces.n + b.veces.n, primero).toBe(primero === 'reloj' ? 3 : 2);
      expect((await claseDe(classId)).avisoCoachAt, primero).toEqual(LUEGO);
      const suya = await reservaDe(bookingId);
      expect(suya.status, primero).toBe('reservada');
      expect(suya.reformerId, primero).not.toBe(nuevo.reformerId);
      expect(await enReformerFuera(), primero).toEqual([]);
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
    }
  });

  it('16. sacar un reformer de uso mientras el reloj cierra una clase de la alumna que se queda sin lugar, en los dos órdenes: los dos terminan (tarea 14, M2)', async () => {
    // El reloj bloquea a la alumna (sus metas) y luego escribe la clase que terminó (`closed_at`); sacar tiene la tabla y
    // quiere a la alumna para cancelarle (su otra clase está llena): un interbloqueo que se repite.
    const ANTES = at('2026-11-22', '10:00');
    for (const [primero, termino, llena] of [
      ['reloj', '06:00', '08:00'],
      ['sacar', '07:00', '09:00'],
    ] as const) {
      const nuevo = await reformerNuevo(`junto al baño ${primero}`);
      const id = await makeStudent(ctx.db, `Cierre ${primero}`);
      const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, ANTES);
      const pasada = await makeClass(ctx.db, studio, '2026-11-23', termino);
      await book(ctx.db, alumna(id), { studentId: id, classId: pasada }, ANTES);
      const futura = await makeClass(ctx.db, studio, '2026-11-24', llena);
      const { bookingId } = await book(ctx.db, alumna(id), { studentId: id, classId: futura, reformerId: nuevo.reformerId }, NOW);
      await fillClass(ctx.db, futura, NOW); // los 5 de siempre: no queda otro lugar
      const visto = await vistoAlSacar(nuevo.reformerId);
      const a = contando();
      const b = contando();
      const reloj = () => closeFinishedClasses(a.db, NOW);
      const sacar = () => sacarConVisto(b.db, nuevo.reformerId, visto); // cerrar la clase pasada no cambia lo que se vio
      const r = await overlap<unknown>(holdStudent(id), primero === 'reloj' ? [reloj, sacar] : [sacar, reloj], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      expect(a.veces.n + b.veces.n, primero).toBe(primero === 'reloj' ? 3 : 2);
      expect((await claseDe(pasada)).closedAt, primero).not.toBeNull();
      expect((await ctx.db.select().from(booking).where(eq(booking.classId, pasada))).map((x) => x.status), primero).toEqual(['tomada']);
      expect((await reservaDe(bookingId)).status, primero).toBe('cancelada');
      // Una tomada y la cancelada de regreso: 11 de 12.
      expect(await balanceOf(ctx.db, pkg), primero).toBe(11);
      expect(await enReformerFuera(), primero).toEqual([]);
      expect(await invariantesReservas(ctx.db, id, NOW), primero).toEqual([]);
    }
  });

  it('17. sacar un reformer de uso contra cambiar la coach, cerrar el día, deshacer una extra y guardar el horario, en los dos órdenes: todos terminan (tarea 14)', async () => {
    // Cada uno bloquea la clase y luego escribe en la tabla de clases: con sacar en medio es un interbloqueo que
    // `inBookingTx` repite (el caso 7 hace mover y cancelar).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-04');
    type Preparada = { espera: string; alumna: string; otra: () => Promise<unknown>; revisar: () => Promise<void> };
    const conReserva = async (classId: string, reformerId: string, nombre: string, delEquipo = false) => {
      const s = await withPackage(nombre);
      const actor = delEquipo ? ({ kind: 'equipo', id: gerencia.id } as const) : alumna(s.id);
      const { bookingId } = await book(ctx.db, actor, { studentId: s.id, classId, reformerId }, NOW);
      return { s, bookingId };
    };
    const vueltas = (['otra', 'sacar'] as const).flatMap((primero, i) => [
      {
        que: 'cambiar la coach',
        primero,
        preparar: async (reformerId: string): Promise<Preparada> => {
          const cls = await makeClass(ctx.db, studio, '2026-11-24', ['18:00', '19:00'][i]);
          const { s, bookingId } = await conReserva(cls, reformerId, `Coach ${primero}`);
          return {
            espera: cls,
            alumna: s.id,
            otra: () => cambiarCoach(ctx.newDb(), gerencia, { classId: cls, coachId: ross }, NOW),
            revisar: async () => {
              expect((await claseDe(cls)).coachId).toBe(ross);
              expect((await reservaDe(bookingId)).status).toBe('reservada');
            },
          };
        },
      },
      {
        que: 'cerrar el día',
        primero,
        preparar: async (reformerId: string): Promise<Preparada> => {
          const parte = (['manana', 'tarde'] as const)[i];
          const cls = await makeClass(ctx.db, studio, '2026-11-30', ['08:00', '18:00'][i]);
          const { s, bookingId } = await conReserva(cls, reformerId, `Cierre del día ${primero}`);
          return {
            espera: cls,
            alumna: s.id,
            otra: () => cerrarDia(ctx.newDb(), gerencia, { date: '2026-11-30', parte }, NOW),
            revisar: async () => {
              expect(await claseDe(cls)).toMatchObject({ status: 'cancelada', cancelOrigen: parte });
              expect((await reservaDe(bookingId)).status).not.toBe('reservada');
              expect(await balanceOf(ctx.db, s.pkg)).toBe(12);
            },
          };
        },
      },
      {
        que: 'deshacer una extra',
        primero,
        preparar: async (reformerId: string): Promise<Preparada> => {
          // Sin reservas (con una, no se deshace); la reserva en el reformer que sale es de otra clase del mismo día.
          const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-11-24', time: ['20:00', '21:00'][i], coachId: ross }, NOW);
          const vecina = await makeClass(ctx.db, studio, '2026-11-24', ['12:00', '13:00'][i]);
          const { s } = await conReserva(vecina, reformerId, `Extra deshecha ${primero}`);
          return {
            espera: classId,
            alumna: s.id,
            otra: () => deshacerClaseExtraEquipo(ctx.newDb(), gerencia, { classId }, NOW),
            revisar: async () => expect(await ctx.db.select().from(classSession).where(eq(classSession.id, classId))).toEqual([]),
          };
        },
      },
      {
        que: 'guardar el horario',
        primero,
        preparar: async (reformerId: string): Promise<Preparada> => {
          // Viernes 4 de diciembre en la mañana (las alumnas aún no lo ven): la clase con reserva (se la hizo el equipo) se
          // queda; la otra se mueve, y así el guardado escribe en la tabla de clases.
          const [conAlumna, otra, nueva] = [
            ['07:00', '08:00', '09:00'],
            ['10:00', '11:00', '12:00'],
          ][i];
          const cls = await makeClass(ctx.db, studio, '2026-12-04', conAlumna);
          const mueve = await makeClass(ctx.db, studio, '2026-12-04', otra);
          const { s, bookingId } = await conReserva(cls, reformerId, `Horario ${primero}`, true);
          const marca = await marcaDel(4, 'manana');
          const horas = i === 0 ? ['07:00', '09:00'] : ['07:00', '09:00', '10:00', '12:00'];
          return {
            espera: cls,
            alumna: s.id,
            otra: () =>
              guardarHorario(ctx.newDb(), gerencia, { weekday: 4, turno: 'manana', desde: '2026-12-04', coachId: studio.coachId, horas, durationMinutes: 50, marca }, NOW),
            revisar: async () => {
              expect(studioTime((await claseDe(mueve)).startsAt)).toBe(nueva);
              expect(await claseDe(cls)).toMatchObject({ status: 'programada' });
              expect((await reservaDe(bookingId)).status).toBe('reservada');
            },
          };
        },
      },
    ]);
    for (const [i, v] of vueltas.entries()) {
      const nombre = `${v.que}, primero ${v.primero}`;
      const nuevo = await reformerNuevo(`fondo ${i}`);
      const p = await v.preparar(nuevo.reformerId);
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarComoLaHoja(ctx.newDb(), nuevo.reformerId, visto);
      const r = await overlap<unknown>(holdClass(p.espera), v.primero === 'otra' ? [p.otra, sacar] : [sacar, p.otra], { inOrder: true });
      expect(r.map((x) => reason(x)), nombre).toEqual([null, null]);
      // Solo cerrar el día, si termina antes de que sacar compare, cambia lo que se vio (su reserva se cancela): ahí sacar
      // puede chocar y terminar con lo de ahora, según a cuál corte Postgres. Lo demás no choca.
      if (!(v.que === 'cerrar el día' && v.primero === 'otra')) expect(choco(v.primero === 'otra' ? r[1] : r[0]), nombre).toBe(false);
      expect((await ctx.db.select().from(reformer).where(eq(reformer.id, nuevo.reformerId)))[0].inUse, nombre).toBe(false);
      expect(await enReformerFuera(), nombre).toEqual([]);
      await p.revisar();
      expect(await invariantesReservas(ctx.db, p.alumna, NOW), nombre).toEqual([]);
    }
  });

  it('18. sacar un reformer de uso mientras una alumna acepta la oferta de ese reformer, en los dos órdenes: un lugar y una clase descontada (tarea 14)', async () => {
    for (const [primero, time] of [
      ['aceptar', '08:00'],
      ['sacar', '09:00'],
    ] as const) {
      const nuevo = await reformerNuevo(`junto a la planta ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-11-25', time);
      // Llena: una en el reformer nuevo y las 5 de siempre. La que espera se anota; al cancelar la del nuevo, se le ofrece
      // ese; al cancelar otra, queda uno libre (no hay nadie más en la fila).
      const enNuevo = await withPackage(`En el nuevo ${primero}`);
      const { bookingId: delNuevo } = await book(ctx.db, alumna(enNuevo.id), { studentId: enNuevo.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const llena = await fillClass(ctx.db, cls, NOW);
      const w = await withPackage(`Espera ${primero}`);
      const { entryId } = await joinWaitlist(ctx.db, alumna(w.id), { studentId: w.id, classId: cls }, NOW);
      await cancelBooking(ctx.db, alumna(enNuevo.id), { studentId: enNuevo.id, bookingId: delNuevo }, NOW);
      expect((await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0], primero).toMatchObject({ status: 'ofrecida', reformerId: nuevo.reformerId });
      await cancelBooking(ctx.db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, NOW);
      const aceptar = () => acceptOffer(ctx.newDb(), alumna(w.id), { studentId: w.id, entryId }, NOW);
      // La hoja se abrió sin reservas en él (la oferta no cuenta): si aceptar va primero, sacar choca y termina con lo de ahora.
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarComoLaHoja(ctx.newDb(), nuevo.reformerId, visto);
      // Aceptar primero: tiene la clase y espera a la alumna (la tiene otra conexión); sacar espera la clase. Sacar primero:
      // los dos esperan la clase y sacar la toma antes.
      const r =
        primero === 'aceptar'
          ? await overlap<unknown>(holdStudent(w.id), [aceptar, sacar], { inOrder: true })
          : await overlap<unknown>(holdClass(cls), [sacar, aceptar], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      expect(valor<ReformerFuera>(primero === 'aceptar' ? r[1] : r[0]), primero).toMatchObject(
        primero === 'aceptar' ? { movidas: 1, canceladas: 0 } : { movidas: 0, ofertasMovidas: 1 },
      );
      expect(choco(primero === 'aceptar' ? r[1] : r[0]), primero).toBe(primero === 'aceptar');
      const suyas = await ctx.db.select().from(booking).where(and(eq(booking.studentId, w.id), eq(booking.classId, cls)));
      expect(suyas.map((b) => [b.status, b.reformerId]), primero).toEqual([['reservada', llena[0].reformerId]]);
      expect(await balanceOf(ctx.db, w.pkg), primero).toBe(11);
      expect(await enReformerFuera(), primero).toEqual([]);
      expect(await invariantesReservas(ctx.db, w.id, NOW), primero).toEqual([]);
    }
  });

  it('19. sacar un reformer de uso mientras otra alumna cancela a tiempo en esa clase llena, en los dos órdenes: nadie se queda sin lugar habiendo uno (tarea 14)', async () => {
    for (const [primero, time] of [
      ['cancelar', '10:00'],
      ['sacar', '11:00'],
    ] as const) {
      const nuevo = await reformerNuevo(`espejo grande ${primero}`);
      const cls = await makeClass(ctx.db, studio, '2026-11-25', time);
      const x = await withPackage(`En el que sale ${primero}`);
      const { bookingId } = await book(ctx.db, alumna(x.id), { studentId: x.id, classId: cls, reformerId: nuevo.reformerId }, NOW);
      const [y] = await fillClass(ctx.db, cls, NOW);
      const cancelar = () => cancelBooking(ctx.newDb(), alumna(y.studentId), { studentId: y.studentId, bookingId: y.bookingId }, NOW);
      // La hoja se abrió con la clase llena (se cancelaría): si el lugar se suelta antes, sacar choca y ya cabe.
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarComoLaHoja(ctx.newDb(), nuevo.reformerId, visto);
      const r =
        primero === 'cancelar'
          ? await overlap<unknown>(holdStudent(y.studentId), [cancelar, sacar], { inOrder: true })
          : await overlap<unknown>(holdClass(cls), [sacar, cancelar], { inOrder: true });
      expect(r.map((z) => reason(z)), primero).toEqual([null, null]);
      expect(choco(primero === 'cancelar' ? r[1] : r[0]), primero).toBe(primero === 'cancelar');
      const suya = await reservaDe(bookingId);
      if (primero === 'cancelar') {
        // El lugar que soltó es el suyo ahora.
        expect(suya, primero).toMatchObject({ status: 'reservada', reformerId: y.reformerId });
        expect(await balanceOf(ctx.db, x.pkg)).toBe(11);
      } else {
        // Aún no había lugar: se le canceló con la clase de regreso; el que se soltó después queda libre.
        expect(suya.status, primero).toBe('cancelada');
        expect(await balanceOf(ctx.db, x.pkg)).toBe(12);
      }
      const enPie = await ctx.db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
      expect(enPie.length, primero).toBe(primero === 'cancelar' ? 5 : 4);
      expect(new Set(enPie.map((b) => b.reformerId)).size, primero).toBe(enPie.length);
      expect(await enReformerFuera(), primero).toEqual([]);
      for (const id of [x.id, y.studentId]) expect(await invariantesReservas(ctx.db, id, NOW), primero).toEqual([]);
    }
  });

  it('20. sacar un reformer de uso mientras se abre una clase, en los dos órdenes: la clase nueva no da ese reformer (tarea 14)', async () => {
    for (const [primero, time] of [
      ['abrir', '12:00'],
      ['sacar', '13:00'],
    ] as const) {
      const nuevo = await reformerNuevo(`en la terraza ${primero}`);
      let classId = '';
      const abrir = async () => (classId = (await abrirClaseEquipo(ctx.newDb(), gerencia, { date: '2026-11-27', time, coachId: ross }, NOW)).classId);
      const visto = await vistoAlSacar(nuevo.reformerId);
      const sacar = () => sacarConVisto(ctx.newDb(), nuevo.reformerId, visto); // una clase nueva no tiene reservas: no choca
      // Las dos esperan la tabla de clases (abrir, para escribir la clase; sacar, para tomar la tabla).
      const r = await overlap<unknown>(holdEscribirClases, primero === 'abrir' ? [abrir, sacar] : [sacar, abrir], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      const s = await withPackage(`Nueva ${primero}`);
      await expect(book(ctx.db, alumna(s.id), { studentId: s.id, classId, reformerId: nuevo.reformerId }, NOW), primero).rejects.toBeInstanceOf(UserFacingError);
      expect(await ctx.db.select().from(booking).where(eq(booking.classId, classId)), primero).toEqual([]);
    }
  });

  it('21. sacar, volver a usar y agregar a la vez: van en fila y la marca de cada uno es la de cómo quedó (tarea 14)', async () => {
    const a = await reformerNuevo('pared norte');
    const b = await reformerNuevo('pared sur');
    const fueraB = await sacarConVisto(ctx.db, b.reformerId, await vistoAlSacar(b.reformerId));
    const v = await leerReformers(ctx.db, gerencia, NOW);
    // Si volver a usar o agregar va antes, los lugares por clase ya no son los que se vieron: sacar choca y termina con lo de
    // ahora (el orden de los tres no se fija; con los dos en medio de sus intentos, choca dos veces y aún termina).
    const vistoA = await vistoAlSacar(a.reformerId);
    const r = await overlap<unknown>(candadoReformers, [
      () => sacarComoLaHoja(ctx.newDb(), a.reformerId, vistoA),
      () => volverAUsar(ctx.newDb(), gerencia, { reformerId: b.reformerId, marca: fueraB.marca }, NOW),
      () => agregarReformer(ctx.newDb(), gerencia, { label: 'pared este', numero: v.siguiente }, NOW),
    ]);
    expect(r.map((x) => reason(x))).toEqual([null, null, null]);
    const ahora = await leerReformers(ctx.db, gerencia, NOW);
    const marcaDeAhora = (id: string) => ahora.reformers.find((x) => x.id === id)!.marca;
    expect(valor<{ marca: string }>(r[0]).marca).toBe(marcaDeAhora(a.reformerId));
    expect(valor<{ marca: string }>(r[1]).marca).toBe(marcaDeAhora(b.reformerId));
    const agregado = valor<{ reformerId: string; number: number; marca: string }>(r[2]);
    expect(agregado).toMatchObject({ number: v.siguiente, marca: marcaDeAhora(agregado.reformerId) });
    // Quedan fuera de uso, como los de los demás casos.
    for (const id of [b.reformerId, agregado.reformerId]) await sacarConVisto(ctx.db, id, await vistoAlSacar(id));
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('22. guardar el horario mientras se deshace una extra de ese día, en los dos órdenes: los dos terminan (tarea 12)', async () => {
    // El guardado bloquea las clases del día en una sola consulta: si la extra se borra mientras espera, se la salta (no
    // «Esa clase ya no está en el horario.»). Miércoles 2 de diciembre en la mañana (las alumnas aún no lo ven).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-02');
    await makeClass(ctx.db, studio, '2026-12-02', '09:00');
    for (const [primero, extra, hora] of [
      ['deshacer', '07:00', '10:00'],
      ['guardar', '08:00', '11:00'],
    ] as const) {
      const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-12-02', time: extra, coachId: ross }, NOW);
      const marca = await marcaDel(2, 'manana');
      const deshacer = () => deshacerClaseExtraEquipo(ctx.newDb(), gerencia, { classId }, NOW);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 2, turno: 'manana', desde: '2026-12-02', coachId: studio.coachId, horas: [hora], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdClass(classId), primero === 'deshacer' ? [deshacer, guardar] : [guardar, deshacer], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      expect(await ctx.db.select().from(classSession).where(eq(classSession.id, classId)), primero).toEqual([]);
      // La del horario (la de las 9) pasó a la hora nueva.
      expect(await enPieDel('2026-12-02', 'manana'), primero).toEqual([hora]);
    }
  });

  it('23. guardar el horario mientras una alumna reserva en un día posterior que ya ve (abierto antes), en los dos órdenes: uno espera al otro, sin interbloqueo (tarea 12, I2)', async () => {
    // Jueves 3 de diciembre (no lo ven) y jueves 10 (abierto con «Abrir ya»). El guardado desde el 3 no cambia el 10 (ya lo
    // ven), pero borra la versión desde el 10, que vacía el renglón de su clase (la escribe). La alumna ya tiene una clase
    // el 3 (se la hizo el equipo), así que el guardado la bloquea a ella. Si bloqueara solo las fechas que cambia (el 3),
    // tendría a la alumna y esperaría la clase del 10, que tiene la reserva, que espera a la alumna: un interbloqueo. Por
    // eso bloquea también las clases del 10 antes que a las alumnas (revisión de la tarea 12, I2): uno espera al otro y
    // nadie repite (dos transacciones en total).
    // Las del 3 con alumna (7 y 6 AM) se quedan; el horario solo agrega las suyas.
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-10');
    await sinAbrir('2026-12-03', '2026-12-10');
    for (const [primero, hora, delTres, nuevas, quedan] of [
      ['reservar', '09:00', '07:00', ['08:00', '10:00'], ['07:00', '08:00', '10:00']],
      ['guardar', '11:00', '06:00', ['08:00', '10:00', '12:00'], ['06:00', '07:00', '08:00', '10:00', '12:00']],
    ] as const) {
      const [slotId] = await makeSlots(ctx.db, [{ weekday: 3, startTime: hora, coachId: studio.coachId, desde: '2026-12-10' }]);
      const [cls] = await ctx.db
        .insert(classSession)
        .values({ localDate: '2026-12-10', startsAt: at('2026-12-10', hora), durationMinutes: 50, coachId: studio.coachId, slotId })
        .returning({ id: classSession.id });
      await abrirDiaEquipo(ctx.db, gerencia, { fecha: '2026-12-10', conIntermedios: false }, NOW);
      const s = await withPackage(`Día abierto ${primero}`);
      const delJueves3 = await makeClass(ctx.db, studio, '2026-12-03', delTres);
      await book(ctx.db, { kind: 'equipo', id: gerencia.id }, { studentId: s.id, classId: delJueves3 }, NOW);
      const marca = await marcaDel(3, 'manana');
      const a = contando();
      const b = contando();
      const reservar = () => book(a.db, alumna(s.id), { studentId: s.id, classId: cls.id }, NOW);
      const guardar = () =>
        guardarHorario(b.db, gerencia, { weekday: 3, turno: 'manana', desde: '2026-12-03', coachId: studio.coachId, horas: [...nuevas], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdClass(cls.id), primero === 'reservar' ? [reservar, guardar] : [guardar, reservar], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      expect(a.veces.n + b.veces.n, primero).toBe(2);
      // El 10 sigue igual (ya lo ven) y con su reserva; solo perdió su renglón.
      expect(await claseDe(cls.id), primero).toMatchObject({ status: 'programada', slotId: null });
      expect((await ctx.db.select().from(booking).where(eq(booking.studentId, s.id))).map((x) => x.status), primero).toEqual(['reservada', 'reservada']);
      expect(await enPieDel('2026-12-03', 'manana'), primero).toEqual([...quedan]);
      expect(await invariantesReservas(ctx.db, s.id, NOW), primero).toEqual([]);
      await sinAbrir('2026-12-10');
    }
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
  });

  /*
   * Casos 24 y 25: el horario agrega una hora en un turno que se cierra o se vuelve a abrir a la vez. Si el cierre (o el
   * volver a abrir) va primero, el horario ya lo ve: la hora nueva nace cerrada (o se agrega al turno abierto). Si el
   * horario va primero, quien cierra o vuelve a abrir tendría que ver también la hora que se acaba de crear.
   *
   * 24b y 25b encontraron un error: `closeDay` («Cerrar este día» sin elegir clases) y `reabrir` leían los ids del día
   * fuera de la transacción y antes del candado del día, y la hora que el horario creaba a la vez se quedaba en pie en lo
   * cerrado o cerrada al volver a abrir. Ahora los dos toman `candadoDelDia` y leen las clases del día con él.
   */
  const horarioContraElDia = async (
    accion: 'cerrar' | 'reabrir',
    primero: 'dia' | 'guardar',
    { fecha, weekday, turno, hora, nuevas }: { fecha: string; weekday: number; turno: 'manana' | 'tarde'; hora: string; nuevas: string[] },
  ) => {
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir(fecha);
    // El miércoles 2 ya tiene su clase de las 6 PM (caso 5, sin reservas).
    const [ya] = await ctx.db
      .select({ id: classSession.id })
      .from(classSession)
      .where(and(eq(classSession.localDate, fecha), eq(classSession.startsAt, at(fecha, hora)), eq(classSession.status, 'programada')));
    const cls = ya?.id ?? (await makeClass(ctx.db, studio, fecha, hora));
    expect(await enPieDel(fecha, turno)).toEqual([hora]);
    if (accion === 'reabrir') await cerrarDia(ctx.db, gerencia, { date: fecha, parte: turno }, NOW);
    const marca = await marcaDel(weekday, turno);
    const dia = () =>
      accion === 'cerrar' ? cerrarDia(ctx.newDb(), gerencia, { date: fecha, parte: turno }, NOW) : reabrirDia(ctx.newDb(), gerencia, { date: fecha, parte: turno }, NOW);
    const guardar = () =>
      guardarHorario(ctx.newDb(), gerencia, { weekday, turno, desde: fecha, coachId: studio.coachId, horas: [...nuevas], durationMinutes: 50, marca }, NOW);
    // Al cerrar, otra conexión tiene la clase: el primero que llega toma el candado del día y espera la fila, y el segundo
    // espera el día (con el cierre primero, el cierre espera la fila y el guardado el día; con el guardado primero, al
    // revés). Al volver a abrir, otra conexión tiene el candado del día y los dos lo esperan.
    const hold = accion === 'cerrar' ? holdClass(cls) : (tx: Tx) => candadoDelDia(tx, fecha);
    const r = await overlap<unknown>(hold, primero === 'dia' ? [dia, guardar] : [guardar, dia], { inOrder: true });
    expect(r.map((x) => reason(x))).toEqual([null, null]);
    expect(await enPieDel(fecha, turno)).toEqual(accion === 'cerrar' ? [] : [...nuevas]);
  };

  it('24a. cerrar la mañana y, a la vez, guardar el horario que le agrega una hora (cerrar primero): la hora nueva nace cerrada (tarea 12, M7)', () =>
    horarioContraElDia('cerrar', 'dia', { fecha: '2026-12-05', weekday: 5, turno: 'manana', hora: '08:00', nuevas: ['08:00', '09:00'] }));

  it('24b. guardar el horario que agrega una hora y, a la vez, cerrar esa tarde (guardar primero): la hora nueva también se cierra (tarea 12, M7)', () =>
    horarioContraElDia('cerrar', 'guardar', { fecha: '2026-12-02', weekday: 2, turno: 'tarde', hora: '18:00', nuevas: ['18:00', '19:00'] }));

  it('25a. volver a abrir la mañana cerrada y, a la vez, guardar el horario que le agrega una hora (volver a abrir primero): queda abierta con el horario nuevo (tarea 12)', () =>
    horarioContraElDia('reabrir', 'dia', { fecha: '2026-12-06', weekday: 6, turno: 'manana', hora: '08:00', nuevas: ['08:00', '09:00'] }));

  it('25b. guardar el horario que agrega una hora a la tarde cerrada y, a la vez, volver a abrirla (guardar primero): la hora nueva también se abre (tarea 12)', () =>
    horarioContraElDia('reabrir', 'guardar', { fecha: '2026-12-06', weekday: 6, turno: 'tarde', hora: '18:00', nuevas: ['18:00', '19:00'] }));

  it('26. guardar el horario mientras el reloj avisa de una extra de ese día, en los dos órdenes: la extra no se toca y su aviso sale una vez (tarea 12)', async () => {
    // Jueves 3 de diciembre en la tarde: la de las 7 PM ya está cancelada a mano (caso 9).
    await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-07');
    await sinAbrir('2026-12-03');
    for (const [primero, extra, horas, quedan] of [
      ['reloj', '21:00', ['18:00'], ['18:00', '21:00']],
      ['guardar', '20:00', ['17:00'], ['17:00', '20:00', '21:00']],
    ] as const) {
      await sinExtrasPendientes();
      const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-12-03', time: extra, coachId: ross }, NOW);
      const antes = (await avisosDeRoss()).length;
      const marca = await marcaDel(3, 'tarde');
      const reloj = () => avisarExtras(ctx.newDb(), LUEGO);
      const guardar = () =>
        guardarHorario(ctx.newDb(), gerencia, { weekday: 3, turno: 'tarde', desde: '2026-12-03', coachId: studio.coachId, horas: [...horas], durationMinutes: 50, marca }, NOW);
      const r = await overlap<unknown>(holdClass(classId), primero === 'reloj' ? [reloj, guardar] : [guardar, reloj], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      const clase = await claseDe(classId);
      expect(clase, primero).toMatchObject({ status: 'programada', extra: true, avisoCoachAt: LUEGO, coachId: ross });
      expect(studioTime(clase.startsAt), primero).toBe(extra);
      expect((await avisosDeRoss()).length - antes, primero).toBe(1);
      expect(await enPieDel('2026-12-03', 'tarde'), primero).toEqual([...quedan]);
    }
  });

  it('27. «Deshacer» de la semana mientras se deshace una extra de esa semana, en los dos órdenes: los dos terminan y los días se cierran (tarea 7)', async () => {
    const semana = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    for (const [primero, time] of [
      ['extra', '12:00'],
      ['semana', '13:00'],
    ] as const) {
      await sinAbrir(...semana);
      const { lote, dias } = await abrirSemanaEquipo(ctx.db, gerencia, { lunes: '2026-11-30' }, NOW);
      expect(dias, primero).toContain('2026-12-01');
      const { classId } = await abrirClaseEquipo(ctx.db, gerencia, { date: '2026-12-01', time, coachId: ross }, NOW);
      const extra = () => deshacerClaseExtraEquipo(ctx.newDb(), gerencia, { classId }, NOW);
      const deshacer = () => deshacerSemanaEquipo(ctx.newDb(), gerencia, { lote }, NOW);
      // La extra se deshace con la clase bloqueada; el «Deshacer» de la semana bloquea las clases de sus días en una sola
      // consulta y se salta la que se borró mientras esperaba.
      const r = await overlap<unknown>(holdClass(classId), primero === 'extra' ? [extra, deshacer] : [deshacer, extra], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      // El martes 1 se cierra (la extra ya no está); un día con reservas de otros casos se queda abierto, como debe.
      const hecho = valor<{ cerrados: string[]; siguenAbiertos: string[] }>(primero === 'extra' ? r[1] : r[0]);
      expect(hecho.cerrados, primero).toContain('2026-12-01');
      expect(hecho.siguenAbiertos, primero).not.toContain('2026-12-01');
      expect(await ctx.db.select().from(classSession).where(eq(classSession.id, classId)), primero).toEqual([]);
      expect((await diasAbiertos(ctx.db, '2026-11-23')).has('2026-12-01'), primero).toBe(false);
    }
  });

  it('28. bajar los días que ven las alumnas mientras se abre una semana, en los dos órdenes: los que ya veían se quedan sin lote y el «Deshacer» no los cierra (tarea 13)', async () => {
    const semana = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    for (const primero of ['bajar', 'abrir'] as const) {
      await sinAbrir(...semana);
      // Ven 9 días (hasta el miércoles 2): bajar a 7 deja abiertos el 1 y el 2.
      await abreDiasEn(9);
      const bajar = () => guardarAbreDias(ctx.newDb(), gerencia, { abreDias: 7, marca: marcaDe(9) }, NOW);
      let lote = '';
      const abrir = async () => (lote = (await abrirSemanaEquipo(ctx.newDb(), gerencia, { lunes: '2026-11-30' }, NOW)).lote);
      const r = await overlap<unknown>(holdDias, primero === 'bajar' ? [bajar, abrir] : [abrir, bajar], { inOrder: true });
      expect(r.map((x) => reason(x)), primero).toEqual([null, null]);
      const filas = await ctx.db.select().from(diaAbierto).where(inArray(diaAbierto.localDate, semana));
      const loteDe = (f: string) => filas.find((x) => x.localDate === f)?.lote;
      expect([loteDe('2026-12-01'), loteDe('2026-12-02')], primero).toEqual([null, null]);
      expect(loteDe('2026-12-05'), primero).toBe(lote);
      await deshacerSemanaEquipo(ctx.db, gerencia, { lote }, NOW);
      const abiertos = await diasAbiertos(ctx.db, '2026-11-23');
      // El 1 y el 2 se quedan (ya los veían); el sábado 5 (sin reservas) se cierra. Un día con reservas de otros casos, como
      // el 3 o el 4, también se queda, como debe.
      expect(['2026-12-01', '2026-12-02', '2026-12-05'].map((d) => abiertos.has(d)), primero).toEqual([true, true, false]);
    }
    await sinAbrir(...semana);
    await abreDiasEn(7);
  });

  it('29. dos «Sacar de uso» a la vez que mueven la misma reserva: queda en el último y solo vale el aviso de ese (tarea 14, M1)', async () => {
    // Jueves 26, 10 AM, llena con las 5 de siempre y la alumna en el nuevo A. Luego se agregan B y C (libres). Sacar A la
    // pasa a B (el primero libre por número); sacar B, que va detrás (los dos toman `luma:reformers`), la pasa a C. Los dos
    // avisos llevan el mismo milisegundo: su clave trae el reformer, y solo vale el del reformer en que quedó.
    const a = await reformerNuevo('a la mitad A');
    const cls = await makeClass(ctx.db, studio, '2026-11-26', '10:00');
    const x = await withPackage('Dos veces movida');
    const { bookingId } = await book(ctx.db, alumna(x.id), { studentId: x.id, classId: cls, reformerId: a.reformerId }, NOW);
    await fillClass(ctx.db, cls, NOW);
    const b = await reformerNuevo('a la mitad B');
    const c = await reformerNuevo('a la mitad C');
    // Las dos hojas se abrieron antes: la de B sin reservas. Cuando le toca, A ya le pasó la suya: choca (entró otra
    // reserva) y, con lo de ahora, la pasa a C.
    const vistos = { a: await vistoAlSacar(a.reformerId), b: await vistoAlSacar(b.reformerId) };
    const r = await overlap<unknown>(
      candadoReformers,
      [() => sacarComoLaHoja(ctx.newDb(), a.reformerId, vistos.a), () => sacarComoLaHoja(ctx.newDb(), b.reformerId, vistos.b)],
      { inOrder: true },
    );
    expect(r.map((z) => reason(z))).toEqual([null, null]);
    expect(r.map(choco)).toEqual([false, true]);
    expect(r.map((z) => valor<ReformerFuera>(z))).toMatchObject([{ movidas: 1 }, { movidas: 1 }]);
    expect(await reservaDe(bookingId)).toMatchObject({ status: 'reservada', reformerId: c.reformerId });
    const lugar = (await ctx.db.select().from(studentNotification).where(eq(studentNotification.studentId, x.id))).filter((n) => n.kind === 'lugar_cambiado');
    expect(lugar.map((n) => n.dedupeKey.split(':')[3]).sort()).toEqual([b.reformerId, c.reformerId].sort());
    const vale = async (reformerId: string) => deliverableUntil(ctx.db, lugar.find((n) => n.dedupeKey.endsWith(`:${reformerId}`))!, LUEGO);
    expect(await vale(b.reformerId)).toBeNull();
    expect(await vale(c.reformerId)).not.toBeNull();
    expect(await enReformerFuera()).toEqual([]);
    expect(await invariantesReservas(ctx.db, x.id, NOW)).toEqual([]);
    // C queda fuera de uso, como los de los demás casos (la reserva se cancela con su clase de regreso).
    await sacarConVisto(ctx.db, c.reformerId, await vistoAlSacar(c.reformerId));
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
  });

  it('30. dos «Sacar de uso» a la vez con solo dos reformers en uso: uno sale y el otro no; nunca quedan cero (tarea 14)', async () => {
    // Al final: los demás salen de uso antes (ningún caso los usa después).
    const enUso = (await leerReformers(ctx.db, gerencia, NOW)).reformers.filter((x) => x.inUse);
    for (const x of enUso.slice(0, -2)) await sacarConVisto(ctx.db, x.id, await vistoAlSacar(x.id));
    // Las dos hojas se abrieron con los dos en uso; la segunda en confirmar choca con «Es el único reformer en uso…».
    const vistos = await Promise.all(enUso.slice(-2).map(async (x) => ({ id: x.id, visto: await vistoAlSacar(x.id) })));
    const r = await overlap<unknown>(
      candadoReformers,
      vistos.map((x) => () => sacarConVisto(ctx.newDb(), x.id, x.visto)),
    );
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(motivo(r.find((x) => x.status === 'rejected')!)).toBe(ULTIMO_EN_USO);
    expect(await ctx.db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(1);
  });
});
