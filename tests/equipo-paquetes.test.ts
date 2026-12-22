import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, creditMovement, packageType, sale, saleLine, setting, student, studentPackage } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { loadPlans, trialPrice } from '@/lib/alumna/precios';
import { SEED_PACKAGE_TYPES } from '@/lib/booking/seed-data';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as paquetes from '@/lib/equipo/paquetes';
import { MUESTRA_NO_RECOMENDADA, MUESTRA_NO_SE_ELIMINA, MUESTRA_UNA_CLASE, NOMBRE_LARGO, NOMBRE_REPETIDO, NOMBRE_REPETIDO_FUERA, NO_PAQUETE, SIN_PRECIO, TOPE_A_LA_VENTA, type LecturaPaquetes, type PaqueteAjuste } from '@/lib/equipo/paquetes';
import { VENDIDO_MIENTRAS, deshacerPaquete } from '@/lib/panel/ajustes/paquetes';
import { PAQUETE_CAMBIO, PRECIO_CAMBIO, paqueteSchema, venderPaquete, type PaqueteAVender } from '@/lib/equipo/ventas';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general: todo mensaje que sale de los servicios de este archivo se revisa («No tienes permiso…» queda fuera: es
// el de siempre del panel y sale antes, del permiso).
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
const leerPaquetes = red(paquetes.leerPaquetes);
const crearPaquete = red(paquetes.crearPaquete);
const cambiarPaquete = red(paquetes.cambiarPaquete);
const ponerALaVenta = red(paquetes.ponerALaVenta);
const eliminarPaquete = red(paquetes.eliminarPaquete);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

let db: Db;
let g: Equipo;
let r: Equipo;
const NOW = at('2026-12-08', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  // Muestra (1), 12 clases (2, el recomendado), 3 clases (3) e Ilimitado (4).
  await makeStudio(db);
  g = await makeEquipo(db, 'duena');
  r = await makeEquipo(db, 'recepcion');
});

const de = (l: LecturaPaquetes, nombre: string) => l.paquetes.find((p) => p.nombre === nombre)!;
/** Lo que manda la hoja al guardar: todo lo que enseña, con la marca que leyó. */
const hoja = (p: PaqueteAjuste) => ({
  id: p.id, marca: p.marca, nombre: p.nombre, subtitulo: p.subtitulo, precioCents: p.precioCents, clases: p.clases, vigenciaDias: p.vigenciaDias, recomendado: p.recomendado,
});
const NUEVO = { nombre: 'Promo', subtitulo: '', precioCents: 100000, clases: 5, vigenciaDias: 30, recomendado: false };
const vender = async (e: Equipo, studentId: string, typeKey: string, precio: number) =>
  venderPaquete(db, e, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(db, typeKey), pago: { cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] } }, NOW);
// Cada guardado es su propia transacción: `created_at` (la hora de la base) las ordena.
const bitacora = async (action: string) => (await db.select().from(auditLog).where(eq(auditLog.action, action)).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);
/** Lo que esta tarea escribe en la bitácora (la venta escribe lo suyo, con el nombre de la alumna: no es de aquí). */
const todaLaBitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'paquete'))).map((a) => a.summary);

