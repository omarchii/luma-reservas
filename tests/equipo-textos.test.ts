import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting, student, studentHealth, studentNotification } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from '@/lib/alumna/legal';
import { isProfileComplete } from '@/lib/alumna/profile';
import { textosPendientes } from '@/lib/alumna/textos-pendientes';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as textos from '@/lib/equipo/textos';
import type { LecturaTextos, TextoAjuste } from '@/lib/equipo/textos';
import { LEGAL_TEXTS_KEY, getLegalTexts } from '@/lib/legal/texts';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const leerTextos = red(textos.leerTextos);
const guardarTexto = red(textos.guardarTexto);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
const ANTES = at('2026-12-01', '10:00');
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

/** Una alumna con «¿Cómo te llamas?» completo y los términos aceptados (o no), activa (o no), con el permiso de salud (o no). */
async function alumna(nombre: string, o: { acepto?: boolean; activa?: boolean; salud?: 'dio' | 'retiro' } = {}) {
  const id = await makeStudent(db, nombre);
  await db
    .update(student)
    .set({
      lastName: 'Prueba', phone: '+529981234567', birthDate: '1995-04-02', active: o.activa ?? true,
      ...(o.acepto === false ? {} : { termsAcceptedAt: ANTES, termsVersion: TERMS_VERSION }),
    })
    .where(eq(student.id, id));
  if (o.salud) {
    await db.insert(studentHealth).values({ studentId: id, consentAt: ANTES, consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: o.salud === 'retiro' ? ANTES : null });
  }
  return id;
}
const doc = (l: LecturaTextos, d: TextoAjuste['documento']) => l.documentos.find((x) => x.documento === d)!;
type Doc = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
const terminos = async () => doc(await leerTextos(db, g), 'terminos') as Doc;
const privacidad = async () => doc(await leerTextos(db, g), 'privacidad') as Doc;
const permiso = async () => doc(await leerTextos(db, g), 'permisoSalud') as Extract<TextoAjuste, { documento: 'permisoSalud' }>;
const contenido = (d: Doc) => ({ intro: d.intro, secciones: d.secciones });
const avisos = async (studentId?: string) =>
  (await db.select().from(studentNotification).where(and(eq(studentNotification.kind, 'textos_cambiaron'), studentId ? eq(studentNotification.studentId, studentId) : undefined)).orderBy(asc(studentNotification.createdAt)));
const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'textos')).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);

describe('leer los textos legales', () => {
  it('Gerencia lee los tres, cada uno con su versión y su marca; Recepción y la coach no', async () => {
    const l = await leerTextos(db, g);
    expect(l.documentos.map((d) => [d.documento, d.titulo, d.version])).toEqual([
      ['terminos', 'Términos y condiciones', TERMS_VERSION],
      ['privacidad', 'Aviso de privacidad', TERMS_VERSION],
      ['permisoSalud', 'Permiso de salud', HEALTH_CONSENT_VERSION],
    ]);
    expect(doc(l, 'terminos')).toMatchObject({ actualizado: '2026-10-31', secciones: expect.arrayContaining([expect.objectContaining({ titulo: 'Política de Cancelación' })]) });
    expect(new Set(l.documentos.map((d) => d.marca)).size).toBe(3);
    for (const rol of ['recepcion', 'coach'] as const) await expect(leerTextos(db, await makeEquipo(db, rol))).rejects.toThrow(SIN_PERMISO);
  });
});

