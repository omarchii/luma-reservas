import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, publication, scheduleSlot, scheduleVersion, setting, teamMember } from '@/db/schema';
import { runBookingTick } from '@/lib/booking/clock';
import { studioInstant } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { seedContent } from '@/lib/content/seed';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { syncCatalog } from '@/lib/permissions/service';
import { DispatchUncertainError, type Publisher, type RunCheck, type RunRef } from '@/lib/publish/providers';
import { publicSiteFor } from '@/lib/publish/public';
import { buildPublicSite } from '@/lib/publish/site';
import {
  JUNTAR_MS,
  MARGEN_RELOJES_MS,
  REINTENTO_MS,
  REVISAR_INCIERTO_MS,
  REVISAR_MS,
  REVISAR_PLAZO_MS,
  TOPE_REINTENTOS,
  estadoWeb,
  horarioSaleEnLaWeb,
  pedirReconstruccion,
  reconstruirAlGuardar,
  reconstruirWebSiToca,
  revisarReconstruccion,
} from '@/lib/publish/reconstruir';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { readState, writeState } from '@/lib/system-state';
import { makeStudio, type Studio } from './helpers/booking';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
let studio: Studio;
let valeria: string;
const storage = { url: (k: string) => `/fotos/${k}` };
// Miércoles 9 de diciembre de 2026, al mediodía de Cancún. El lunes que sigue es el 14.
const NOW = studioInstant('2026-12-09', '12:00');

/** Una versión de un turno desde una fecha, como la deja `guardarHorario` (rama 1): sus horas, todas con la misma coach. */
async function turnoDesde(v: { weekday: number; turno: Turno; desde: string; coachId: string; horas: string[]; minutos?: number }) {
  const [ver] = await db.insert(scheduleVersion).values({ weekday: v.weekday, turno: v.turno, desde: v.desde }).returning({ id: scheduleVersion.id });
  if (v.horas.length > 0) {
    await db.insert(scheduleSlot).values(v.horas.map((startTime) => ({ versionId: ver.id, weekday: v.weekday, startTime, coachId: v.coachId, durationMinutes: v.minutos ?? 50 })));
  }
  return ver.id;
}