describe('leer los paquetes', () => {
  it('Gerencia los ve todos en su orden, con su marca y cuántas alumnas lo tienen; Recepción los ve sin cambiar; la coach no', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '12', 210000);
    const l = await leerPaquetes(db, g, NOW);
    expect(l.puedeCambiar).toBe(true);
    expect(l.paquetes.map((p) => [p.nombre, p.orden])).toEqual([['Clase muestra', 1], ['12 clases', 2], ['3 clases', 3], ['Ilimitado', 4]]);
    expect(de(l, '12 clases')).toMatchObject({ precioCents: 210000, clases: 12, vigenciaDias: 30, recomendado: true, muestra: false, aLaVenta: true, alumnas: 1 });
    expect(de(l, 'Clase muestra')).toMatchObject({ muestra: true, clases: 1, alumnas: 0 });
    expect(de(l, 'Ilimitado').clases).toBeNull();
    expect(new Set(l.paquetes.map((p) => p.marca)).size).toBe(4);
    const lr = await leerPaquetes(db, r, NOW);
    expect(lr.puedeCambiar).toBe(false);
    expect(lr.paquetes).toEqual(l.paquetes);
    await expect(leerPaquetes(db, await makeEquipo(db, 'coach'), NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('crear un paquete', () => {
  it('se vende al momento, al final de la lista, con la llave que pone el servidor', async () => {
    const l = await crearPaquete(db, g, { nombre: ' 10 clases ', subtitulo: 'Solo este mes', precioCents: 180000, clases: 10, vigenciaDias: 45, recomendado: false }, NOW);
    expect(l.paquetes.find((p) => p.id === l.id)).toMatchObject({
      nombre: '10 clases', subtitulo: 'Solo este mes', precioCents: 180000, clases: 10, vigenciaDias: 45, recomendado: false, muestra: false, aLaVenta: true, orden: 5, alumnas: 0,
    });
    expect((await loadPlans(db, { trial: true })).map((p) => p.name)).toContain('10 clases');
    const [t] = await db.select().from(packageType).where(eq(packageType.id, l.id));
    expect(t.key.length).toBeGreaterThan(0);
    expect(t.key.length).toBeLessThanOrEqual(40);
    // Se vende con su llave, como los de la carga.
    const ana = await makeStudent(db, 'Ana');
    expect(await vender(r, ana, t.key, 180000)).toMatchObject({ name: '10 clases', classes: 10, totalCents: 180000 });
    expect(await bitacora('paquete.crear')).toEqual(['Creó el paquete 10 clases · $1,800']);
  });

  it('no cuesta $0 (se da como cortesía), va en pesos enteros y dentro de sus límites; el nombre no se repite; Ilimitado va sin clases', async () => {
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 0 }, NOW)).rejects.toMatchObject({ message: SIN_PRECIO, field: 'precioCents' });
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 100050 }, NOW)).rejects.toThrow('El precio va en pesos, sin centavos.');
    await expect(crearPaquete(db, g, { ...NUEVO, precioCents: 10_000_000 }, NOW)).rejects.toThrow('El precio va de $1 a $99,999.');
    await expect(crearPaquete(db, g, { ...NUEVO, clases: 0 }, NOW)).rejects.toMatchObject({ field: 'clases' });
    await expect(crearPaquete(db, g, { ...NUEVO, clases: 201 }, NOW)).rejects.toMatchObject({ field: 'clases' });
    await expect(crearPaquete(db, g, { ...NUEVO, vigenciaDias: 0 }, NOW)).rejects.toMatchObject({ field: 'vigenciaDias' });
    await expect(crearPaquete(db, g, { ...NUEVO, vigenciaDias: 366 }, NOW)).rejects.toMatchObject({ field: 'vigenciaDias' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: '   ' }, NOW)).rejects.toMatchObject({ message: 'Escribe el nombre del paquete.', field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'x'.repeat(41) }, NOW)).rejects.toMatchObject({ field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, subtitulo: 'x'.repeat(81) }, NOW)).rejects.toMatchObject({ field: 'subtitulo' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: '12 CLASES' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'Pro\u0000mo' }, NOW)).rejects.toThrow('Revisa los datos.');
    const l = await crearPaquete(db, g, { ...NUEVO, precioCents: 100, clases: null }, NOW);
    expect(l.paquetes.find((p) => p.id === l.id)).toMatchObject({ precioCents: 100, clases: null });
    expect(await db.select().from(packageType)).toHaveLength(5);
  });

  it('el nombre no se repite aunque cambien los acentos (compuestos o no), las mayúsculas o los espacios; se guarda ya junto', async () => {
    const clasica = 'Cl\u00e1sica'; // «á» de un solo carácter
    const otraClasica = 'Cla\u0301sica'; // «a» más el acento suelto: se ve igual
    expect(otraClasica).not.toBe(clasica);
    const l = await crearPaquete(db, g, { ...NUEVO, nombre: clasica }, NOW);
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: otraClasica }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'CL\u00c1SICA' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'CLA\u0301SICA' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    await expect(cambiarPaquete(db, g, { ...hoja(de(l, '12 clases')), nombre: otraClasica }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    // Guardado en su forma de un solo carácter y con los espacios juntos.
    const l2 = await crearPaquete(db, g, { ...NUEVO, nombre: ' Man\u0303ana   fit ' }, NOW);
    expect(l2.paquetes.find((p) => p.id === l2.id)!.nombre).toBe('Ma\u00f1ana fit');
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'ma\u00f1ana  FIT' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO, field: 'nombre' });
    // El suyo, con otras mayúsculas o en la otra forma del acento, sí.
    const mia = l.paquetes.find((p) => p.id === l.id)!;
    expect(de(await cambiarPaquete(db, g, { ...hoja(mia), nombre: 'CLA\u0301SICA' }, NOW), 'CL\u00c1SICA').id).toBe(mia.id);
  });

  it('si el del mismo nombre ya no se vende, lo dice', async () => {
    const l = await leerPaquetes(db, g, NOW);
    const tres = de(l, '3 clases');
    await ponerALaVenta(db, g, { id: tres.id, aLaVenta: false, marca: tres.marca }, NOW);
    expect(NOMBRE_REPETIDO_FUERA).toBe('Ya hay un paquete con ese nombre (no se está vendiendo).');
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: '3 Clases' }, NOW)).rejects.toMatchObject({ message: NOMBRE_REPETIDO_FUERA, field: 'nombre' });
  });

  it('Recepción y la coach no crean, no cambian y no dejan de vender', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    for (const rol of ['recepcion', 'coach'] as const) {
      const e = await makeEquipo(db, rol);
      await expect(crearPaquete(db, e, NUEVO, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cambiarPaquete(db, e, { ...hoja(p), precioCents: 100 }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(ponerALaVenta(db, e, { id: p.id, aLaVenta: false, marca: p.marca }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(de(await leerPaquetes(db, g, NOW), '12 clases')).toEqual(p);
  });
});

describe('cambiar un paquete', () => {
  it('precio, clases y vigencia no tocan lo ya comprado; quien cobraba con el precio de antes recibe el aviso', async () => {
    const ana = await makeStudent(db, 'Ana');
    const venta = await vender(r, ana, '12', 210000);
    const [antes] = await db.select().from(studentPackage).where(eq(studentPackage.id, venta.packageId));
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    const l = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 230000, clases: 14, vigenciaDias: 45 }, NOW);
    expect(de(l, '12 clases')).toMatchObject({ precioCents: 230000, clases: 14, vigenciaDias: 45, alumnas: 1 });
    // Lo de Ana sigue igual: su paquete y su venta.
    const [despues] = await db.select().from(studentPackage).where(eq(studentPackage.id, venta.packageId));
    expect(despues).toEqual(antes);
    const [s] = await db.select().from(sale).where(eq(sale.id, venta.ventaId));
    expect(s).toMatchObject({ totalCents: 210000, listTotalCents: 210000 });
    // Recepción tenía abierta «Vender paquete» con $2,100: el aviso de precio cambiado de la 1c.
    const bea = await makeStudent(db, 'Bea');
    await expect(vender(r, bea, '12', 210000)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await vender(r, bea, '12', 230000)).toMatchObject({ classes: 14, totalCents: 230000 });
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió 12 clases: el precio de $2,100 a $2,300, las clases de 12 a 14 y la vigencia de 30 a 45 días']);
  });

  it('quien vendía o regalaba lo de antes (mismas $2,100, otras clases o vigencia) recibe PAQUETE_CAMBIO; sin «vio» ya no se vende', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '12 clases');
    await cambiarPaquete(db, g, { ...hoja(p), clases: 10 }, NOW);
    const ana = await makeStudent(db, 'Ana');
    const conVio = (vio: { clases: number | null; vigenciaDias: number }, pago: PaqueteAVender['pago']) =>
      venderPaquete(db, r, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio, pago }, NOW);
    const efectivo = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };
    await expect(conVio({ clases: 12, vigenciaDias: 30 }, efectivo)).rejects.toThrow(PAQUETE_CAMBIO);
    await expect(venderPaquete(db, g, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: { clases: 12, vigenciaDias: 30 }, pago: { cortesia: true } }, NOW)).rejects.toThrow(PAQUETE_CAMBIO);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toEqual([]);
    expect(await conVio({ clases: 10, vigenciaDias: 30 }, efectivo)).toMatchObject({ classes: 10, totalCents: 210000 });
    // Sin `vio` ya no se vende (plan de Ajustes, C4): la hoja siempre manda lo que enseñó.
    expect(paqueteSchema.safeParse({ ventaId: randomUUID(), typeKey: '12', pago: efectivo }).success).toBe(false);
  });

  it('el renglón de apoyo que no llega se queda como estaba; vacío, se borra', async () => {
    const l = await crearPaquete(db, g, { ...NUEVO, subtitulo: 'Solo este mes' }, NOW);
    const promo = l.paquetes.find((p) => p.id === l.id)!;
    const { subtitulo, ...sinSubtitulo } = hoja(promo);
    expect(subtitulo).toBe('Solo este mes');
    const l2 = await cambiarPaquete(db, g, { ...sinSubtitulo, precioCents: 110000 }, NOW);
    expect(de(l2, 'Promo')).toMatchObject({ subtitulo: 'Solo este mes', precioCents: 110000 });
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, 'Promo')), subtitulo: '' }, NOW);
    expect(de(l3, 'Promo').subtitulo).toBe('');
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió Promo: el precio de $1,000 a $1,100', 'Cambió Promo: el renglón de apoyo']);
  });

  it('uno solo recomendado: marcar otro le quita la marca al de antes (y le cambia la marca); quitarla deja ninguno', async () => {
    const l0 = await leerPaquetes(db, g, NOW);
    const doce = de(l0, '12 clases');
    const l1 = await cambiarPaquete(db, g, { ...hoja(de(l0, '3 clases')), recomendado: true }, NOW);
    expect(l1.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['3 clases']);
    expect(de(l1, '12 clases').marca).not.toBe(doce.marca);
    // Quien tenía abierto el de 12 clases, choca: ya no es el recomendado.
    await expect(cambiarPaquete(db, g, { ...hoja(doce), precioCents: 220000 }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { id: doce.id, recomendado: false, precioCents: 210000 },
    });
    // Uno nuevo y recomendado también se la quita.
    const l2 = await crearPaquete(db, g, { ...NUEVO, recomendado: true }, NOW);
    expect(l2.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['Promo']);
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, 'Promo')), recomendado: false }, NOW);
    expect(l3.paquetes.filter((p) => p.recomendado)).toEqual([]);
    expect((await loadPlans(db, { trial: true })).filter((p) => p.recommended)).toEqual([]);
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió 3 clases: ahora es el recomendado', 'Cambió Promo: ya no es el recomendado']);
  });

  it('una sola muestra: crear no hace otra y cambiar no la quita; la muestra es de una clase; dejar de venderla la quita de la app', async () => {
    // Un campo `muestra` que llegara de más no cuenta.
    const conMuestra = { ...NUEVO, muestra: true };
    const l = await crearPaquete(db, g, conMuestra, NOW);
    expect(l.paquetes.filter((p) => p.muestra).map((p) => p.nombre)).toEqual(['Clase muestra']);
    const m = de(l, 'Clase muestra');
    await expect(cambiarPaquete(db, g, { ...hoja(m), clases: 2 }, NOW)).rejects.toMatchObject({ message: MUESTRA_UNA_CLASE, field: 'clases' });
    await expect(cambiarPaquete(db, g, { ...hoja(m), clases: null }, NOW)).rejects.toMatchObject({ message: MUESTRA_UNA_CLASE, field: 'clases' });
    const sinMuestra = { ...hoja(m), precioCents: 10000, muestra: false };
    const l2 = await cambiarPaquete(db, g, sinMuestra, NOW);
    expect(de(l2, 'Clase muestra')).toMatchObject({ muestra: true, precioCents: 10000 });
    expect(await trialPrice(db)).toBe('$100');
    await ponerALaVenta(db, g, { id: m.id, aLaVenta: false, marca: de(l2, 'Clase muestra').marca }, NOW);
    expect(await trialPrice(db)).toBeNull();
  });

  it('la clase muestra no puede ser la recomendada; cualquier otro paquete sí', async () => {
    const l = await leerPaquetes(db, g, NOW);
    const m = de(l, 'Clase muestra');
    await expect(cambiarPaquete(db, g, { ...hoja(m), recomendado: true }, NOW)).rejects.toMatchObject({ message: MUESTRA_NO_RECOMENDADA, field: 'recomendado' });
    // No cambió nada: el de 12 sigue siendo el recomendado y la muestra, igual.
    const l1 = await leerPaquetes(db, g, NOW);
    expect(l1.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['12 clases']);
    expect(de(l1, 'Clase muestra')).toEqual(m);
    // Tampoco con otro cambio en el mismo guardado.
    await expect(cambiarPaquete(db, g, { ...hoja(m), precioCents: 20000, recomendado: true }, NOW)).rejects.toThrow(MUESTRA_NO_RECOMENDADA);
    // Cualquier otro sí: el Ilimitado, y después el de 3 clases.
    const l2 = await cambiarPaquete(db, g, { ...hoja(de(l1, 'Ilimitado')), recomendado: true }, NOW);
    expect(l2.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['Ilimitado']);
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, '3 clases')), recomendado: true }, NOW);
    expect(l3.paquetes.filter((p) => p.recomendado).map((p) => p.nombre)).toEqual(['3 clases']);
    // La carga del estudio no deja la muestra recomendada.
    expect(SEED_PACKAGE_TYPES.filter((t) => t.isTrial && t.recommended)).toEqual([]);
    expect(MUESTRA_NO_RECOMENDADA).not.toMatch(A_LA_ALUMNA);
  });

  it('su lugar en la lista: no cuenta en la marca; la marca de lo demás sí choca y trae lo nuevo', async () => {
    const p = de(await leerPaquetes(db, g, NOW), 'Ilimitado');
    const l1 = await cambiarPaquete(db, g, { ...hoja(p), orden: 1 }, NOW);
    expect(l1.paquetes.map((x) => x.nombre)).toEqual(['Ilimitado', 'Clase muestra', '12 clases', '3 clases']);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).toEqual(['Ilimitado', 'Clase muestra', '12 clases', '3 clases']);
    expect(de(l1, 'Ilimitado').marca).toBe(p.marca);
    const l2 = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 350000 }, NOW);
    expect(de(l2, 'Ilimitado')).toMatchObject({ precioCents: 350000, orden: 1 });
    await expect(cambiarPaquete(db, g, { ...hoja(p), precioCents: 360000 }, NOW)).rejects.toMatchObject({ code: 'conflict', actual: { id: p.id, precioCents: 350000 } });
    // Un lugar más allá del último lo deja al final.
    const l3 = await cambiarPaquete(db, g, { ...hoja(de(l2, 'Ilimitado')), orden: 99 }, NOW);
    expect(l3.paquetes.map((x) => x.nombre)).toEqual(['Clase muestra', '12 clases', '3 clases', 'Ilimitado']);
    expect(await bitacora('paquete.cambiar')).toEqual(['Cambió Ilimitado: su lugar en la lista', 'Cambió Ilimitado: el precio de $3,400 a $3,500', 'Cambió Ilimitado: su lugar en la lista']);
  });

  it('guardar sin cambiar nada no escribe nada; un paquete que no existe', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    const l = await cambiarPaquete(db, g, hoja(p), NOW);
    expect(de(l, '3 clases')).toEqual(p);
    expect(await todaLaBitacora()).toEqual([]);
    await expect(cambiarPaquete(db, g, { ...hoja(p), id: randomUUID() }, NOW)).rejects.toThrow(NO_PAQUETE);
    await expect(ponerALaVenta(db, g, { id: 'no-es-un-id', aLaVenta: false, marca: p.marca }, NOW)).rejects.toThrow(NO_PAQUETE);
  });
});

