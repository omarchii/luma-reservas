// tests/casos-fable-ajustes-e6-rompen.test.ts
/*
 * Casos de Fable del plan de Ajustes que HOY ROMPEN algo (unión del lote 6). Se quedan fallando a propósito, sin `.skip`
 * ni `.fails`: cada uno dice en una línea qué rompe, y el detalle (escenario, causa y archivo) está en
 * `luma/research/revisiones/ajustes-e6-casos-fable-2026-12-13.md`. Los que pasan viven en `casos-fable-ajustes-e6.test.ts`.
 */
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarPaquete, leerPaquetes, ponerALaVenta, type LecturaPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { vigenciaEnTextos } from '@/lib/legal/reglas-en-textos';
import { DEFAULT_LEGAL_TEXTS } from '@/lib/legal/texts';
import { loadMember, type Member } from '@/lib/member';
import { GENERIC_ERROR } from '@/lib/messages';
import { deshacerPaquete, type AccionesDeshacer } from '@/lib/panel/ajustes/paquetes';
import { permisosGuardados, syncCatalog } from '@/lib/permissions/service';
import type { PanelSession } from '@/lib/view-as';
import { at, makeStudio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

// La sesión de Next y el correo de la invitación, de prueba (como en `puestos-cuentas-acciones.test.ts`).
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, invitaciones: [] as string[] }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/invite', async (orig) => ({
  ...(await orig<typeof import('@/lib/invite')>()),
  sendInvite: async (email: string) => {
    state.invitaciones.push(email);
  },
}));

const { createMemberAction, setActiveAction, setPermissionAction, updateMemberAction } = await import('@/app/panel/usuarios/actions');

const NOW = at('2026-12-08', '08:10');
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  state.session = null;
  state.invitaciones = [];
});

/** Lo que manda la hoja de un paquete al guardar: todo lo que enseña, con la marca que leyó. */
const hoja = (p: PaqueteAjuste) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado,
});
const de = (l: LecturaPaquetes, nombre: string) => l.paquetes.find((p) => p.nombre === nombre)!;
/** «Deshacer» de Paquetes, con los servicios de verdad en lugar de las acciones (el choque, como `toActionError`). */
function accionesDe(e: Equipo): AccionesDeshacer {
  const como = async <T,>(p: Promise<T>) =>
    p.then(
      (data) => ({ ok: true as const, data }),
      (err: unknown) =>
        err instanceof CambioMientrasError
          ? { ok: false as const, message: err.message, code: err.code, actual: err.actual }
          : { ok: false as const, message: (err as Error).message },
    );
  return {
    leer: () => como(leerPaquetes(db, e, NOW)),
    cambiar: (d) => como(cambiarPaquete(db, e, d, NOW)),
    vender: (d) => como(ponerALaVenta(db, e, d, NOW)),
  };
}

describe('5. dos Gerencias en el mismo paquete (dinero)', () => {
  // ROMPE: «Deshacer» de un paquete pisa, sin avisar, el precio y las clases que otra Gerencia le guardó después.
  it('«Deshacer» no regresa el paquete a lo de antes si otra Gerencia ya le cambió algo: lo de ella se queda y a quien deshace se le dice', async () => {
    await makeStudio(db);
    const gaby = await makeEquipo(db, 'duena');
    const ximena = await makeEquipo(db, 'duena');
    const antes = de(await leerPaquetes(db, gaby, NOW), '12 clases'); // $2,100 · 12 clases · 30 días
    // Gaby le sube el precio: le sale «Listo · Deshacer» (y se queda arriba mientras la hoja pregunta por los Términos).
    const suyo = de(await cambiarPaquete(db, gaby, { ...hoja(antes), precioCents: 230000 }, NOW), '12 clases');
    // Ximena, con la lista ya al día, lo deja en $2,500 y 10 clases.
    await cambiarPaquete(db, ximena, { ...hoja(de(await leerPaquetes(db, ximena, NOW), '12 clases')), precioCents: 250000, clases: 10 }, NOW);

    // Gaby aprieta «Deshacer» de lo suyo.
    // «Deshacer» va con la marca de su propio guardado (bb7aa8e9), no con la recién leída.
    const r = await deshacerPaquete(accionesDe(gaby), { antes, marca: suyo.marca, recomendadoId: null, cambio: true, quitado: false });

    const hoy = de(await leerPaquetes(db, ximena, NOW), '12 clases');
    expect({ precio: hoy.precioCents, clases: hoy.clases }).toEqual({ precio: 250000, clases: 10 });
    // A Gaby se le dice con el choque de siempre, con lo de ahora a la vista.
    expect(r).toMatchObject({ ok: false, message: MIENTRAS_LO_VEIAS, code: 'conflict' });
    expect(!r.ok && r.actual).toMatchObject({ precioCents: 250000, clases: 10 });
  });
});