/** Un `Publisher` de prueba que anota lo que se le pidió. `falla`: lo que lanza `dispatch`. */
function simulado(opts: { falla?: Error } = {}) {
  const pedidas: number[] = [];
  const p: Publisher = {
    dispatch: async (numero) => {
      if (opts.falla) throw opts.falla;
      pedidas.push(numero);
      return { runId: null };
    },
    check: async () => ({ state: 'running' }),
    tokenExpiration: async () => null,
  };
  return { p, pedidas, get: () => p };
}

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
  await ensureStartupPublication(db); // la publicación 1, lista (la de arranque)
  studio = await makeStudio(db); // Gaby y los paquetes muestra, 12, 3 e Ilimitado
  [{ id: valeria }] = await db.insert(teamMember).values({ name: 'Valeria de Santiago Ruiz', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
  // Gaby y Valeria ya salen en la página: la publicación 1 las lleva.
  await db.update(publication).set({ snapshot: await buildPublicSite(db) }).where(eq(publication.numero, 1));
  await turnoDesde({ weekday: 0, turno: 'manana', desde: '2000-01-01', coachId: studio.coachId, horas: ['08:00', '09:00', '10:00'] });
  await turnoDesde({ weekday: 0, turno: 'tarde', desde: '2000-01-01', coachId: studio.coachId, horas: ['19:00', '18:00'] });
  await turnoDesde({ weekday: 2, turno: 'manana', desde: '2000-01-01', coachId: valeria, horas: ['08:00'], minutos: 55 });
});
afterEach(() => {
  delete (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher;
  vi.restoreAllMocks();
});

const turno = (site: Awaited<ReturnType<typeof publicSiteFor>>, dia: number, t: Turno) => site!.clases.find((c) => c.dia === dia && c.turno === t);

describe('publicSiteFor: clases y paquetes', () => {
  it('trae el horario de siempre de hoy por día y turno, y los paquetes a la venta en su orden', async () => {
    const site = (await publicSiteFor(db, storage, 'http://x', null, NOW))!;
    expect(site.clases).toEqual([
      { dia: 0, turno: 'manana', horas: ['08:00', '09:00', '10:00'], minutos: 50, coach: 'Gaby' },
      { dia: 0, turno: 'tarde', horas: ['18:00', '19:00'], minutos: 50, coach: 'Gaby' },
      // Con tres palabras o más, su nombre de todos los días (`coachShortName`).
      { dia: 2, turno: 'manana', horas: ['08:00'], minutos: 55, coach: 'Valeria' },
    ]);
    expect(site.paquetes.map((p) => p.clave)).toEqual(['muestra', '12', '3', 'ilimitado']);
    expect(site.paquetes[0]).toEqual({ clave: 'muestra', nombre: 'Clase muestra', subtitulo: '', precioCentavos: 15000, clases: 1, vigenciaDias: 30, recomendado: false, muestra: true });
    expect(site.paquetes[1]).toMatchObject({ clave: '12', recomendado: true, clases: 12, muestra: false });
    expect(site.paquetes[3]).toMatchObject({ clave: 'ilimitado', clases: null });
    // El build de la web pide su publicación por número: salen igual.
    const delBuild = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(delBuild.clases).toEqual(site.clases);
    expect(delBuild.paquetes).toEqual(site.paquetes);
  });

  it('lo de la foto espera a «Publicar»; el horario y los paquetes salen al momento', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const rec = (await getSetting(db, 'contacto'))!;
    await saveSetting(db, gerencia, 'contacto', { ...rec.value, telefono: '+52 998 000 0000' }, { expectedVersion: rec.version });
    await db.update(packageType).set({ priceCents: 230000 }).where(eq(packageType.key, '12'));
    await turnoDesde({ weekday: 2, turno: 'tarde', desde: '2026-12-09', coachId: studio.coachId, horas: ['19:00'] });

    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.paquetes.find((p) => p.clave === '12')!.precioCentavos).toBe(230000);
    expect(turno(site, 2, 'tarde')!.horas).toEqual(['19:00']);
  });

  it('como la app de la alumna: un cambio sale cuando su primera fecha entra a los próximos 7 días; una versión sin horas quita el turno', async () => {
    // Desde el lunes 21: la última clase con lo de antes es el lunes 14; sale desde el martes 15.
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-21', coachId: valeria, horas: ['09:00', '10:00'] });
    await turnoDesde({ weekday: 0, turno: 'tarde', desde: '2026-12-21', coachId: studio.coachId, horas: [] });

    for (const antes of [NOW, studioInstant('2026-12-14', '23:59')]) {
      const site = await publicSiteFor(db, storage, 'http://x', null, antes);
      expect(turno(site, 0, 'manana')).toMatchObject({ horas: ['08:00', '09:00', '10:00'], coach: 'Gaby' });
      expect(turno(site, 0, 'tarde')).toBeDefined();
    }
    const martes = await publicSiteFor(db, storage, 'http://x', null, studioInstant('2026-12-15', '00:01'));
    expect(turno(martes, 0, 'manana')).toMatchObject({ horas: ['09:00', '10:00'], coach: 'Valeria' });
    expect(turno(martes, 0, 'tarde')).toBeUndefined();
    // El miércoles sigue con lo suyo.
    expect(turno(martes, 2, 'manana')!.horas).toEqual(['08:00']);
  });

  it('el miércoles 9: un cambio que empieza hoy o dentro de 6 días ya sale; uno dentro de 7, todavía no', async () => {
    await turnoDesde({ weekday: 2, turno: 'tarde', desde: '2026-12-09', coachId: valeria, horas: ['18:00'] }); // hoy
    await turnoDesde({ weekday: 1, turno: 'manana', desde: '2026-12-15', coachId: valeria, horas: ['08:00'] }); // en 6 (martes)
    await turnoDesde({ weekday: 2, turno: 'manana', desde: '2026-12-16', coachId: studio.coachId, horas: ['09:00'] }); // en 7
    const site = await publicSiteFor(db, storage, 'http://x', null, NOW);
    expect(turno(site, 2, 'tarde')).toMatchObject({ horas: ['18:00'], coach: 'Valeria' });
    expect(turno(site, 1, 'manana')).toMatchObject({ horas: ['08:00'], coach: 'Valeria' });
    // El de hoy miércoles se da con lo de siempre; el del 16, el jueves 10.
    expect(turno(site, 2, 'manana')).toMatchObject({ horas: ['08:00'], coach: 'Valeria', minutos: 55 });
    const jueves = await publicSiteFor(db, storage, 'http://x', null, studioInstant('2026-12-10', '00:01'));
    expect(turno(jueves, 2, 'manana')).toMatchObject({ horas: ['09:00'], coach: 'Gaby' });
  });

  it('el nombre de la coach espera a «Publicar», como su ficha: si no está en lo publicado, no se nombra', async () => {
    const [{ id: mariana }] = await db.insert(teamMember).values({ name: 'Mariana Pérez', role: 'Instructora', kind: 'instructora', sortOrder: 3 }).returning({ id: teamMember.id });
    await turnoDesde({ weekday: 3, turno: 'manana', desde: '2000-01-01', coachId: mariana, horas: ['08:00'] });
    // Un nombre cambiado sin publicar sale con el publicado.
    await db.update(teamMember).set({ name: 'Gabriela' }).where(eq(teamMember.id, studio.coachId));
    const site = await publicSiteFor(db, storage, 'http://x', 1, NOW);
    expect(turno(site, 3, 'manana')).toMatchObject({ horas: ['08:00'], coach: null });
    expect(turno(site, 0, 'manana')!.coach).toBe('Gaby');
  });

  it('un paquete que dejó de venderse no sale; una coach cuya ficha no sale en la página no se nombra', async () => {
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await db.update(teamMember).set({ visible: false }).where(eq(teamMember.id, studio.coachId));
    await db.update(teamMember).set({ removedAt: new Date() }).where(eq(teamMember.id, valeria));
    const site = (await publicSiteFor(db, storage, 'http://x', null, NOW))!;
    expect(site.paquetes.map((p) => p.clave)).toEqual(['muestra', '12', 'ilimitado']);
    expect(site.clases.map((c) => c.coach)).toEqual([null, null, null]);
    // Las horas sí salen: la clase se da aunque no se diga quién.
    expect(turno(site, 0, 'manana')!.horas).toEqual(['08:00', '09:00', '10:00']);
  });

  it('esconder o quitar a una coach la saca también de Equipo al momento; volver a enseñarla la regresa con su ficha publicada (usuario, 2026-12-08)', async () => {
    // La siembra trae su propio equipo (también una «Gaby»): se cuenta contra lo de antes.
    const nombres = async () => (await publicSiteFor(db, storage, 'http://x', null, NOW))!.equipo.map((m) => m.name);
    const antes = await nombres();
    const veces = (xs: string[], n: string) => xs.filter((x) => x === n).length;
    await db.update(teamMember).set({ visible: false }).where(eq(teamMember.id, studio.coachId));
    await db.update(teamMember).set({ removedAt: new Date() }).where(eq(teamMember.id, valeria));
    const sin = await nombres();
    expect(sin).toHaveLength(antes.length - 2);
    expect(veces(sin, 'Gaby')).toBe(veces(antes, 'Gaby') - 1);
    expect(veces(sin, 'Valeria de Santiago Ruiz')).toBe(veces(antes, 'Valeria de Santiago Ruiz') - 1);
    // De vuelta, con lo publicado: un nombre cambiado sin «Publicar» no sale.
    await db.update(teamMember).set({ visible: true, name: 'Gabriela' }).where(eq(teamMember.id, studio.coachId));
    await db.update(teamMember).set({ removedAt: null }).where(eq(teamMember.id, valeria));
    const otraVez = await nombres();
    expect(otraVez).toEqual(antes);
    expect(otraVez).not.toContain('Gabriela');
  });

  it('si el turno lo dan dos coaches, no se nombra a ninguna', async () => {
    const ver = await turnoDesde({ weekday: 3, turno: 'tarde', desde: '2000-01-01', coachId: studio.coachId, horas: ['18:00'] });
    await db.insert(scheduleSlot).values({ versionId: ver, weekday: 3, startTime: '19:00', coachId: valeria, durationMinutes: 50 });
    const site = await publicSiteFor(db, storage, 'http://x', null, NOW);
    expect(turno(site, 3, 'tarde')).toEqual({ dia: 3, turno: 'tarde', horas: ['18:00', '19:00'], minutos: 50, coach: null });
  });
});

