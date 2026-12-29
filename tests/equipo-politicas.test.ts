import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, setting } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { inBookingTx } from '@/lib/booking/core';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, bookingRulesSchema, getBookingRules, guardarReglasTx } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as politicas from '@/lib/equipo/politicas';
import { ABRE_DIAS_EN_HORARIO, type LecturaPoliticas } from '@/lib/equipo/politicas';
import { at } from './helpers/booking';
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
const leerPoliticas = red(politicas.leerPoliticas);
const cambiarRegla = red(politicas.cambiarRegla);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

const regla = (l: LecturaPoliticas, clave: string) => l.grupos.flatMap((x) => x.reglas).find((r) => r.clave === clave)!;
const marca = async (clave: string) => regla(await leerPoliticas(db, g, NOW), clave).marca;
const fila = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0];
const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'politica')).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);

describe('leer las políticas', () => {
  it('por grupos, como el dibujo, sin abreDias; cada regla con su tipo y sus límites del esquema; Recepción lee; la coach no', async () => {
    const l = await leerPoliticas(db, g, NOW);
    expect(l.puedeCambiar).toBe(true);
    const conSeguimiento = 'sinVenirDias' in bookingRulesSchema.shape;
    expect(l.grupos.map((x) => x.id)).toEqual(['reservar', 'cancelar', 'espera', 'ilimitado', 'pausas', 'avisos', 'camino', 'equipo', ...(conSeguimiento ? ['seguimiento'] : [])]);
    // Toda regla del esquema sale en un grupo, menos la de los días que ven las alumnas (va en el horario) y el lugar
    // apartado mientras paga (spec del dinero §8): su renglón en Políticas llega con el dibujo del 3b.
    const todas = l.grupos.flatMap((x) => x.reglas);
    expect(todas.map((r) => r.clave).sort()).toEqual(Object.keys(bookingRulesSchema.shape).filter((k) => !['abreDias', 'valeDesde', 'minutosApartado'].includes(k)).sort());
    expect(todas).toHaveLength(conSeguimiento ? 19 : 16);
    expect(regla(l, 'cancelarHoras')).toMatchObject({ titulo: 'Cancela sin perder su clase', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor: 6 });
    expect(regla(l, 'cierraMinutos')).toMatchObject({ tipo: 'numero', unidad: 'minutos', min: 0, max: 240, valor: 0 });
    expect(regla(l, 'ilimitadoPorDia')).toMatchObject({ tipo: 'numero', unidad: 'clases', min: 1, max: 5, valor: 1 });
    expect(regla(l, 'pausaDiasMax')).toMatchObject({ tipo: 'numero', unidad: 'días', min: 1, max: 90, valor: 15 });
    expect(l.grupos.at(-1)!.reglas.map((r) => r.clave)).toEqual(['sinVenirDias', 'nuevaDias', 'renuevaDias']);
    expect(regla(l, 'renuevaDias')).toMatchObject({ titulo: 'Renovación', tipo: 'numero', unidad: 'días', min: 7, max: 90, valor: 30, conFecha: false });
    expect(regla(l, 'esperaSinTurnos')).toMatchObject({ tipo: 'interruptor', valor: false });
    expect(regla(l, 'ilimitadoTardeGastaDia')).toMatchObject({ tipo: 'interruptor', valor: true });
    expect(regla(l, 'metas')).toMatchObject({ tipo: 'metas', valor: [1, 10, 25, 50, 75, 100] });
    // Cada número dice su unidad.
    for (const r of todas) if (r.tipo === 'numero') expect(['minutos', 'horas', 'días', 'clases']).toContain(r.unidad);
    const r = await leerPoliticas(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(r.puedeCambiar).toBe(false);
    expect(r.grupos).toEqual(l.grupos);
    await expect(leerPoliticas(db, await makeEquipo(db, 'coach'), NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('cambiar un número', () => {
  it('se guarda, sube la versión, queda en la bitácora y dice qué textos legales lo mencionan con otro número', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: await marca('cancelarHoras'), desde: '2026-12-08' }, NOW);
    expect(r).toMatchObject({ regla: { clave: 'cancelarHoras', valor: 8 }, antes: 6, cambio: true });
    expect(r.enTextos).toEqual([
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' },
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' },
    ]);
    expect((await getBookingRules(db)).cancelarHoras).toBe(8);
    const f1 = await fila();
    expect(f1.updatedBy).toBe(g.id);
    const l = await cambiarRegla(db, g, { clave: 'llegaMinutosAntes', valor: 15, marca: await marca('llegaMinutosAntes') }, NOW);
    expect(l.enTextos).toEqual([{ documento: 'terminos', seccion: 'Reservaciones', dice: 'llega 10 minutos antes' }]);
    expect((await fila()).version).toBe(f1.version + 1);
    const p = await cambiarRegla(db, g, { clave: 'pocasClases', valor: 1, marca: await marca('pocasClases') }, NOW);
    expect(p.enTextos).toEqual([]);
    expect(await bitacora()).toEqual([
      'Cambió «Cancela sin perder su clase»: de 6 a 8 horas',
      'Cambió «Le pedimos llegar»: de 10 a 15 minutos',
      'Cambió «Avisarle que le quedan pocas»: de 2 a 1 clase',
    ]);
    for (const s of await bitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });

  it('fuera de sus límites, con decimales o sin número no se guarda; abreDias se cambia en el horario; una regla que no existe', async () => {
    const m = await marca('cancelarHoras');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 73, marca: m }, NOW)).rejects.toMatchObject({ message: 'Va de 0 a 72 horas.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: -1, marca: m }, NOW)).rejects.toThrow('Va de 0 a 72 horas.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6.5, marca: m }, NOW)).rejects.toThrow('Va de 0 a 72 horas.');
    await expect(cambiarRegla(db, g, { clave: 'esperaMinutosOferta', valor: 4, marca: await marca('esperaMinutosOferta') }, NOW)).rejects.toThrow('Va de 5 a 240 minutos.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: '8', marca: m }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: undefined, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: Number.NaN, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'abreDias', valor: 10, marca: m }, NOW)).rejects.toMatchObject({ message: ABRE_DIAS_EN_HORARIO, field: 'clave' });
    await expect(cambiarRegla(db, g, { clave: 'renuevaDias', valor: 91, marca: await marca('renuevaDias') }, NOW)).rejects.toThrow('Va de 7 a 90 días.');
    await expect(cambiarRegla(db, g, { clave: 'noExiste', valor: 1, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarRegla(db, g, { clave: 'constructor', valor: 1, marca: m }, NOW)).rejects.toThrow('Revisa los datos.');
    // Nada llegó a la base: ni la fila se creó.
    expect(await fila()).toBeUndefined();
  });

  it('«Renovación» se guarda y se deshace como «Sin venir»: lo de antes, con la marca nueva; sin aviso ni textos', async () => {
    for (const clave of ['sinVenirDias', 'renuevaDias']) {
      const r = await cambiarRegla(db, g, { clave, valor: 45, marca: await marca(clave) }, NOW);
      expect(r).toMatchObject({ regla: { clave, valor: 45 }, antes: 30, cambio: true, enTextos: [], aviso: null });
      const d = await cambiarRegla(db, g, { clave, valor: r.antes, marca: r.regla.marca }, NOW);
      expect(d).toMatchObject({ regla: { clave, valor: 30 }, antes: 45, cambio: true, enTextos: [], aviso: null });
    }
    expect(await getBookingRules(db)).toMatchObject({ sinVenirDias: 30, renuevaDias: 30 });
    expect((await bitacora()).slice(-2)).toEqual(['Cambió «Renovación»: de 30 a 45 días', 'Cambió «Renovación»: de 45 a 30 días']);
  });

  it('Recepción y la coach no cambian nada', async () => {
    const m = await marca('cancelarHoras');
    for (const rol of ['recepcion', 'coach'] as const) {
      await expect(cambiarRegla(db, await makeEquipo(db, rol), { clave: 'cancelarHoras', valor: 8, marca: m }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await getBookingRules(db)).cancelarHoras).toBe(6);
  });

  it('la marca: quien la tenía abierta choca y recibe lo nuevo; otra regla no choca; el mismo valor no escribe', async () => {
    const l = await leerPoliticas(db, g, NOW);
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: regla(l, 'cancelarHoras').marca, desde: '2026-12-08' }, NOW);
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 10, marca: regla(l, 'cancelarHoras').marca }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: 'cancelarHoras', valor: 8 },
    });
    // Otra regla, con lo que se leyó antes: es otra pieza, no choca.
    await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: regla(l, 'pausaDiasMax').marca }, NOW);
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 8, pausaDiasMax: 20 });
    const antes = await fila();
    const igual = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: await marca('cancelarHoras') }, NOW);
    expect(igual.cambio).toBe(false);
    expect((await fila()).version).toBe(antes.version);
    // Con la marca vieja pero el valor que ya quedó, no choca: ya está como lo quería (como `guardarAbreDias`).
    const viejaIgual = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: regla(l, 'cancelarHoras').marca }, NOW);
    expect(viejaIgual).toMatchObject({ cambio: false, regla: { clave: 'cancelarHoras', valor: 8 } });
    expect((await fila()).version).toBe(antes.version);
    expect(await bitacora()).toHaveLength(2);
  });
});

