import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement, freezeRequest } from '@/db/schema';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { NOTA_SIN_LUGAR, NOTA_VENTA_ANULADA } from '@/lib/booking/notas';
import { grantPackage } from '@/lib/booking/packages';
import { cancelarTardeYRegresar } from '@/lib/equipo/reservas';
import { ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

describe('Ver movimientos', () => {
  const NOW = at('2026-11-30', '07:12');
  let db: Db;
  let studio: Studio;
  let sofia: string;

  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
    sofia = await makeStudent(db);
  });

  const reservar = async (date: string, time: string, now = NOW) => {
    const cls = await makeClass(db, studio, date, time);
    return (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, now)).bookingId;
  };

  it('sin paquetes, nada', async () => {
    expect(await loadMovimientos(db, sofia, NOW)).toEqual({ grupos: [] });
  });

  it('lo que recibió, lo que reservó y lo que regresó, lo más nuevo arriba', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await reservar('2026-11-30', '10:00');
    const tarde = await reservar('2026-12-01', '08:00');
    const aTiempo = await reservar('2026-12-02', '18:00');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: aTiempo, expected: 'a_tiempo' }, at('2026-11-30', '08:00'));
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: tarde, expected: 'tarde' }, at('2026-12-01', '07:00'));

    const { grupos } = await loadMovimientos(db, sofia, at('2026-12-01', '07:30'));
    expect(grupos).toHaveLength(1);
    expect(grupos[0]).toMatchObject({ titulo: 'Paquete 12 clases', derecha: 'te quedan 10', anterior: null });
    expect(grupos[0].filas.map((f) => [f.titulo, f.delta, f.regreso])).toEqual([
      ['Cancelaste tarde', null, false],
      ['Cancelaste a tiempo', 1, true],
      ['Reservaste una clase', -1, false],
      ['Reservaste una clase', -1, false],
      ['Reservaste una clase', -1, false],
      ['Recibiste tu paquete de 12 clases', 12, false],
    ]);
    expect(grupos[0].filas[0].detalle).toBe('Hoy, 8:00 AM · esa clase no regresa');
    expect(grupos[0].filas[1].detalle).toBe('Mié 2 dic, 6:00 PM · regresó a tu paquete');
    expect(grupos[0].filas[2].detalle).toBe('Mié 2 dic, 6:00 PM con Gaby');
    expect(grupos[0].filas[5].detalle).toBe('Te lo registró el estudio · vence el 30 dic');
    // `cuando` sale de `created_at`, que pone la base con su hora real (no la `now` de la prueba): solo su forma.
    for (const f of grupos[0].filas) expect(f.cuando).toMatch(/^(Hoy|\d{1,2} [a-z]{3})$/);
  });

  it('el estudio canceló la clase: regresó', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const cls = await makeClass(db, studio, '2026-12-01', '09:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelClass(db, { kind: 'sistema' }, { classId: cls }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas[0]).toMatchObject({ titulo: 'El estudio canceló una clase', delta: 1, regreso: true, detalle: 'Mar 1 dic, 9:00 AM · regresó a tu paquete' });
  });

  it('se quedó sin lugar porque un reformer salió de uso: el estudio canceló su reserva, no ella ni la clase (I-3)', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-01', '09:00');
    const [r] = await db.select().from(booking).where(eq(booking.id, b));
    // Lo que escribe `sacarReformerDeUso` (reformer-fuera.ts) a quien se queda sin lugar.
    await db.update(booking).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(booking.id, b));
    await db.insert(creditMovement).values({ packageId: r.packageId, studentId: sofia, delta: 1, reason: 'clase_cancelada', bookingId: b, note: NOTA_SIN_LUGAR, actorKind: 'equipo' });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas[0]).toMatchObject({ titulo: 'El estudio canceló tu reserva', delta: 1, regreso: true, detalle: 'Mar 1 dic, 9:00 AM · regresó a tu paquete' });
  });

  it('se anuló la venta de su paquete: el estudio canceló su reserva; y la que pasó a su paquete nuevo no deja renglón (3c)', async () => {
    const viejo = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const nuevo = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const cancelada = await reservar('2026-12-01', '09:00');
    const pasada = await reservar('2026-12-02', '09:00');
    // Lo que escriben `cancelarLoReservadoTx` y `pasarLoReservadoTx` (caja/reservas.ts).
    await db.update(booking).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(booking.id, cancelada));
    await db.update(booking).set({ packageId: nuevo }).where(eq(booking.id, pasada));
    const mov = { studentId: sofia, actorKind: 'equipo' };
    await db.insert(creditMovement).values([
      { ...mov, packageId: viejo, delta: 1, reason: 'clase_cancelada', bookingId: cancelada, note: NOTA_VENTA_ANULADA },
      { ...mov, packageId: viejo, delta: 1, reason: 'cambio_paquete', bookingId: pasada },
      { ...mov, packageId: nuevo, delta: -1, reason: 'cambio_paquete', bookingId: pasada },
    ]);
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    const de = (id: string) => grupos.find((g) => g.id === id)!.filas;
    expect(de(viejo).map((f) => f.titulo)).toEqual(['El estudio canceló tu reserva', 'Reservaste una clase', 'Reservaste una clase', 'Recibiste tu paquete de 12 clases']);
    expect(de(viejo)[0]).toMatchObject({ delta: 1, regreso: true, detalle: 'Mar 1 dic, 9:00 AM · regresó a tu paquete' });
    expect(de(nuevo).map((f) => f.titulo)).toEqual(['Recibiste tu paquete de 12 clases']);
  });

  it('«Cancelar tarde y regresar»: un solo renglón, que dice que se la regresamos (menor 2)', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-02', '08:00');
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await cancelarTardeYRegresar(db, recepcion, { studentId: sofia, bookingId: b, motivo: 'se_enfermo' }, at('2026-12-02', '05:00'))).toMatchObject({ kind: 'tarde' });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas.map((f) => [f.titulo, f.detalle, f.delta, f.regreso])).toEqual([
      ['Cancelaste tarde', 'Mié 2 dic, 8:00 AM · te la regresamos', 1, true],
      ['Reservaste una clase', 'Mié 2 dic, 8:00 AM con Gaby', -1, false],
      ['Recibiste tu paquete de 12 clases', 'Te lo registró el estudio · vence el 30 dic', 12, false],
    ]);
  });

  it('canceló tarde y después el estudio se la regresó: la cancelación ya no dice que no regresa; si se deshace, sí (menor 2)', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-02', '08:00');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: b, expected: 'tarde' }, at('2026-12-02', '05:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const d = await devolverClase(db, gerencia, { studentId: sofia, bookingId: b, motivo: 'se_enfermo' }, at('2026-12-02', '10:00'));
    const tarde = async () => (await loadMovimientos(db, sofia, NOW)).grupos[0].filas.find((f) => f.titulo === 'Cancelaste tarde')!;
    expect(await tarde()).toMatchObject({ detalle: 'Mié 2 dic, 8:00 AM · te la regresamos', delta: null });
    expect((await loadMovimientos(db, sofia, NOW)).grupos[0].filas.filter((f) => f.titulo === 'El estudio te regresó una clase')).toHaveLength(1);
    await deshacerCambio(db, gerencia, { studentId: sofia, adjustmentId: d.adjustmentId }, at('2026-12-02', '10:05'));
    expect(await tarde()).toMatchObject({ detalle: 'Mié 2 dic, 8:00 AM · esa clase no regresa', delta: null });
  });

  it('un Ilimitado no lleva números ni nada en tierra', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado' }, NOW);
    await reservar('2026-11-30', '10:00');
    const b = await reservar('2026-12-01', '18:00');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: b, expected: 'a_tiempo' }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g).toMatchObject({ titulo: 'Paquete ilimitado', derecha: 'sin límite' });
    expect(g.filas.map((f) => [f.titulo, f.delta, f.regreso])).toEqual([
      ['Cancelaste a tiempo', null, false],
      ['Reservaste una clase', null, false],
      ['Reservaste una clase', null, false],
      ['Recibiste tu paquete ilimitado', null, false],
    ]);
    // Como el dibujo: en el Ilimitado no se dice «regresó a tu paquete».
    expect(g.filas[0].detalle).toBe('Mar 1 dic, 6:00 PM con Gaby');
  });

  it('la pausa aceptada sale de su solicitud', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-15', '09:00'));
    await db.insert(freezeRequest).values({ packageId: p, studentId: sofia, fromDate: '2026-11-28', toDate: '2026-12-15', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-27', '12:00') });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    // El `alta` lleva la hora real de la base, así que aquí no se prueba su lugar en la lista: solo los dos de la pausa, en su orden.
    const pausa = g.filas.filter((f) => f.icono === 'pausa');
    expect(pausa.map((f) => [f.titulo, f.detalle, f.cuando])).toEqual([
      ['Tu paquete entró en pausa', 'Sigue el 16 dic · tus días no corren', '28 nov'],
      ['El estudio aceptó tu solicitud', 'Congelar del 28 nov al 15 dic', '27 nov'],
    ]);
  });

  it('la pausa que ya pasó dice en pasado el día en que siguió', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-15', '09:00'));
    await db.insert(freezeRequest).values({ packageId: p, studentId: sofia, fromDate: '2026-11-20', toDate: '2026-11-25', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-19', '12:00') });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas.find((f) => f.titulo === 'Tu paquete entró en pausa')?.detalle).toBe('Siguió el 26 nov');
  });

  it('con dos pausas pegadas, la primera dice que sigue al terminar la segunda', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-15', '09:00'));
    await db.insert(freezeRequest).values([
      { packageId: p, studentId: sofia, fromDate: '2026-11-28', toDate: '2026-12-02', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-27', '12:00') },
      { packageId: p, studentId: sofia, fromDate: '2026-12-03', toDate: '2026-12-06', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-29', '12:00') },
    ]);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    // La segunda todavía no empieza: solo sale aceptada; la primera, en curso, ya dice el 7.
    expect(g.filas.filter((f) => f.titulo === 'Tu paquete entró en pausa').map((f) => f.detalle)).toEqual(['Sigue el 7 dic · tus días no corren']);
  });

  it('con dos pausas pegadas y las dos ya empezadas, «entró en pausa» sale una sola vez', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-15', '09:00'));
    await db.insert(freezeRequest).values([
      { packageId: p, studentId: sofia, fromDate: '2026-11-28', toDate: '2026-11-29', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-27', '12:00') },
      { packageId: p, studentId: sofia, fromDate: '2026-11-30', toDate: '2026-12-06', reason: 'viaje', status: 'aceptada', decidedAt: at('2026-11-28', '12:00') },
    ]);
    const [g] = (await loadMovimientos(db, sofia, at('2026-12-01', '09:00'))).grupos;
    expect(g.filas.filter((f) => f.titulo === 'Tu paquete entró en pausa').map((f) => [f.cuando, f.detalle])).toEqual([['28 nov', 'Sigue el 7 dic · tus días no corren']]);
    // Las dos solicitudes aceptadas sí salen.
    expect(g.filas.filter((f) => f.titulo === 'El estudio aceptó tu solicitud')).toHaveLength(2);
  });

  it('lo que regresa una pausa, con la misma hora, sale siempre en el mismo orden', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    // Reservadas al revés del orden de sus clases.
    await reservar('2026-12-03', '08:00');
    await reservar('2026-12-02', '18:00');
    const r = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: p, fromDate: '2026-12-02', toDate: '2026-12-04', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    for (let vez = 0; vez < 3; vez++) {
      const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
      expect(g.filas.filter((f) => f.titulo === 'Tu pausa regresó una clase').map((f) => [f.detalle, f.delta, f.regreso])).toEqual([
        ['Jue 3 dic, 8:00 AM · regresó a tu paquete', 1, true],
        ['Mié 2 dic, 6:00 PM · regresó a tu paquete', 1, true],
      ]);
    }
  });

  it('la pausa que todavía no empieza solo dice que se aceptó; la que se acepta el día que empieza va después de aceptarse', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const futura = await requestFreeze(db, alumna(sofia), { studentId: sofia, packageId: p, fromDate: '2026-12-05', toDate: '2026-12-08', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: futura.requestId, accept: true }, NOW);
    let pausa = (await loadMovimientos(db, sofia, NOW)).grupos[0].filas.filter((f) => f.icono === 'pausa');
    expect(pausa.map((f) => f.titulo)).toEqual(['El estudio aceptó tu solicitud']);
    expect(pausa[0]).toMatchObject({ detalle: 'Congelar del 5 dic al 8 dic', cuando: 'Hoy' });

    // Otra alumna: la pausa se acepta a media mañana del día en que empieza.
    const sara = await makeStudent(db, 'Sara');
    const q = await grantPackage(db, SISTEMA, { studentId: sara, typeKey: '12' }, NOW);
    const hoy = await requestFreeze(db, alumna(sara), { studentId: sara, packageId: q, fromDate: '2026-11-30', toDate: '2026-12-03', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: hoy.requestId, accept: true }, at('2026-11-30', '11:00'));
    pausa = (await loadMovimientos(db, sara, at('2026-11-30', '12:00'))).grupos[0].filas.filter((f) => f.icono === 'pausa');
    expect(pausa.map((f) => [f.titulo, f.cuando])).toEqual([
      ['Tu paquete entró en pausa', 'Hoy'],
      ['El estudio aceptó tu solicitud', 'Hoy'],
    ]);
  });

  it('el paquete anterior va aparte, cerrado, y solo el último', async () => {
    const viejo = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, at('2026-11-01', '09:00'));
    await reservar('2026-11-02', '10:00', at('2026-11-01', '10:00'));
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    expect(grupos.map((g) => g.titulo)).toEqual(['Paquete 12 clases', 'Clase muestra']);
    expect(grupos[1]).toMatchObject({ id: viejo, derecha: null });
    // Como el dibujo («Vie 27 nov» → «lo terminaste el 27 nov»): el día de su última clase, no el día en que la reservó.
    expect(grupos[1].anterior).toBe('1 clase · la terminaste el 2 nov');
    expect(grupos[1].filas.map((f) => f.titulo)).toEqual(['Reservaste una clase', 'Recibiste tu clase muestra']);
  });

  it('de los paquetes que ya terminaron sale solo el último; el que venció con clases dice cuándo venció', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, at('2026-09-01', '09:00'));
    // El 1 oct la muestra todavía sirve (vence ese día con su clase): el de 3 va en fila (regla 1, 2d), empieza el 2 y vence el 1 nov.
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, at('2026-10-01', '09:00'));
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    expect(grupos.map((g) => [g.titulo, g.anterior])).toEqual([['Paquete 3 clases', '3 clases · venció el 1 nov']]);
  });

  it('el último que terminó se elige por el día en que terminó, no por el día en que vence', async () => {
    // Se acabó sus 3 clases el 8 nov, aunque el paquete vence hasta el 5 dic.
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, at('2026-11-05', '09:00'));
    for (const dia of ['2026-11-06', '2026-11-07', '2026-11-08']) await reservar(dia, '08:00', at('2026-11-05', '10:00'));
    // La clase muestra venció ayer sin usarse.
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, at('2026-10-30', '09:00'));
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    expect(grupos.map((g) => [g.titulo, g.anterior])).toEqual([['Clase muestra', '1 clase · venció el 29 nov']]);
  });

  it('cambiar de clase sale una sola vez, sin número', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-01', '08:00');
    const otra = await makeClass(db, studio, '2026-12-02', '08:00');
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: b, toClassId: otra }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas.map((f) => [f.titulo, f.delta])).toEqual([
      ['Cambiaste de clase', null],
      ['Reservaste una clase', -1],
      ['Recibiste tu paquete de 12 clases', 12],
    ]);
    expect(g.filas[0].detalle).toMatch(/^Ahora: Mié 2 dic, 8:00 AM con /);
    expect(g.derecha).toBe('te quedan 11');
  });

  it('cambiar dos veces sale dos veces, cada una con su clase nueva', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const b = await reservar('2026-12-01', '08:00');
    const segunda = await makeClass(db, studio, '2026-12-02', '08:00');
    const tercera = await makeClass(db, studio, '2026-12-03', '08:00');
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: b, toClassId: segunda }, NOW);
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: r.bookingId, toClassId: tercera }, NOW);
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    expect(g.filas.map((f) => [f.titulo, f.detalle?.replace(/ con .*/, '')])).toEqual([
      ['Cambiaste de clase', 'Ahora: Jue 3 dic, 8:00 AM'],
      ['Cambiaste de clase', 'Ahora: Mié 2 dic, 8:00 AM'],
      ['Reservaste una clase', 'Mar 1 dic, 8:00 AM'],
      ['Recibiste tu paquete de 12 clases', 'Te lo registró el estudio · vence el 30 dic'],
    ]);
  });

  it('el ajuste del equipo lleva solo su título: ni su nota ni quién lo hizo, y no va en tierra (B8)', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await db.insert(creditMovement).values({ packageId: p, studentId: sofia, delta: 2, reason: 'ajuste', actorKind: 'sistema', note: 'Se quejó del aire acondicionado' });
    const [g] = (await loadMovimientos(db, sofia, NOW)).grupos;
    const ajuste = g.filas.find((f) => f.icono === 'ajuste');
    expect(ajuste).toMatchObject({ titulo: 'El estudio ajustó tus clases', detalle: null, delta: 2, regreso: false });
    expect(JSON.stringify(g)).not.toContain('aire acondicionado');
  });

  it('devolverle una clase con el paquete vencido: las que no usó salen como que se cerraron, no como un ajuste', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const falto = await reservar('2026-12-01', '08:00');
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, falto));
    const LUEGO = at('2027-01-05', '10:00'); // el paquete venció el 30 dic
    await devolverClase(db, await makeEquipo(db, 'duena'), { studentId: sofia, bookingId: falto, motivo: 'error_nuestro', dias: 15 }, LUEGO);
    const g = (await loadMovimientos(db, sofia, LUEGO)).grupos.find((x) => x.id === p)!;
    const filas = g.filas.map((f) => [f.titulo, f.detalle, f.delta]);
    expect(filas).toContainEqual(['Se cerraron las clases que no usaste', 'Tu paquete ya había vencido', -11]);
    expect(filas.map(([t]) => t)).toContain('El estudio te regresó una clase');
    expect(filas.map(([t]) => t)).not.toContain('El estudio ajustó tus clases');
    expect(JSON.stringify(g)).not.toContain('Error nuestro');
  });

  it('revivir el vencido con Ajustar (le dejan 2): las que no usó se cierran y el ajuste dice +2, nunca −9 (revisión adversaria del dinero, 2)', async () => {
    const p = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const LUEGO = at('2027-01-05', '10:00'); // el paquete venció el 30 dic con 12 sin usar
    await ajustarPaquete(db, await makeEquipo(db, 'duena'), { studentId: sofia, packageId: p, quedan: 2, vence: '2027-01-20', motivo: 'salud_viaje' }, LUEGO);
    const g = (await loadMovimientos(db, sofia, LUEGO)).grupos.find((x) => x.id === p)!;
    const filas = g.filas.map((f) => [f.titulo, f.detalle, f.delta]);
    expect(filas).toContainEqual(['Se cerraron las clases que no usaste', 'Tu paquete ya había vencido', -12]);
    expect(filas).toContainEqual(['El estudio ajustó tus clases', null, 2]);
    expect(filas.map(([, , d]) => d)).not.toContain(-10);
  });

  it('solo ve lo suyo', async () => {
    const sara = await makeStudent(db, 'Sara');
    const mio = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await grantPackage(db, SISTEMA, { studentId: sara, typeKey: '3' }, NOW);
    // Las dos en la misma clase, y Sara en otra más.
    const cls = await makeClass(db, studio, '2026-12-01', '08:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await book(db, alumna(sara), { studentId: sara, classId: cls }, NOW);
    const otra = await makeClass(db, studio, '2026-12-02', '08:00');
    await book(db, alumna(sara), { studentId: sara, classId: otra }, NOW);
    const { grupos } = await loadMovimientos(db, sofia, NOW);
    expect(grupos.map((g) => [g.id, g.titulo, g.derecha])).toEqual([[mio, 'Paquete 12 clases', 'te quedan 11']]);
    expect(grupos[0].filas.map((f) => [f.titulo, f.detalle])).toEqual([
      ['Reservaste una clase', 'Mar 1 dic, 8:00 AM con Gaby'],
      ['Recibiste tu paquete de 12 clases', 'Te lo registró el estudio · vence el 30 dic'],
    ]);
    expect((await loadMovimientos(db, sara, NOW)).grupos[0].filas).toHaveLength(3);
  });
});