describe('publicSiteFor: Términos y Privacidad', () => {
  it('trae los dos textos como están, sin su versión ni el permiso de salud; sin fila, los de arranque', async () => {
    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.textos).toEqual({ terminos: DEFAULT_LEGAL_TEXTS.terminos, privacidad: DEFAULT_LEGAL_TEXTS.privacidad });
    expect(Object.keys(site.textos.terminos).sort()).toEqual(['actualizado', 'intro', 'secciones']);
    // Términos va sin párrafo de entrada (D-62): el campo sigue, vacío.
    expect(site.textos.terminos.intro).toBe('');
    expect(JSON.stringify(site)).not.toContain(DEFAULT_LEGAL_TEXTS.permisoSalud.texto);
  });

  it('un texto guardado sale al momento, sin «Publicar», con su fecha', async () => {
    const t = structuredClone(DEFAULT_LEGAL_TEXTS);
    t.terminos.actualizado = '2026-12-09';
    t.terminos.secciones[1].bloques[0] = { tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 8 horas antes del inicio de la clase.' };
    t.privacidad.intro = 'En LÜMA Pilates cuidamos tus datos.';
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: t }).onConflictDoUpdate({ target: setting.key, set: { value: t } });
    const site = (await publicSiteFor(db, storage, 'http://x', 1, NOW))!;
    expect(site.textos.terminos.actualizado).toBe('2026-12-09');
    expect(site.textos.terminos.secciones[1].bloques[0]).toEqual({ tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 8 horas antes del inicio de la clase.' });
    expect(site.textos.privacidad.intro).toBe('En LÜMA Pilates cuidamos tus datos.');
    // Sale con la misma publicación: no hizo falta otra.
    expect(site.publicacion.numero).toBe(1);
    expect(await db.select({ numero: publication.numero }).from(publication)).toEqual([{ numero: 1 }]);
  });
});