describe('solo corregí algo', () => {
  it('cambia el texto y su fecha, no la versión; no avisa a nadie', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Bienvenida a LÜMA Pilates.' }, tipo: 'correccion', marca: t.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, avisadas: 0, texto: { documento: 'terminos', intro: 'Bienvenida a LÜMA Pilates.', actualizado: '2026-12-08', version: TERMS_VERSION } });
    const guardados = await getLegalTexts(db);
    expect(guardados.terminos.intro).toBe('Bienvenida a LÜMA Pilates.');
    expect(guardados.version).toBe(TERMS_VERSION);
    expect(guardados.privacidad.actualizado).toBe('2026-12-05');
    expect(await avisos()).toEqual([]);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(isProfileComplete(s)).toBe(true);
    // El permiso de salud: solo su texto.
    const p = await permiso();
    const rp = await guardarTexto(db, g, { documento: 'permisoSalud', contenido: { texto: 'Acepto que LÜMA guarde estos datos para cuidar mi clase.' }, tipo: 'correccion', marca: p.marca }, NOW);
    expect(rp.texto).toMatchObject({ texto: 'Acepto que LÜMA guarde estos datos para cuidar mi clase.', version: HEALTH_CONSENT_VERSION });
    expect(await bitacora()).toEqual(['Corrigió los Términos y condiciones', 'Corrigió el permiso de salud']);
  });
});

