import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { PUESTO_REPETIDO } from '@/lib/puestos/cambiar';
import { listarPuestos, puestoPorClave } from '@/lib/puestos/leer';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

// Las acciones leen la sesión de Next: aquí se reemplaza, como en panel-ajustes-venta-acciones.test.ts.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { crearPuestoAction, guardarPuestoAction, quitarPuestoAction } = await import('@/app/panel/usuarios/puestos/actions');

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const BAD = { ok: false, message: 'Revisa los datos.' };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  state.session = null;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};

describe('las acciones de los puestos', () => {
  it('crea, guarda y quita; con la marca vieja trae lo de ahora', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    await entra(g);
    const creado = await crearPuestoAction({ nombre: 'Redes', permisos: ['estudio.ver'] });
    expect(creado).toMatchObject({ ok: true, data: { nombre: 'Redes' } });
    if (!creado.ok) return;
    const { clave } = creado.data;
    const visto = (await puestoPorClave(db, clave))!;
    expect(await guardarPuestoAction({ clave, nombre: 'Contenido', permisos: ['estudio.ver', 'web.publicar'], marca: visto.marca })).toMatchObject({
      ok: true,
      data: { clave, nombre: 'Contenido', cambioNombre: true },
    });
    expect(await guardarPuestoAction({ clave, permisos: ['estudio.ver'], marca: visto.marca })).toMatchObject({
      ok: false,
      code: 'conflict',
      message: MIENTRAS_LO_VEIAS,
      actual: { clave, nombre: 'Contenido' },
    });
    expect(await quitarPuestoAction({ clave })).toEqual({ ok: true, data: { tipo: 'quitado', nombre: 'Contenido' } });
    expect(await puestoPorClave(db, clave)).toBeNull();
  });

  it('el nombre repetido o del filtro va al campo', async () => {
    await entra(await makeMember(db, { name: 'Ximena' }));
    expect(await crearPuestoAction({ nombre: 'Gerencia', permisos: ['estudio.ver'] })).toMatchObject({ ok: false, message: PUESTO_REPETIDO, field: 'nombre' });
    expect(await crearPuestoAction({ nombre: 'Todas', permisos: ['estudio.ver'] })).toMatchObject({ ok: false, message: PUESTO_REPETIDO, field: 'nombre' });
  });

  it('datos raros: «Revisa los datos.»; sin el permiso, no; en «Ver como», nada se guarda', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    await entra(g);
    expect(await crearPuestoAction(null as never)).toEqual(BAD);
    expect(await crearPuestoAction({ nombre: 5, permisos: [] } as never)).toEqual(BAD);
    expect(await crearPuestoAction({ nombre: 'a\u0000b', permisos: ['estudio.ver'] })).toEqual(BAD);
    expect(await crearPuestoAction({ nombre: 'Redes', permisos: 'todos' } as never)).toEqual(BAD);
    expect(await guardarPuestoAction({ clave: '', permisos: ['estudio.ver'], marca: 'x' })).toEqual(BAD);
    expect(await guardarPuestoAction({ clave: 'coach', permisos: ['estudio.ver'] } as never)).toEqual(BAD);
    expect(await quitarPuestoAction({ clave: 'x'.repeat(41) })).toEqual(BAD);
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion' });
    await entra(mary);
    expect(await crearPuestoAction({ nombre: 'Redes', permisos: ['estudio.ver'] })).toMatchObject({ ok: false, message: SIN_PERMISO });
    await entra(g, mary);
    expect(await crearPuestoAction({ nombre: 'Redes', permisos: ['estudio.ver'] })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    const coach = (await puestoPorClave(db, 'coach'))!;
    expect(await guardarPuestoAction({ clave: 'coach', permisos: ['estudio.ver'], marca: coach.marca })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await quitarPuestoAction({ clave: 'coach' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await puestoPorClave(db, 'coach')).toEqual(coach);
    expect(await listarPuestos(db)).toHaveLength(3);
  });
});
