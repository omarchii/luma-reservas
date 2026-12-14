import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { booking, packageSale, packageSalePayment, packageType, setting, student, studentPackage } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { TERMS_VERSION } from '@/lib/alumna/legal';
import { MIENTRAS_LO_LEIAS, aceptarTextos, textosPendientes } from '@/lib/alumna/textos-pendientes';
import { book } from '@/lib/booking/book';
import { CancelChangedError, cancelBooking } from '@/lib/booking/cancel';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, getBookingRules, seedBookingRules } from '@/lib/booking/rules';
import type { Equipo } from '@/lib/equipo/acceso';
import { cuantasUsanLaApp } from '@/lib/equipo/alcance';
import { guardarAbreDias } from '@/lib/equipo/horario';
import { cambiarPaquete, leerPaquetes, ponerALaVenta, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { avisarCambioRegla, cambiarRegla, leerPoliticas, vistaPreviaRegla } from '@/lib/equipo/politicas';
import { guardarTexto, leerTextos, type TextoAjuste } from '@/lib/equipo/textos';
import { PAQUETE_CAMBIO, PRECIO_CAMBIO, venderPaquete } from '@/lib/equipo/ventas';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY, getLegalTexts } from '@/lib/legal/texts';
import { type AccionesDeshacer, deshacerPaquete } from '@/lib/panel/ajustes/paquetes';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';
import { vioDe } from '../helpers/vio';

/*
 * Tarea 9 de la rama de venta con Postgres real: lo de Ajustes de venta que se encima. Cada caso dice su `hold`: otra
 * conexión toma ese candado, las operaciones se forman detrás y, con `inOrder`, pasan en el orden del arreglo. La venta
 * contra el cambio de precio va en carrera libre (no comparten candado: la venta lo descubre al volver a leer el precio),
 * y un caso fuerza la ventana de las clases con `conCambioEnMedio`: cambian entre la revisión y el candado de la alumna.
 * La base es una sola para todo el archivo.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
// Miércoles 9 de diciembre de 2026: la versión de un cambio de fondo es ese día de Cancún.
const NOW = at('2026-12-09', '10:00');
const HOY = '2026-12-09';

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db); // paquetes muestra, 12, 3 e Ilimitado
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { conCambioEnMedio, overlap, lockWaiters } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;
/** Todo cambio de paquetes toma primero este candado de aviso (`candado` de `paquetes.ts`). */
const holdPaquetes = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:paquetes'))`);
/** `guardarTexto` lee la fila de los textos con `for update`. */
const holdTextos = (tx: Tx) => tx.select({ key: setting.key }).from(setting).where(eq(setting.key, LEGAL_TEXTS_KEY)).for('update');
/** `guardarReglasTx`, `guardarAbreDias` y `avisarCambioRegla` bloquean la fila de las reglas con `for update`. */
const holdReglas = (tx: Tx) => tx.select({ key: setting.key }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });

async function paquete(nombre: string): Promise<PaqueteAjuste> {
  return (await leerPaquetes(ctx.db, gerencia, NOW)).paquetes.find((p) => p.nombre === nombre)!;
}
/** Lo que manda la hoja al guardar: todo lo del paquete, con su marca, y lo que cambia. */
const cambio = (p: PaqueteAjuste, over: { precioCents?: number; recomendado?: boolean; clases?: number | null }) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado, ...over,
});
/** Una alumna que usa la app (activa y con los términos aceptados). */
async function usaLaApp(nombre: string): Promise<string> {
  const id = await makeStudent(ctx.db, nombre);
  await ctx.db.update(student).set({ termsAcceptedAt: NOW, termsVersion: TERMS_VERSION }).where(eq(student.id, id));
  return id;
}