describe('es un cambio de fondo', () => {
  it('Términos: sube la versión que comparten con la Privacidad, guarda qué partes cambiaron y desde cuándo, y no avisa en la campana', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    const secciones = t.secciones.map((s, i) => (i === 1 ? { ...s, bloques: [{ tipo: 'parrafo' as const, texto: 'Ahora se cancela hasta 8 horas antes.' }] } : s));
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones }, tipo: 'fondo', marca: t.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, avisadas: 0, texto: { version: '2026-12-08', actualizado: '2026-12-08' } });
    const guardados = await getLegalTexts(db);
    expect(guardados.version).toBe('2026-12-08');
    expect(guardados.privacidad.actualizado).toBe('2026-12-05');
    expect(guardados.permisoSalud.version).toBe(HEALTH_CONSENT_VERSION);
    expect(guardados.fondos).toEqual([{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: [t.secciones[1].titulo] }]);
    expect((await privacidad()).version).toBe('2026-12-08');
    // Nada en la campana: lo acepta al entrar.
    expect(await avisos()).toEqual([]);
    const p = await textosPendientes(db, ana);
    expect(p).toMatchObject({ version: '2026-12-08', pendientes: [{ documento: 'terminos', titulo: 'Términos y condiciones', desde: '2026-12-08', partes: [t.secciones[1].titulo] }] });
    expect(p.pendientes[0].texto.secciones[1].bloques).toEqual([{ tipo: 'parrafo', texto: 'Ahora se cancela hasta 8 horas antes.' }]);
    // Sigue con «¿Cómo te llamas?» completo: la pantalla de aceptar es aparte.
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(isProfileComplete(s)).toBe(true);
    expect(await bitacora()).toEqual([`Cambió de fondo los Términos y condiciones (versión 2026-12-08): ${t.secciones[1].titulo}. Las alumnas lo aceptan al entrar.`]);
  });

  it('dos cambios de fondo el mismo día: dos versiones, y quien aceptó la primera ve solo lo de la segunda; la Privacidad va aparte', async () => {
    const ana = await alumna('Ana');
    const t1 = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t1), intro: 'Uno.' }, tipo: 'fondo', marca: t1.marca }, NOW);
    await db.update(student).set({ termsVersion: '2026-12-08', termsAcceptedAt: NOW }).where(eq(student.id, ana));
    const p = await privacidad();
    const rp = await guardarTexto(db, g, { documento: 'privacidad', contenido: { ...contenido(p), intro: 'Privacidad nueva.' }, tipo: 'fondo', marca: p.marca }, at('2026-12-08', '18:00'));
    expect(rp.texto.version).toBe('2026-12-08.2');
    expect((await textosPendientes(db, ana)).pendientes.map((x) => [x.documento, x.partes])).toEqual([['privacidad', ['Introducción']]]);
    // Quien no ha aceptado ninguna de las dos (la de arranque): las dos, Términos primero.
    const bea = await alumna('Bea');
    expect((await textosPendientes(db, bea)).pendientes.map((x) => x.documento)).toEqual(['terminos', 'privacidad']);
    // Dos de fondo del mismo documento: una sola tarjeta, con las partes juntas y la fecha del último. El título de antes
    // de la sección que se renombró no cuenta: ya no está en el texto (decidido por el usuario el 2026-12-08).
    const t2 = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t2), secciones: [{ ...t2.secciones[0], titulo: 'Reservas y llegadas' }, ...t2.secciones.slice(1)] }, tipo: 'fondo', marca: t2.marca }, at('2026-12-09', '10:00'));
    expect((await textosPendientes(db, bea)).pendientes).toMatchObject([
      { documento: 'terminos', desde: '2026-12-09', partes: ['Introducción', 'Reservas y llegadas'] },
      { documento: 'privacidad', desde: '2026-12-08' },
    ]);
    expect(await avisos()).toEqual([]);
  });

  it('de fondo, corrección y otra vez de fondo con el mismo texto, el mismo día: da .2 con lo corregido (revisión de calidad)', async () => {
    const ana = await alumna('Ana');
    const t1 = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t1), intro: 'Uno.' }, tipo: 'fondo', marca: t1.marca }, NOW);
    await db.update(student).set({ termsVersion: '2026-12-08', termsAcceptedAt: NOW }).where(eq(student.id, ana));
    const t2 = await terminos();
    const secciones = t2.secciones.map((s, i) => (i === 0 ? { ...s, bloques: [{ tipo: 'parrafo' as const, texto: 'Se reserva desde la app.' }] } : s));
    await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t2.intro, secciones }, tipo: 'correccion', marca: t2.marca }, at('2026-12-08', '16:00'));
    const t3 = await terminos();
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t3), tipo: 'fondo', marca: t3.marca }, at('2026-12-08', '17:00'));
    expect(r).toMatchObject({ cambio: true, texto: { version: '2026-12-08.2' } });
    expect((await textosPendientes(db, ana)).pendientes).toMatchObject([{ documento: 'terminos', partes: [t2.secciones[0].titulo] }]);
    // Otra vez de fondo con el mismo texto: ya es su último cambio de fondo; no escribe nada.
    const t4 = await terminos();
    expect(await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t4), tipo: 'fondo', marca: t4.marca }, at('2026-12-08', '18:00'))).toMatchObject({ cambio: false });
    expect((await getLegalTexts(db)).version).toBe('2026-12-08.2');
  });

  it('las partes se cuentan desde el último cambio de fondo, con lo corregido en medio', async () => {
    const t = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Corregida.' }, tipo: 'correccion', marca: t.marca }, NOW);
    const t2 = await terminos();
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t2), tipo: 'fondo', marca: t2.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, texto: { version: '2026-12-08' } });
    expect((await getLegalTexts(db)).fondos).toMatchObject([{ cambiaron: ['Introducción'] }]);
  });

  it('un cambio de fondo que solo quitó secciones: sube la versión y se acepta, sin partes que nombrar', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    const r = await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones: t.secciones.slice(0, -1) }, tipo: 'fondo', marca: t.marca }, NOW);
    expect(r).toMatchObject({ cambio: true, avisadas: 0, texto: { version: '2026-12-08' } });
    expect((await getLegalTexts(db)).fondos).toEqual([{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: [], forma: 'quito' }]);
    // La tarjeta lo dice con su frase (bloque 14, C3): «Quitamos algunas partes…».
    expect((await textosPendientes(db, ana)).pendientes).toMatchObject([{ documento: 'terminos', desde: '2026-12-08', partes: [], sinPartes: 'quito' }]);
    expect(await bitacora()).toEqual(['Cambió de fondo los Términos y condiciones (versión 2026-12-08). Las alumnas lo aceptan al entrar.']);
  });

  it('un cambio de fondo que solo cambió el orden de las secciones: sin partes que nombrar, y la tarjeta dice «cambiamos el orden»', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones: [...t.secciones].reverse() }, tipo: 'fondo', marca: t.marca }, NOW);
    expect((await getLegalTexts(db)).fondos).toEqual([{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: [], forma: 'orden' }]);
    expect((await textosPendientes(db, ana)).pendientes).toMatchObject([{ documento: 'terminos', partes: [], sinPartes: 'orden' }]);
  });

  it('un cambio viejo sin `forma` (de antes del 2026-12-13) que solo quitó secciones: va sin frase', async () => {
    const ana = await alumna('Ana');
    const t = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones: t.secciones.slice(0, -1) }, tipo: 'fondo', marca: t.marca }, NOW);
    // Como se guardaban antes: el cambio no trae `forma`.
    const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
    const v = row.value as { fondos: Record<string, unknown>[] };
    await db.update(setting).set({ value: { ...v, fondos: v.fondos.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'forma'))) } }).where(eq(setting.key, LEGAL_TEXTS_KEY));
    expect((await getLegalTexts(db)).fondos[0]).not.toHaveProperty('forma', 'quito');
    expect((await textosPendientes(db, ana)).pendientes).toMatchObject([{ documento: 'terminos', partes: [], sinPartes: null }]);
  });

  // Revisión del bloque 14, C: con varios cambios pendientes, la frase solo dice lo que pasó.
  it('varios cambios pendientes: la frase sin partes solo dice lo que de verdad pasó', async () => {
    const otra = (s: Doc['secciones'][number], texto: string) => ({ ...s, bloques: [{ tipo: 'parrafo' as const, texto }] });
    const guardar = async (secciones: (t: Doc) => Doc['secciones'], tipo: 'fondo' | 'correccion', cuando: Date) => {
      const t = await terminos();
      await guardarTexto(db, g, { documento: 'terminos', contenido: { intro: t.intro, secciones: secciones(t) }, tipo, marca: t.marca }, cuando);
    };
    const tarjeta = async (id: string) => (await textosPendientes(db, id)).pendientes.find((x) => x.documento === 'terminos')!;

    // De fondo cambia la última parte y después una corrección la renombra: ya no hay qué nombrar, pero no se quitó nada.
    const ana = await alumna('Ana');
    const ultima = (await terminos()).secciones.at(-1)!.titulo;
    await guardar((t) => [...t.secciones.slice(0, -1), otra(t.secciones.at(-1)!, 'Nuevo de fondo.')], 'fondo', at('2026-12-08', '10:00'));
    await guardar((t) => [...t.secciones.slice(0, -1), { ...t.secciones.at(-1)!, titulo: `${ultima} y algo más` }], 'correccion', at('2026-12-08', '11:00'));
    expect(await tarjeta(ana)).toMatchObject({ partes: [], sinPartes: null });

    // Después, de fondo, se quita una parte y luego otro cambio de fondo reordena: «quitamos» (sí se quitó).
    await guardar((t) => t.secciones.slice(0, -1), 'fondo', at('2026-12-09', '10:00'));
    await guardar((t) => [...t.secciones].reverse(), 'fondo', at('2026-12-09', '11:00'));
    expect(await tarjeta(ana)).toMatchObject({ partes: [], sinPartes: 'quito' });

    // Quien ya aceptó hasta la de quitar ve solo el reordenar: «cambiamos el orden».
    const bea = await alumna('Bea');
    const quitada = (await getLegalTexts(db)).fondos.filter((f) => f.documento === 'terminos').at(-2)!.version;
    await db.update(student).set({ termsVersion: quitada, termsAcceptedAt: NOW }).where(eq(student.id, bea));
    expect(await tarjeta(bea)).toMatchObject({ partes: [], sinPartes: 'orden' });

    // Y si además cambia de fondo el cuerpo de una parte, se nombra esa parte y no va frase.
    await guardar((t) => [otra(t.secciones[0], 'Otro cuerpo.'), ...t.secciones.slice(1)], 'fondo', at('2026-12-10', '10:00'));
    const primera = (await terminos()).secciones[0].titulo;
    expect(await tarjeta(bea)).toMatchObject({ partes: [primera], sinPartes: null });
    expect(await tarjeta(ana)).toMatchObject({ partes: [primera], sinPartes: null });
  });

  it('el permiso de salud: sube solo su versión y avisa a quien lo dio y no lo retiró; su permiso sigue valiendo', async () => {
    const ana = await alumna('Ana');
    const bea = await alumna('Bea', { salud: 'dio' });
    const eli = await alumna('Eli', { salud: 'retiro' });
    const p = await permiso();
    const r = await guardarTexto(db, g, { documento: 'permisoSalud', contenido: { texto: 'Acepto que LÜMA guarde mis datos de salud.' }, tipo: 'fondo', marca: p.marca }, NOW);
    expect(r).toMatchObject({ avisadas: 1, texto: { version: '2026-12-08' } });
    const guardados = await getLegalTexts(db);
    expect(guardados.permisoSalud.version).toBe('2026-12-08');
    expect(guardados.version).toBe(TERMS_VERSION);
    expect(await avisos(ana)).toEqual([]);
    expect(await avisos(eli)).toEqual([]);
    expect(await avisos(bea)).toMatchObject([
      { title: 'Actualizamos el permiso de tus datos de salud', body: 'Léelo en Tu salud cuando quieras. No tienes que hacer nada.', href: '/cuenta/salud', dedupeKey: 'textos:permisoSalud:2026-12-08' },
    ]);
    // R23: entra sin entregar; la vuelta de envíos lo manda al celular (sin correo).
    expect((await db.select().from(studentNotification).where(isNull(studentNotification.deliveredAt))).map((a) => a.studentId)).toEqual([bea]);
    const [h] = await db.select().from(studentHealth).where(eq(studentHealth.studentId, bea));
    expect(h).toMatchObject({ consentAt: ANTES, consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
  });
});