describe('dejar de vender y volver a vender', () => {
  it('lo saca de la app y de la venta, sin borrarlo; con la marca de antes choca; se vuelve a vender', async () => {
    const ana = await makeStudent(db, 'Ana');
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    const l = await ponerALaVenta(db, g, { id: p.id, aLaVenta: false, marca: p.marca }, NOW);
    expect(de(l, '3 clases').aLaVenta).toBe(false);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).not.toContain('3 clases');
    await expect(vender(r, ana, '3', 60000)).rejects.toThrow('Ese paquete ya no se vende.');
    await expect(ponerALaVenta(db, g, { id: p.id, aLaVenta: true, marca: p.marca }, NOW)).rejects.toMatchObject({ code: 'conflict', actual: { id: p.id, aLaVenta: false } });
    const l2 = await ponerALaVenta(db, g, { id: p.id, aLaVenta: true, marca: de(l, '3 clases').marca }, NOW);
    expect(de(l2, '3 clases').aLaVenta).toBe(true);
    expect((await loadPlans(db, { trial: true })).map((x) => x.name)).toContain('3 clases');
    expect(await db.select().from(packageType)).toHaveLength(4);
    expect(await bitacora('paquete.fuera_de_venta')).toEqual(['Dejó de vender 3 clases']);
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
    for (const s of await todaLaBitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });
});

