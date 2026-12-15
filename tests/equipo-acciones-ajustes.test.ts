import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, reformer, teamMember } from '@/db/schema';
import type { ActionResult } from '@/lib/action-result';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { FUERA_DE_HORA } from '@/lib/booking/huecos';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate, studioTime } from '@/lib/booking/time';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { YA_LO_SACARON } from '@/lib/equipo/reformers';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { writeState } from '@/lib/system-state';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { de } from './helpers/horario';

// Las acciones leen la sesión de Next: aquí se reemplaza por una de prueba. `revalidados` junta cada `revalidatePath`.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, revalidados: [] as unknown[][] }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => state.revalidados.push(a) }));
vi.mock('server-only', () => ({}));

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje de error que devuelven las acciones de este archivo se revisa (menos el del permiso y el de
// «Ver como», que ya existían y no son de este plan).
const mensajes: string[] = [];
const red =
  <A extends unknown[], T>(fn: (...a: A) => Promise<ActionResult<T>>) =>
  async (...a: A): Promise<ActionResult<T>> => {
    const r = await fn(...a);
    if (!r.ok && r.message !== SIN_PERMISO && r.message !== VIEW_AS_BLOCKED) mensajes.push(r.message);
    return r;
  };
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(5)); // la red sí atrapó mensajes

const clases = await import('@/app/panel/clases/actions');
const ajustes = await import('@/app/panel/ajustes/actions');
const semanaAction = red(clases.semanaAction);
const cuadroAbrirAction = red(clases.cuadroAbrirAction);
const abrirClaseAction = red(clases.abrirClaseAction);
const deshacerClaseExtraAction = red(clases.deshacerClaseExtraAction);
const abrirDiaAction = red(clases.abrirDiaAction);
const abrirSemanaAction = red(clases.abrirSemanaAction);
const deshacerSemanaAction = red(clases.deshacerSemanaAction);
const agregarAlHorarioAction = red(clases.agregarAlHorarioAction);
const choquesAgregarAlHorarioAction = red(clases.choquesAgregarAlHorarioAction);
const deshacerAgregarAlHorarioAction = red(clases.deshacerAgregarAlHorarioAction);
const reabrirAction = red(clases.reabrirAction);
const cerrarDiaAction = red(clases.cerrarDiaAction);
const cancelarTardeYRegresarAction = red(clases.cancelarTardeYRegresarAction);
const alumnaDeLaClaseAction = red(clases.alumnaDeLaClaseAction);
const horarioAction = red(ajustes.horarioAction);
const vistaPreviaHorarioAction = red(ajustes.vistaPreviaHorarioAction);
const guardarHorarioAction = red(ajustes.guardarHorarioAction);
const guardarAbreDiasAction = red(ajustes.guardarAbreDiasAction);
const reformersAction = red(ajustes.reformersAction);
const agregarReformerAction = red(ajustes.agregarReformerAction);
const cambiarReformerAction = red(ajustes.cambiarReformerAction);
const previaSacarAction = red(ajustes.previaSacarAction);
const sacarDeUsoAction = red(ajustes.sacarDeUsoAction);
const volverAUsarAction = red(ajustes.volverAUsarAction);

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
// Las acciones usan `new Date()`: las fechas salen de hoy de verdad.
const HOY = studioDate(new Date());
const DIA = addDays(HOY, 3);
const diaDeLaSemana = (f: string) => new Date(`${f}T12:00:00Z`).getUTCDay(); // 0 domingo … 6 sábado
const lunesDe = (f: string) => addDays(f, -((diaDeLaSemana(f) + 6) % 7));
/** El lunes que sigue a `f` (si `f` es lunes, el de la semana siguiente). */
const lunesDespues = (f: string) => addDays(lunesDe(f), 7);
const BAD = { ok: false, message: 'Revisa los datos.' };
const BLOQUEADO = { ok: false, message: VIEW_AS_BLOCKED };
const SIN = { ok: false, message: SIN_PERMISO };

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  studio = await makeStudio(db);
  // Lo que el reloj ya armó (decisión 6): abrir un día o una clase solo llega hasta ahí (`armadoHasta`, tarea 6). Sin esto,
  // no hay nada armado y «Abrir ya» no abre nada.
  await writeState(db, 'reservas.clases_hasta', addDays(HOY, 14));
  cls = await makeClass(db, studio, DIA, '18:00');
  llena = await fillClass(db, cls, new Date());
  state.session = null;
  state.revalidados.length = 0;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
