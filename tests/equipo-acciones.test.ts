import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, notification, studentHealth, studentNotification, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import { loadMember, type Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { ponContacto } from './helpers/contacto';
import { createTestDb, makeMember } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

// Las acciones leen la sesión de Next: aquí se reemplaza por una de prueba.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('server-only', () => ({}));

const {
  buscarAlumnasAction,
  paraMoverAction,
  quedanAction,
  cambiarCoachAction,
  cambiarPorAlumnaAction,
  cancelarClaseAction,
  cancelarPorAlumnaAction,
  cerrarDiaAction,
  claseAction,
  diaAction,
  diasCerradosAction,
  entregaAction,
  guardarNotaAction,
  moverClaseAction,
  pasarListaAction,
  reservarPorAlumnaAction,
} = await import('@/app/panel/clases/actions');
const { contarPausasAction, contestarPausaAction, pausaAction } = await import('@/app/panel/pausas/actions');
const { enteradaAction, inicioSeccionAction, noSeEnteroAction, yaSeEnteroAction } = await import('@/app/panel/inicio/actions');
const { MOTIVO_MAX, permisosParaLeer } = await import('@/lib/equipo/sesion');
const { MAX_MENSAJE } = await import('@/lib/panel/clases/cancelar-clase');

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
// Las acciones usan `new Date()`: la clase va en el futuro de verdad, para que no haya empezado.
const DIA = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const BAD = { ok: false, message: 'Revisa los datos.' };

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, DIA, '18:00');
  llena = await fillClass(db, cls, new Date());
  await db.insert(studentHealth).values({
    studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, consentAt: new Date(), consentVersion: '1',
  });
  await ponContacto(db, llena[0].studentId, 'Luis', '998 000 0000');
  state.session = null;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
const saludEn = (data: unknown) =>
  (data as { lugares: { reserva: { alumna: { id: string }; salud: unknown } | null }[] }).lugares.find((l) => l.reserva?.alumna.id === llena[0].studentId)!.reserva!.salud;
const claseRow = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0];