describe('cuántas alumnas lo tienen hoy (solo las que lo usan)', () => {
  const cuantas = async (nombre: string) => de(await leerPaquetes(db, g, NOW), nombre).alumnas;
  it('sin clases por usar no cuenta; con clases sí; una alumna con dos paquetes iguales cuenta una vez', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '12', 210000);
    expect(await cuantas('12 clases')).toBe(1);
    const [pk] = await db.select().from(studentPackage).where(eq(studentPackage.studentId, ana));
    const saldo = (await db.select().from(creditMovement).where(eq(creditMovement.packageId, pk.id))).reduce((n, m) => n + m.delta, 0);
    await db.insert(creditMovement).values({ packageId: pk.id, studentId: ana, delta: -saldo, reason: 'ajuste', actorKind: 'sistema', note: 'las gastó todas' });
    expect(await cuantas('12 clases')).toBe(0);
    await vender(r, ana, '12', 210000);
    await vender(r, ana, '12', 210000);
    expect(await cuantas('12 clases')).toBe(1);
  });
  it('la alumna dada de baja no cuenta', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '12', 210000);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await cuantas('12 clases')).toBe(0);
  });
  it('el paquete vencido no cuenta', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '12', 210000);
    await db.update(studentPackage).set({ startsOn: '2026-10-01', expiresOn: '2026-12-07' }).where(eq(studentPackage.studentId, ana));
    expect(await cuantas('12 clases')).toBe(0);
  });
  it('el Ilimitado vigente cuenta aunque no tenga saldo de clases; vencido, no', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, 'ilimitado', 340000);
    expect(await cuantas('Ilimitado')).toBe(1);
    await db.update(studentPackage).set({ startsOn: '2026-10-01', expiresOn: '2026-12-07' }).where(eq(studentPackage.studentId, ana));
    expect(await cuantas('Ilimitado')).toBe(0);
  });
});