describe('paquetes', () => {
  it('dos cambios al mismo paquete con la misma marca: uno guarda y el otro choca, con lo nuevo', async () => {
    const p = await paquete('3 clases');
    const r = await overlap(
      holdPaquetes,
      [
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: 65000 }), NOW),
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: 70000 }), NOW),
      ],
      { inOrder: true },
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toBeInstanceOf(CambioMientrasError);
    expect(reason(r[1])).toMatchObject({ code: 'conflict' });
    expect(((reason(r[1]) as CambioMientrasError).actual as PaqueteAjuste).precioCents).toBe(65000);
    expect((await paquete('3 clases')).precioCents).toBe(65000);
  });

  it('marcar recomendado en dos paquetes a la vez: los dos guardan y queda uno solo', async () => {
    const tres = await paquete('3 clases');
    const ilimitado = await paquete('Ilimitado');
    // Gana cualquiera de los dos y la base es una para todo el archivo: el caso deja el recomendado como lo encontró.
    const comoEstaban = await ctx.db.select({ id: packageType.id, recommended: packageType.recommended }).from(packageType);
    try {
      const r = await overlap(holdPaquetes, [
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(tres, { recomendado: true }), NOW),
        () => cambiarPaquete(ctx.newDb(), gerencia, cambio(ilimitado, { recomendado: true }), NOW),
      ]);
      expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
      const recomendados = await ctx.db.select({ key: packageType.key }).from(packageType).where(eq(packageType.recommended, true));
      expect(recomendados).toHaveLength(1);
      expect(['3', 'ilimitado']).toContain(recomendados[0].key);
    } finally {
      await ctx.db.transaction(async (tx) => {
        for (const { id, recommended } of comoEstaban) await tx.update(packageType).set({ recommended }).where(eq(packageType.id, id));
      });
    }
  });

  // Las dos carreras libres prueban lo que vale en cualquier orden, no la ventana entre las dos lecturas del paquete: esa la
  // fuerzan, con `conCambioEnMedio`, los casos 9 y 10 de `panel-alumnas.pg.test.ts` (el precio) y el de abajo (las clases).
  it('vender y cambiar el precio en carrera libre: en cualquier orden, la venta guarda el precio que vio, igual a su total y a lo pagado, o no guarda nada', async () => {
    for (let i = 0; i < 4; i++) {
      const p = await paquete('3 clases');
      const viejo = p.precioCents;
      const nuevo = viejo + 5000;
      // Dos vueltas con la pantalla en el precio de antes y dos con la que ya enseñaba el nuevo.
      const enPantalla = i < 2 ? viejo : nuevo;
      const studentId = await makeStudent(ctx.db, `Carrera ${i}`);
      const ventaId = randomUUID();
      const vio = await vioDe(ctx.db, '3'); // lo que la hoja enseñó, antes de la carrera
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: '3', vio, pago: efectivo(enPantalla) }, NOW);
      const cambiar = () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { precioCents: nuevo }), NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, cambiar] : [cambiar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      expect(r[ops.indexOf(cambiar)].status).toBe('fulfilled');

      const filas = await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId));
      const pagos = await ctx.db.select().from(packageSalePayment).where(eq(packageSalePayment.saleId, ventaId));
      if (venta.status === 'fulfilled') {
        expect(filas).toHaveLength(1);
        expect(filas[0]).toMatchObject({ totalCents: enPantalla, listPriceCents: enPantalla, cortesia: false });
        expect([viejo, nuevo]).toContain(filas[0].totalCents);
        expect(pagos.reduce((s, x) => s + x.amountCents, 0)).toBe(enPantalla);
      } else {
        expect(motivo(venta)).toBe(PRECIO_CAMBIO);
        expect(filas).toHaveLength(0);
        expect(pagos).toHaveLength(0);
      }
    }
  });

  // Revisión P3-I1 (paso 4b de la tarea 1, aprobado por el usuario el 2026-12-07): mismo precio, otras clases.
  it('vender y cambiar las clases en carrera libre: en cualquier orden, con «vio», la alumna recibe las clases que enseñó la hoja o no se guarda nada', async () => {
    for (let i = 0; i < 4; i++) {
      const p = await paquete('3 clases');
      const nuevas = (p.clases ?? 0) + 1;
      const enPantalla = i < 2 ? p.clases : nuevas;
      const studentId = await makeStudent(ctx.db, `Clases ${i}`);
      const ventaId = randomUUID();
      const vio = { clases: enPantalla, vigenciaDias: p.vigenciaDias };
      const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: '3', vio, pago: efectivo(p.precioCents) }, NOW);
      const cambiar = () => cambiarPaquete(ctx.newDb(), gerencia, cambio(p, { clases: nuevas }), NOW);
      const ops: (() => Promise<unknown>)[] = i % 2 === 0 ? [vender, cambiar] : [cambiar, vender];
      const r = await Promise.allSettled(ops.map((op) => op()));
      const venta = r[ops.indexOf(vender)];
      expect(r[ops.indexOf(cambiar)].status).toBe('fulfilled');
      const dados = await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId));
      if (venta.status === 'fulfilled') {
        expect(dados.map((d) => d.classes)).toEqual([enPantalla]);
      } else {
        expect(motivo(venta)).toBe(PAQUETE_CAMBIO);
        expect(dados).toEqual([]);
        expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toEqual([]);
      }
    }
  });

  // Revisión de calidad de la tarea 9, M-1: la venta ya revisó `vio` contra la primera lectura y espera a la alumna; las clases
  // cambian justo entonces (`cambiarPaquete` no toma la fila de la alumna, así que corre sin esperar). La segunda lectura,
  // ya con la alumna bloqueada, lo ve: `PAQUETE_CAMBIO` y nada guardado.
  it('las clases cambian entre la revisión de la venta y el candado de la alumna: «Ese paquete cambió» y no se guarda nada', async () => {
    const p = await paquete('3 clases');
    const studentId = await makeStudent(ctx.db, 'Clases en medio');
    const ventaId = randomUUID();
    const vio = { clases: p.clases, vigenciaDias: p.vigenciaDias };
    const vender = () => venderPaquete(ctx.newDb(), recepcion, { studentId, ventaId, typeKey: '3', vio, pago: efectivo(p.precioCents) }, NOW);
    const cambiar = () => cambiarPaquete(ctx.db, gerencia, cambio(p, { clases: (p.clases ?? 0) + 1 }), NOW);
    const [r] = await conCambioEnMedio<unknown>(holdStudent(studentId), [vender], cambiar, []);
    expect(motivo(r)).toBe(PAQUETE_CAMBIO);
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId))).toEqual([]);
    expect(await ctx.db.select().from(packageSale).where(eq(packageSale.id, ventaId))).toEqual([]);
  });
});