describe('dos personas a la vez y lo que no se guarda', () => {
  it('la marca: con la de antes choca y trae lo nuevo; otro documento no choca; el mismo texto no escribe', async () => {
    const t = await terminos();
    const p = await privacidad();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Primera.' }, tipo: 'correccion', marca: t.marca }, NOW);
    await expect(guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Segunda.' }, tipo: 'correccion', marca: t.marca }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { documento: 'terminos', intro: 'Primera.' },
    });
    // La Privacidad, con lo que se leyó antes: es otra pieza.
    await guardarTexto(db, g, { documento: 'privacidad', contenido: { ...contenido(p), intro: 'Otra.' }, tipo: 'correccion', marca: p.marca }, NOW);
    const [antes] = await db.select().from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
    const t2 = await terminos();
    // El mismo texto como corrección no escribe nada.
    const igual = await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t2), tipo: 'correccion', marca: t2.marca }, NOW);
    expect(igual).toMatchObject({ cambio: false, avisadas: 0 });
    const [despues] = await db.select().from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
    expect(despues.version).toBe(antes.version);
    expect(await bitacora()).toEqual(['Corrigió los Términos y condiciones', 'Corrigió el Aviso de privacidad']);
    // El mismo texto «de fondo» (se guardó como corrección y era de fondo; revisión P3-M3): sube la versión una vez; otra vez el
    // mismo día, nada.
    expect(await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t2), tipo: 'fondo', marca: t2.marca }, NOW)).toMatchObject({ cambio: true });
    const t3 = await terminos();
    expect(await guardarTexto(db, g, { documento: 'terminos', contenido: contenido(t3), tipo: 'fondo', marca: t3.marca }, NOW)).toMatchObject({ cambio: false, avisadas: 0 });
    expect(await bitacora()).toEqual([
      'Corrigió los Términos y condiciones',
      'Corrigió el Aviso de privacidad',
      expect.stringMatching(/^Cambió de fondo los Términos y condiciones \(versión /),
    ]);
  });

  it('Términos se guarda sin introducción, y una que ya tenía se puede quitar: no se nombra entre lo que cambió', async () => {
    const t = await terminos();
    expect(t.intro).toBe('');
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Hola.' }, tipo: 'fondo', marca: t.marca }, NOW);
    const con = await terminos();
    expect(con.intro).toBe('Hola.');
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(con), intro: '  ' }, tipo: 'fondo', marca: con.marca }, NOW);
    expect((await terminos()).intro).toBe('');
    expect((await getLegalTexts(db)).fondos.map((f) => f.cambiaron)).toEqual([['Introducción'], []]);
  });

  it('lo vacío, lo muy largo y lo que no es un documento no se guarda, con su mensaje', async () => {
    const t = await terminos();
    const c = contenido(t);
    const guardar = (cuerpo: unknown, documento: string = 'terminos', tipo: string = 'correccion') =>
      guardarTexto(db, g, { documento, contenido: cuerpo, tipo, marca: t.marca } as never, NOW);
    // La introducción es obligatoria solo en Privacidad: Términos puede ir sin ella (D-62).
    await expect(guardar({ ...c, intro: '   ' }, 'privacidad')).rejects.toMatchObject({ message: 'Escribe la introducción.', field: 'contenido.intro' });
    await expect(guardar({ ...c, secciones: [] })).rejects.toThrow('Lleva al menos una sección.');
    await expect(guardar({ ...c, secciones: [{ titulo: '', bloques: c.secciones[0].bloques }] })).rejects.toThrow('Cada sección lleva su título.');
    await expect(guardar({ ...c, secciones: [{ titulo: 'Una', bloques: [] }] })).rejects.toThrow('Cada sección lleva al menos un párrafo o una lista.');
    await expect(guardar({ ...c, secciones: [{ titulo: 'Una', bloques: [{ tipo: 'parrafo', texto: '' }] }] })).rejects.toThrow('Hay un párrafo vacío.');
    await expect(guardar({ ...c, secciones: [{ titulo: 'Una', bloques: [{ tipo: 'lista', items: ['', 'b'] }] }] })).rejects.toThrow('Hay un punto de la lista vacío.');
    await expect(guardar({ ...c, intro: 'x'.repeat(2001) })).rejects.toThrow('Es muy largo: van hasta 2000 letras.');
    await expect(guardar({ ...c, intro: 'con\u0000nulo' })).rejects.toThrow('Revisa los datos.');
    await expect(guardar({ texto: '' }, 'permisoSalud')).rejects.toMatchObject({ message: 'Escribe el texto del permiso.', field: 'contenido.texto' });
    await expect(guardar({ texto: 'x'.repeat(601) }, 'permisoSalud')).rejects.toThrow('Es muy largo: van hasta 600 letras.');
    await expect(guardar(c, 'otro')).rejects.toThrow('Revisa los datos.');
    await expect(guardar(c, 'terminos', 'quizas')).rejects.toThrow('Revisa los datos.');
    expect(await db.select().from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY))).toEqual([]);
  });

  it('Recepción y la coach no guardan', async () => {
    const t = await terminos();
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(guardarTexto(db, await makeEquipo(db, rol), { documento: 'terminos', contenido: contenido(t), tipo: 'fondo', marca: t.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await avisos()).toEqual([]);
  });

  it('la bitácora habla en tercera persona', async () => {
    await alumna('Ana');
    const t = await terminos();
    await guardarTexto(db, g, { documento: 'terminos', contenido: { ...contenido(t), intro: 'Nueva.' }, tipo: 'fondo', marca: t.marca }, NOW);
    for (const s of await bitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
    expect(await bitacora()).toEqual(['Cambió de fondo los Términos y condiciones (versión 2026-12-08): Introducción. Las alumnas lo aceptan al entrar.']);
  });
});