describe('la vigencia en los Términos', () => {
  it('cambiar la vigencia trae dónde los Términos dicen la de antes; lo demás no avisa', async () => {
    const l = await leerPaquetes(db, g, NOW);
    // El de 12 clases pasa de 30 a 60 días: los Términos dicen «de 30 días» en Paquetes (no cambian solos).
    const l1 = await cambiarPaquete(db, g, { ...hoja(de(l, '12 clases')), vigenciaDias: 60 }, NOW);
    expect(l1.enTextos).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }]);
    expect(de(l1, '12 clases').vigenciaDias).toBe(60);
    // De 60 a 90: los Términos no dicen 60.
    expect((await cambiarPaquete(db, g, { ...hoja(de(l1, '12 clases')), vigenciaDias: 90 }, NOW)).enTextos).toEqual([]);
    // Cambiar otra cosa, crear o dejar de vender no avisan.
    expect((await cambiarPaquete(db, g, { ...hoja(de(l1, '3 clases')), precioCents: 65000 }, NOW)).enTextos).toEqual([]);
    expect(await crearPaquete(db, g, NUEVO, NOW)).not.toHaveProperty('enTextos');
    const tres = de(await leerPaquetes(db, g, NOW), '3 clases');
    expect(await ponerALaVenta(db, g, { id: tres.id, aLaVenta: false, marca: tres.marca }, NOW)).not.toHaveProperty('enTextos');
  });

  it('lo que dicen los Términos guardados, no los de arranque', async () => {
    const t = structuredClone(DEFAULT_LEGAL_TEXTS);
    t.terminos.secciones[2].bloques = [{ tipo: 'parrafo', texto: 'Todos los paquetes tienen una vigencia de 45 días.' }];
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: t }).onConflictDoUpdate({ target: setting.key, set: { value: t } });
    const doce = de(await leerPaquetes(db, g, NOW), '12 clases');
    expect((await cambiarPaquete(db, g, { ...hoja(doce), vigenciaDias: 45 }, NOW)).enTextos).toEqual([]);
    const otra = de(await leerPaquetes(db, g, NOW), '12 clases');
    expect((await cambiarPaquete(db, g, { ...hoja(otra), vigenciaDias: 60 }, NOW)).enTextos).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 45 días' }]);
  });
});

describe('se vendió alguna vez (crítica 1, F5): de eso depende «Eliminar»', () => {
  it('el nuevo no; el vendido sí, también cuando ya venció y nadie lo tiene', async () => {
    const { id } = await crearPaquete(db, g, NUEVO, NOW);
    expect((await leerPaquetes(db, g, NOW)).paquetes.find((p) => p.id === id)).toMatchObject({ seVendio: false, alumnas: 0 });
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '3', 60000);
    expect(de(await leerPaquetes(db, g, NOW), '3 clases')).toMatchObject({ seVendio: true, alumnas: 1 });
    await db.update(studentPackage).set({ startsOn: '2025-12-02', expiresOn: '2026-01-01' }).where(eq(studentPackage.studentId, ana));
    expect(de(await leerPaquetes(db, g, NOW), '3 clases')).toMatchObject({ seVendio: true, alumnas: 0 });
    expect(de(await leerPaquetes(db, g, NOW), '12 clases').seVendio).toBe(false);
  });
});

