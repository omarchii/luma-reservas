import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, setting, student } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays, studioDate, weekdayOf } from '@/lib/booking/time';
import { seedContent } from '@/lib/content/seed';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import { NADA_QUE_AVISAR } from '@/lib/equipo/politicas';
import type { TextoAjuste } from '@/lib/equipo/textos';
import { loadMember, type Member } from '@/lib/member';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import type { Publisher } from '@/lib/publish/providers';
import { JUNTAR_MS, reconstruirWebSiToca } from '@/lib/publish/reconstruir';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { readState } from '@/lib/system-state';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { makeStudent, makeStudio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Las acciones leen la sesión de Next y dejan trabajo para después de responder (`after`): aquí se reemplazan.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, despues: [] as (() => unknown)[] }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (fn: () => unknown) => {
    state.despues.push(fn);
  },
}));

const {
  avisarCambioReglaAction,
  cambiarPaqueteAction,
  cambiarReglaAction,
  crearPaqueteAction,
  cuantasAceptaranAction,
  guardarHorarioAction,
  guardarIconoAction,
  guardarTextoAction,
  horarioAction,
  iconoAction,
  paquetesAction,
  politicasAction,
  ponerALaVentaAction,
  textosAction,
  vistaPreviaReglaAction,
} = await import('@/app/panel/ajustes/actions');
const { regresarAPuestoAction, restaurarPermisosAction } = await import('@/app/panel/usuarios/actions');

let db: Db;
let studio: Awaited<ReturnType<typeof makeStudio>>;
const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const BAD = { ok: false, message: 'Revisa los datos.' };

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await seedContent(db);
  await ensureStartupPublication(db); // la publicación 1, lista: la que se pide reconstruir
  studio = await makeStudio(db); // Gaby y los paquetes muestra, 12, 3 e Ilimitado
  state.session = null;
  state.despues = [];
});
afterEach(() => {
  delete (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher;
  vi.restoreAllMocks();
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
/** Quien publica, de prueba (lo toma `getPublisher`); anota los números que se le piden. */
function publicador(opts: { falla?: boolean } = {}) {
  const pedidas: number[] = [];
  (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = {
    dispatch: async (numero) => {
      if (opts.falla) throw new Error('GitHub 502');
      pedidas.push(numero);
      return { runId: null };
    },
    check: async () => ({ state: 'running' }),
    tokenExpiration: async () => null,
  };
  return pedidas;
}
/** Corre lo que las acciones dejaron para después de responder. */
async function despues() {
  for (const fn of state.despues.splice(0)) await fn();
}
async function paquete(nombre: string): Promise<PaqueteAjuste> {
  const r = await paquetesAction();
  if (!r.ok) throw new Error(r.message);
  return r.data.paquetes.find((p) => p.nombre === nombre)!;
}
/** Lo que manda la hoja: todo el paquete con su marca, y lo que cambia. */
const cambio = (p: PaqueteAjuste, over: Record<string, unknown> = {}) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado, ...over,
});

describe('paquetes desde el panel', () => {
  it('Gerencia crea, cambia y deja de vender; cada guardado pide reconstruir la web, después de responder, y las seguidas se juntan', async () => {
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));

    expect(await crearPaqueteAction({ nombre: '20 clases', subtitulo: '', precioCents: 320000, clases: 20, vigenciaDias: 60, recomendado: false })).toMatchObject({ ok: true });
    expect(pedidas).toEqual([]); // todavía no: va después de responder
    await despues();
    expect(pedidas).toEqual([1]); // la publicación vigente, sin crear otra

    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: true });
    const tres = await paquete('3 clases');
    expect(tres.precioCents).toBe(65000);
    expect(await ponerALaVentaAction({ id: tres.id, aLaVenta: false, marca: tres.marca })).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(2); // las dos la piden...
    await despues();
    expect(pedidas).toEqual([1]); // ...pero llegan antes de un minuto: se juntan (M-4)
    expect((await paquete('3 clases')).aLaVenta).toBe(false);
    // El reloj pide una sola al cerrarse el minuto.
    await reconstruirWebSiToca(db, new Date(Date.now() + JUNTAR_MS));
    expect(pedidas).toEqual([1, 1]);
  });

  it('si GitHub falla, lo guardado se queda y la reconstrucción queda pendiente para el reloj', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    publicador({ falla: true });
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: true });
    await despues(); // no lanza
    const [fila] = await db.select({ p: packageType.priceCents }).from(packageType).where(eq(packageType.key, '3'));
    expect(fila.p).toBe(65000);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
  });

  it('Recepción lee paquetes y políticas pero no cambia nada; la coach no lee', async () => {
    publicador();
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(recepcion);
    const r = await paquetesAction();
    expect(r.ok && r.data.paquetes.map((p) => p.nombre)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect(r.ok && r.data.puedeCambiar).toBe(false);
    expect(await politicasAction()).toMatchObject({ ok: true, data: { puedeCambiar: false } });
    expect(await cambiarPaqueteAction(cambio(await paquete('3 clases'), { precioCents: 65000 }))).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await textosAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(state.despues).toHaveLength(0);

    await entra(await makeMember(db, { role: 'coach' }));
    expect(await paquetesAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await politicasAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
  });

  it('cambiar la vigencia trae dónde los Términos dicen la de antes', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await cambiarPaqueteAction(cambio(await paquete('12 clases'), { vigenciaDias: 60 }))).toMatchObject({
      ok: true, data: { enTextos: [{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }] },
    });
  });
});

