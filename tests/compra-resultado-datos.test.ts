import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, studentPackage, waitlistEntry } from '@/db/schema';
import { dayParts } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { loadPackages } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, dayMonth, studioDate } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { datosDelResultado } from '@/lib/compra/resultado';
import { SISTEMA, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba, type CompraDePruebaInput } from './helpers/compra';
import { createTestDb } from './helpers/db';

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const MIN = 60_000;
let db: Db;
let studio: Studio;
let ana: string;
let now: Date;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
});

/** Compra `typeKey` y lo paga: la compra como la ve ella. */
async function pagada(typeKey: string, x: { classId?: string } = {}) {
  const c = await compraDePrueba(db, { studentId: ana, typeKey, now, ...x });
  await pagarCompraDePrueba(db, c, now);
  return (await compraParaAlumna(db, ana, c.saleId, now))!;
}
const DOCE = { numero: 12, unidad: 'clases', titulo: 'clases te quedan', sub: expect.stringMatching(/^de 12 · vence \d+ \w+$/) };

describe('El boleto cargado: el paquete de esta compra, no toda la cuenta', () => {
  it('sin clase: el que compró, y nada más', async () => {
    const compra = await pagada('12');
    expect(compra.vista.estado).toBe('pagada_sin_clase');
    expect(await datosDelResultado(db, ana, compra, now)).toEqual({ boleto: DOCE, clase: null, ofertaId: null });
  });

  it('con otro paquete vigente: las 12 de este, no las 15', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    expect((await datosDelResultado(db, ana, await pagada('12'), now)).boleto).toEqual(DOCE);
  });

  it('con un Ilimitado vigente: las 12 que compró, no el ∞', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    expect((await datosDelResultado(db, ana, await pagada('12'), now)).boleto).toEqual(DOCE);
  });

  it('compró Ilimitado y queda en fila: el ∞ con su vencimiento, no las clases del que usa', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, now);
    const compra = await pagada('ilimitado');
    const suyo = (await loadPackages(db, ana)).find((p) => p.classes === null)!;
    expect(suyo.startsOn > studioDate(now), 'espera en fila').toBe(true);
    expect((await datosDelResultado(db, ana, compra, now)).boleto).toEqual({ numero: null, unidad: 'sin límite', titulo: 'Ilimitado', sub: `vence ${dayMonth(suyo.expiresOn)}` });
  });

  it('si su paquete ya no aparece (anulado): sin boleto', async () => {
    const compra = await pagada('12');
    await db.update(studentPackage).set({ voidedAt: now, voidReason: 'Prueba' }).where(eq(studentPackage.studentId, ana));
    expect((await datosDelResultado(db, ana, compra, now)).boleto).toBeNull();
  });

  it('sin entregar: no hay paquete, no hay boleto', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, now);
    const compra = await pagada('muestra');
    expect(compra.vista.estado).toBe('pagada_sin_entregar');
    expect((await datosDelResultado(db, ana, compra, now)).boleto).toBeNull();
  });
});

describe('Su clase y su oferta', () => {
  it('su clase: el día, la hora, lo que dura y la coach; la oferta, solo la suya, y solo con «Tomar mi lugar»', async () => {
    const manana = addDays(studioDate(now), 1);
    const cls = await makeClass(db, studio, manana, '10:00');
    const { saleId } = await pagada('12', { classId: cls });
    const lee = async () => {
      const compra = (await compraParaAlumna(db, ana, saleId, now))!;
      return { despues: compra.vista.claseDespues, compra, datos: await datosDelResultado(db, ana, compra, now) };
    };
    const fila = (studentId: string, i: number) => ({ classId: cls, studentId, status: 'ofrecida' as const, reformerId: studio.reformers[i].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() + 10 * MIN) });
    await db.insert(waitlistEntry).values(fila(await makeStudent(db, 'Bea'), 2));
    const antes = await lee();
    expect(antes.despues).toBe('reservar');
    expect(antes.datos).toMatchObject({
      clase: { id: cls, date: manana, time: '10:00', dia: dayParts(manana, studioDate(now)).title, duracion: 50, coach: { short: 'Gaby', photo: null }, cambio: null },
      ofertaId: null,
    });
    const [mia] = await db.insert(waitlistEntry).values(fila(ana, 1)).returning({ id: waitlistEntry.id });
    const conOferta = await lee();
    expect(conOferta.despues).toBe('tomar_mi_lugar');
    expect(conOferta.datos.ofertaId).toBe(mia.id);
    // La oferta no se busca si la pantalla no la va a usar.
    expect((await datosDelResultado(db, ana, antes.compra, now)).ofertaId).toBeNull();
  });
});