describe('eliminar un paquete (crítica 1, F5)', () => {
  it('uno que nunca se vendió se borra, con su renglón en la bitácora; si era el recomendado, ya no queda ninguno', async () => {
    const { id } = await crearPaquete(db, g, { ...NUEVO, recomendado: true }, NOW);
    const l = await eliminarPaquete(db, g, { id }, NOW);
    expect(l.paquetes.map((p) => p.nombre)).not.toContain('Promo');
    expect(l.paquetes.some((p) => p.recomendado)).toBe(false);
    expect(await db.select().from(packageType).where(eq(packageType.id, id))).toEqual([]);
    expect(await bitacora('paquete.eliminar')).toEqual(['Eliminó el paquete Promo']);
    for (const s of await todaLaBitacora()) expect(s).not.toMatch(A_LA_ALUMNA);
  });

  it('uno que ya se vendió no se borra, aunque ya no se venda', async () => {
    const ana = await makeStudent(db, 'Ana');
    await vender(r, ana, '3', 60000);
    const tres = de(await leerPaquetes(db, g, NOW), '3 clases');
    await ponerALaVenta(db, g, { id: tres.id, aLaVenta: false, marca: tres.marca }, NOW);
    await expect(eliminarPaquete(db, g, { id: tres.id }, NOW)).rejects.toThrow(VENDIDO_MIENTRAS);
    expect(await db.select().from(packageType).where(eq(packageType.id, tres.id))).toHaveLength(1);
    expect(await bitacora('paquete.eliminar')).toEqual([]);
  });

  it('uno que está en una venta sin paquete entregado (una compra en línea abierta) tampoco: el texto de hoy, no el error de la base (3a)', async () => {
    const { id } = await crearPaquete(db, g, NUEVO, NOW);
    const [t] = await db.select().from(packageType).where(eq(packageType.id, id));
    const ana = await makeStudent(db, 'Ana');
    const ventaId = randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(sale).values({
        id: ventaId, studentId: ana, channel: 'en_linea', status: 'abierta', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents,
        // Toda venta en línea lleva su versión de términos (`sale_terms_check`, 3b-1).
        cortesia: false, expiresAt: new Date(NOW.getTime() + 30 * 60_000), createdAt: NOW, termsVersion: 'prueba',
      });
      await tx.insert(saleLine).values({
        saleId: ventaId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays,
        isTrial: t.isTrial, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false,
      });
    });
    // La hoja ya no ofrece «Eliminar» (`puedeEliminar`), y el servidor tampoco borra.
    expect(de(await leerPaquetes(db, g, NOW), 'Promo').seVendio).toBe(true);
    await expect(eliminarPaquete(db, g, { id }, NOW)).rejects.toThrow(VENDIDO_MIENTRAS);
    expect(await db.select().from(packageType).where(eq(packageType.id, id))).toHaveLength(1);
    expect(await bitacora('paquete.eliminar')).toEqual([]);
  });

  it('la clase muestra nunca, aunque nadie la haya tomado; Recepción no elimina; uno que ya no existe, su texto', async () => {
    const muestra = (await leerPaquetes(db, g, NOW)).paquetes.find((p) => p.muestra)!;
    expect(muestra.seVendio).toBe(false);
    await expect(eliminarPaquete(db, g, { id: muestra.id }, NOW)).rejects.toThrow(MUESTRA_NO_SE_ELIMINA);
    const { id } = await crearPaquete(db, g, NUEVO, NOW);
    await expect(eliminarPaquete(db, r, { id }, NOW)).rejects.toThrow(SIN_PERMISO);
    await eliminarPaquete(db, g, { id }, NOW);
    await expect(eliminarPaquete(db, g, { id }, NOW)).rejects.toThrow(NO_PAQUETE);
    await expect(eliminarPaquete(db, g, { id: 'no-es-un-id' }, NOW)).rejects.toThrow(NO_PAQUETE);
    expect(await db.select().from(packageType)).toHaveLength(4);
  });
});

describe('volver a vender desde la hoja: guarda lo cambiado y lo pone a la venta en un solo paso (crítica 1, F5)', () => {
  const fuera = async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    return de(await ponerALaVenta(db, g, { id: p.id, aLaVenta: false, marca: p.marca }, NOW), '3 clases');
  };

  it('con otro precio: a la venta y con ese precio; la bitácora dice las dos cosas', async () => {
    const p = await fuera();
    const l = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 65000, aLaVenta: true }, NOW);
    expect(de(l, '3 clases')).toMatchObject({ aLaVenta: true, precioCents: 65000 });
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
    expect(await bitacora('paquete.cambiar')).toHaveLength(1);
    expect((await bitacora('paquete.cambiar'))[0]).toMatch(/^Cambió 3 clases: el precio de /);
  });

  it('sin nada distinto, solo vuelve a venderse', async () => {
    const p = await fuera();
    const l = await cambiarPaquete(db, g, { ...hoja(p), aLaVenta: true }, NOW);
    expect(de(l, '3 clases').aLaVenta).toBe(true);
    expect(await bitacora('paquete.cambiar')).toEqual([]);
    expect(await bitacora('paquete.a_la_venta')).toEqual(['Volvió a vender 3 clases']);
  });

  it('con la marca de antes choca y no pone nada a la venta', async () => {
    const p = await fuera();
    await expect(cambiarPaquete(db, g, { ...hoja(p), marca: 'vieja', aLaVenta: true }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    expect(de(await leerPaquetes(db, g, NOW), '3 clases').aLaVenta).toBe(false);
  });

  it('a uno que ya se vende no le hace nada de más', async () => {
    const p = de(await leerPaquetes(db, g, NOW), '3 clases');
    await cambiarPaquete(db, g, { ...hoja(p), aLaVenta: true }, NOW);
    expect(await bitacora('paquete.a_la_venta')).toEqual([]);
  });
});