describe('el horario de siempre y la web (N-1)', () => {
  /** Guarda la tarde de ese día de la semana desde `desde`, con la marca que enseña la pantalla. */
  async function guardaTarde(desde: string) {
    const weekday = weekdayOf(desde);
    const h = await horarioAction();
    if (!h.ok) throw new Error(h.message);
    const t = h.data.turnos.find((x) => x.weekday === weekday && x.turno === 'tarde')!;
    return guardarHorarioAction({ weekday, turno: 'tarde', desde, coachId: studio.coachId, horas: ['18:00'], marca: t.marca });
  }

  it('un guardado que empieza dentro de los próximos 7 días pide reconstruir la web; uno más lejos lo deja al reloj', async () => {
    // Las alumnas ven 2 días: entre el 3.º y el 6.º se puede guardar algo que la web ya enseña.
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, abreDias: 2 } }).onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, abreDias: 2 } } });
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    const hoy = studioDate(new Date());

    const cerca = addDays(hoy, 4);
    expect(await guardaTarde(cerca)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(1);
    await despues();
    expect(pedidas).toEqual([1]);

    const lejos = addDays(hoy, 8); // otro día de la semana que `cerca`
    expect(await guardaTarde(lejos)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(0);
    // Un choque tampoco la pide.
    expect(await guardarHorarioAction({ weekday: weekdayOf(cerca), turno: 'tarde', desde: cerca, coachId: studio.coachId, horas: ['19:00'], marca: 'vieja' })).toMatchObject({ ok: false, code: 'conflict' });
    expect(state.despues).toHaveLength(0);
  });
});

