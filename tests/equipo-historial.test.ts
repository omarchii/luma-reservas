import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, creditMovement, packageAdjustment } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NOTA_SIN_LUGAR, NOTA_VENTA_ANULADA } from '@/lib/booking/notas';
import { grantPackage } from '@/lib/booking/packages';
import { HISTORIAL_MAX, historialAlumna, type TipoRenglon } from '@/lib/equipo/historial';
import { cambiarPorAlumna, cancelarTardeYRegresar, reservarPorAlumna } from '@/lib/equipo/reservas';
import { ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { comoEquipo } from '@/lib/equipo/acceso';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { addDays, dayLabelShort, studioDate } from '@/lib/booking/time';
import { vioDe } from './helpers/vio';

let db: Db;
let studio: Studio;
let ana: string;
const NOW = at('2026-11-23', '10:00');
/** Todo en efectivo, por el precio de lista. */
const efectivo = (cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method: 'efectivo' as const, amountCents: cents }] });
/** «la del mié 25 nov», como lo dice el título de un renglón. */
const del = (dia: string) => `la del ${dayLabelShort(dia).toLowerCase()}`;
/** Un renglón como se pinta: título, número, lo de abajo y cuándo. */
const ver = (r: { titulo: string; numero: string | null; detalle: string | null; cuando: string }) => [r.titulo, r.numero, r.detalle, r.cuando];
beforeEach(async () => {
  db = await createTestDb();
  // `makeMember` reparte permisos: el catálogo tiene que estar (llave foránea a `permission`, B7).
  await syncCatalog(db);
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});