describe('acciones del panel de clases', () => {
  it('guardar usa la cuenta real con sus permisos; en «Ver como» no guarda', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia);
    expect(await cancelarClaseAction({ classId: cls })).toMatchObject({ ok: true, data: { returned: 5, avisadas: 5 } });
    const otra = await makeClass(db, studio, DIA, '19:00');
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(gerencia, recepcion);
    expect(await guardarNotaAction({ classId: otra, text: 'hola' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect((await claseRow(otra)).staffNote).toBeNull();
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await pasarListaAction({ bookingId: 5, mark: 'llego' } as never)).toEqual(BAD);
    expect(await pasarListaAction({ bookingId: llena[0].bookingId, mark: 'tarde' } as never)).toEqual(BAD);
    expect(await diaAction('ayer' as never)).toEqual(BAD);
    expect(await diaAction('2026-02-30')).toEqual(BAD);
    expect(await diasCerradosAction('2026-02-30')).toEqual(BAD);
    expect(await guardarNotaAction(null as never)).toEqual(BAD);
    expect(await guardarNotaAction({ classId: cls, text: 5 } as never)).toEqual(BAD);
    // Los ids se revisan con zod antes de tocar la base: uno que no es uuid no llega al servicio.
    expect(await claseAction('no-es-un-id')).toEqual(BAD);
    expect(await cancelarClaseAction({ classId: `${cls}' or 1=1` })).toEqual(BAD);
    expect(await cerrarDiaAction({ date: DIA, classIds: ['x'] })).toEqual(BAD);
    expect(await cerrarDiaAction({ date: DIA, classIds: Array.from({ length: 51 }, () => cls) })).toEqual(BAD);
    expect(await cancelarPorAlumnaAction({ studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'luego' } as never)).toEqual(BAD);
    expect(await buscarAlumnasAction({ q: 'Llena' } as never)).toEqual(BAD);
    expect((await claseRow(cls)).status).toBe('programada');
  });

  it('leer el día usa a la persona que se ve (también en «Ver como»)', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await entra(gerencia, coach);
    const r = await diaAction(DIA);
    expect(r.ok && r.data.map((c) => c.id)).toEqual([cls]);
    expect(r.ok && r.data[0].acceso).toMatchObject({ esSuya: true, cancelar: false });
  });

  it('los días cerrados de la semana: sin cerrar ninguno, ninguno (crítica 1, decisión 1)', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await diasCerradosAction(DIA)).toEqual({ ok: true, data: [] });
  });

  it('«Ver como» no enseña lo de salud a quien no lo puede ver con su propia cuenta (bloquea 3)', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    // Una Gerencia a la que le quitaron «Ver lo de salud en todas las clases» ve como la coach: sin salud.
    const sinSalud = await makeMember(db, { role: 'duena', permissions: ['cuentas.gestionar', 'clases.ver_todas'] });
    await entra(sinSalud, coach);
    const r = await claseAction(cls);
    expect(r.ok).toBe(true);
    expect(saludEn(r.ok && r.data)).toBeNull();
    // La coach misma sí la ve; y una Gerencia con el permiso, viendo como la coach, también.
    await entra(coach);
    expect(saludEn(((await claseAction(cls)) as { data: unknown }).data)).not.toBeNull();
    await entra(await makeMember(db, { role: 'duena' }), coach);
    expect(saludEn(((await claseAction(cls)) as { data: unknown }).data)).not.toBeNull();
  });

  it('«Ver como» una coach respeta la ventana de salud: la de hace 2 días sí, la de hace 3 no (decisión del usuario, 2026-12-06)', async () => {
    const hoy = studioDate(new Date());
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await entra(await makeMember(db, { role: 'duena' }), coach);
    for (const [atras, esperada] of [
      [2, true],
      [3, false],
    ] as const) {
      const fecha = addDays(hoy, -atras);
      const pasada = await makeClass(db, studio, fecha, '18:00');
      const [b] = await fillClass(db, pasada, studioInstant(addDays(fecha, -1), '10:00'));
      await db.insert(studentHealth).values({ studentId: b.studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, consentAt: new Date(), consentVersion: '1' });
      await ponContacto(db, b.studentId, 'Luis', '998 000 0000');
      const r = await claseAction(pasada);
      expect(r.ok, String(atras)).toBe(true);
      const lugar = (r.ok ? r.data.lugares : []).find((l) => l.reserva?.alumna.id === b.studentId)!;
      expect(lugar.reserva!.salud !== null, String(atras)).toBe(esperada);
    }
  });

  it('«Ver como» una coach con «Ver todas las clases»: en las ajenas `acceso.nota` sale falso; en la suya, verdadero (casos de Fable del panel, 22c)', async () => {
    // Una coach con su propia ficha (no la de esta clase) y «Ver todas las clases» además de lo de su plantilla.
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const coach = await makeEquipo(db, 'coach', { coachId: mary.id, permissions: ['clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'] });
    const suya = await makeClass(db, { ...studio, coachId: mary.id }, DIA, '19:00');
    await entra(await makeMember(db, { role: 'duena' }), coach);
    const ajena = await claseAction(cls);
    expect(ajena.ok && ajena.data.acceso).toMatchObject({ ver: true, esSuya: false, nota: false });
    const propia = await claseAction(suya);
    expect(propia.ok && propia.data.acceso).toMatchObject({ ver: true, esSuya: true, nota: true });
  });

  it('Recepción viendo como una coach tampoco: «Ver como» pide «Gestionar cuentas», así que ve su propia cuenta', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    // `resolveViewAs` no deja «Ver como» sin `cuentas.gestionar`; la sesión de prueba lo arma igual para comprobar que,
    // aun así, lo de salud no sale con los permisos de la coach.
    await entra(await makeMember(db, { role: 'recepcion' }), coach);
    expect(saludEn(((await claseAction(cls)) as { data: unknown }).data)).toBeNull();
  });

  it('«Ver como» una coach lee con lo de ella: Gerencia no ve ahí las clases que esa coach no da', async () => {
    // Una coach sin ficha ligada a esta clase: Gerencia (que sí ve todas) viendo como ella no la ve, ni su salud.
    const otraCoach = await makeEquipo(db, 'coach');
    await entra(await makeMember(db, { role: 'duena' }), otraCoach);
    expect(await claseAction(cls)).toEqual({ ok: false, message: 'No encontramos esa clase.' });
  });

  it('nota: los espacios se recortan y una nota de puros espacios no se guarda como nota', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await guardarNotaAction({ classId: cls, text: '  Trae toalla  ' })).toEqual({ ok: true, data: { note: 'Trae toalla' } });
    expect((await claseRow(cls)).staffNote).toBe('Trae toalla');
    expect(await guardarNotaAction({ classId: cls, text: '   \n\t ' })).toEqual({ ok: true, data: { note: null } });
    expect((await claseRow(cls)).staffNote).toBeNull();
  });

  it('el motivo de cancelar una clase tiene tope de MOTIVO_MAX letras (un emoji cuenta una)', async () => {
    expect(MOTIVO_MAX).toBe(140);
    // El mismo tope que cuenta la pantalla («Qué les decimos»): lo que deja escribir, entra.
    expect(MAX_MENSAJE).toBe(MOTIVO_MAX);
    await entra(await makeMember(db, { role: 'duena' }));
    const largo = { ok: false, message: `Es muy largo. Usa hasta ${MOTIVO_MAX} letras.`, field: 'reason' };
    expect(await cancelarClaseAction({ classId: cls, reason: '🌧'.repeat(MOTIVO_MAX + 1) })).toEqual(largo);
    expect(await cerrarDiaAction({ date: DIA, reason: 'a'.repeat(MOTIVO_MAX + 1) })).toEqual(largo);
    expect((await claseRow(cls)).status).toBe('programada');
    // Los espacios de las orillas no cuentan (el servicio los quita al guardar).
    expect(await cancelarClaseAction({ classId: cls, reason: `  ${'🌧'.repeat(MOTIVO_MAX)}  ` })).toMatchObject({ ok: true });
    expect((await claseRow(cls)).cancelReason).toBe('🌧'.repeat(MOTIVO_MAX));
  });

  it('cerrar un día devuelve las clases por hora y acepta motivo vacío', async () => {
    const ocho = await makeClass(db, studio, DIA, '08:00');
    const nueve = await makeClass(db, studio, DIA, '09:00');
    await entra(await makeMember(db, { role: 'duena' }));
    const r = await cerrarDiaAction({ date: DIA, reason: '' });
    expect(r).toMatchObject({ ok: true, data: { classes: [ocho, nueve, cls], returned: 5, avisadas: 5 } });
    expect((await claseRow(cls)).cancelReason).toBeNull();
  });

  it('cancelar por una alumna: si se hizo tarde mientras se preguntaba, devuelve «ya_es_tarde» en tercera persona', async () => {
    // Una clase en dos horas: ya es tarde para cancelar sin costo (6 horas de arranque).
    const pronto = new Date(Date.now() + 2 * 3_600_000);
    const c = await makeClass(db, studio, studioDate(pronto), studioTime(pronto));
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { bookingId } = await book(db, alumna(sofia), { studentId: sofia, classId: c }, new Date());
    await entra(await makeMember(db, { role: 'recepcion' }));
    const r = await cancelarPorAlumnaAction({ studentId: sofia, bookingId, expected: 'a_tiempo' });
    expect(r).toMatchObject({ ok: false, code: 'ya_es_tarde', message: 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.' });
    expect((await db.select().from(booking).where(eq(booking.id, bookingId)))[0].status).toBe('reservada');
    // Con «tarde», cancela.
    expect(await cancelarPorAlumnaAction({ studentId: sofia, bookingId, expected: 'tarde' })).toEqual({ ok: true, data: { kind: 'tarde' } });
  });

  it('buscar alumnas lee con su permiso', async () => {
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await buscarAlumnasAction('Llena')).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
    await entra(await makeMember(db, { role: 'recepcion' }));
    const r = await buscarAlumnasAction('llena');
    expect(r.ok && r.data).toHaveLength(5);
  });

  it('cuántas les quedan y a cuántas avisa mover: con su permiso y con los datos bien puestos', async () => {
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await quedanAction({ ids: [llena[0].studentId], fecha: DIA })).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await quedanAction({ ids: [llena[0].studentId], fecha: DIA })).toMatchObject({ ok: true, data: { [llena[0].studentId]: { tipo: 'clases' } } });
    expect(await quedanAction({ ids: ["x' or 1=1"], fecha: DIA })).toEqual(BAD);
    expect(await quedanAction({ ids: [], fecha: '2026-02-31' })).toEqual(BAD);
    expect(await buscarAlumnasAction('llena', 'mañana')).toEqual(BAD);
    expect(await paraMoverAction(cls)).toMatchObject({ ok: true, data: { avisara: { alumnas: 5, enEspera: 0 } } });
    expect(await paraMoverAction('x')).toEqual(BAD);
  });

  it('buscar alumnas en «Ver como»: el correo, solo si lo ve la persona que se ve (el usuario, 2026-12-09)', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const correos = async () => {
      const r = await buscarAlumnasAction('llena');
      return r.ok && r.data.map((a) => a.email);
    };
    await entra(gerencia);
    expect(await correos()).toEqual(Array(5).fill(expect.stringContaining('@')));
    await entra(gerencia, await makeMember(db, { role: 'recepcion', permissions: ['reservas.alumnas'] }));
    expect(await correos()).toEqual(Array(5).fill(null));
  });

  it('buscar con un texto enorme no falla: usa sus primeras 80 letras', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const r = await buscarAlumnasAction(`llena${'x'.repeat(100_000)}`);
    expect(r).toEqual({ ok: true, data: [] });
    expect(await buscarAlumnasAction(`${'🌧'.repeat(10_000)}`)).toEqual({ ok: true, data: [] });
  });

  it('a quién no le llegó el aviso: Gerencia lo lee; viendo como una coach, no (lee con los permisos de ella)', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia);
    await cancelarClaseAction({ classId: cls });
    const r = await entregaAction({ classId: cls, tipo: 'clase_cancelada' });
    expect(r.ok && r.data.map((x) => x.alumna.id).sort()).toEqual(llena.map((l) => l.studentId).sort());
    await entra(gerencia, await makeEquipo(db, 'coach', { coachId: studio.coachId }));
    expect(await entregaAction({ classId: cls, tipo: 'clase_cancelada' })).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
  });

  it('a quién no le llegó: también el aviso a la fila de espera (`espera_movida`); un tipo que no existe, no', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await entregaAction({ classId: cls, tipo: 'espera_movida' })).toEqual({ ok: true, data: [] });
    expect((await entregaAction({ classId: cls, tipo: 'meta' as 'espera_movida' })).ok).toBe(false);
  });

  it('mover una clase: Gerencia la mueve; en «Ver como» no', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'duena' }));
    expect(await moverClaseAction({ classId: cls, time: '19:30' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(studioTime((await claseRow(cls)).startsAt)).toBe('18:00');
    await entra(gerencia);
    expect(await moverClaseAction({ classId: cls, time: '19:30' })).toEqual({ ok: true, data: { notified: 5 } });
    expect(studioTime((await claseRow(cls)).startsAt)).toBe('19:30');
  });

  it('cambiar la coach: Gerencia la cambia; en «Ver como» no', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'duena' }));
    expect(await cambiarCoachAction({ classId: cls, coachId: mary.id })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect((await claseRow(cls)).coachId).toBe(studio.coachId);
    await entra(gerencia);
    expect(await cambiarCoachAction({ classId: cls, coachId: mary.id })).toEqual({ ok: true, data: { notified: 5 } });
    expect((await claseRow(cls)).coachId).toBe(mary.id);
  });

  it('reservar y cambiar por una alumna con id de Better Auth (32 letras y números, no uuid); en «Ver como» no', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    expect(sofia).toMatch(/^[A-Za-z0-9]{32}$/);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const siete = await makeClass(db, studio, DIA, '07:00');
    const ocho = await makeClass(db, studio, DIA, '08:00');
    const recepcion = await makeMember(db, { role: 'recepcion' });
    const enPie = async () => (await db.select().from(booking).where(eq(booking.studentId, sofia))).filter((b) => b.status === 'reservada');

    await entra(await makeMember(db, { role: 'duena' }), recepcion);
    expect(await reservarPorAlumnaAction({ studentId: sofia, classId: siete })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await enPie()).toHaveLength(0);

    await entra(recepcion);
    const r = await reservarPorAlumnaAction({ studentId: sofia, classId: siete, reformerId: '' });
    expect(r).toMatchObject({ ok: true });
    const bookingId = (r as { data: { bookingId: string } }).data.bookingId;

    await entra(await makeMember(db, { role: 'duena' }), recepcion);
    expect(await cambiarPorAlumnaAction({ studentId: sofia, bookingId, toClassId: ocho })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect((await enPie()).map((b) => b.classId)).toEqual([siete]);

    await entra(recepcion);
    expect(await cambiarPorAlumnaAction({ studentId: sofia, bookingId, toClassId: ocho })).toMatchObject({ ok: true });
    const [nueva] = await enPie();
    expect(nueva.classId).toBe(ocho);
    // Cancelar también, con el mismo id.
    expect(await cancelarPorAlumnaAction({ studentId: sofia, bookingId: nueva.id, expected: 'a_tiempo' })).toEqual({ ok: true, data: { kind: 'a_tiempo' } });
    expect(await enPie()).toHaveLength(0);
  });

  it('un id de alumna con otra forma es «Revisa los datos.» y no llega al servicio', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await reservarPorAlumnaAction({ studentId: "x' or 1=1", classId: cls })).toEqual(BAD);
    expect(await cambiarPorAlumnaAction({ studentId: 'a'.repeat(65), bookingId: llena[0].bookingId, toClassId: cls })).toEqual(BAD);
    expect(await cancelarPorAlumnaAction({ studentId: '', bookingId: llena[0].bookingId, expected: 'tarde' })).toEqual(BAD);
  });
});