describe('textos legales desde el panel', () => {
  type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
  /** El documento como lo lee la hoja. */
  async function documento(d: TextoAjuste['documento']): Promise<TextoAjuste> {
    const r = await textosAction();
    if (!r.ok) throw new Error(r.message);
    return r.data.documentos.find((x) => x.documento === d)!;
  }
  const conSecciones = async (d: 'terminos' | 'privacidad') => (await documento(d)) as ConSecciones;

  it('guardar Términos o Privacidad pide reconstruir la web, de las dos formas; el permiso de salud y guardar lo mismo, no', async () => {
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));

    const terminos = await conSecciones('terminos');
    const corregido = await guardarTextoAction({
      documento: 'terminos', tipo: 'correccion', marca: terminos.marca, contenido: { intro: `${terminos.intro} Corregido.`, secciones: terminos.secciones },
    });
    expect(corregido).toMatchObject({ ok: true, data: { cambio: true } });
    expect(pedidas).toEqual([]); // después de responder
    await despues();
    expect(pedidas).toEqual([1]);

    const privacidad = await conSecciones('privacidad');
    expect(
      await guardarTextoAction({ documento: 'privacidad', tipo: 'fondo', marca: privacidad.marca, contenido: { intro: `${privacidad.intro} Nuevo.`, secciones: privacidad.secciones } }),
    ).toMatchObject({ ok: true, data: { cambio: true, avisadas: 0 } });
    expect(state.despues).toHaveLength(1);
    await despues(); // antes de un minuto: se junta con la de arriba y queda pendiente para el reloj
    expect(pedidas).toEqual([1]);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();

    // El mismo texto otra vez, como corrección: no se escribe nada y la web no se toca.
    const igual = await conSecciones('terminos');
    expect(
      await guardarTextoAction({ documento: 'terminos', tipo: 'correccion', marca: igual.marca, contenido: { intro: igual.intro, secciones: igual.secciones } }),
    ).toMatchObject({ ok: true, data: { cambio: false } });
    // El permiso de salud no sale en la web.
    const salud = await documento('permisoSalud');
    expect(
      await guardarTextoAction({ documento: 'permisoSalud', tipo: 'correccion', marca: salud.marca, contenido: { texto: 'Acepto que LÜMA guarde mis datos de salud para cuidar mi clase.' } }),
    ).toMatchObject({ ok: true, data: { cambio: true } });
    expect(state.despues).toHaveLength(0);
    expect(pedidas).toEqual([1]);
  });

  it('un texto con un error por campo trae su mensaje, no «Revisa los datos.»', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    const salud = await documento('permisoSalud');
    expect(await guardarTextoAction({ documento: 'permisoSalud', tipo: 'correccion', marca: salud.marca, contenido: { texto: '' } })).toMatchObject({
      ok: false, message: 'Escribe el texto del permiso.', field: 'contenido.texto',
    });
    expect(state.despues).toHaveLength(0);
  });
});

describe('una regla desde una fecha (tarea 2b)', () => {
  it('la ventana, subir con día, avisar en la campana y a cuántas se les pedirá aceptar; Recepción no', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const hoy = studioDate(new Date());
    const desde = addDays(hoy, 4);
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ termsAcceptedAt: new Date() }).where(eq(student.id, ana));
    expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: 24, desde })).toEqual({
      ok: true, data: { reservas: 0, alumnas: 0, avisarA: 1, desdeMin: hoy, desdeMax: addDays(hoy, 90) },
    });
    const pol = await politicasAction();
    if (!pol.ok) throw new Error(pol.message);
    const regla = pol.data.grupos.flatMap((x) => x.reglas).find((x) => x.clave === 'cancelarHoras')!;
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: regla.marca })).toMatchObject({ ok: false, message: 'Elige desde cuándo vale.' });
    const r = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: regla.marca, desde });
    if (!r.ok) throw new Error(r.message);
    expect(r.data).toMatchObject({ cambio: true, aviso: { tipo: 'cambia', alumnas: 1 }, regla: { valor: 6, programado: { valor: 24, desde } } });
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: r.data.regla.marca })).toEqual({ ok: true, data: { avisadas: 1 } });
    // Avisar otra vez (doble toque): ya se avisó.
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: r.data.regla.marca })).toEqual({ ok: true, data: { avisadas: 0 } });
    // Quitar el cambio ya avisado ofrece «Ya no cambia».
    const q = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 6, marca: r.data.regla.marca });
    if (!q.ok) throw new Error(q.message);
    expect(q.data.aviso).toEqual({ tipo: 'yaNoCambia', alumnas: 1 });
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: q.data.regla.marca })).toEqual({ ok: true, data: { avisadas: 1 } });
    expect(await cuantasAceptaranAction()).toEqual({ ok: true, data: { alumnas: 1 } });
    // Nada de esto sale en la web.
    expect(state.despues).toHaveLength(0);
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await cuantasAceptaranAction()).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: 24, desde })).toMatchObject({ ok: false, message: SIN_PERMISO });
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: q.data.regla.marca })).toMatchObject({ ok: false, message: SIN_PERMISO });
  });

  it('quitar un cambio del que no se avisó no ofrece nada, y «Avisar» dice que no hay nada que avisar', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ termsAcceptedAt: new Date() }).where(eq(student.id, ana));
    const pol = await politicasAction();
    if (!pol.ok) throw new Error(pol.message);
    const regla = pol.data.grupos.flatMap((x) => x.reglas).find((x) => x.clave === 'cancelarHoras')!;
    const r = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: regla.marca, desde: addDays(studioDate(new Date()), 4) });
    if (!r.ok) throw new Error(r.message);
    const q = await cambiarReglaAction({ clave: 'cancelarHoras', valor: 6, marca: r.data.regla.marca });
    if (!q.ok) throw new Error(q.message);
    expect(q.data.aviso).toBeNull();
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: q.data.regla.marca })).toEqual({ ok: false, message: NADA_QUE_AVISAR });
  });
});