describe('2. el alta y las cuentas: lo que no se puede guardar se dice con palabras', () => {
  const miembro = async (id: string) => (await loadMember(db, id)) as Member;

  // ROMPE: un carácter nulo en el nombre, el puesto o el id llega a la base y sale «Algo salió mal» (error 22021 en el registro), no «Revisa los datos.».
  it('un carácter nulo en el alta, en «Su nombre», en un permiso o al desactivar: se rechaza como dato raro, no como falla del sistema', async () => {
    const gaby = await makeMember(db, { name: 'Gaby' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion' });
    state.session = { real: await miembro(gaby.id), viewed: null, viewAsEnded: false, sessionId: 's' };
    const antes = { permisos: [...(await permisosGuardados(db, vero.id))].sort(), cuentas: (await db.select({ id: user.id }).from(user)).length };

    const salio: Record<string, { ok: boolean; message?: string }> = {
      'alta, nombre': await createMemberAction({ name: 'Ana\u0000', email: 'ana@prueba.mx', role: 'coach' }),
      'alta, puesto': await createMemberAction({ name: 'Ana', email: 'ana2@prueba.mx', role: 'coach\u0000' }),
      'su nombre': await updateMemberAction(vero.id, { name: 'Ve\u0000ro' }),
      'un permiso': await setPermissionAction(`${vero.id}\u0000`, 'estudio.ver', true),
      desactivar: await setActiveAction(`${vero.id}\u0000`, false),
    };

    // Nada se guardó (eso ya está bien)…
    expect(Object.values(salio).map((r) => r.ok)).toEqual([false, false, false, false, false]);
    expect((await db.select({ id: user.id }).from(user)).length).toBe(antes.cuentas);
    expect([...(await permisosGuardados(db, vero.id))].sort()).toEqual(antes.permisos);
    expect((await db.select({ name: user.name, active: user.active }).from(user).where(eq(user.id, vero.id)))[0]).toEqual({ name: 'Vero', active: true });
    expect(state.invitaciones).toEqual([]);
    // …pero a la persona se le dice que el sistema falló y que lo intente de nuevo.
    expect(Object.entries(salio).filter(([, r]) => r.message === GENERIC_ERROR).map(([que]) => que)).toEqual([]);
  });
});

describe('Paquetes con Textos legales: «Los Términos dicen otra cosa»', () => {
  // ROMPE: si la vigencia de antes era de 1 día, el aviso no sale aunque los Términos la digan («vigencia de 1 día», en singular).
  it('también avisa cuando los Términos dicen la vigencia de antes en singular: «1 día»', () => {
    const textos = structuredClone(DEFAULT_LEGAL_TEXTS);
    const paquetes = textos.terminos.secciones.find((s) => s.titulo === 'Paquetes')!;
    paquetes.bloques.push({ tipo: 'parrafo', texto: 'La clase suelta tiene una vigencia de 1 día a partir de la compra.' });
    // Con «2 días» sí lo encuentra: la misma frase en plural.
    const plural = structuredClone(textos);
    plural.terminos.secciones.find((s) => s.titulo === 'Paquetes')!.bloques.push({ tipo: 'parrafo', texto: 'La clase doble tiene una vigencia de 2 días a partir de la compra.' });
    expect(vigenciaEnTextos(plural, 2, 7).map((e) => e.seccion)).toEqual(['Paquetes']);

    expect(vigenciaEnTextos(textos, 1, 7).map((e) => e.seccion)).toEqual(['Paquetes']);
  });
});