/*
 * «Deshacer» de Paquetes contra el servidor de verdad (spec del panel, sección 9, «Dos personas cambian lo mismo»; revisión
 * de la rama E6, Importante 2): manda lo de antes con la marca que devolvió su propio guardado. Las acciones, como las de
 * `actions.ts`: el choque de marca vuelve como `ActionResult` con su texto y lo de ahora (`toActionError`).
 */
describe('«Deshacer» de un paquete', () => {
  async function comoAccion<T>(f: () => Promise<T>): Promise<ActionResult<T>> {
    try {
      return { ok: true, data: await f() };
    } catch (e) {
      if (e instanceof CambioMientrasError) return { ok: false, message: e.message, code: e.code, actual: e.actual };
      throw e;
    }
  }
  const acciones: AccionesDeshacer = {
    leer: () => comoAccion(() => leerPaquetes(ctx.db, gerencia, NOW)),
    cambiar: (d) => comoAccion(() => cambiarPaquete(ctx.db, gerencia, d, NOW)),
    vender: (d) => comoAccion(() => ponerALaVenta(ctx.db, gerencia, d, NOW)),
  };
  const recomendado = async () => (await leerPaquetes(ctx.db, gerencia, NOW)).paquetes.find((p) => p.recomendado)?.id ?? null;
  // La base es una para todo el archivo: cada caso deja los paquetes como los encontró (precio, vigencia, recomendado…).
  let comoEstaban: (typeof packageType.$inferSelect)[] = [];
  beforeEach(async () => {
    comoEstaban = await ctx.db.select().from(packageType);
  });
  afterEach(async () => {
    await ctx.db.transaction(async (tx) => {
      for (const { id, ...fila } of comoEstaban) await tx.update(packageType).set(fila).where(eq(packageType.id, id));
    });
  });
  const delGuardado = (l: { paquetes: PaqueteAjuste[] }, id: string) => l.paquetes.find((p) => p.id === id)!;

  it('si otra persona cambió la vigencia entre el guardado y «Deshacer», no se pisa: choca con lo de ahora', async () => {
    const antes = await paquete('12 clases');
    const recomendadoId = await recomendado();
    // Gerencia A sube el precio y le sale «Listo… · Deshacer».
    const guardadoA = delGuardado(await cambiarPaquete(ctx.db, gerencia, cambio(antes, { precioCents: antes.precioCents + 20000 }), NOW), antes.id);
    // En los 7 s del aviso, Gerencia B (con lo que leyó después del guardado de A) le cambia la vigencia.
    await cambiarPaquete(ctx.db, gerencia, { ...cambio(guardadoA, {}), vigenciaDias: antes.vigenciaDias + 15 }, NOW);
    const r = await deshacerPaquete(acciones, { antes, marca: guardadoA.marca, recomendadoId, cambio: true, quitado: false });
    expect(r).toMatchObject({ ok: false, message: MIENTRAS_LO_VEIAS, code: 'conflict' });
    expect(!r.ok && r.actual).toMatchObject({ precioCents: antes.precioCents + 20000, vigenciaDias: antes.vigenciaDias + 15 });
    // Lo de A y lo de B se quedan los dos.
    expect(await paquete('12 clases')).toMatchObject({ precioCents: antes.precioCents + 20000, vigenciaDias: antes.vigenciaDias + 15 });
  });

  it('si otra persona guarda este paquete justo antes de que el recomendado vuelva al de antes, no se pisa: choca y no se toca a ningún otro', async () => {
    const recomendadoId = (await recomendado())!;
    const antes = await paquete('3 clases');
    expect(antes.recomendado).toBe(false);
    // Gerencia A lo marca como el recomendado (el servidor se la quita al que la tenía) y le sale «Listo… · Deshacer».
    const guardadoA = delGuardado(await cambiarPaquete(ctx.db, gerencia, cambio(antes, { recomendado: true }), NOW), antes.id);
    // «Deshacer» ya leyó la lista (este, intacto); en esa ida y vuelta, Gerencia B le sube el precio a este paquete.
    let enMedio = false;
    const conCambioDeB: AccionesDeshacer = {
      ...acciones,
      cambiar: async (d) => {
        if (!enMedio) {
          enMedio = true;
          await cambiarPaquete(ctx.db, gerencia, cambio(guardadoA, { precioCents: antes.precioCents + 30000 }), NOW);
        }
        return acciones.cambiar(d);
      },
    };
    const r = await deshacerPaquete(conCambioDeB, { antes, marca: guardadoA.marca, recomendadoId, cambio: true, quitado: false });
    expect(enMedio).toBe(true);
    expect(r).toMatchObject({ ok: false, message: MIENTRAS_LO_VEIAS, code: 'conflict' });
    expect(!r.ok && r.actual).toMatchObject({ id: antes.id, precioCents: antes.precioCents + 30000, recomendado: true });
    // Lo de B se queda, este sigue siendo el recomendado y el de antes no lo recupera.
    expect(await paquete('3 clases')).toMatchObject({ precioCents: antes.precioCents + 30000, recomendado: true });
    expect(await recomendado()).toBe(antes.id);
  });

  it('sin cambios de nadie en medio, «Deshacer» de un cambio y de dejar de venderlo lo regresa todo', async () => {
    const antes = await paquete('12 clases');
    const recomendadoId = await recomendado();
    const guardado = delGuardado(await cambiarPaquete(ctx.db, gerencia, cambio(antes, { precioCents: antes.precioCents + 5000 }), NOW), antes.id);
    const fuera = delGuardado(await ponerALaVenta(ctx.db, gerencia, { id: antes.id, aLaVenta: false, marca: guardado.marca }, NOW), antes.id);
    expect(fuera.aLaVenta).toBe(false);
    const r = await deshacerPaquete(acciones, { antes, marca: fuera.marca, recomendadoId, cambio: true, quitado: true });
    expect(r.ok).toBe(true);
    const ahora = await paquete('12 clases');
    expect(ahora).toMatchObject({ precioCents: antes.precioCents, vigenciaDias: antes.vigenciaDias, recomendado: antes.recomendado, aLaVenta: true });
    expect(ahora.marca).toBe(antes.marca);
  });
});