describe('interruptores y metas', () => {
  it('un interruptor cambia al momento; su «Deshacer» es volverlo a cambiar con la marca nueva', async () => {
    const m0 = await marca('esperaSinTurnos');
    const r1 = await cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: true, marca: m0 }, NOW);
    expect(r1).toMatchObject({ regla: { tipo: 'interruptor', valor: true }, antes: false, enTextos: [] });
    expect((await getBookingRules(db)).esperaSinTurnos).toBe(true);
    // «Deshacer» con la marca de antes choca: ya cambió.
    await expect(cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: false, marca: m0 }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    const r2 = await cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: false, marca: r1.regla.marca }, NOW);
    expect(r2.regla.valor).toBe(false);
    await expect(cambiarRegla(db, g, { clave: 'esperaSinTurnos', valor: 'true', marca: r2.regla.marca }, NOW)).rejects.toThrow('Revisa los datos.');
    expect(await bitacora()).toEqual(['Encendió «Sin turnos: es de quien lo tome»', 'Apagó «Sin turnos: es de quien lo tome»']);
  });

  it('las metas se guardan como lista, de menor a mayor y sin repetir; de 1 a 12, cada una de 1 a 10,000', async () => {
    const m = await marca('metas');
    const r = await cambiarRegla(db, g, { clave: 'metas', valor: [100, 5, 1, 5], marca: m }, NOW);
    expect(r.regla).toMatchObject({ tipo: 'metas', valor: [1, 5, 100] });
    expect((await getBookingRules(db)).metas).toEqual([1, 5, 100]);
    const m2 = r.regla.marca;
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [], marca: m2 }, NOW)).rejects.toMatchObject({ message: 'Elige de 1 a 12 metas.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: Array.from({ length: 13 }, (_, i) => i + 1), marca: m2 }, NOW)).rejects.toThrow('Elige de 1 a 12 metas.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [0, 5], marca: m2 }, NOW)).rejects.toThrow('Cada meta es un número de clases, de 1 a 10,000.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [2.5], marca: m2 }, NOW)).rejects.toThrow('Cada meta es un número de clases, de 1 a 10,000.');
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: 'x', marca: m2 }, NOW)).rejects.toThrow('Revisa los datos.');
    // Cada meta tiene tope: una imposible no se guarda.
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [1, 1e15], marca: m2 }, NOW)).rejects.toMatchObject({ message: 'Cada meta es un número de clases, de 1 a 10,000.', field: 'valor' });
    await expect(cambiarRegla(db, g, { clave: 'metas', valor: [10001], marca: m2 }, NOW)).rejects.toThrow('Cada meta es un número de clases, de 1 a 10,000.');
    expect(await bitacora()).toEqual(['Cambió «Las metas que se festejan»: 1, 5 y 100']);
    // Las 12 se cuentan sin las repetidas: 13 números con uno repetido son 12 metas.
    const doce = await cambiarRegla(db, g, { clave: 'metas', valor: [...Array.from({ length: 11 }, (_, i) => i + 1), 10000, 10000], marca: m2 }, NOW);
    expect(doce.regla.valor).toEqual([...Array.from({ length: 11 }, (_, i) => i + 1), 10000]);
  });
});