describe('los topes de la vitrina (3c, F6)', () => {
  /** `makeStudio` ya trae cuatro a la venta (la muestra también cuenta): con seis más, diez. */
  const llena = async () => {
    for (let i = 5; i <= 10; i++) await crearPaquete(db, g, { ...NUEVO, nombre: `Promo ${i}` }, NOW);
  };
  const aLaVenta = async () => (await leerPaquetes(db, g, NOW)).paquetes.filter((p) => p.aLaVenta).length;

  it('diez a la venta sí; el once no, por ninguno de los tres caminos, y no deja nada escrito', async () => {
    expect(TOPE_A_LA_VENTA).toBe('Ya hay 10 a la venta: deja de vender uno primero.');
    await llena();
    expect(await aLaVenta()).toBe(10);
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'Promo 11', recomendado: true }, NOW)).rejects.toMatchObject({ message: TOPE_A_LA_VENTA });
    expect(de(await leerPaquetes(db, g, NOW), '12 clases').recomendado).toBe(true);

    const p = de(await leerPaquetes(db, g, NOW), 'Promo 5');
    await ponerALaVenta(db, g, { id: p.id, aLaVenta: false, marca: p.marca }, NOW);
    await crearPaquete(db, g, { ...NUEVO, nombre: 'Promo 11' }, NOW);
    const fuera = de(await leerPaquetes(db, g, NOW), 'Promo 5');
    const antes = await todaLaBitacora();
    await expect(ponerALaVenta(db, g, { id: p.id, aLaVenta: true, marca: fuera.marca }, NOW)).rejects.toMatchObject({ message: TOPE_A_LA_VENTA });
    await expect(cambiarPaquete(db, g, { ...hoja(fuera), precioCents: 90000, aLaVenta: true }, NOW)).rejects.toMatchObject({ message: TOPE_A_LA_VENTA });
    // Ni el precio que venía en el mismo guardado, ni la bitácora.
    expect(de(await leerPaquetes(db, g, NOW), 'Promo 5')).toMatchObject({ precioCents: fuera.precioCents, aLaVenta: false });
    expect(await todaLaBitacora()).toEqual(antes);
    expect(await aLaVenta()).toBe(10);
  });

  it('con diez se cambia uno que se vende, se guarda uno que no se vende y se repite «a la venta» en uno que ya lo está', async () => {
    await llena();
    const doce = de(await leerPaquetes(db, g, NOW), '12 clases');
    const l = await cambiarPaquete(db, g, { ...hoja(doce), precioCents: 220000, aLaVenta: true }, NOW);
    expect(de(l, '12 clases').precioCents).toBe(220000);
    await ponerALaVenta(db, g, { id: doce.id, aLaVenta: true, marca: de(l, '12 clases').marca }, NOW);
    await db.insert(packageType).values({ key: 'fuera', name: 'Fuera', priceCents: 90000, classes: 4, validityDays: 30, visible: false, sortOrder: 20 });
    const fuera = de(await leerPaquetes(db, g, NOW), 'Fuera');
    expect(de(await cambiarPaquete(db, g, { ...hoja(fuera), precioCents: 95000 }, NOW), 'Fuera')).toMatchObject({ precioCents: 95000, aLaVenta: false });
  });

  it('si ya había más de diez, se quedan: se cambian y se dejan de vender, pero no se suma otro', async () => {
    await llena();
    await db.insert(packageType).values(['a', 'b'].map((k, i) => ({ key: k, name: `De antes ${k}`, priceCents: 90000, classes: 4, validityDays: 30, sortOrder: 20 + i })));
    expect(await aLaVenta()).toBe(12);
    const a = de(await leerPaquetes(db, g, NOW), 'De antes a');
    const l = await cambiarPaquete(db, g, { ...hoja(a), precioCents: 95000 }, NOW);
    await ponerALaVenta(db, g, { id: a.id, aLaVenta: false, marca: de(l, 'De antes a').marca }, NOW);
    expect(await aLaVenta()).toBe(11);
    await expect(crearPaquete(db, g, NUEVO, NOW)).rejects.toMatchObject({ message: TOPE_A_LA_VENTA });
  });

  it('nombre nuevo: 30 letras sí, 31 no; se cuentan letras (un emoji es una) y como se guarda', async () => {
    expect(NOMBRE_LARGO).toBe('El nombre va hasta 30 letras.');
    await crearPaquete(db, g, { ...NUEVO, nombre: 'a'.repeat(30) }, NOW);
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'b'.repeat(31) }, NOW)).rejects.toMatchObject({ message: NOMBRE_LARGO, field: 'nombre' });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: 'b'.repeat(41) }, NOW)).rejects.toMatchObject({ message: NOMBRE_LARGO, field: 'nombre' });
    await crearPaquete(db, g, { ...NUEVO, nombre: `${'c'.repeat(29)}\u{1F338}` }, NOW);
    await crearPaquete(db, g, { ...NUEVO, nombre: `  ${'n\u0303'.repeat(15)}   ${'d'.repeat(14)} ` }, NOW);
  });

  it('un nombre largo de antes deja cambiar el precio y volver a venderlo, pero no otro nombre largo', async () => {
    const largo = 'c'.repeat(35);
    await db.update(packageType).set({ name: largo, visible: false }).where(eq(packageType.key, '3'));
    const p = de(await leerPaquetes(db, g, NOW), largo);
    await expect(cambiarPaquete(db, g, { ...hoja(p), nombre: 'd'.repeat(35) }, NOW)).rejects.toMatchObject({ message: NOMBRE_LARGO, field: 'nombre' });
    const l = await cambiarPaquete(db, g, { ...hoja(p), precioCents: 65000, aLaVenta: true }, NOW);
    expect(de(l, largo)).toMatchObject({ precioCents: 65000, aLaVenta: true });
    expect(de(await cambiarPaquete(db, g, { ...hoja(de(l, largo)), nombre: 'c'.repeat(30) }, NOW), 'c'.repeat(30)).id).toBe(p.id);
  });
});

