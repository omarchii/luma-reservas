import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { photo, studentNotification, teamMember } from '@/db/schema';
import { VERSION_DATOS, leerDatosAviso } from '@/lib/avisos/datos';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { moveClass } from '@/lib/booking/class-move';
import { sendReminders } from '@/lib/booking/clock';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { sacarReformerEnTx } from '@/lib/booking/reformer-fuera';
import { getBookingRules } from '@/lib/booking/rules';
import { syncCatalog } from '@/lib/permissions/service';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeMember } from '../helpers/db';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));

// Crítica del panel, F8 (spec §11.3): cada lugar que crea uno de los cuatro avisos con correo guarda sus datos.
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let fotoId: string;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  // Los permisos del catálogo, para que `makeMember` pueda dar los suyos.
  await syncCatalog(ctx.db);
  studio = await makeStudio(ctx.db);
  fotoId = randomUUID();
  await ctx.db.insert(photo).values({ id: fotoId, smallKey: `${fotoId}-sm.webp`, largeKey: `${fotoId}-lg.webp`, width: 600, height: 800, purpose: 'equipo' });
  await ctx.db.update(teamMember).set({ photoId: fotoId }).where(eq(teamMember.id, studio.coachId));
});
afterAll(async () => ctx?.stop());

/** Una alumna nueva con su paquete (de 12, o el que se pida) y una reserva en una clase nueva (la hace ella, o el equipo si se pasa). */
async function reservar(nombre: string, fecha: string, hora: string, equipoId?: string, typeKey = '12') {
  const s = await makeStudent(ctx.db, nombre);
  await grantPackage(ctx.db, SISTEMA, { studentId: s, typeKey }, NOW);
  const cls = await makeClass(ctx.db, studio, fecha, hora);
  const quien = equipoId ? ({ kind: 'equipo', id: equipoId } as const) : alumna(s);
  const r = await book(ctx.db, quien, { studentId: s, classId: cls }, NOW);
  return { s, cls, ...r };
}
const filaDe = async (studentId: string, kind: string) =>
  (await ctx.db.select().from(studentNotification).where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, kind))))[0];
const datosDe = async (studentId: string, kind: string) => leerDatosAviso((await filaDe(studentId, kind))?.datos);
const clase = (fecha: string, hora: string) => ({ inicio: at(fecha, hora).toISOString(), coach: { nombre: 'Gaby', fotoId } });