describe('Por qué no quedó reservada, si fue el estudio (R26)', () => {
  let cls: string;
  let manana: string;
  beforeEach(async () => {
    manana = addDays(studioDate(now), 1);
    cls = await makeClass(db, studio, manana, '10:00');
  });
  const compra = (x: Partial<Omit<CompraDePruebaInput, 'pendiente'>> = {}) => compraDePrueba(db, { studentId: ana, now, classId: cls, reformerId: studio.reformers[0].id, ...x });
  const lee = async (saleId: string) => {
    const c = (await compraParaAlumna(db, ana, saleId, now))!;
    return { estado: c.vista.estado, despues: c.vista.claseDespues, cambio: (await datosDelResultado(db, ana, c, now)).clase?.cambio };
  };

  it('la canceló mientras pagaba: «cancelada»', async () => {
    const c = await compra();
    await cancelClass(db, SISTEMA, { classId: cls }, now);
    await pagarCompraDePrueba(db, c, now);
    expect(await lee(c.saleId)).toEqual({ estado: 'pagada_clase_pendiente', despues: 'elegir_otra', cambio: 'cancelada' });
  });

  it('la movió de hora mientras pagaba: «movida», contra la hora que ella vio al apartar', async () => {
    const c = await compra();
    await moveClass(db, SISTEMA, { classId: cls, time: '11:00' }, now);
    await pagarCompraDePrueba(db, c, now);
    expect(await lee(c.saleId)).toEqual({ estado: 'pagada_clase_pendiente', despues: 'reservar', cambio: 'movida' });
    // Si la regresa a la hora que ella vio, ya no cambió nada.
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, now);
    expect((await lee(c.saleId)).cambio).toBeNull();
  });

  it('la movió y luego la canceló: «cancelada»', async () => {
    const c = await compra();
    await moveClass(db, SISTEMA, { classId: cls, time: '11:00' }, now);
    await cancelClass(db, SISTEMA, { classId: cls }, now);
    await pagarCompraDePrueba(db, c, now);
    expect((await lee(c.saleId)).cambio).toBe('cancelada');
  });

  it('pagó a tiempo con su lugar ya vencido y la clase cancelada: «cancelada», no que su lugar ya no estaba', async () => {
    const antes = new Date(now.getTime() - 9 * MIN);
    const c = await compra({ now: antes, lugar: { status: 'vencido', closeReason: 'tiempo', expiresAt: now } });
    await cancelClass(db, SISTEMA, { classId: cls }, now);
    await pagarCompraDePrueba(db, c, antes, now);
    expect(await lee(c.saleId)).toMatchObject({ estado: 'pagada_perdio_lugar', cambio: 'cancelada' });
  });

  it('el estudio dejó de enseñar su día (su lugar se soltó como cancelada): «cancelada»; si ya se puede reservar otra vez, nada', async () => {
    // Fuera de su ventana de reservas y sin abrir: la clase sigue en pie, pero ella no la ve en su horario.
    const lejana = await makeClass(db, studio, addDays(studioDate(now), 60), '10:00');
    const c = await compra({ classId: lejana, lugar: { status: 'soltado', closeReason: 'clase_cancelada' } });
    await pagarCompraDePrueba(db, c, now);
    expect(await lee(c.saleId)).toMatchObject({ despues: 'elegir_otra', cambio: 'cancelada' });
    await db.update(classSession).set({ abiertaSolaAt: now }).where(eq(classSession.id, lejana));
    expect(await lee(c.saleId)).toMatchObject({ despues: 'reservar', cambio: null });
  });

  it('el estudio ocultó su día, lo volvió a abrir y la clase se llenó: está en pie, no se dice que la canceló', async () => {
    const lejana = await makeClass(db, studio, addDays(studioDate(now), 60), '10:00');
    const c = await compra({ classId: lejana, lugar: { status: 'soltado', closeReason: 'clase_cancelada' } });
    await pagarCompraDePrueba(db, c, now);
    await db.update(classSession).set({ abiertaSolaAt: now }).where(eq(classSession.id, lejana));
    for (const r of studio.reformers) {
      const otra = await makeStudent(db, `Otra ${r.number}`);
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: 'ilimitado', startsOn: addDays(studioDate(now), 50) }, now);
      await book(db, SISTEMA, { studentId: otra, classId: lejana, reformerId: r.id }, now);
    }
    expect(await lee(c.saleId)).toMatchObject({ despues: 'elegir_otra', cambio: null });
  });

  it('sin nada del estudio (pagó tarde, o su compra no guardó un lugar): nada', async () => {
    expect((await lee((await pagada('12', { classId: cls })).saleId)).cambio).toBeNull();
    const bea = await makeStudent(db, 'Bea');
    const c = await compraDePrueba(db, { studentId: bea, now, classId: cls, reformerId: studio.reformers[1].id, lugar: { status: 'vencido', closeReason: 'tiempo' } });
    await pagarCompraDePrueba(db, c, new Date(now.getTime() + MIN));
    const suya = (await compraParaAlumna(db, bea, c.saleId, now))!;
    expect((await datosDelResultado(db, bea, suya, now)).clase?.cambio).toBeNull();
  });
});
