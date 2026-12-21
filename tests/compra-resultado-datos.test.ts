import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { waitlistEntry } from '@/db/schema';
import { dayParts } from '@/lib/alumna/horario';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { datosDelResultado } from '@/lib/compra/resultado';
import { SISTEMA, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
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

describe('datosDelResultado: lo que pinta el resultado además de la compra', () => {
  it('sin clase: su saldo de verdad y nada más', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_1' } });
    await pagarCompraDePrueba(db, c, now);
    const compra = (await compraParaAlumna(db, ana, c.saleId, now))!;
    expect(compra.vista.estado).toBe('pagada_sin_clase');
    expect(await datosDelResultado(db, ana, compra, now)).toEqual({
      boleto: { numero: 12, unidad: 'clases', titulo: 'clases te quedan', sub: expect.stringMatching(/^de 12 · vence \d+ \w+$/) },
      clase: null,
      ofertaId: null,
    });
  });

  it('el Ilimitado: sin número', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    const c = await compraDePrueba(db, { studentId: ana, now });
    expect((await datosDelResultado(db, ana, (await compraParaAlumna(db, ana, c.saleId, now))!, now)).boleto).toMatchObject({ numero: null, unidad: 'sin límite', titulo: 'Ilimitado' });
  });

  it('con su clase: el día, la hora, lo que dura y la coach; la oferta, solo la suya y viva en esa clase', async () => {
    const manana = addDays(studioDate(now), 1);
    const cls = await makeClass(db, studio, manana, '10:00');
    const c = await compraDePrueba(db, { studentId: ana, now, classId: cls });
    const lee = async () => datosDelResultado(db, ana, (await compraParaAlumna(db, ana, c.saleId, now))!, now);
    expect(await lee()).toMatchObject({
      clase: { id: cls, date: manana, time: '10:00', dia: dayParts(manana, studioDate(now)).title, duracion: 50, coach: { short: 'Gaby', photo: null } },
      ofertaId: null,
    });
    const bea = await makeStudent(db, 'Bea');
    const fila = (studentId: string, i: number) => ({ classId: cls, studentId, status: 'ofrecida' as const, reformerId: studio.reformers[i].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() + 10 * MIN) });
    await db.insert(waitlistEntry).values(fila(bea, 2));
    expect((await lee()).ofertaId).toBeNull();
    const [mia] = await db.insert(waitlistEntry).values(fila(ana, 1)).returning({ id: waitlistEntry.id });
    expect((await lee()).ofertaId).toBe(mia.id);
  });
});