/*
 * Bloque 6: Términos y Privacidad ya no dejan avisos; quien los tenía aceptados los acepta otra vez al entrar. Quién
 * tiene algo pendiente: las que aceptaron los términos (`textosPendientes`).
 */
describe('textos legales', () => {
  type ConSecciones = Extract<TextoAjuste, { documento: 'terminos' | 'privacidad' }>;
  const documento = async (d: 'terminos' | 'privacidad') =>
    (await leerTextos(ctx.db, gerencia)).documentos.find((x): x is ConSecciones => x.documento === d)!;
  const fondo = (t: ConSecciones, intro: string) => () =>
    guardarTexto(ctx.newDb(), gerencia, { documento: t.documento, tipo: 'fondo', marca: t.marca, contenido: { intro, secciones: t.secciones } }, NOW);
  const pendientesDe = async (id: string) => (await textosPendientes(ctx.db, id)).pendientes.map((p) => p.documento);
  let alumnas: string[];

  beforeAll(async () => {
    alumnas = [await usaLaApp('Términos uno'), await usaLaApp('Términos dos')];
  });
  // Cada caso empieza con los textos de arranque, como `deArranque` con las reglas: no depende de lo que dejó el anterior.
  beforeEach(async () => {
    await ctx.db.delete(setting).where(eq(setting.key, LEGAL_TEXTS_KEY));
    await ctx.db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: DEFAULT_LEGAL_TEXTS });
  });

  it('dos cambios de fondo al mismo documento con la misma marca: uno guarda (versión nueva) y el otro choca', async () => {
    const antes = (await getLegalTexts(ctx.db)).version;
    const t = await documento('terminos');
    const r = await overlap(holdTextos, [fondo(t, 'Primera.'), fondo(t, 'Segunda.')], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toBeInstanceOf(CambioMientrasError);
    const despues = await getLegalTexts(ctx.db);
    expect(despues.version).toBe(HOY);
    expect(despues.version).not.toBe(antes);
    expect(despues.terminos.intro).toBe('Primera.');
    for (const id of alumnas) {
      const p = await textosPendientes(ctx.db, id);
      expect(p.pendientes.map((x) => x.documento)).toEqual(['terminos']);
      expect(p.pendientes[0].partes).toEqual(['Introducción']);
    }
  });

  it('Términos y Privacidad de fondo a la vez: las dos guardan en fila, cada una con su versión, y cada alumna tiene los dos pendientes', async () => {
    const terminos = await documento('terminos');
    const privacidad = await documento('privacidad');
    const r = await overlap(holdTextos, [fondo(terminos, 'Otra vez.'), fondo(privacidad, `${privacidad.intro} Nueva.`)], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const t = await getLegalTexts(ctx.db);
    expect(t.version).toBe(`${HOY}.2`);
    expect(t.fondos.map((f) => [f.documento, f.version])).toEqual([
      ['terminos', HOY],
      ['privacidad', `${HOY}.2`],
    ]);
    for (const id of alumnas) expect(await pendientesDe(id)).toEqual(['terminos', 'privacidad']);
  });

  it.each(['aceptar', 'fondo'] as const)('aceptar mientras se guarda un cambio de fondo (entra primero %s): nunca queda con la versión nueva sin haberla visto', async (primero) => {
    const id = await usaLaApp(`Acepta ${primero}`);
    // Algo pendiente que aceptar: un cambio de fondo de Privacidad antes de empezar.
    const priv = await documento('privacidad');
    await fondo(priv, `${priv.intro} Antes.`)();
    const leida = await textosPendientes(ctx.db, id);
    expect(leida.pendientes.length).toBeGreaterThan(0);
    const t = await documento('terminos');
    const aceptar = () => aceptarTextos(ctx.newDb(), id, { version: leida.version, documentos: leida.pendientes.map((p) => p.documento) }, NOW);
    const cambiar = fondo(t, `Al aceptar ${primero}.`);
    const r = await overlap<unknown>(holdTextos, primero === 'aceptar' ? [aceptar, cambiar] : [cambiar, aceptar], { inOrder: true });
    const [ra, rf] = primero === 'aceptar' ? r : [r[1], r[0]];
    expect(rf.status).toBe('fulfilled');
    const nueva = (await getLegalTexts(ctx.db)).version;
    expect(nueva).not.toBe(leida.version);
    const [s] = await ctx.db.select({ version: student.termsVersion }).from(student).where(eq(student.id, id));
    if (primero === 'aceptar') {
      // Guardó lo que leyó; lo nuevo le queda pendiente.
      expect(ra.status).toBe('fulfilled');
      expect(s.version).toBe(leida.version);
    } else {
      // Esperó el `for share` hasta que el fondo terminó y vio otra versión: no acepta nada.
      expect(motivo(ra)).toBe(MIENTRAS_LO_LEIAS);
      expect(s.version).toBe(TERMS_VERSION);
    }
    expect(s.version).not.toBe(nueva);
    expect((await textosPendientes(ctx.db, id)).pendientes.length).toBeGreaterThan(0);
  });
});

