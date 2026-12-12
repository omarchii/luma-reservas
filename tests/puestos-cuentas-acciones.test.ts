// tests/puestos-cuentas-acciones.test.ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { INVITACION_NO_SALIO, getMember } from '@/lib/accounts/service';
import { loadMember, type Member } from '@/lib/member';
import { PUESTO_YA_NO_EXISTE_ELIGE } from '@/lib/permissions/puesto';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember, makePuesto } from './helpers/db';

// La sesión de Next y el correo de la invitación, de prueba.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, invitaciones: [] as string[], falla: false }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/invite', async (orig) => ({
  ...(await orig<typeof import('@/lib/invite')>()),
  sendInvite: async (email: string) => {
    if (state.falla) throw new Error('sin red');
    state.invitaciones.push(email);
  },
}));

const { cambiarPuestoAction, createMemberAction, setActiveAction, updateMemberAction, volverAInvitarAction } = await import('@/app/panel/usuarios/actions');

const BAD = { ok: false, message: 'Revisa los datos.' };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  state.session = null;
  state.invitaciones = [];
  state.falla = false;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};

describe('las acciones de las cuentas (plan de Ajustes, A6)', () => {
  it('«Su puesto» de una vez; un puesto que ya no existe lo dice; datos raros no pasan; en «Ver como», no', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver'] });
    await entra(gerencia);
    expect(await cambiarPuestoAction(vero.id, redes, 'recepcion')).toMatchObject({
      ok: true,
      data: { nombre: 'Vero', puesto: 'Redes', antes: { permisos: ['web.publicar'] }, ahora: { permisos: ['estudio.ver'] } },
    });
    expect((await getMember(db, vero.id))?.role).toBe(redes);
    expect(await cambiarPuestoAction(vero.id, 'p_noexiste00', redes)).toMatchObject({ ok: false, message: PUESTO_YA_NO_EXISTE_ELIGE });
    // Con el puesto de antes en la pantalla: no lo pisa y dice cuál tiene ahora.
    expect(await cambiarPuestoAction(vero.id, 'coach', 'recepcion')).toMatchObject({ ok: false, code: 'conflict', message: 'Alguien cambió esto mientras lo veías.', actual: { puesto: redes } });
    expect(await cambiarPuestoAction(vero.id, 'coach', undefined as never)).toEqual(BAD);
    expect(await cambiarPuestoAction(vero.id, 5 as never, redes)).toEqual(BAD);
    expect(await cambiarPuestoAction(vero.id, 'a'.repeat(41), redes)).toEqual(BAD);
    expect(await cambiarPuestoAction(7 as never, 'coach', redes)).toEqual(BAD);
    await entra(gerencia, vero);
    expect(await cambiarPuestoAction(vero.id, 'coach', redes)).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect((await getMember(db, vero.id))?.role).toBe(redes);
  });

  it('el alta: el puesto va contra la tabla y la plantilla sale del servidor', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const redes = await makePuesto(db, { nombre: 'Redes', permisos: ['estudio.ver', 'galeria.editar'] });
    await entra(gerencia);
    const r = await createMemberAction({ name: 'Sofi', email: 'sofi@correo.mx', role: redes, permissions: ['cuentas.gestionar'] } as never);
    expect(r).toMatchObject({ ok: true, data: { inviteSent: true } });
    if (!r.ok) return;
    expect([...(await getUserPermissions(db, r.data.id))].sort()).toEqual(['estudio.ver', 'galeria.editar']);
    expect(state.invitaciones).toEqual(['sofi@correo.mx']);
    expect(await createMemberAction({ name: 'Lu', email: 'lu@correo.mx', role: 'p_noexiste00' })).toMatchObject({ ok: false, message: PUESTO_YA_NO_EXISTE_ELIGE });
    expect(await db.select().from(user).where(eq(user.email, 'lu@correo.mx'))).toEqual([]);
  });

  it('«Su nombre»: solo el nombre', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion' });
    await entra(gerencia);
    expect(await updateMemberAction(vero.id, { name: 'Verónica', role: 'duena' } as never)).toEqual({ ok: true, data: undefined });
    expect(await getMember(db, vero.id)).toMatchObject({ name: 'Verónica', role: 'recepcion' });
  });

  it('«Volver a invitarla»: la activa y manda la invitación; si no sale, queda activa y lo dice', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    await entra(gerencia);
    const creada = await createMemberAction({ name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' });
    if (!creada.ok) throw new Error(creada.message);
    const { id } = creada.data;
    await setActiveAction(id, false);
    state.invitaciones = [];
    expect(await volverAInvitarAction(id)).toEqual({ ok: true, data: undefined });
    expect((await getMember(db, id))?.active).toBe(true);
    expect(state.invitaciones).toEqual(['gaby@correo.mx']);

    await setActiveAction(id, false);
    state.falla = true;
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await volverAInvitarAction(id)).toMatchObject({ ok: false, message: INVITACION_NO_SALIO });
    } finally {
      espia.mockRestore();
    }
    expect((await getMember(db, id))?.active).toBe(true);
    expect(await volverAInvitarAction(5 as never)).toEqual(BAD);
  });
});