describe('choques, «Ver como» y datos que no son de fiar', () => {
  it('el choque trae lo de ahora en `actual`, en paquetes, políticas, textos e ícono; y no pide reconstruir', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    const tres = await paquete('3 clases');
    expect(await cambiarPaqueteAction(cambio(tres, { precioCents: 65000, marca: 'vieja' }))).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { id: tres.id, precioCents: 60000 },
    });
    expect(state.despues).toHaveLength(0);

    const pol = await politicasAction();
    if (!pol.ok) throw new Error(pol.message);
    const regla = pol.data.grupos.flatMap((g) => g.reglas).find((x) => x.tipo === 'numero')!;
    // Otro valor: «ya está así» se revisa antes que la marca y respondería `ok`.
    expect(await cambiarReglaAction({ clave: regla.clave, valor: (regla.valor as number) + 1, marca: 'vieja' })).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: regla.clave, marca: regla.marca },
    });

    const tex = await textosAction();
    if (!tex.ok) throw new Error(tex.message);
    const terminos = tex.data.documentos.find((d) => d.documento === 'terminos')!;
    if (terminos.documento !== 'terminos') throw new Error('terminos');
    expect(
      await guardarTextoAction({ documento: 'terminos', tipo: 'correccion', marca: 'vieja', contenido: { intro: `${terminos.intro} Corregido.`, secciones: terminos.secciones } }),
    ).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { documento: 'terminos', marca: terminos.marca } });

    const ico = await iconoAction();
    if (!ico.ok) throw new Error(ico.message);
    expect(await guardarIconoAction({ icono: 'marfil', marca: 'vieja' })).toMatchObject({ ok: false, code: 'conflict', actual: { icono: ico.data.icono, marca: ico.data.marca } });
    // Arena salió de las opciones (D-59, 2026-12-09).
    expect(await guardarIconoAction({ icono: 'arena', marca: ico.data.marca })).toMatchObject({ ok: false, message: 'Revisa los datos.' });
    expect(await guardarIconoAction({ icono: 'marfil', marca: ico.data.marca })).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(0);
  });

  it('en «Ver como» no se guarda nada (y no se pide reconstruir)', async () => {
    publicador();
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'recepcion' }));
    expect(await crearPaqueteAction({ nombre: '20 clases', subtitulo: '', precioCents: 320000, clases: 20, vigenciaDias: 60, recomendado: false })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: 8, marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras', marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await guardarIconoAction({ icono: 'marfil', marca: 'x' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await regresarAPuestoAction(gerencia.id)).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    // Las demás que guardan, también (revisión de calidad de la 2.7, M-1): la persona vista sí lee los paquetes.
    const tres = await paquete('3 clases');
    for (const r of [
      await cambiarPaqueteAction(cambio(tres, { precioCents: 65000 })),
      await ponerALaVentaAction({ id: tres.id, aLaVenta: false, marca: tres.marca }),
      await guardarTextoAction({ documento: 'permisoSalud', tipo: 'correccion', marca: 'x', contenido: { texto: 'Otro texto.' } }),
      await restaurarPermisosAction(gerencia.id, { permisos: [], marca: 'x' }),
    ]) {
      expect(r).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    }
    expect(state.despues).toHaveLength(0);
    expect((await db.select().from(packageType)).map((p) => p.name)).not.toContain('20 clases');
    expect(await paquete('3 clases')).toMatchObject({ precioCents: 60000, aLaVenta: true });
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia);
    const tres = await paquete('3 clases');
    expect(await crearPaqueteAction(null as never)).toEqual(BAD);
    expect(await ponerALaVentaAction({ id: tres.id, aLaVenta: 'si', marca: tres.marca } as never)).toEqual(BAD);
    expect(await cambiarReglaAction({ clave: 5, valor: 8, marca: 'x' } as never)).toEqual(BAD);
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: { a: 1 }, marca: 'x' } as never)).toEqual(BAD);
    expect(await cambiarReglaAction({ clave: 'cancelarHoras', valor: 24, marca: 'x', desde: 'a'.repeat(11) } as never)).toEqual(BAD);
    expect(await vistaPreviaReglaAction({ clave: 'cancelarHoras', valor: '24' } as never)).toEqual(BAD);
    expect(await avisarCambioReglaAction({ clave: 'cancelarHoras' } as never)).toEqual(BAD);
    expect(await guardarTextoAction({ documento: 'otro', tipo: 'fondo', marca: 'x', contenido: {} } as never)).toEqual(BAD);
    expect(await guardarTextoAction({ documento: 'permisoSalud', tipo: 'fondo', marca: 'x', contenido: { texto: 'a\u0000b' } })).toEqual(BAD);
    expect(await guardarIconoAction({ icono: 'rojo', marca: 'x' } as never)).toEqual(BAD);
    expect(await regresarAPuestoAction(5 as never)).toEqual(BAD);
    expect(await restaurarPermisosAction(gerencia.id, { permisos: 'todos', marca: 'x' } as never)).toEqual(BAD);
    expect(state.despues).toHaveLength(0);
  });
});