describe('pedirReconstruccion', () => {
  it('pide reconstruir con la publicación vigente, sin crear otra', async () => {
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(s.pedidas).toEqual([1]);
    expect(await db.select({ numero: publication.numero }).from(publication)).toEqual([{ numero: 1 }]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('si GitHub falla, no lanza: se anota y queda pendiente', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await pedirReconstruccion(db, NOW, simulado({ falla: new Error('GitHub 502') }).get)).toEqual({ estado: 'fallo' });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
    expect(log).toHaveBeenCalled();
  });

  it('si no se puede armar quién publica (falta configuración), tampoco lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sinConfig = () => {
      throw new Error('Falta PUBLISH_PROVIDER en producción');
    };
    expect(await pedirReconstruccion(db, NOW, sinConfig)).toEqual({ estado: 'fallo' });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
  });

  it('si no se sabe si GitHub la aceptó, queda para revisar pronto, sin número de corrida (I-1 de la revisión del caso 7)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = simulado({ falla: new DispatchUncertainError('sin respuesta a tiempo') });
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'incierta', numero: 1 });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await readState(db, 'web.reconstruir_revisar')).toMatchObject({ numero: 1, pedidaEn: NOW.toISOString(), runId: null, incierto: true });
  });

  it('sin publicación lista todavía no pide nada', async () => {
    await db.delete(publication);
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'sin_publicacion' });
    expect(s.pedidas).toEqual([]);
  });

  it('una publicación que ya terminó en GitHub se pone al día antes: se pide con su número', async () => {
    const [lista] = await db.select().from(publication);
    await db.insert(publication).values({ status: 'publicando', snapshot: lista.snapshot });
    const pedidas: number[] = [];
    const p: Publisher = {
      dispatch: async (numero) => {
        pedidas.push(numero);
        return { runId: null };
      },
      check: async () => ({ state: 'done', ok: true, detail: 'lista' }),
      tokenExpiration: async () => null,
    };
    expect(await pedirReconstruccion(db, NOW, () => p)).toEqual({ estado: 'pedida', numero: 2 });
    expect(pedidas).toEqual([2]);
  });

  it('un pendiente que se anotó mientras se pedía se queda para el reloj (revisión de calidad de la 2.7, N-A)', async () => {
    await writeState(db, 'web.reconstruir_pendiente', '2026-12-09T17:00:00.000Z');
    const otra = '2026-12-09T17:59:00.000Z';
    const p: Publisher = {
      // Una guardada que se junta escribe su pendiente justo cuando el pedido va a GitHub.
      dispatch: async () => {
        await writeState(db, 'web.reconstruir_pendiente', otra);
        return { runId: null };
      },
      check: async () => ({ state: 'running' }),
      tokenExpiration: async () => null,
    };
    expect(await pedirReconstruccion(db, NOW, () => p)).toEqual({ estado: 'pedida', numero: 1 });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(otra);
  });

  it('con una publicación en curso no pide (le quitaría su turno en GitHub): queda pendiente', async () => {
    const [lista] = await db.select().from(publication);
    await db.insert(publication).values({ status: 'publicando', snapshot: lista.snapshot });
    const s = simulado();
    expect(await pedirReconstruccion(db, NOW, s.get)).toEqual({ estado: 'pendiente' });
    expect(s.pedidas).toEqual([]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(NOW.toISOString());
  });
});