describe('el guardado de las reglas', () => {
  it('sin fila, la primera vez la crea con las de arranque y lo cambiado; sin cambio no escribe; lo que no pasa el esquema no se guarda', async () => {
    const r = await inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => ({ cancelarHoras: 9 })));
    expect(r.cambio).toBe(true);
    expect((await fila()).value).toEqual({ ...DEFAULT_BOOKING_RULES, cancelarHoras: 9 });
    const v = (await fila()).version;
    expect((await inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => null))).cambio).toBe(false);
    expect((await fila()).version).toBe(v);
    await expect(inBookingTx(db, (tx) => guardarReglasTx(tx, g.id, NOW, () => ({ cancelarHoras: 999 })))).rejects.toThrow('Revisa los datos.');
    expect((await getBookingRules(db)).cancelarHoras).toBe(9);
  });

  it('una fila con un campo roto: se lee con su valor de arranque (y se anota) y se arregla al guardar otra regla', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 'x', pausaDiasMax: 30 } });
      const l = await leerPoliticas(db, g, NOW);
      expect(regla(l, 'cancelarHoras').valor).toBe(6);
      expect(regla(l, 'pausaDiasMax').valor).toBe(30);
      expect(log).toHaveBeenCalled();
      await cambiarRegla(db, g, { clave: 'pocasClases', valor: 3, marca: regla(l, 'pocasClases').marca }, NOW);
      const guardado = (await fila()).value;
      expect(bookingRulesSchema.safeParse(guardado).success).toBe(true);
      expect(guardado).toMatchObject({ cancelarHoras: 6, pausaDiasMax: 30, pocasClases: 3 });
    } finally {
      log.mockRestore();
    }
  });
});