describe('«Deshacer» con los topes: regresa todo o nada (3c, F6)', () => {
  const LARGO = 'Promoción de regreso a clases de enero'; // 38 letras, guardado de antes
  const CORTO = 'Promoción de regreso a clases';
  const como = <T,>(p: Promise<T>) => p.then((data) => ({ ok: true as const, data }), (err: unknown) => ({ ok: false as const, message: (err as Error).message }));
  const acciones = {
    leer: () => como(leerPaquetes(db, g, NOW)),
    cambiar: (d: Parameters<typeof cambiarPaquete>[2]) => como(cambiarPaquete(db, g, d, NOW)),
    vender: (d: Parameters<typeof ponerALaVenta>[2]) => como(ponerALaVenta(db, g, d, NOW)),
  };
  const leer = async (nombre: string) => de(await leerPaquetes(db, g, NOW), nombre);
  const conLargo = async () => {
    await db.update(packageType).set({ name: LARGO }).where(eq(packageType.key, '3'));
    return leer(LARGO);
  };
  const foto = async () => (await leerPaquetes(db, g, NOW)).paquetes.map((p) => [p.nombre, p.precioCents, p.recomendado, p.aLaVenta]);

  it('acortar un nombre largo de antes, con el precio: «Deshacer» regresa los dos', async () => {
    const antes = await conLargo();
    const como0 = await foto();
    const { marca } = de(await cambiarPaquete(db, g, { ...hoja(antes), nombre: CORTO, precioCents: 70000 }, NOW), CORTO);
    expect(await deshacerPaquete(acciones, { antes, marca, recomendadoId: null, cambio: true, quitado: false })).toMatchObject({ ok: true });
    expect(await foto()).toEqual(como0);
  });

  it('acortarlo, hacerlo el recomendado y dejar de venderlo: «Deshacer» lo regresa todo, también al recomendado de antes', async () => {
    const antes = await conLargo();
    const como0 = await foto();
    const c = de(await cambiarPaquete(db, g, { ...hoja(antes), nombre: CORTO, precioCents: 70000, recomendado: true }, NOW), CORTO);
    const { marca } = de(await ponerALaVenta(db, g, { id: c.id, aLaVenta: false, marca: c.marca }, NOW), CORTO);
    const recomendadoId = (await leer('12 clases')).id;
    expect(await deshacerPaquete(acciones, { antes, marca, recomendadoId, cambio: true, quitado: true })).toMatchObject({ ok: true });
    expect(await foto()).toEqual(como0);
    expect((await bitacora('paquete.cambiar')).slice(1)).toEqual(['Cambió 12 clases: ahora es el recomendado', `Cambió ${LARGO}: el nombre (antes, ${CORTO}) y el precio de $700 a $600`]);
  });

  it('si mientras alguien ocupó su lugar entre los diez, «Deshacer» no regresa nada: ni el recomendado', async () => {
    const antes = await leer('3 clases');
    const c = de(await cambiarPaquete(db, g, { ...hoja(antes), precioCents: 70000, recomendado: true }, NOW), '3 clases');
    const { marca } = de(await ponerALaVenta(db, g, { id: c.id, aLaVenta: false, marca: c.marca }, NOW), '3 clases');
    for (let i = 4; i <= 10; i++) await crearPaquete(db, g, { ...NUEVO, nombre: `Promo ${i}` }, NOW);
    const como0 = await foto();
    const recomendadoId = (await leer('12 clases')).id;
    expect(await deshacerPaquete(acciones, { antes, marca, recomendadoId, cambio: true, quitado: true })).toEqual({ ok: false, message: TOPE_A_LA_VENTA });
    expect(await foto()).toEqual(como0);
  });

  it('solo regresa al nombre que tenía justo antes: ni otro largo, ni uno más viejo, ni el de otro paquete', async () => {
    const antes = await conLargo();
    const intenta = async (de0: string, nombre: string) => cambiarPaquete(db, g, { ...hoja(await leer(de0)), nombre }, NOW);
    await intenta(LARGO, CORTO);
    await expect(intenta(CORTO, `${LARGO}s`)).rejects.toMatchObject({ message: NOMBRE_LARGO, field: 'nombre' });
    // Un pedazo del de antes, que también pasa de 30, no es el de antes.
    await expect(intenta(CORTO, LARGO.slice(0, 34))).rejects.toMatchObject({ message: NOMBRE_LARGO });
    await expect(intenta('12 clases', LARGO)).rejects.toMatchObject({ message: NOMBRE_LARGO });
    await expect(crearPaquete(db, g, { ...NUEVO, nombre: LARGO }, NOW)).rejects.toMatchObject({ message: NOMBRE_LARGO });
    // Con otro nombre en medio, el largo ya no es el de justo antes.
    await intenta(CORTO, 'Regreso a clases');
    await expect(intenta('Regreso a clases', LARGO)).rejects.toMatchObject({ message: NOMBRE_LARGO });
    // Y con ese en medio dos veces, manda el último cambio.
    await intenta('Regreso a clases', CORTO);
    await expect(intenta(CORTO, LARGO)).rejects.toMatchObject({ message: NOMBRE_LARGO });
    expect((await leer(CORTO)).id).toBe(antes.id);
  });

  it('un nombre de 30 con muchos emojis cabe: se cuentan letras en los dos topes', async () => {
    const nombre = '\u{1F338}'.repeat(30);
    expect((await crearPaquete(db, g, { ...NUEVO, nombre }, NOW)).paquetes.at(-1)!.nombre).toBe(nombre);
  });
});