const claseRow = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];
const datos = <T>(r: ActionResult<T>): T => {
  if (!r.ok) throw new Error(r.message);
  return r.data;
};
/**
 * El turno del lunes en la tarde con Gaby, desde un lunes que las alumnas aún no ven (el de la semana después de la que
 * sigue: más allá de hoy + 7; regla del 2026-12-08): lo que manda la pantalla del horario.
 */
const turno = () => ({ weekday: 0, turno: 'tarde' as const, desde: lunesDespues(addDays(HOY, 7)), horas: de(studio.coachId, ['18:00', '19:00']) });

describe('acciones de la semana y de Ajustes', () => {
  it('datos que no son de fiar: «Revisa los datos.» sin llegar al servicio', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const [uno] = await db.select().from(reformer).where(eq(reformer.number, 1));
    expect(await semanaAction('2026-02-30')).toEqual(BAD);
    expect(await cuadroAbrirAction('2026-02-30')).toEqual(BAD);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: 'gaby' })).toEqual(BAD);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId, durationMinutes: 50.5 })).toEqual(BAD);
    expect(await deshacerClaseExtraAction({ classId: `${cls}' or 1=1` })).toEqual(BAD);
    expect(await abrirDiaAction({ fecha: DIA, conIntermedios: 'sí' } as never)).toEqual(BAD);
    expect(await abrirSemanaAction({ lunes: 'lunes' })).toEqual(BAD);
    expect(await deshacerSemanaAction({ lote: 'x' })).toEqual(BAD);
    expect(await reabrirAction({ date: DIA, parte: 'noche' } as never)).toEqual(BAD);
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'noche' } as never)).toEqual(BAD);
    expect(await cancelarTardeYRegresarAction({ studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'porque sí' } as never)).toEqual(BAD);
    expect(await alumnaDeLaClaseAction({ classId: 'x', bookingId: llena[0].bookingId })).toEqual(BAD);
    expect(await agregarAlHorarioAction({ date: DIA, time: '21:00', coachId: 'gaby' })).toEqual(BAD);
    expect(await choquesAgregarAlHorarioAction({ date: '2026-02-30', time: '21:00', coachId: studio.coachId })).toEqual(BAD);
    const vale = { weekday: 0, turno: 'tarde' as const, time: '21:00', desde: DIA, version: null, slots: [cls], extra: null, marca: 'm' };
    expect(await deshacerAgregarAlHorarioAction({ ...vale, slots: [] })).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, turno: 'noche' } as never)).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, slots: ['x'] })).toEqual(BAD);
    expect(await deshacerAgregarAlHorarioAction({ ...vale, marca: '' })).toEqual(BAD);
    expect(await vistaPreviaHorarioAction({ ...turno(), weekday: 7 })).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), turno: 'noche', marca: 'm' } as never)).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), horas: '18:00', marca: 'm' } as never)).toEqual(BAD);
    expect(await guardarHorarioAction({ ...turno(), marca: '' })).toEqual(BAD);
    expect(await guardarAbreDiasAction({ abreDias: '9', marca: 'm' } as never)).toEqual(BAD);
    expect(await agregarReformerAction({ label: 5, numero: 6 } as never)).toEqual(BAD);
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6.5 })).toEqual(BAD);
    expect(await cambiarReformerAction({ reformerId: 'x', label: 'aquí', marca: 'm' })).toEqual(BAD);
    expect(await cambiarReformerAction({ reformerId: uno.id, label: 'a\u0000b', marca: 'm' })).toEqual(BAD);
    expect(await sacarDeUsoAction({ reformerId: uno.id, visto: '' })).toEqual(BAD);
    expect(await sacarDeUsoAction({ reformerId: uno.id, marca: 'm' } as never)).toEqual(BAD);
    expect(await previaSacarAction({ reformerId: 'x' })).toEqual(BAD);
    expect(await volverAUsarAction(null as never)).toEqual(BAD);
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(5);
    expect((await claseRow(cls)).status).toBe('programada');
    expect(state.revalidados).toEqual([]);
  });

  it('los reformers: lo que llega, y el choque trae lo nuevo en `actual` sin refrescar', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const v = datos(await reformersAction());
    expect(v).toMatchObject({ enUso: 5, siguiente: 6 });
    const tres = v.reformers.find((r) => r.number === 3)!;
    expect(tres).toMatchObject({ number: 3, label: '', inUse: true, reservas: 1 }); // la clase llena de `beforeEach`
    expect(await cambiarReformerAction({ reformerId: tres.id, label: '  al centro del salón ', marca: tres.marca })).toMatchObject({ ok: true, data: { marca: expect.any(String) } });
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
    const choque = await cambiarReformerAction({ reformerId: tres.id, label: 'cerca del espejo', marca: tres.marca });
    expect(choque).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { enUso: 5, siguiente: 6 } });
    const actual = (choque as { actual: { reformers: { number: number; label: string }[] } }).actual;
    expect(actual.reformers.find((x) => x.number === 3)).toMatchObject({ label: 'al centro del salón' });
    expect(state.revalidados).toHaveLength(1); // el choque no refresca: la pantalla pinta `actual`
    // Agregar: el doble envío choca con la lista nueva.
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toMatchObject({ ok: true, data: { number: 6 } });
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toMatchObject({ ok: false, code: 'conflict', actual: { enUso: 6, siguiente: 7 } });
    // Sacar de uso: su reserva pasa al 6, el único libre de la clase llena.
    const tresAhora = datos(await reformersAction()).reformers.find((x) => x.number === 3)!;
    const previa = datos(await previaSacarAction({ reformerId: tresAhora.id }));
    expect(previa).toMatchObject({ estado: 'lista', reservas: 1, pasan: 1, cancelan: 0, lugares: 5, noCaben: [] });
    const visto = previa.estado === 'lista' ? previa.visto : '';
    // Con un `visto` que no es el de ahora: choca, con la lista y la vista previa de ahora, y no refresca.
    const vistoViejo = await sacarDeUsoAction({ reformerId: tresAhora.id, visto: 'lo-de-antes' });
    expect(vistoViejo).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { vista: { enUso: 6 }, previa: { estado: 'lista', pasan: 1, visto } } });
    expect(state.revalidados).toHaveLength(2);
    expect(await sacarDeUsoAction({ reformerId: tresAhora.id, visto })).toMatchObject({ ok: true, data: { movidas: 1, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 } });
    expect(await sacarDeUsoAction({ reformerId: tresAhora.id, visto })).toMatchObject({ ok: false, code: 'conflict', message: YA_LO_SACARON, actual: { previa: { estado: 'fuera' } } });
    const fuera = datos(await reformersAction()).reformers.find((x) => x.number === 3)!;
    expect(fuera).toMatchObject({ inUse: false, reservas: 0 });
    expect(await volverAUsarAction({ reformerId: fuera.id, marca: fuera.marca })).toMatchObject({ ok: true });
    expect(await db.select().from(reformer).where(eq(reformer.inUse, true))).toHaveLength(6);
  });

  it('el horario y cuántos días ven: con una marca vieja, el choque trae lo nuevo y nada se guarda', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const antes = await horarioAction();
    expect(antes).toMatchObject({ ok: true });
    expect(await vistaPreviaHorarioAction(turno())).toMatchObject({ ok: true });
    const choque = await guardarHorarioAction({ ...turno(), marca: 'no-es-la-marca' });
    expect(choque).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((choque as { actual?: unknown }).actual).toBeDefined();
    const dias = await guardarAbreDiasAction({ abreDias: 9, marca: 'no-es-la-marca' });
    expect(dias).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((dias as { actual?: unknown }).actual).toBeDefined();
    expect(await horarioAction()).toEqual(antes);
    expect(state.revalidados).toEqual([]);
  });

  it('la semana, abrir un día antes y volver a abrir la parte que se cerró: llega lo de cada servicio', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await semanaAction(lunesDe(DIA))).toMatchObject({ ok: true });
    expect(await cuadroAbrirAction(DIA)).toMatchObject({ ok: true, data: { fecha: DIA } });
    // Un día que las alumnas aún no ven (más allá de hoy + 7), con su clase ya creada.
    const lejos = addDays(HOY, 9);
    await makeClass(db, studio, lejos, '18:00');
    expect(await abrirDiaAction({ fecha: lejos, conIntermedios: false })).toMatchObject({ ok: true, data: { dias: [lejos] } });
    // Cerrar la mañana y la tarde por separado (la pantalla manda sus clases y la parte) y volver a abrir cada una.
    const manana = await makeClass(db, studio, DIA, '09:00');
    expect(await cerrarDiaAction({ date: DIA, classIds: [manana], parte: 'manana' })).toMatchObject({ ok: true });
    // La parte llega al servicio: queda en `cancel_origen` (sin ella, sería 'dia').
    expect(await claseRow(manana)).toMatchObject({ status: 'cancelada', cancelOrigen: 'manana' });
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'tarde' })).toMatchObject({ ok: true });
    expect(await claseRow(cls)).toMatchObject({ status: 'cancelada', cancelOrigen: 'tarde' });
    expect(await reabrirAction({ date: DIA, parte: 'tarde' })).toEqual({ ok: true, data: { reabiertas: 1, ocupadas: 0, sinCoach: 0 } });
    expect((await claseRow(cls)).status).toBe('programada');
    expect((await claseRow(manana)).status).toBe('cancelada');
    expect(await reabrirAction({ date: DIA, parte: 'manana' })).toEqual({ ok: true, data: { reabiertas: 1, ocupadas: 0, sinCoach: 0 } });
    expect((await claseRow(manana)).status).toBe('programada');
    // Abrir el día, cerrar dos veces y volver a abrir dos: cinco guardados, cada uno refresca el panel (la semana no).
    expect(state.revalidados).toEqual(Array.from({ length: 5 }, () => ['/panel', 'layout']));
  });

  it('cancelar tarde y regresar llega con su motivo; la alumna desde la clase se lee', async () => {
    // Una clase en dos horas: ya es tarde para cancelar sin costo (6 horas de arranque).
    const pronto = new Date(Date.now() + 2 * 3_600_000);
    const c = await makeClass(db, studio, studioDate(pronto), studioTime(pronto));
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: c }, new Date());
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await alumnaDeLaClaseAction({ classId: c, bookingId })).toMatchObject({ ok: true });
    const regreso = await cancelarTardeYRegresarAction({ studentId: sofia, bookingId, motivo: 'se_enfermo' });
    expect(regreso).toMatchObject({ ok: true, data: { kind: 'tarde' } });
    // Sin «Deshacer» (tarea 9): no trae el id de la devolución.
    expect(Object.keys(datos(regreso)).sort()).toEqual(['kind', 'quedan', 'vence']);
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
  });

  it('abrir una clase: a cualquier hora en punto de 6:00 AM a 9:00 PM; fuera de eso, o si alguien ya abrió a esa hora, el mensaje llega con su campo', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await abrirClaseAction({ date: DIA, time: '06:00', coachId: studio.coachId })).toMatchObject({ ok: true, data: { classId: expect.any(String) } });
    expect(await abrirClaseAction({ date: DIA, time: '05:00', coachId: studio.coachId })).toMatchObject({ ok: false, message: FUERA_DE_HORA, field: 'time' });
    // A las 6:00 PM ya está `cls` (de Gaby): con otra coach, el error de la carrera.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    expect(await abrirClaseAction({ date: DIA, time: '18:00', coachId: ross.id })).toMatchObject({
      ok: false,
      message: 'Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.',
      field: 'time',
    });
  });

  it('en «Ver como» no se guarda nada; leer usa los permisos de la persona vista', async () => {
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'recepcion' }));
    const [uno] = await db.select().from(reformer).where(eq(reformer.number, 1));
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toEqual(BLOQUEADO);
    expect(await cambiarReformerAction({ reformerId: uno.id, label: 'aquí', marca: 'm' })).toEqual(BLOQUEADO);
    expect(await sacarDeUsoAction({ reformerId: uno.id, visto: 'm' })).toEqual(BLOQUEADO);
    expect(await volverAUsarAction({ reformerId: uno.id, marca: 'm' })).toEqual(BLOQUEADO);
    expect(await guardarHorarioAction({ ...turno(), marca: 'm' })).toEqual(BLOQUEADO);
    expect(await guardarAbreDiasAction({ abreDias: 9, marca: 'm' })).toEqual(BLOQUEADO);
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId })).toEqual(BLOQUEADO);
    expect(await deshacerClaseExtraAction({ classId: cls })).toEqual(BLOQUEADO);
    expect(await abrirDiaAction({ fecha: addDays(HOY, 9), conIntermedios: true })).toEqual(BLOQUEADO);
    expect(await abrirSemanaAction({ lunes: lunesDespues(addDays(HOY, 7)) })).toEqual(BLOQUEADO);
    expect(await deshacerSemanaAction({ lote: crypto.randomUUID() })).toEqual(BLOQUEADO);
    expect(await cerrarDiaAction({ date: DIA, classIds: [cls], parte: 'tarde' })).toEqual(BLOQUEADO);
    expect(await reabrirAction({ date: DIA, parte: 'dia' })).toEqual(BLOQUEADO);
    expect(await cancelarTardeYRegresarAction({ studentId: llena[0].studentId, bookingId: llena[0].bookingId, motivo: 'cortesia' })).toEqual(BLOQUEADO);
    expect(await db.select().from(reformer)).toHaveLength(5);
    expect((await claseRow(cls)).status).toBe('programada');
    expect(state.revalidados).toEqual([]);
    // Leer, con los permisos de Recepción: ve la semana, pero no el horario ni los reformers.
    expect(await semanaAction(lunesDe(DIA))).toMatchObject({ ok: true });
    expect(await reformersAction()).toEqual(SIN);
    expect(await previaSacarAction({ reformerId: uno.id })).toEqual(SIN);
    expect(await horarioAction()).toEqual(SIN);
  });

  it('sin permiso: Recepción no abre clases ni días; la coach no ve los ajustes', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await abrirClaseAction({ date: DIA, time: '10:00', coachId: studio.coachId })).toEqual(SIN);
    expect(await cuadroAbrirAction(DIA)).toEqual(SIN);
    expect(await abrirDiaAction({ fecha: addDays(HOY, 9), conIntermedios: false })).toEqual(SIN);
    expect(await reabrirAction({ date: DIA, parte: 'dia' })).toEqual(SIN);
    expect(await agregarReformerAction({ label: 'junto al espejo', numero: 6 })).toEqual(SIN);
    const [uno] = await db.select().from(reformer).where(eq(reformer.number, 1));
    expect(await previaSacarAction({ reformerId: uno.id })).toEqual(SIN);
    expect(await sacarDeUsoAction({ reformerId: uno.id, visto: 'm' })).toEqual(SIN);
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await reformersAction()).toEqual(SIN);
    expect(await horarioAction()).toEqual(SIN);
    expect(await vistaPreviaHorarioAction(turno())).toEqual(SIN);
    expect(await db.select().from(reformer)).toHaveLength(5);
  });
});