describe('los avisos con correo guardan sus datos', () => {
  it('el recordatorio: la clase, su coach con su foto y el reformer', async () => {
    const r = await reservar('Ana', '2026-11-25', '18:00');
    expect(await sendReminders(ctx.db, at('2026-11-25', '15:00'))).toBe(1);
    expect(await datosDe(r.s, 'recordatorio')).toEqual({ v: VERSION_DATOS, tipo: 'recordatorio', clase: clase('2026-11-25', '18:00'), reformer: r.reformerNumber });
  });

  // Desde la crítica de la alumna, «Reserva confirmada» solo sale cuando reserva el equipo por ella.
  it('«Reserva confirmada» (sin correo) no lleva datos', async () => {
    const r = await reservar('Abi', '2026-11-27', '18:00', (await makeMember(ctx.db)).id);
    const fila = await filaDe(r.s, 'reserva_hecha');
    expect(fila).toBeDefined();
    expect(fila.datos).toBeNull();
  });

  it('la clase movida: la hora nueva, la de antes y su reformer', async () => {
    const r = await reservar('Bea', '2026-11-25', '08:00');
    await moveClass(ctx.db, SISTEMA, { classId: r.cls, time: '09:00' }, NOW);
    expect(await datosDe(r.s, 'clase_movida')).toEqual({
      v: VERSION_DATOS,
      tipo: 'clase_movida',
      clase: clase('2026-11-25', '09:00'),
      antes: at('2026-11-25', '08:00').toISOString(),
      reformer: r.reformerNumber,
    });
  });

  it('la clase cancelada con su reserva en pie: con el mensaje del estudio en un renglón', async () => {
    const r = await reservar('Ceci', '2026-11-24', '18:00');
    await cancelClass(ctx.db, SISTEMA, { classId: r.cls, reason: 'Se fue la luz.\nUna disculpa.' }, NOW);
    expect(await datosDe(r.s, 'clase_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'clase_cancelada',
      clase: clase('2026-11-24', '18:00'),
      tarde: false,
      ilimitado: false,
      mensaje: 'Se fue la luz. Una disculpa.',
    });
  });

  it('la clase cancelada que ella ya había cancelado tarde: tarde y sin mensaje', async () => {
    const r = await reservar('Dani', '2026-11-24', '09:00');
    await cancelBooking(ctx.db, alumna(r.s), { studentId: r.s, bookingId: r.bookingId, expected: 'tarde' }, at('2026-11-24', '08:00'));
    await cancelClass(ctx.db, SISTEMA, { classId: r.cls }, at('2026-11-24', '08:05'));
    expect(await datosDe(r.s, 'clase_cancelada')).toEqual({ v: VERSION_DATOS, tipo: 'clase_cancelada', clase: clase('2026-11-24', '09:00'), tarde: true, ilimitado: false, mensaje: null });
  });

  it('la reserva que cancela el equipo: a tiempo, su paquete y el ajuste del día', async () => {
    const r = await reservar('Eli', '2026-11-26', '18:00');
    const equipo = { kind: 'equipo', id: (await makeMember(ctx.db)).id } as const;
    await cancelBooking(ctx.db, equipo, { studentId: r.s, bookingId: r.bookingId }, NOW);
    expect(await datosDe(r.s, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-26', '18:00'),
      version: 'equipo',
      tarde: false,
      ilimitado: false,
      tardeGasta: (await getBookingRules(ctx.db)).ilimitadoTardeGastaDia,
    });
  });

  it('la reserva que cancela el equipo tarde: tarde en los datos', async () => {
    const r = await reservar('Fer', '2026-11-24', '11:00');
    const equipo = { kind: 'equipo', id: (await makeMember(ctx.db)).id } as const;
    await cancelBooking(ctx.db, equipo, { studentId: r.s, bookingId: r.bookingId }, at('2026-11-24', '10:00'));
    expect(await datosDe(r.s, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-24', '11:00'),
      version: 'equipo',
      tarde: true,
      ilimitado: false,
      tardeGasta: (await getBookingRules(ctx.db)).ilimitadoTardeGastaDia,
    });
  });

  it('la reserva que cancela el equipo con paquete ilimitado: ilimitado en los datos', async () => {
    const r = await reservar('Gina', '2026-11-26', '09:00', undefined, 'ilimitado');
    const equipo = { kind: 'equipo', id: (await makeMember(ctx.db)).id } as const;
    await cancelBooking(ctx.db, equipo, { studentId: r.s, bookingId: r.bookingId }, NOW);
    expect(await datosDe(r.s, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-26', '09:00'),
      version: 'equipo',
      tarde: false,
      ilimitado: true,
      tardeGasta: (await getBookingRules(ctx.db)).ilimitadoTardeGastaDia,
    });
  });

  // Va al final: saca de uso el reformer 5 para todas las clases que vienen.
  it('la reserva cancelada porque un reformer dejó de usarse: la versión sin lugar', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-11-26', '08:00');
    const llenas = await fillClass(ctx.db, cls, NOW);
    const quinto = studio.reformers[4];
    await inBookingTx(ctx.db, (tx) => sacarReformerEnTx(tx, SISTEMA, quinto.id, NOW));
    const sinLugar = llenas.find((f) => f.reformerId === quinto.id)!;
    expect(await datosDe(sinLugar.studentId, 'reserva_cancelada')).toEqual({
      v: VERSION_DATOS,
      tipo: 'reserva_cancelada',
      clase: clase('2026-11-26', '08:00'),
      version: 'sin_lugar',
      tarde: false,
      ilimitado: false,
      tardeGasta: false,
    });
  });
});