describe('«Regresar a lo de su puesto» desde Usuarios', () => {
  it('regresa, choca con la marca vieja trayendo lo de ahora, y deshace con la buena; no toca la web', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion', permissions: ['web.publicar'] });
    await entra(gerencia);
    const r = await regresarAPuestoAction(vero.id);
    expect(r).toMatchObject({ ok: true, data: { nombre: 'Vero', puesto: 'Recepción', antes: { permisos: ['web.publicar'] } } });
    if (!r.ok) return;
    expect(await restaurarPermisosAction(vero.id, { permisos: r.data.antes.permisos, marca: 'vieja' })).toMatchObject({
      ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { permisos: r.data.ahora.permisos },
    });
    expect(await restaurarPermisosAction(vero.id, { permisos: r.data.antes.permisos, marca: r.data.ahora.marca })).toMatchObject({ ok: true, data: { permisos: ['web.publicar'] } });
    expect([...(await getUserPermissions(db, vero.id))]).toEqual(['web.publicar']);
    expect(state.despues).toHaveLength(0);
  });

  it('sin «Manejar las cuentas del equipo», no', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(recepcion);
    expect(await regresarAPuestoAction(recepcion.id)).toMatchObject({ ok: false, message: SIN_PERMISO });
  });
});

it('el aviso del choque habla de la persona, no a ella', () => {
  expect(MIENTRAS_LO_VEIAS).not.toMatch(A_LA_ALUMNA);
});