describe('una regla desde una fecha (tarea 2b)', () => {
  // Sábado 12 de diciembre: «Cancela sin perder su clase» sube de 6 a 24 horas desde sus 00:00 de Cancún.
  const DIA = '2026-12-12';
  const CAMBIO = at(DIA, '00:00');
  /** La base es la misma para todo el archivo: cada caso empieza con las reglas de arranque. */
  const deArranque = async () => {
    await ctx.db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await seedBookingRules(ctx.db);
  };
  afterAll(deArranque);
  const marcaDeLa = async (clave: string) => (await leerPoliticas(ctx.db, gerencia, NOW)).grupos.flatMap((x) => x.reglas).find((r) => r.clave === clave)!.marca;
  const version = async () => (await ctx.db.select({ v: setting.version }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0].v;
  /** Una alumna nueva con su paquete y una reserva en una clase nueva. */
  const reservaNueva = async (date: string, time: string) => {
    const id = await makeStudent(ctx.db, `Fecha ${randomUUID().slice(0, 8)}`);
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    const cls = await makeClass(ctx.db, studio, date, time);
    const { bookingId } = await book(ctx.db, alumna(id), { studentId: id, classId: cls }, NOW);
    return { id, cls, bookingId };
  };
  const estado = async (bookingId: string) => (await ctx.db.select({ s: booking.status }).from(booking).where(eq(booking.id, bookingId)))[0].s;
  const cancelar = (r: { id: string; bookingId: string }, expected: 'a_tiempo' | 'tarde', now: Date, db: Db = ctx.db) =>
    cancelBooking(db, alumna(r.id), { studentId: r.id, bookingId: r.bookingId, expected }, now);

  it('dos cambios con la misma marca: el primero queda programado; el segundo choca y recibe lo que quedó', async () => {
    await deArranque();
    const vio = await marcaDeLa('cancelarHoras');
    const r = await overlap<unknown>(
      holdReglas,
      [
        () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: DIA }, NOW),
        () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 12, marca: vio, desde: '2026-12-15' }, NOW),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toMatchObject({ code: 'conflict', actual: { clave: 'cancelarHoras', valor: 6, programado: { valor: 24, desde: DIA } } });
    expect(await getBookingRules(ctx.db)).toMatchObject({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
  });

  // Revisión de calidad de la 2.2, I-1: sin el `for update` de `guardarReglasTx`, el segundo borraría el cambio del primero.
  it('dos reglas distintas a la vez: quedan las dos y la versión sube dos', async () => {
    await deArranque();
    const antes = await version();
    const mp = await marcaDeLa('pausaDiasMax');
    const mr = await marcaDeLa('recordatorioHoras');
    const r = await overlap<unknown>(holdReglas, [
      () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'pausaDiasMax', valor: 20, marca: mp }, NOW),
      () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'recordatorioHoras', valor: 8, marca: mr }, NOW),
    ]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await getBookingRules(ctx.db)).toMatchObject({ pausaDiasMax: 20, recordatorioHoras: 8 });
    expect(await version()).toBe(antes + 2);
  });

  it('la misma regla sin fecha, dos valores con la misma marca: una guarda y la otra choca con lo que quedó', async () => {
    await deArranque();
    const mp = await marcaDeLa('pausaDiasMax');
    const r = await overlap<unknown>(
      holdReglas,
      [
        () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'pausaDiasMax', valor: 20, marca: mp }, NOW),
        () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'pausaDiasMax', valor: 30, marca: mp }, NOW),
      ],
      { inOrder: true },
    );
    expect(r[0].status).toBe('fulfilled');
    expect(reason(r[1])).toBeInstanceOf(CambioMientrasError);
    expect(reason(r[1])).toMatchObject({ code: 'conflict', actual: { clave: 'pausaDiasMax', valor: 20 } });
    expect((await getBookingRules(ctx.db)).pausaDiasMax).toBe(20);
  });

  // También lo pidió la revisión del rebase: en Postgres real, `guardarAbreDias` (ya por `guardarReglasTx`) conserva `valeDesde`.
  it.each(['fecha', 'otras'] as const)('el cambio con fecha, otra regla y los días que ven, a la vez (entra primero %s): todo queda', async (primero) => {
    await deArranque();
    const mc = await marcaDeLa('cancelarHoras');
    const mp = await marcaDeLa('pausaDiasMax');
    const fecha = () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: mc, desde: DIA }, NOW);
    const pausa = () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'pausaDiasMax', valor: 20, marca: mp }, NOW);
    const dias = () => guardarAbreDias(ctx.newDb(), gerencia, { abreDias: 10, marca: marcaDe(7) }, NOW);
    const r = await overlap<unknown>(holdReglas, primero === 'fecha' ? [fecha, pausa, dias] : [dias, pausa, fecha], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect(await getBookingRules(ctx.db)).toMatchObject({ cancelarHoras: 24, pausaDiasMax: 20, abreDias: 10, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
  });

  it('justo en el cambio de día de Cancún: la ventana cuenta la clase de las 06:00 y no la de las 05:59; cancelar a las 23:59:59.999 es a tiempo y a las 00:00 ya no', async () => {
    await deArranque();
    const vista = () => vistaPreviaRegla(ctx.db, gerencia, { clave: 'cancelarHoras', valor: 24, desde: DIA }, NOW);
    const antes = await vista();
    const seis = await reservaNueva(DIA, '06:00'); // su límite con 6 horas cae justo a las 00:00 del cambio: pierde tiempo
    await reservaNueva(DIA, '05:59'); // el suyo, a las 23:59 del día anterior: no
    expect(await vista()).toMatchObject({ reservas: antes.reservas + 1, alumnas: antes.alumnas + 1 });
    await cambiarRegla(ctx.db, gerencia, { clave: 'cancelarHoras', valor: 24, marca: await marcaDeLa('cancelarHoras'), desde: DIA }, NOW);
    const diez = await reservaNueva(DIA, '10:00');
    expect(await cancelar(seis, 'a_tiempo', new Date(CAMBIO.getTime() - 1))).toEqual({ kind: 'a_tiempo' });
    expect(await estado(seis.bookingId)).toBe('cancelada');
    await expect(cancelar(diez, 'a_tiempo', CAMBIO)).rejects.toBeInstanceOf(CancelChangedError);
    expect(await estado(diez.bookingId)).toBe('reservada');
    expect(await cancelar(diez, 'tarde', CAMBIO)).toEqual({ kind: 'tarde' });
    expect(await estado(diez.bookingId)).toBe('cancelada_tarde');
  });

  it('una cancelación que ya leyó la regla espera la clase mientras la regla sube «desde hoy»: decide entera con la que leyó', async () => {
    await deArranque();
    // Mañana a las 18:00; se cancela a las 08:00 (faltan 10 horas): a tiempo con 6, tarde con 24.
    const r = await reservaNueva('2026-12-10', '18:00');
    const cuando = at('2026-12-10', '08:00');
    const vio = await marcaDeLa('cancelarHoras');
    // A mano y no con `overlap`: el cambio de regla no espera la clase, y `overlap` pide que todas esperen un candado.
    let soltar!: () => void;
    const puerta = new Promise<void>((ok) => (soltar = ok));
    let tomada!: () => void;
    const tomando = new Promise<void>((ok) => (tomada = ok));
    const dueno = ctx.newDb().transaction(async (tx) => {
      await holdClass(r.cls)(tx);
      tomada();
      await puerta;
    });
    await tomando;
    const cancelacion = cancelar(r, 'a_tiempo', cuando, ctx.newDb()).then(
      (v) => ({ ok: true as const, v }),
      (err: unknown) => ({ ok: false as const, err }),
    );
    // Si algo falla antes de soltar, la clase se suelta igual: si no, cerrar las conexiones esperaría hasta el tiempo límite.
    try {
      await lockWaiters(1); // ya leyó las reglas (6 horas) y espera el candado de la clase
      await cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: HOY }, NOW);
    } finally {
      soltar();
      await dueno;
    }
    expect(await cancelacion).toEqual({ ok: true, v: { kind: 'a_tiempo' } });
    expect(await estado(r.bookingId)).toBe('cancelada');
    // Otra igual, después del cambio: ya es tarde y, con «a tiempo» en pantalla, avisa sin cancelar.
    const otra = await reservaNueva('2026-12-10', '17:00'); // otra hora: dos clases no empiezan a la vez
    await expect(cancelar(otra, 'a_tiempo', cuando)).rejects.toBeInstanceOf(CancelChangedError);
    expect(await estado(otra.bookingId)).toBe('reservada');
  });
});

