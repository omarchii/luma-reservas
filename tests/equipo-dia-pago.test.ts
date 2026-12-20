import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { paymentHold, student } from '@/db/schema';
import { inBookingTx, lockClasses, lockStudent } from '@/lib/booking/core';
import { apartarLugarTx } from '@/lib/compra/lugar';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { semanaParaEquipo } from '@/lib/equipo/semana';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { tipoId, ventaDePrueba } from './helpers/dinero-filas';
import { makeEquipo } from './helpers/equipo';

/*
 * H8 (T6): el lugar apartado mientras alguien paga en línea, como lo lee el salón: quién (nombre completo, como el dibujo
 * «Sofía Martínez») y hasta qué hora (`expires_at` del apartado).
 */

const NOW = at('2026-12-22', '08:52');
let db: Db;
let studio: Studio;
let clase: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  clase = await makeClass(db, studio, '2026-12-22', '09:00');
});

async function apartaSofia() {
  const studentId = await makeStudent(db, 'Sofía');
  await db.update(student).set({ lastName: 'Martínez' }).where(eq(student.id, studentId));
  const typeId = await tipoId(db, '12');
  const { saleId } = await db.transaction((tx) => ventaDePrueba(tx, { studentId, typeId, status: 'abierta' }));
  await inBookingTx(db, async (tx) => {
    const cls = (await lockClasses(tx, [clase])).get(clase)!;
    await lockStudent(tx, studentId);
    return apartarLugarTx(tx, { saleId, studentId, classId: clase, reformerId: studio.reformers[3].id, minutosApartado: 10, vistaA: cls.startsAt }, NOW);
  });
  const [h] = await db.select().from(paymentHold).where(eq(paymentHold.studentId, studentId));
  return { studentId, hasta: h.expiresAt };
}

describe('el lugar en pago, para el salón', () => {
  it('trae a la alumna con su nombre completo y la hora hasta la que se aparta', async () => {
    const { studentId, hasta } = await apartaSofia();
    const c = await claseParaEquipo(db, await makeEquipo(db, 'recepcion'), clase, NOW);
    const l = c.lugares.find((x) => x.reformer.id === studio.reformers[3].id)!;
    expect(l).toMatchObject({ reserva: null, apartado: false, enPago: { alumna: { id: studentId, nombre: 'Sofía Martínez' }, hasta } });
    expect(c.lugares.filter((x) => x.enPago)).toHaveLength(1);
    // No es una reserva: `ocupados` sigue contando solo las reservas en pie (lo que se ve lo suma `tomadosDe`).
    expect(c.ocupados).toBe(0);
  });

  it('el día también lo trae', async () => {
    const { hasta } = await apartaSofia();
    const [c] = await diaParaEquipo(db, await makeEquipo(db, 'recepcion'), '2026-12-22', NOW);
    expect(c.lugares.find((x) => x.enPago)?.enPago).toMatchObject({ alumna: { nombre: 'Sofía Martínez' }, hasta });
  });

  it('la semana cuenta cuántos lugares están en pago; sin ninguno, el campo no está', async () => {
    const e = await makeEquipo(db, 'recepcion');
    const otra = await makeClass(db, studio, '2026-12-22', '10:00');
    await apartaSofia();
    const clases = (await semanaParaEquipo(db, e, '2026-12-21', NOW)).dias.flatMap((d) => d.clases);
    expect(clases.find((c) => c.id === clase)).toMatchObject({ ocupados: 0, enPago: 1 });
    expect('enPago' in clases.find((c) => c.id === otra)!).toBe(false);
  });
});