describe('el reloj y la web', () => {
  it('el día que un cambio guardado antes entra a los próximos 7 días (empieza dentro de 6), pide reconstruir una sola vez', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-21', coachId: valeria, horas: ['09:00'] });
    const s = simulado();
    expect(await reconstruirWebSiToca(db, NOW, s.get)).toBe(0);
    // El lunes 14 empieza dentro de 7 días: todavía no.
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-14', '08:00'), s.get)).toBe(0);
    // El martes 15 empieza dentro de 6: sí.
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:01'), s.get)).toBe(1);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:02'), s.get)).toBe(0);
    // Ni después, ni el día que empieza.
    for (const dia of ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21']) {
      expect(await reconstruirWebSiToca(db, studioInstant(dia, '00:01'), s.get)).toBe(0);
    }
    expect(s.pedidas).toEqual([1]);
    expect(await readState(db, 'web.horario_revisado')).toBe('2026-12-21');
  });

  it('si el servidor estuvo apagado ese día, la pide al volver', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-21', coachId: valeria, horas: ['09:00'] });
    const s = simulado();
    await reconstruirWebSiToca(db, studioInstant('2026-12-14', '08:00'), s.get);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-17', '08:00'), s.get)).toBe(1);
  });

  it('el día no se da por revisado antes de pedir (si el proceso se cae en medio, el siguiente paso lo pide)', async () => {
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-21', coachId: valeria, horas: ['09:00'] });
    await reconstruirWebSiToca(db, studioInstant('2026-12-14', '08:00'), simulado().get);
    let alPedir: unknown;
    const p: Publisher = {
      dispatch: async () => {
        alPedir = await readState(db, 'web.horario_revisado');
        return { runId: null };
      },
      check: async () => ({ state: 'running' }),
      tokenExpiration: async () => null,
    };
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:01'), () => p)).toBe(1);
    expect(alPedir).toBe('2026-12-14');
    expect(await readState(db, 'web.horario_revisado')).toBe('2026-12-15');
  });

  it('si el pedido del día falla, queda pendiente y se vuelve a pedir', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await turnoDesde({ weekday: 0, turno: 'manana', desde: '2026-12-21', coachId: valeria, horas: ['09:00'] });
    await reconstruirWebSiToca(db, studioInstant('2026-12-14', '08:00'), simulado().get);
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:01'), simulado({ falla: new Error('GitHub 502') }).get)).toBe(0);
    expect(await readState(db, 'web.horario_revisado')).toBe('2026-12-15');
    const bien = simulado();
    expect(await reconstruirWebSiToca(db, studioInstant('2026-12-15', '00:06'), bien.get)).toBe(1);
    expect(bien.pedidas).toEqual([1]);
  });

  it('un pendiente con una fecha ilegible no se atora: se pide ya', async () => {
    await writeState(db, 'web.reconstruir_pendiente', 'no es una fecha');
    await writeState(db, 'web.horario_revisado', '2026-12-09');
    const s = simulado();
    expect(await reconstruirWebSiToca(db, NOW, s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('una reconstrucción pendiente se vuelve a pedir cada cinco minutos, hasta que sale', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await pedirReconstruccion(db, NOW, simulado({ falla: new Error('GitHub 502') }).get);
    const bien = simulado();
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + REINTENTO_MS - 1000), bien.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + REINTENTO_MS), bien.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await reconstruirWebSiToca(db, new Date(NOW.getTime() + 2 * REINTENTO_MS), bien.get)).toBe(0);
    expect(bien.pedidas).toEqual([1]);
  });

  it('runBookingTick trae el paso «web» y usa getPublisher', async () => {
    const s = simulado();
    (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = s.p;
    // El martes 15 es dentro de 6 días.
    await turnoDesde({ weekday: 1, turno: 'tarde', desde: '2026-12-15', coachId: studio.coachId, horas: ['19:00'] });
    const out = await runBookingTick(db, NOW);
    expect(out.web).toBe(1);
    expect(s.pedidas).toEqual([1]);
  });
});