describe('el carácter nulo (casos de Fable del panel, 17)', () => {
  it('en la nota, el motivo, la nota de la pausa o la búsqueda: «Revisa los datos.», sin llegar a la base ni al registro', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await entra(await makeMember(db, { role: 'duena' }));
      expect(await guardarNotaAction({ classId: cls, text: 'Ana \u0000rodilla' })).toEqual(BAD);
      expect(await cancelarClaseAction({ classId: cls, reason: 'luz\u0000' })).toEqual(BAD);
      expect(await cerrarDiaAction({ date: DIA, reason: '\u0000' })).toEqual(BAD);
      expect(await buscarAlumnasAction('Lle\u0000na')).toEqual(BAD);
      const sofia = await makeStudent(db, 'Sofía');
      const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
      const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
      expect(await contestarPausaAction({ requestId, accept: false, note: 'no\u0000' })).toEqual(BAD);
      expect((await claseRow(cls))).toMatchObject({ status: 'programada', staffNote: null });
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

describe('permisosParaLeer', () => {
  const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
  it('sin «Ver como», los de la cuenta real', () => {
    const real = m(['clases.ver_todas', 'salud.ver_todas']);
    expect([...permisosParaLeer({ real, viewed: null })]).toEqual(['clases.ver_todas', 'salud.ver_todas']);
  });
  it('con «Ver como» y «salud en todas» en la real, los de la vista tal cual', () => {
    const vista = m(['clases.ver_propias', 'salud.ver_propias']);
    expect([...permisosParaLeer({ real: m(['salud.ver_todas']), viewed: vista })]).toEqual(['clases.ver_propias', 'salud.ver_propias']);
  });
  it('sin ese permiso en la real, los de la vista sin nada de salud', () => {
    const vista = m(['clases.ver_propias', 'salud.ver_propias', 'salud.ver_todas']);
    expect([...permisosParaLeer({ real: m(['salud.ver_propias', 'clases.ver_todas']), viewed: vista })]).toEqual(['clases.ver_propias']);
  });
});

describe('acciones de pausas', () => {
  it('Recepción abre una y la contesta; la coach recibe «No tienes permiso»', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await pausaAction({ requestId })).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await pausaAction({ requestId })).toMatchObject({ ok: true, data: { from: DIA, to: DIA } });
    expect(await pausaAction({ requestId: 'x' })).toEqual(BAD);
    expect(await contestarPausaAction({ requestId, accept: 'si' } as never)).toEqual(BAD);
    expect(await contestarPausaAction({ requestId: 'x', accept: false })).toEqual(BAD);
    expect(await contestarPausaAction({ requestId, accept: false, note: 'No se puede esas fechas.' })).toEqual({ ok: true, data: { status: 'no_aceptada' } });
    expect(await pausaAction({ requestId })).toEqual({ ok: true, data: null });
  });

  it('contar las pausas: Recepción las cuenta; Gerencia viendo como una coach, no (lee con los permisos de ella)', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await contarPausasAction()).toEqual({ ok: true, data: 1 });
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'coach' }));
    expect(await contarPausasAction()).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
  });

  it('en «Ver como» no contesta', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'recepcion' }));
    expect(await contestarPausaAction({ requestId, accept: true })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
  });
});