describe('lo que ha pasado', () => {
  it('revivir el vencido con Ajustar (le dejan 2 de 12 sin usar): «+2», nunca «−10»; si se deshace, «−2» (revisión adversaria del dinero, 2)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const packageId = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const LUEGO = at('2027-01-05', '10:00'); // venció el 23 dic
    const r = await ajustarPaquete(db, gerencia, { studentId: ana, packageId, quedan: 2, vence: '2027-01-20', motivo: 'salud_viaje' }, LUEGO);
    let h = await historialAlumna(db, gerencia, ana, LUEGO);
    expect(h.filter((x) => x.tipo === 'ajuste').map((x) => [x.numero, x.detalle])).toEqual([['+2', 'Salud o viaje · hasta el 20 ene']]);
    await deshacerCambio(db, gerencia, { studentId: ana, adjustmentId: r.adjustmentId }, LUEGO);
    h = await historialAlumna(db, gerencia, ana, LUEGO);
    expect(h.filter((x) => x.tipo === 'deshecho').map((x) => x.numero)).toEqual(['−2']);
  });
  it('cada cosa con quién la hizo, del más nuevo al más viejo; cambiar de clase, en un solo renglón', async () => {
    // Reloj real: los movimientos se fechan con la hora de la base y los cambios del equipo con el `now` del servicio.
    const ahora = () => new Date();
    const dia = (n: number) => addDays(studioDate(new Date()), n);
    const m = await makeMember(db, { name: 'Ximena', role: 'recepcion', permissions: [...DEFAULT_ROLE_TEMPLATES.recepcion] });
    const ximena = await comoEquipo(db, { ...m, role: 'recepcion' });
    await venderPaquete(db, ximena, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, ahora());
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
    // Como el dibujo (p2-linea.js:158-163): un título corto, el número con signo y abajo quién o cómo, y cuándo.
    expect(h.map(ver)).toEqual([
      ['Ximena deshizo la devolución', '−1', `La del ${dayLabelShort(dia(2)).toLowerCase()}`, 'hoy'],
      ['Ximena le regresó una clase', '+1', `La del ${dayLabelShort(dia(2)).toLowerCase()} · se enfermó`, 'hoy'],
      [`Ximena la cambió a ${del(dia(4))}`, null, `En vez de ${del(dia(3))}`, 'hoy'],
      [`Ximena le reservó ${del(dia(3))}`, '−1', 'En el estudio', 'hoy'],
      [`Reservó ${del(dia(2))}`, '−1', 'Ella, en su app', 'hoy'],
      ['Ximena le vendió 12 clases', '+12', '$2,100 en efectivo', 'hoy'],
    ]);
  });
  it('acomodar la fila por una pausa (+1 «pausa» y −1 «reserva» en la misma reserva) no inventa un «le reservó» (C11)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const r = await book(db, alumna(ana), { studentId: ana, classId: c }, NOW);
    // Lo que escribe fila.ts:186-187, con la misma hora (misma transacción).
    const t = at('2026-11-24', '09:00');
    await db.insert(creditMovement).values([
      { packageId: r.packageId, studentId: ana, delta: 1, reason: 'pausa', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
      { packageId: r.packageId, studentId: ana, delta: -1, reason: 'reserva', bookingId: r.bookingId, actorKind: 'sistema', createdAt: t },
    ]);
    const h = await historialAlumna(db, recepcion, ana, NOW);
    expect(h.filter((x) => x.titulo.startsWith('Reservó'))).toHaveLength(1);
    expect(h.find((x) => x.tipo === 'pausa')).toMatchObject({ titulo: 'Se le regresó una clase', numero: '+1', detalle: 'Por su pausa' });
  });
  it('se quedó sin lugar porque un reformer salió de uso: el estudio canceló su reserva, no ella ni la clase (I-3)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const r = await book(db, alumna(ana), { studentId: ana, classId: c }, NOW);
    // Lo que escribe `sacarReformerDeUso` (reformer-fuera.ts) a quien se queda sin lugar.
    await db.update(booking).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(booking.id, r.bookingId));
    await db.insert(creditMovement).values({ packageId: r.packageId, studentId: ana, delta: 1, reason: 'clase_cancelada', bookingId: r.bookingId, note: NOTA_SIN_LUGAR, actorKind: 'equipo', actorId: recepcion.id });
    const [h] = await historialAlumna(db, recepcion, ana, NOW);
    expect(h).toMatchObject({ titulo: 'El estudio canceló su reserva', numero: '+1', detalle: 'La del mié 25 nov · un reformer salió de uso' });
  });
  it('se anuló la venta de su paquete: el estudio canceló su reserva; pasar otra al paquete nuevo no sale (3c)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    const c = await makeClass(db, studio, '2026-11-25', '08:00');
    const r = await book(db, alumna(ana), { studentId: ana, classId: c }, NOW);
    const antes = (await historialAlumna(db, recepcion, ana, NOW)).length;
    const mov = { packageId: r.packageId, studentId: ana, bookingId: r.bookingId, actorKind: 'equipo', actorId: recepcion.id };
    await db.insert(creditMovement).values({ ...mov, delta: 1, reason: 'cambio_paquete' });
    expect(await historialAlumna(db, recepcion, ana, NOW)).toHaveLength(antes);
    await db.update(booking).set({ status: 'cancelada', cancelledAt: NOW }).where(eq(booking.id, r.bookingId));
    await db.insert(creditMovement).values({ ...mov, delta: 1, reason: 'clase_cancelada', note: NOTA_VENTA_ANULADA });
    const [h] = await historialAlumna(db, recepcion, ana, NOW);
    expect(h).toMatchObject({ titulo: 'El estudio canceló su reserva', numero: '+1', detalle: 'La del mié 25 nov' });
  });
  it('canceló tarde y se le regresó la clase: el renglón de la cancelación lo dice; si se deshace, ya no (menor 2)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    // «Cancelar tarde y regresar»: la misma persona, de una vez.
    const c1 = await makeClass(db, studio, '2026-11-25', '08:00');
    const b1 = (await reservarPorAlumna(db, recepcion, { studentId: ana, classId: c1 }, NOW)).bookingId;
    await cancelarTardeYRegresar(db, recepcion, { studentId: ana, bookingId: b1, motivo: 'se_enfermo' }, at('2026-11-25', '05:00'));
    // Ella cancela tarde y luego el estudio se la devuelve (y lo deshace).
    const c2 = await makeClass(db, studio, '2026-11-26', '08:00');
    const b2 = (await book(db, alumna(ana), { studentId: ana, classId: c2 }, NOW)).bookingId;
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: b2, expected: 'tarde' }, at('2026-11-26', '05:00'));
    const d = await devolverClase(db, recepcion, { studentId: ana, bookingId: b2, motivo: 'error_nuestro' }, at('2026-11-26', '10:00'));
    const tardes = async () =>
      (await historialAlumna(db, recepcion, ana, at('2026-11-26', '11:00'))).filter((r) => r.tipo === 'cancelacion_tarde').map((r) => [r.titulo, r.numero, r.detalle]);
    // La del 26 es la del día en que se lee: «la clase de hoy».
    expect(await tardes()).toEqual([
      ['Canceló la clase de hoy', null, 'Tarde · se le regresó la clase'],
      [`${recepcion.name} canceló la del mié 25 nov`, null, 'Tarde · se le regresó la clase'],
    ]);
    await deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: d.adjustmentId }, at('2026-11-26', '10:05'));
    expect((await tardes())[0]).toEqual(['Canceló la clase de hoy', null, 'Tarde']);
  });
  it('con más de HISTORIAL_MAX trae solo los más recientes, del más nuevo al más viejo; los empates, el que se armó después arriba; la base no lee de más', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const { packageId } = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    // Después de la venta (que se fecha con el reloj real), de dos en dos con la misma hora: 200 movimientos en 100 minutos.
    const base = at('2030-01-01', '08:00').getTime();
    const minuto = (n: number) => new Date(base + n * 60_000);
    const movs = Array.from({ length: 200 }, (_, i) => ({ id: randomUUID(), at: minuto(Math.floor(i / 2)) }));
    await db.insert(creditMovement).values(movs.map((x) => ({ id: x.id, packageId, studentId: ana, delta: -1, reason: 'reserva', actorKind: 'alumna', createdAt: x.at })));
    // 70 ajustes con la misma hora, entre los movimientos: los distingue su orden (y su +N).
    const tAjustes = new Date(base + 80.5 * 60_000);
    const ajustes: { id: string; orden: number }[] = [];
    for (let i = 1; i <= 70; i++) {
      const [a] = await db
        .insert(packageAdjustment)
        .values({ studentId: ana, packageId, kind: 'ajustar', reason: 'correccion', classesDelta: i, expiresBefore: '2030-02-01', expiresAfter: '2030-02-01', movimientosDespues: 0, createdBy: recepcion.id, createdAt: tAjustes })
        .returning({ id: packageAdjustment.id, orden: packageAdjustment.orden });
      ajustes.push(a);
    }
    // Lo esperado: por hora; en empate, el último movimiento leído (createdAt y luego id) y el ajuste de mayor orden, arriba.
    const esperado = [
      ...movs.map((x) => ({ id: x.id, at: x.at.getTime(), desempate: x.id })),
      ...ajustes.map((a) => ({ id: a.id, at: tAjustes.getTime(), desempate: String(a.orden).padStart(6, '0') })),
    ]
      .sort((x, y) => y.at - x.at || (y.desempate > x.desempate ? 1 : -1))
      .slice(0, HISTORIAL_MAX);

    // Cuántas filas trae cada lectura de la base (tope en SQL, no en JS).
    const client = (db as unknown as { $client: { query: (...a: unknown[]) => Promise<{ rows: unknown[] }> } }).$client;
    const query = client.query.bind(client);
    const filas: { sql: string; n: number }[] = [];
    const espia = vi.spyOn(client, 'query').mockImplementation(async (...a: unknown[]) => {
      const r = await query(...a);
      filas.push({ sql: String(a[0]), n: r.rows.length });
      return r;
    });
    const h = await historialAlumna(db, recepcion, ana, NOW);
    espia.mockRestore();

    expect(h).toHaveLength(HISTORIAL_MAX);
    expect(h.map((r) => r.id)).toEqual(esperado.map((x) => x.id));
    // Arriba, los 38 movimientos de los minutos 81 a 99; luego los 22 ajustes de mayor orden, del +70 al +49.
    expect(h.slice(0, 38).every((r) => r.titulo === 'Reservó una clase' && r.numero === '−1' && r.detalle === 'Ella, en su app')).toBe(true);
    expect(h.slice(38).map(ver)).toEqual(Array.from({ length: 22 }, (_, i) => [`${recepcion.name} ajustó lo suyo`, `+${70 - i}`, 'Corrección', '1 ene 2030']));
    const leidas = (tabla: string) => filas.filter((f) => new RegExp(`from "${tabla}"`).test(f.sql)).map((f) => f.n);
    expect(leidas('credit_movement')).toEqual([HISTORIAL_MAX * 3]);
    expect(leidas('package_adjustment')).toEqual([HISTORIAL_MAX]);
  });
  it('lo que hizo Soporte sale como «El estudio»; un pago mixto dice cuánto con cada forma; sin «Ver las alumnas» no se lee; dada de baja, no se encuentra', async () => {
    const soporte = await comoEquipo(db, { ...(await makeMember(db, { name: 'Dev', role: 'duena', support: true, permissions: [...DEFAULT_ROLE_TEMPLATES.duena] })), role: 'duena' });
    const pago = { cortesia: false as const, precioVisto: 60000, pagos: [{ method: 'tarjeta' as const, amountCents: 40000 }, { method: 'transferencia' as const, amountCents: 20000 }] };
    await venderPaquete(db, soporte, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago }, NOW);
    expect((await historialAlumna(db, soporte, ana, NOW))[0]).toMatchObject({ titulo: 'El estudio le vendió 3 clases', numero: '+3', detalle: '$600: $400 con tarjeta y $200 por transferencia' });
    await expect(historialAlumna(db, await makeEquipo(db, 'coach'), ana, NOW)).rejects.toThrow();
    const { student } = await import('@/db/schema');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(historialAlumna(db, soporte, ana, NOW)).rejects.toThrow('No encontramos a esa alumna.');
  });
});