describe('unos minutos después, el reloj revisa cómo terminó la corrida (caso 7 de Fable, usuario 2026-12-08)', () => {
  const en = (ms: number) => new Date(NOW.getTime() + ms);

  /** Publicador falso: `dispatch` devuelve `r1`, `r2`… y `check` contesta lo que diga `corrida` (o lanza). */
  function revisable(corrida: () => RunCheck | Promise<RunCheck>) {
    const pedidas: number[] = [];
    const revisadas: RunRef[] = [];
    const p: Publisher = {
      dispatch: async (numero) => {
        pedidas.push(numero);
        return { runId: `r${pedidas.length}` };
      },
      check: async (run) => {
        revisadas.push(run);
        return corrida();
      },
      tokenExpiration: async () => null,
    };
    return { pedidas, revisadas, get: () => p };
  }
  const falla: RunCheck = { state: 'done', ok: false, runId: 'r1', detail: 'terminó con "failure"' };
  const bien: RunCheck = { state: 'done', ok: true, runId: 'r1', detail: 'terminó con "success"' };

  beforeEach(async () => {
    // El horario de hoy ya se revisó: el paso «web» solo vuelve a pedir lo pendiente.
    await writeState(db, 'web.horario_revisado', '2026-12-09');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sin nada pedido, la web va bien y no se pregunta nada', async () => {
    const s = revisable(() => bien);
    expect(await revisarReconstruccion(db, NOW, s.get)).toBe(0);
    expect(s.revisadas).toEqual([]);
    expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
  });

  it('antes de REVISAR_MS no pregunta; a los REVISAR_MS pregunta por la corrida que se pidió, con su número', async () => {
    const s = revisable(() => bien);
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS - 1000), s.get)).toBe(0);
    expect(s.revisadas).toEqual([]);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(s.revisadas).toEqual([{ numero: 1, startedAt: NOW, runId: 'r1', margenMs: MARGEN_RELOJES_MS }]);
  });

  describe('si GitHub no contestó a tiempo (I-1 de la revisión del caso 7)', () => {
    /** `dispatch` siempre «no contestó» (cuenta los intentos); `check` contesta lo que diga `corrida`. */
    function lento(corrida: () => RunCheck) {
      const intentos: Date[] = [];
      const revisadas: RunRef[] = [];
      const p: Publisher = {
        dispatch: async () => {
          intentos.push(new Date());
          throw new DispatchUncertainError('sin respuesta a tiempo');
        },
        check: async (run) => {
          revisadas.push(run);
          return corrida();
        },
        tokenExpiration: async () => null,
      };
      return { intentos, revisadas, get: () => p };
    }

    it('a los REVISAR_INCIERTO_MS la busca por nombre, sin número de corrida; si aparece y termina bien, no se vuelve a pedir', async () => {
      const s = lento(() => bien);
      await reconstruirAlGuardar(db, NOW, s.get);
      expect(await revisarReconstruccion(db, en(REVISAR_INCIERTO_MS - 1000), s.get)).toBe(0);
      expect(await revisarReconstruccion(db, en(REVISAR_INCIERTO_MS), s.get)).toBe(1);
      expect(s.revisadas).toEqual([{ numero: 1, startedAt: NOW, runId: null, margenMs: MARGEN_RELOJES_MS }]);
      expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
      expect(await reconstruirWebSiToca(db, en(REVISAR_INCIERTO_MS + REINTENTO_MS), s.get)).toBe(0);
      expect(s.intentos).toHaveLength(1);
      expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
    });

    it('si aparece y sigue trabajando, se espera como cualquier otra', async () => {
      const s = lento(() => ({ state: 'running' }));
      await reconstruirAlGuardar(db, NOW, s.get);
      expect(await revisarReconstruccion(db, en(REVISAR_INCIERTO_MS), s.get)).toBe(0);
      expect(await readState(db, 'web.reconstruir_revisar')).not.toBeNull();
      expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    });

    it('si no aparece, queda pendiente y se vuelve a pedir sin enseñar fallo todavía', async () => {
      const s = lento(() => ({ state: 'not_found' }));
      await reconstruirAlGuardar(db, NOW, s.get);
      expect(await revisarReconstruccion(db, en(REVISAR_INCIERTO_MS), s.get)).toBe(1);
      expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
      expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
      expect(await reconstruirWebSiToca(db, en(REVISAR_INCIERTO_MS), s.get)).toBe(1);
      expect(s.intentos).toHaveLength(2);
    });

    it('si nunca contesta ni aparece, el reloj pide como mucho TOPE_REINTENTOS + 1 veces y el panel enseña que falló', async () => {
      const s = lento(() => ({ state: 'not_found' }));
      await reconstruirAlGuardar(db, NOW, s.get);
      for (let min = 1; min <= 90; min++) {
        await revisarReconstruccion(db, en(min * 60_000), s.get);
        await reconstruirWebSiToca(db, en(min * 60_000), s.get);
      }
      expect(s.intentos).toHaveLength(TOPE_REINTENTOS + 1);
      expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
      expect(await estadoWeb(db)).toMatchObject({ estado: 'fallo', reintentando: false });
    });
  });

  it('una corrida cancelada (GitHub la reemplazó por otra que llegó) se vuelve a pedir sin enseñar fallo ni gastar un intento (M-4)', async () => {
    const s = revisable(() => ({ state: 'done', ok: false, runId: 'r1', conclusion: 'cancelled', detail: 'terminó con "cancelled"' }));
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
    expect(await reconstruirWebSiToca(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_revisar')).toMatchObject({ runId: 'r2', intentos: 0 });
  });

  it('un guardado nuevo mientras se revisa el cambio anterior arranca sus propios intentos y no hereda los del anterior (M-2)', async () => {
    const viejo = revisable(() => falla);
    await reconstruirAlGuardar(db, NOW, viejo.get);
    // Un primer reintento del cambio viejo: ya lleva uno.
    await revisarReconstruccion(db, en(REVISAR_MS), viejo.get);
    await reconstruirWebSiToca(db, en(REVISAR_MS), viejo.get);
    expect(await readState(db, 'web.reconstruir_revisar')).toMatchObject({ intentos: 1 });
    // El guardado nuevo borra los intentos y, mientras su pedido va a GitHub, el reloj revisa el del cambio viejo.
    const t = 2 * REVISAR_MS;
    const nuevo: Publisher = {
      dispatch: async () => {
        await revisarReconstruccion(db, en(t), viejo.get);
        return { runId: 'nuevo' };
      },
      check: async () => falla,
      tokenExpiration: async () => null,
    };
    await reconstruirAlGuardar(db, en(t), () => nuevo);
    expect(await readState(db, 'web.reconstruir_revisar')).toMatchObject({ runId: 'nuevo', intentos: 0 });
    // El pedido nuevo lleva todo lo guardado: el viejo no se vuelve a pedir.
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('si la corrida terminó bien, no queda nada pendiente y la web va bien', async () => {
    const s = revisable(() => bien);
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await readState(db, 'web.reconstruir_revisar')).toBeNull();
    expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
    // Ya no se vuelve a preguntar ni a pedir.
    expect(await revisarReconstruccion(db, en(2 * REVISAR_MS), s.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, en(2 * REVISAR_MS), s.get)).toBe(0);
    expect(s.revisadas).toHaveLength(1);
    expect(s.pedidas).toEqual([1]);
  });

  it('si la corrida terminó en «failure», queda pendiente, el panel lo sabe y el reloj la vuelve a pedir', async () => {
    const s = revisable(() => falla);
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
    expect(await estadoWeb(db)).toEqual({ estado: 'fallo', en: en(REVISAR_MS).toISOString(), reintentando: true });
    expect(await reconstruirWebSiToca(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(s.pedidas).toEqual([1, 1]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('si no se encuentra una corrida del pedido, queda pendiente', async () => {
    const s = revisable(() => ({ state: 'not_found' }));
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
    expect(await estadoWeb(db)).toMatchObject({ estado: 'fallo', reintentando: true });
  });

  it('una corrida que sigue trabajando se espera; si no termina en REVISAR_PLAZO_MS, cuenta como fallida', async () => {
    const s = revisable(() => ({ state: 'running', runId: 'r1' }));
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(0);
    expect(await revisarReconstruccion(db, en(REVISAR_PLAZO_MS - 1000), s.get)).toBe(0);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await revisarReconstruccion(db, en(REVISAR_PLAZO_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
  });

  it('si no se puede preguntar a GitHub, lo anota y vuelve a preguntar en el siguiente paso', async () => {
    let veces = 0;
    const s = revisable(() => {
      veces += 1;
      if (veces === 1) throw new Error('GitHub 502');
      return bien;
    });
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(0);
    expect(console.error).toHaveBeenCalled();
    expect(await readState(db, 'web.reconstruir_revisar')).not.toBeNull();
    expect(await revisarReconstruccion(db, en(REVISAR_MS + 60_000), s.get)).toBe(1);
    expect(await estadoWeb(db)).toEqual({ estado: 'bien' });
  });

  it('agotado el tope de reintentos del mismo cambio, lo anota en el registro y lo deja; el panel dice que falló', async () => {
    const s = revisable(() => falla);
    await reconstruirAlGuardar(db, NOW, s.get);
    let t = 0;
    for (let i = 0; i < TOPE_REINTENTOS; i++) {
      t += REVISAR_MS;
      expect(await revisarReconstruccion(db, en(t), s.get)).toBe(1);
      expect(await reconstruirWebSiToca(db, en(t), s.get)).toBe(1);
    }
    expect(s.pedidas).toHaveLength(TOPE_REINTENTOS + 1);
    vi.mocked(console.error).mockClear();
    t += REVISAR_MS;
    expect(await revisarReconstruccion(db, en(t), s.get)).toBe(1);
    expect(console.error).toHaveBeenCalled();
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await reconstruirWebSiToca(db, en(t + REINTENTO_MS), s.get)).toBe(0);
    expect(s.pedidas).toHaveLength(TOPE_REINTENTOS + 1);
    expect(await estadoWeb(db)).toEqual({ estado: 'fallo', en: en(t).toISOString(), reintentando: false });
  });

  it('un cambio nuevo trae sus propios reintentos', async () => {
    const s = revisable(() => falla);
    await reconstruirAlGuardar(db, NOW, s.get);
    let t = 0;
    for (let i = 0; i < TOPE_REINTENTOS; i++) {
      t += REVISAR_MS;
      await revisarReconstruccion(db, en(t), s.get);
      await reconstruirWebSiToca(db, en(t), s.get);
    }
    // Se guarda otra cosa antes de la última revisión: su corrida tiene otra vez todos los intentos.
    t += REVISAR_MS;
    await reconstruirAlGuardar(db, en(t), s.get);
    expect(await revisarReconstruccion(db, en(t + REVISAR_MS), s.get)).toBe(1);
    expect(await readState(db, 'web.reconstruir_pendiente')).not.toBeNull();
  });

  it('si otro pedido sale mientras se pregunta por el anterior, se revisa el nuevo (no se pide de más)', async () => {
    const s: ReturnType<typeof revisable> = revisable(async () => {
      // Una guardada pide otra reconstrucción justo cuando se pregunta por la primera.
      await pedirReconstruccion(db, en(REVISAR_MS), s.get);
      return falla;
    });
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await revisarReconstruccion(db, en(REVISAR_MS), s.get)).toBe(0);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
    expect(await readState(db, 'web.reconstruir_revisar')).toMatchObject({ runId: 'r2', pedidaEn: en(REVISAR_MS).toISOString() });
  });

  it('en el reloj: el paso «revisar_web» va antes de «web», y una corrida fallida se vuelve a pedir en el mismo paso', async () => {
    const s = revisable(() => falla);
    (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = s.get();
    await reconstruirAlGuardar(db, NOW, s.get);
    const out = await runBookingTick(db, en(REVISAR_MS));
    expect(out.revisar_web).toBe(1);
    expect(out.web).toBe(1);
    expect(Object.keys(out).indexOf('revisar_web')).toBe(Object.keys(out).indexOf('web') - 1);
    expect(s.pedidas).toEqual([1, 1]);
  });
});

describe('al guardar: varias guardadas seguidas, una sola corrida más (M-4 de la revisión de la 2.6)', () => {
  const en = (ms: number) => new Date(NOW.getTime() + ms);

  it('la primera pide ya; las que siguen dentro de un minuto se juntan en una que el reloj pide al cerrar el minuto', async () => {
    const s = simulado();
    expect(await reconstruirAlGuardar(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(await reconstruirAlGuardar(db, en(10_000), s.get)).toEqual({ estado: 'junta' });
    expect(await reconstruirAlGuardar(db, en(40_000), s.get)).toEqual({ estado: 'junta' });
    expect(s.pedidas).toEqual([1]);
    // El reloj, antes de que se cumpla el minuto, todavía no; al cumplirse, una sola.
    expect(await reconstruirWebSiToca(db, en(JUNTAR_MS - 1000), s.get)).toBe(0);
    expect(await reconstruirWebSiToca(db, en(JUNTAR_MS), s.get)).toBe(1);
    expect(await reconstruirWebSiToca(db, en(JUNTAR_MS + REINTENTO_MS), s.get)).toBe(0);
    expect(s.pedidas).toEqual([1, 1]);
    expect(await readState(db, 'web.reconstruir_pendiente')).toBeNull();
  });

  it('pasado el minuto desde la última que salió, pide ya otra vez', async () => {
    const s = simulado();
    await reconstruirAlGuardar(db, NOW, s.get);
    expect(await reconstruirAlGuardar(db, en(JUNTAR_MS), s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(s.pedidas).toEqual([1, 1]);
  });

  it('la que pidió el reloj también cuenta: una guardada justo después se junta', async () => {
    await turnoDesde({ weekday: 1, turno: 'tarde', desde: '2026-12-15', coachId: studio.coachId, horas: ['19:00'] });
    const s = simulado();
    expect(await reconstruirWebSiToca(db, NOW, s.get)).toBe(1);
    expect(await reconstruirAlGuardar(db, en(5_000), s.get)).toEqual({ estado: 'junta' });
    expect(s.pedidas).toEqual([1]);
  });

  it('si ya había una pendiente (GitHub falló), no le mueve la hora: el reloj la pide cuando tocaba', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = simulado();
    await reconstruirAlGuardar(db, NOW, s.get);
    await pedirReconstruccion(db, en(5_000), simulado({ falla: new Error('GitHub 502') }).get);
    expect(await reconstruirAlGuardar(db, en(20_000), s.get)).toEqual({ estado: 'junta' });
    expect(await readState(db, 'web.reconstruir_pendiente')).toBe(en(5_000).toISOString());
  });

  it('si la última quedó con una hora en el futuro (el reloj del servidor se atrasó), pide y la corrige', async () => {
    await writeState(db, 'web.reconstruida', en(10 * 60_000).toISOString());
    const s = simulado();
    expect(await reconstruirAlGuardar(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(await readState(db, 'web.reconstruida')).toBe(NOW.toISOString());
  });

  it('si no se puede leer cuándo fue la última, pide (y nunca lanza)', async () => {
    await writeState(db, 'web.reconstruida', 'no es una fecha');
    const s = simulado();
    expect(await reconstruirAlGuardar(db, NOW, s.get)).toEqual({ estado: 'pedida', numero: 1 });
    expect(await readState(db, 'web.reconstruida')).toBe(NOW.toISOString());
  });
});

describe('el horario de siempre y la web (N-1 de la revisión de la 2.6)', () => {
  it('un guardado del horario sale en la web si empieza a más tardar dentro de 6 días (como la ventana de la app)', () => {
    // Miércoles 9: la web enseña del 9 al 15.
    expect(horarioSaleEnLaWeb('2026-12-01', NOW)).toBe(true); // ya empezó (quitar o deshacer lo de hoy)
    expect(horarioSaleEnLaWeb('2026-12-09', NOW)).toBe(true);
    expect(horarioSaleEnLaWeb('2026-12-15', NOW)).toBe(true);
    expect(horarioSaleEnLaWeb('2026-12-16', NOW)).toBe(false); // lo pide el reloj el día que entra
    // Por el día de Cancún: el martes 15 a las 23:59 ya entra el 21.
    expect(horarioSaleEnLaWeb('2026-12-21', studioInstant('2026-12-15', '23:59'))).toBe(true);
  });
});