describe('acciones del Inicio', () => {
  /** La clase cancelada con el aviso de la primera alumna en «no le llegó» (la tarjeta «no se ha enterado»). */
  async function avisoSinLlegar() {
    await cancelClass(db, SISTEMA, { classId: cls }, new Date());
    await db.update(studentNotification).set({ deliveredAt: new Date(), emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
    const [{ id }] = await db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'clase_cancelada')));
    return id;
  }
  const renglones = (avisoId: string) => db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));

  it('«Ya se enteró»: en «Ver como» no deja renglón en la bitácora; con la cuenta real, uno', async () => {
    const avisoId = await avisoSinLlegar();
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'recepcion' }));
    expect(await yaSeEnteroAction({ avisoId })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await renglones(avisoId)).toHaveLength(0);
    // Leer la hoja sí se puede en «Ver como» (lee con los permisos de la persona vista).
    expect(await noSeEnteroAction({ avisoId })).toMatchObject({ ok: true, data: { avisoId, alumna: { id: llena[0].studentId } } });
    await entra(gerencia);
    expect(await yaSeEnteroAction({ avisoId })).toEqual({ ok: true, data: { hecho: true } });
    expect(await renglones(avisoId)).toHaveLength(1);
    expect(await noSeEnteroAction({ avisoId })).toEqual({ ok: false, message: 'Ya no hace falta avisarle.' });
  });

  it('«Ya lo vi»: en «Ver como» no cambia `readAt`; la coach, con su cuenta, sí', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await moveClass(db, SISTEMA, { classId: cls, time: '19:30' }, new Date());
    const [aviso] = await db.select({ id: notification.id }).from(notification).where(eq(notification.userId, coach.id));
    const leido = async () => (await db.select({ readAt: notification.readAt }).from(notification).where(eq(notification.id, aviso.id)))[0].readAt;
    await entra(await makeMember(db, { role: 'duena' }), coach);
    expect(await enteradaAction({ avisoIds: [aviso.id] })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await leido()).toBeNull();
    await entra(coach);
    expect(await enteradaAction({ avisoIds: [aviso.id] })).toEqual({ ok: true, data: { hecho: true } });
    expect(await leido()).not.toBeNull();
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await yaSeEnteroAction({ avisoId: 'x' })).toEqual(BAD);
    expect(await enteradaAction({} as never)).toEqual(BAD);
    expect(await enteradaAction({ avisoIds: [] })).toEqual(BAD);
    expect(await enteradaAction({ avisoIds: Array.from({ length: 101 }, () => crypto.randomUUID()) })).toEqual(BAD);
    expect(await noSeEnteroAction({ avisoId: 1 } as never)).toEqual(BAD);
    expect(await inicioSeccionAction('otra')).toEqual(BAD);
    const antes = Date.now();
    const r = await inicioSeccionAction('numeros');
    if (!r.ok) throw new Error(r.message);
    expect(r.data.datos).toMatchObject({ lugares: { tomados: 0, cupo: 0 } });
    // La hora con que se leyó, la del servidor.
    expect(+r.data.ahora).toBeGreaterThanOrEqual(antes);
  });
});