describe('lo que suma el plan de Alumnas (tarea 1)', () => {
  it('cada renglón trae de qué es (`tipo`, para su ícono), su título, su número con signo y lo de abajo; salen los trece', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const gerencia = await makeEquipo(db, 'duena');
    const { packageId } = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) }, NOW);
    await venderPaquete(db, gerencia, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: true } }, NOW);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    const clase = (dia: string) => makeClass(db, studio, dia, '08:00');
    const [c1, c2, c3, c4, c5, c6] = [
      await clase('2026-11-24'), await clase('2026-11-25'), await clase('2026-11-26'), await clase('2026-11-27'), await clase('2026-11-28'), await clase('2026-11-29'),
    ];
    // Reserva de ella y del equipo, y un cambio de clase.
    await book(db, alumna(ana), { studentId: ana, classId: c1 }, NOW);
    const b2 = (await reservarPorAlumna(db, recepcion, { studentId: ana, classId: c2 }, NOW)).bookingId;
    await cambiarPorAlumna(db, recepcion, { studentId: ana, bookingId: b2, toClassId: c3 }, NOW);
    // Cancela a tiempo y tarde.
    const b4 = (await book(db, alumna(ana), { studentId: ana, classId: c4 }, NOW)).bookingId;
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: b4, expected: 'a_tiempo' }, NOW);
    const b5 = (await book(db, alumna(ana), { studentId: ana, classId: c5 }, NOW)).bookingId;
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: b5, expected: 'tarde' }, at('2026-11-28', '05:00'));
    // Lo que escriben una clase que cancela el estudio y una pausa (como las pruebas de arriba).
    await db.insert(creditMovement).values([
      { packageId, studentId: ana, delta: 1, reason: 'clase_cancelada', actorKind: 'sistema' },
      { packageId, studentId: ana, delta: 1, reason: 'pausa', actorKind: 'sistema' },
    ]);
    // Le regresa una clase y lo deshace (seguidos: si algo cambia en medio, ya no se deshace); luego un ajuste.
    const b6 = (await book(db, alumna(ana), { studentId: ana, classId: c6 }, NOW)).bookingId;
    await db.update(booking).set({ status: 'falta' }).where(eq(booking.id, b6));
    const d = await devolverClase(db, recepcion, { studentId: ana, bookingId: b6, motivo: 'se_enfermo' }, NOW);
    await deshacerCambio(db, recepcion, { studentId: ana, adjustmentId: d.adjustmentId }, NOW);
    await ajustarPaquete(db, gerencia, { studentId: ana, packageId, quedan: 20, motivo: 'correccion' }, NOW);
    // Lo que escribe `darDeAlta` (alumna-datos.ts:98).
    await logAudit(db, { actorId: recepcion.id, action: 'alumna.alta', entity: 'alumna', entityId: ana, summary: 'Dio de alta a Ana' });

    const h = await historialAlumna(db, gerencia, ana, NOW);
    // Título, número con signo (o nada) y lo de abajo de cada uno de los trece (sin el cuándo: el reloj de la base).
    const forma: Record<TipoRenglon, [RegExp, string | RegExp | null, RegExp | null]> = {
      venta: [/^.+ le vendió 12 clases$/, '+12', /^\$2,100 en efectivo$/],
      cortesia: [/^.+ le dio 3 clases$/, '+3', /^Cortesía$/],
      paquete: [/^El estudio le dio 3 clases$/, '+3', null],
      reserva: [/^(Reservó|.+ le reservó) la del /, '−1', /^(Ella, en su app|En el estudio)$/],
      cambio: [/^.+ la cambió a la del /, null, /^En vez de la del /],
      cancelacion: [/^Canceló la del /, '+1', /^A tiempo$/],
      cancelacion_tarde: [/^Canceló la del /, null, /^Tarde$/],
      clase_cancelada: [/^El estudio canceló una clase$/, '+1', null],
      pausa: [/^Se le regresó una clase$/, '+1', /^Por su pausa$/],
      devolucion: [/^.+ le regresó una clase$/, '+1', /^La del .+ · se enfermó$/],
      ajuste: [/^.+ ajustó lo suyo$/, /^[+−]\d+$/, /^Corrección$/],
      deshecho: [/^.+ deshizo la devolución$/, '−1', /^La del /],
      alta: [/^.+ la dio de alta$/, null, /^En el estudio$/],
    };
    for (const r of h) {
      const [titulo, numero, detalle] = forma[r.tipo];
      expect(r.titulo, r.tipo).toMatch(titulo);
      if (numero instanceof RegExp) expect(r.numero, r.tipo).toMatch(numero);
      else expect(r.numero, r.tipo).toBe(numero);
      if (detalle) expect(r.detalle, r.tipo).toMatch(detalle);
      else expect(r.detalle, r.tipo).toBeNull();
      expect(r.cuando, r.tipo).toMatch(/^(hoy|ayer|\d{1,2} [a-z]{3}( \d{4})?)$/);
    }
    expect(new Set(h.map((r) => r.tipo))).toEqual(new Set(Object.keys(forma)));
  });
});