/*
 * «Avisar a las alumnas» (tarea 2b, parte B) contra otro guardado de la misma regla. `avisoQueToca` decide por la última
 * entrada `politica.cambiar` o `politica.avisar` de la bitácora; las dos se escriben con `horaReal` (re-revisión, R-1),
 * así que su orden es el del candado de la fila de reglas y no el de cuándo empezó cada transacción.
 */
describe('avisar un cambio de regla mientras se guarda otro (tarea 2b, R-1)', () => {
  const DIA = '2026-12-12';
  const marcaDeLa = async () => (await leerPoliticas(ctx.db, gerencia, NOW)).grupos.flatMap((x) => x.reglas).find((r) => r.clave === 'cancelarHoras')!.marca;
  let vuelta = 0;
  /**
   * Reglas de arranque, alumnas que usan la app y un cambio con fecha guardado: lo que se va a avisar. Cada caso empieza
   * en otra versión de las reglas: la clave del aviso la lleva, y repetir una versión ya avisada no mandaría nada.
   */
  const conUnCambio = async () => {
    await ctx.db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await seedBookingRules(ctx.db);
    await ctx.db.update(setting).set({ version: 1000 * ++vuelta }).where(eq(setting.key, BOOKING_RULES_KEY));
    await usaLaApp(`Avisos ${randomUUID().slice(0, 8)}`);
    const n = await cuantasUsanLaApp(ctx.db);
    const g = await cambiarRegla(ctx.db, gerencia, { clave: 'cancelarHoras', valor: 24, marca: await marcaDeLa(), desde: DIA }, NOW);
    expect(g.aviso).toEqual({ tipo: 'cambia', alumnas: n });
    return { n, marca: g.regla.marca };
  };
  afterAll(async () => {
    await ctx.db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await seedBookingRules(ctx.db);
  });

  it('un cambio que empezó antes y tomó la fila después del aviso: la hoja sí ofrece avisar lo nuevo, y avisarlo llega', async () => {
    const { n, marca } = await conUnCambio();
    // La transacción del cambio empieza y se detiene antes de tocar la fila. Ya empezó: su `now()`, que sería la hora de
    // `politica.cambiar` sin `horaReal`, queda fijo desde el `BEGIN` y antes que la del aviso.
    let seguir!: () => void;
    const puerta = new Promise<void>((ok) => (seguir = ok));
    let empezo!: () => void;
    const empezando = new Promise<void>((ok) => (empezo = ok));
    const real = ctx.newDb();
    const temprano = new Proxy(real, {
      get(t, p, rcv) {
        if (p !== 'transaction') return Reflect.get(t, p, rcv);
        const transaction: Db['transaction'] = (fn, cfg) =>
          t.transaction(async (tx) => {
            empezo();
            await puerta;
            return fn(tx);
          }, cfg);
        return transaction;
      },
    });
    const nuevo = cambiarRegla(temprano, gerencia, { clave: 'cancelarHoras', valor: 30, marca, desde: DIA }, NOW);
    // Si el caso falla antes del `await nuevo` de abajo, su rechazo no queda suelto; ese `await` sigue recibiendo el error.
    nuevo.catch(() => undefined);
    let limite: ReturnType<typeof setTimeout> | undefined;
    // Si algo falla antes de abrir la puerta, se abre igual: la transacción del cambio no se queda colgada.
    try {
      await Promise.race([
        empezando,
        new Promise((_, no) => {
          limite = setTimeout(() => no(new Error('cambiarRegla ya no abre su transacción con db.transaction')), 10_000);
        }),
      ]);
      // El aviso del cambio anterior toma la fila primero y escribe `politica.avisar`.
      expect(await avisarCambioRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', marca }, NOW)).toEqual({ avisadas: n });
    } finally {
      clearTimeout(limite);
      seguir();
    }
    const g = await nuevo;
    expect(g.cambio).toBe(true);
    // Sin `horaReal`, el `politica.cambiar` quedaría con la hora en que empezó (antes del aviso) y esto sería null.
    expect(g.aviso).toEqual({ tipo: 'cambia', alumnas: n });
    expect(await avisarCambioRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', marca: g.regla.marca }, NOW)).toEqual({ avisadas: n });
  });

  it.each(['avisar', 'cambiar'] as const)('avisar y otro cambio de la regla en fila (entra primero %s)', async (primero) => {
    const { n, marca } = await conUnCambio();
    const avisar = () => avisarCambioRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', marca }, NOW);
    const cambiar = () => cambiarRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', valor: 30, marca, desde: DIA }, NOW);
    const r = await overlap<unknown>(holdReglas, primero === 'avisar' ? [avisar, cambiar] : [cambiar, avisar], { inOrder: true });
    const [ra, rc] = primero === 'avisar' ? r : [r[1], r[0]];
    expect(rc.status).toBe('fulfilled');
    const g = (rc as PromiseFulfilledResult<Awaited<ReturnType<typeof cambiarRegla>>>).value;
    // El cambio nuevo siempre queda con su aviso por mandar.
    expect(g.aviso).toEqual({ tipo: 'cambia', alumnas: n });
    if (primero === 'avisar') {
      expect(ra).toEqual({ status: 'fulfilled', value: { avisadas: n } });
    } else {
      // Avisaba de lo que vio, que ya cambió: choca con lo de ahora y no manda nada.
      expect(reason(ra)).toBeInstanceOf(CambioMientrasError);
    }
    expect(await avisarCambioRegla(ctx.db, gerencia, { clave: 'cancelarHoras', marca: g.regla.marca }, NOW)).toEqual({ avisadas: n });
  });

  it('dos «Avisar» del mismo cambio a la vez: les llega una vez y el segundo da 0', async () => {
    const { n, marca } = await conUnCambio();
    const avisar = () => avisarCambioRegla(ctx.newDb(), gerencia, { clave: 'cancelarHoras', marca }, NOW);
    const r = await overlap(holdReglas, [avisar, avisar], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value : x.reason))).toEqual([{ avisadas: n }, { avisadas: 0 }]);
  });
});
