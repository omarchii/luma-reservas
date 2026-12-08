import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { historialAlumna } from '@/lib/equipo/historial';
import { cambiarPorAlumna, cuando, reservarPorAlumna } from '@/lib/equipo/reservas';
import { deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { comoEquipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { addDays, studioDate, studioInstant } from '@/lib/booking/time';

let db: Db;
let studio: Studio;
let ana: string;
const NOW = at('2026-11-23', '10:00');
/** Todo en efectivo, por el precio de lista. */
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
beforeEach(async () => {
  db = await createTestDb();
  // `makeMember` reparte permisos: el catálogo tiene que estar (llave foránea a `permission`, B7).
  await syncCatalog(db);
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

describe('lo que ha pasado', () => {
  it('cada cosa con quién la hizo, del más nuevo al más viejo; cambiar de clase, en un solo renglón', async () => {
    // Reloj real: los movimientos se fechan con la hora de la base y los cambios del equipo con el `now` del servicio.
    const ahora = () => new Date();
    const dia = (n: number) => addDays(studioDate(new Date()), n);
    const m = await makeMember(db, { name: 'Ximena', role: 'recepcion', permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion] });
    const ximena = await comoEquipo(db, { ...m, role: 'recepcion' });
    await venderPaquete(db, ximena, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, ahora());
    const c1 = await makeClass(db, studio, dia(2), '08:00');
    const c2 = await makeClass(db, studio, dia(3), '08:00');
    const c3 = await makeClass(db, studio, dia(4), '08:00');
    const b1 = (await book(db, alumna(ana), { studentId: ana, classId: c1 }, ahora())).bookingId;
    const b2 = (await reservarPorAlumna(db, ximena, { studentId: ana, classId: c2 }, ahora())).bookingId;
    await cambiarPorAlumna(db, ximena, { studentId: ana, bookingId: b2, toClassId: c3 }, ahora());
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b1));
    const d = await devolverClase(db, ximena, { studentId: ana, bookingId: b1, motivo: 'se_enfermo' }, ahora());
    await deshacerCambio(db, ximena, { studentId: ana, adjustmentId: d.adjustmentId }, ahora());
    const h = await historialAlumna(db, ximena, ana, ahora());
    const etiqueta = (n: number) => cuando({ localDate: dia(n), startsAt: studioInstant(dia(n), '08:00') });
    expect(h.map((r) => r.texto)).toEqual([
      'Ximena deshizo: le regresó una clase',
      'Ximena le regresó una clase · Se enfermó',
      `Ximena la cambió de la clase del ${etiqueta(3)} a la del ${etiqueta(4)}`,
      `Ximena le reservó la clase del ${etiqueta(3)}`,
      `Reservó la clase del ${etiqueta(2)}`,
      'Ximena le vendió 12 clases · $2,100 en efectivo',
    ]);
  });
  it('acomodar la fila por una pausa (+1 «pausa» y −1 «reserva» en la misma reserva) no inventa un «le reservó» (C11)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', pago: efectivo(210000) }, NOW);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const r = await book(db, alumna(ana), { studentId: ana, classId: c }, NOW);
    // Lo que escribe fila.ts:186-187, con la misma hora (misma transacción).
    const t = at('2026-11-24', '09:00');
    await db.insert(creditMovement).values([
      { packageId: r.packageId, studentId: ana, delta: 1, reason: 'pausa', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
      { packageId: r.packageId, studentId: ana, delta: -1, reason: 'reserva', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
    ]);
    const textos = (await historialAlumna(db, recepcion, ana, NOW)).map((x) => x.texto);
    expect(textos.filter((x) => x.startsWith('Reservó'))).toHaveLength(1);
    expect(textos).toContain('Su pausa le regresó una clase');
  });
  it('lo que hizo Soporte sale como «El estudio»; un pago mixto dice cuánto con cada forma; sin «Ver las alumnas» no se lee; dada de baja, no se encuentra', async () => {
    const soporte = await comoEquipo(db, { ...(await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: [...DEFAULT_ROLE_TEMPLATES.duena] })), role: 'duena' });
    const pago = { cortesia: false as const, precioVisto: 60000, pagos: [{ method: 'tarjeta' as const, amountCents: 40000 }, { method: 'transferencia' as const, amountCents: 20000 }] };
    await venderPaquete(db, soporte, { studentId: ana, ventaId: randomUUID(), typeKey: '3', pago }, NOW);
    expect((await historialAlumna(db, soporte, ana, NOW))[0].texto).toBe('El estudio le vendió 3 clases · $600: $400 con tarjeta y $200 por transferencia');
    await expect(historialAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow();
    const { student } = await import('@/db/schema');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(historialAlumna(db, soporte, ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});
