import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, studentHealth } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { studioDate, studioTime } from '@/lib/booking/time';
import { loadMember, type Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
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

const { buscarAlumnasAction, cancelarClaseAction, cancelarPorAlumnaAction, cerrarDiaAction, claseAction, diaAction, guardarNotaAction, pasarListaAction } =
  await import('@/app/panel/clases/actions');
const { contestarPausaAction, pausasAction } = await import('@/app/panel/pausas/actions');
const { permisosParaLeer } = await import('@/lib/equipo/sesion');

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
    studentId: llena[0].studentId, hasInjury: true, injury: 'Rodilla', pregnant: false, emergencyName: 'Luis', emergencyPhone: '998 000 0000', consentAt: new Date(), consentVersion: '1',
  });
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
    expect(await cancelarClaseAction({ classId: cls })).toMatchObject({ ok: true, data: { returned: 5 } });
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

  it('el motivo de cancelar una clase tiene tope de 140 letras (un emoji cuenta una)', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const largo = { ok: false, message: 'Es muy largo. Usa hasta 140 letras.', field: 'reason' };
    expect(await cancelarClaseAction({ classId: cls, reason: '🌧'.repeat(141) })).toEqual(largo);
    expect(await cerrarDiaAction({ date: DIA, reason: 'a'.repeat(141) })).toEqual(largo);
    expect((await claseRow(cls)).status).toBe('programada');
    // Los espacios de las orillas no cuentan (el servicio los quita al guardar).
    expect(await cancelarClaseAction({ classId: cls, reason: `  ${'🌧'.repeat(140)}  ` })).toMatchObject({ ok: true });
    expect((await claseRow(cls)).cancelReason).toBe('🌧'.repeat(140));
  });

  it('cerrar un día devuelve las clases por hora y acepta motivo vacío', async () => {
    const ocho = await makeClass(db, studio, DIA, '08:00');
    const nueve = await makeClass(db, studio, DIA, '09:00');
    await entra(await makeMember(db, { role: 'duena' }));
    const r = await cerrarDiaAction({ date: DIA, reason: '' });
    expect(r).toMatchObject({ ok: true, data: { classes: [ocho, nueve, cls], returned: 5 } });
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
});

describe('permisosParaLeer', () => {
  const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, permissions: new Set(permissions) }) as Member;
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
  it('Recepción lista y contesta; la coach recibe «No tienes permiso»', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await pausasAction()).toMatchObject({ ok: false, message: expect.stringContaining('No tienes permiso') });
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await pausasAction()).toMatchObject({ ok: true });
    expect(await pausasAction(['otra'] as never)).toEqual(BAD);
    expect(await contestarPausaAction({ requestId, accept: 'si' } as never)).toEqual(BAD);
    expect(await contestarPausaAction({ requestId: 'x', accept: false })).toEqual(BAD);
    expect(await contestarPausaAction({ requestId, accept: false, note: 'No se puede esas fechas.' })).toEqual({ ok: true, data: { status: 'no_aceptada' } });
  });

  it('en «Ver como» no contesta', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, new Date());
    const { requestId } = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: DIA, toDate: DIA, reason: 'viaje' }, new Date());
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'recepcion' }));
    expect(await contestarPausaAction({ requestId, accept: true })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
  });
});
