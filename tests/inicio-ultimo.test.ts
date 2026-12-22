import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking } from '@/db/schema';
import { VER_COMO } from '@/lib/audit';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { requestFreeze } from '@/lib/booking/freeze';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { contestarPausa } from '@/lib/equipo/pausas';
import { venderPaquete } from '@/lib/equipo/ventas';
import { PERMISO_DE_ENTIDAD, haceCuanto, leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

const NOW = at('2026-12-09', '10:00');

describe('puras', () => {
  it('hace cuánto: minutos, horas de hoy, o la hora si fue antes de hoy', () => {
    expect(haceCuanto(at('2026-12-09', '09:55'), NOW)).toBe('hace 5 min');
    expect(haceCuanto(at('2026-12-09', '09:00'), NOW)).toBe('hace 1 h');
    expect(haceCuanto(at('2026-12-09', '09:59'), NOW)).toBe('hace 1 min');
    expect(haceCuanto(at('2026-12-09', '10:00'), NOW)).toBe('ahora');
    expect(haceCuanto(at('2026-12-08', '18:30'), NOW)).toBe('6:30 PM');
  });
  it('toda entidad que escribe el código tiene su permiso (o se deja fuera a propósito)', () => {
    const archivos = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? archivos(join(d, f)) : f.endsWith('.ts') ? [join(d, f)] : []));
    const entidades = new Set(archivos(join(process.cwd(), 'src')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/entity: '([a-z_]+)'/g)].map((m) => m[1])));
    expect(entidades.size).toBeGreaterThan(0);
    expect([...entidades].filter((x) => !(x in PERMISO_DE_ENTIDAD))).toEqual([]);
  });
});

describe('la lectura', () => {
  let db: Db;
  let studio: Studio;
  beforeEach(async () => {
    db = await createTestDb();
    studio = await makeStudio(db);
  });
  async function sofiaReserva(hora: string, fecha = '2026-12-09') {
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const cls = await makeClass(db, studio, fecha, hora);
    const r = await book(db, alumna(id), { studentId: id, classId: cls }, at('2026-12-09', '09:55'));
    return { id, cls, bookingId: r.bookingId };
  }

  it('lo que hizo la alumna en su app, los cuatro más recientes, el más nuevo primero', async () => {
    await sofiaReserva('18:00');
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r[0]).toMatchObject({ quien: 'Sofía', texto: 'reservó la clase de las 6:00 PM', cuando: 'hace 5 min' });
  });

  it('solo los cuatro más recientes, del más nuevo al más viejo', async () => {
    for (const [i, hora] of ['13:00', '14:00', '15:00', '16:00', '17:00'].entries()) {
      const id = await makeStudent(db, `Alumna${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
      await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-09', hora) }, at('2026-12-09', `09:5${i}`));
    }
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.map((x) => `${x.quien} ${x.cuando}`)).toEqual(['Alumna4 hace 6 min', 'Alumna3 hace 7 min', 'Alumna2 hace 8 min', 'Alumna1 hace 9 min']);
  });

  it('lo que hizo el equipo por ella no sale como suyo; una clase cancelada por el estudio, tampoco', async () => {
    // Quién lo hizo sale de `credit_movement.actor_kind`, no de la bitácora (cambio aprobado por el usuario el 2026-12-07).
    const equipo = { kind: 'equipo', id: (await makeEquipo(db, 'recepcion')).id } as const;
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const r1 = await book(db, equipo, { studentId: id, classId: await makeClass(db, studio, '2026-12-09', '18:00') }, at('2026-12-09', '09:55'));
    await cancelBooking(db, equipo, { studentId: id, bookingId: r1.bookingId }, at('2026-12-09', '09:56'));
    const otra = await sofiaReserva('19:00'); // ella reservó, pero el estudio canceló la clase
    await cancelClass(db, SISTEMA, { classId: otra.cls }, at('2026-12-09', '09:58'));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.filter((x) => x.quien === 'Sofía')).toEqual([]);
  });

  it('las reservas que cancela una pausa aceptada no salen como «canceló»', async () => {
    const id = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-12', '08:00') }, at('2026-12-06', '08:00'));
    const { requestId } = await requestFreeze(db, alumna(id), { studentId: id, packageId, fromDate: '2026-12-12', toDate: '2026-12-13', reason: 'viaje' }, at('2026-12-06', '09:00'));
    expect(await contestarPausa(db, await makeEquipo(db, 'duena'), { requestId, accept: true }, at('2026-12-09', '09:58'))).toMatchObject({ regresaron: 1 });
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.filter((x) => x.texto.startsWith('canceló'))).toEqual([]);
  });

  it('un cambio de clase no sale como «reservó» ni «canceló»', async () => {
    const s = await sofiaReserva('18:00', '2026-12-10');
    const nueva = await makeClass(db, studio, '2026-12-10', '19:00');
    await moveBooking(db, alumna(s.id), { studentId: s.id, bookingId: s.bookingId, toClassId: nueva }, at('2026-12-09', '09:57'));
    const textos = (await leerUltimo(db, await makeEquipo(db, 'duena'), NOW)).map((x) => x.texto);
    // La de las 6 sí la reservó ella; la de las 7 salió de un cambio.
    expect(textos).toEqual(['reservó la clase de las 6:00 PM']);
  });

  it('las cancelaciones salen aunque haya más de 20 reservas en pie', async () => {
    // Con una sola consulta ordenada por `cancelledAt desc`, las 25 sin cancelar van primero y llenan el tope de 20.
    const id = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const r0 = await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-09', '18:00') }, at('2026-12-09', '09:30'));
    for (let i = 0; i < 25; i++) {
      const otra = await makeStudent(db, `Otra${i}`);
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, at('2026-12-01', '07:00'));
      const cls = await makeClass(db, studio, '2026-12-10', `${String(6 + (i % 14)).padStart(2, '0')}:${i < 14 ? '00' : '30'}`);
      await book(db, alumna(otra), { studentId: otra, classId: cls }, at('2026-12-09', '09:40'));
    }
    await cancelBooking(db, alumna(id), { studentId: id, bookingId: r0.bookingId }, at('2026-12-09', '09:50'));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), at('2026-12-09', '09:52'));
    expect(r.map((x) => x.texto)).toContain('canceló a tiempo la de las 6:00 PM');
  });

  it('lo de la alumna sale aunque el equipo haya reservado y cancelado mucho después (el filtro va antes del tope)', async () => {
    // Antes se tomaban 20 reservas y 20 cancelaciones y luego se veía quién las hizo: 25 del equipo más nuevas las
    // llenaban y lo de la alumna quedaba fuera.
    await sofiaReserva('18:00');
    const t = await sofiaReserva('19:00');
    await cancelBooking(db, alumna(t.id), { studentId: t.id, bookingId: t.bookingId }, at('2026-12-09', '09:56'));
    const equipo = { kind: 'equipo', id: (await makeEquipo(db, 'recepcion')).id } as const;
    for (let i = 0; i < 25; i++) {
      const otra = await makeStudent(db, `Otra${i}`);
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, at('2026-12-01', '07:00'));
      const cls = await makeClass(db, studio, '2026-12-10', `${String(6 + (i % 14)).padStart(2, '0')}:${i < 14 ? '00' : '30'}`);
      const b = await book(db, equipo, { studentId: otra, classId: cls }, at('2026-12-09', '09:57'));
      await cancelBooking(db, equipo, { studentId: otra, bookingId: b.bookingId }, at('2026-12-09', '09:58'));
    }
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    // Las dos reservas son de las 9:55 (mismo minuto: el orden entre ellas lo da el id), por eso se ordena.
    expect(r.filter((x) => x.quien === 'Sofía').map((x) => x.texto).sort()).toEqual(['canceló a tiempo la de las 7:00 PM', 'reservó la clase de las 6:00 PM', 'reservó la clase de las 7:00 PM']);
  });

  it('cancelar a tiempo y tarde', async () => {
    const s = await sofiaReserva('18:00');
    await cancelBooking(db, alumna(s.id), { studentId: s.id, bookingId: s.bookingId }, at('2026-12-09', '09:57'));
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW))[0].texto).toBe('canceló a tiempo la de las 6:00 PM');
    const t = await sofiaReserva('13:00');
    await cancelBooking(db, alumna(t.id), { studentId: t.id, bookingId: t.bookingId, expected: 'tarde' }, at('2026-12-09', '09:58'));
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW))[0]).toMatchObject({ quien: 'Sofía', texto: 'canceló tarde la de la 1:00 PM', cuando: 'hace 2 min' });
  });

  it('pasó lista: un renglón por clase, a la hora de su última marca; lo que marca Soporte no sale', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const ocho = await makeClass(db, studio, '2026-12-09', '08:00');
    const siete = await makeClass(db, studio, '2026-12-09', '07:00');
    const reserva = async (cls: string) => {
      const id = await makeStudent(db, 'Ana');
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
      return (await book(db, alumna(id), { studentId: id, classId: cls }, at('2026-12-08', '10:00'))).bookingId;
    };
    const [a, b, c] = [await reserva(ocho), await reserva(ocho), await reserva(siete)];
    await markAttendance(db, { kind: 'equipo', id: coach.id }, { bookingId: a, mark: 'llego' }, at('2026-12-09', '09:02'));
    await markAttendance(db, { kind: 'equipo', id: coach.id }, { bookingId: b, mark: 'falta' }, at('2026-12-09', '09:04'));
    const soporte = await makeMember(db, { support: true });
    await markAttendance(db, { kind: 'equipo', id: soporte.id }, { bookingId: c, mark: 'llego' }, at('2026-12-09', '09:06'));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r[0]).toMatchObject({ quien: coach.name.split(' ')[0], texto: 'pasó lista de las 8:00 AM', cuando: 'hace 56 min' });
    expect(r.filter((x) => x.texto.startsWith('pasó lista'))).toHaveLength(1);
  });

  it('las frases de la bitácora con su sujeto, sin repetirlo', async () => {
    await db.insert(auditLog).values({ actorId: null, action: 'web.publicada', entity: 'publicacion', summary: 'La página quedó publicada', createdAt: at('2026-12-09', '09:50') });
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.find((x) => x.texto === 'La página quedó publicada')).toMatchObject({ quien: '' });
  });

  it('una venta sale sin el dinero (el dinero no entra en el Inicio)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } }, NOW);
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.find((x) => x.id.startsWith('a:'))).toMatchObject({ quien: recepcion.name.split(' ')[0], texto: 'le vendió 12 clases a Ana' });
    expect(r.map((x) => x.texto).join(' ')).not.toMatch(/\$|efectivo/);
  });

  it('cada renglón solo a quien puede ver esa parte; la coach no ve nada', async () => {
    await db.insert(auditLog).values({ actorId: null, action: 'estudio.guardar', entity: 'estudio', summary: 'Cambió el horario de atención', createdAt: at('2026-12-09', '09:50') });
    await sofiaReserva('18:00');
    // Sin cuenta: «LÜMA cambió el horario de atención» (activityText), partido en quién y qué.
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW)).find((x) => x.texto === 'cambió el horario de atención')).toMatchObject({ quien: 'LÜMA' });
    const recepcion = (await leerUltimo(db, await makeEquipo(db, 'recepcion'), NOW)).map((x) => x.texto);
    expect(recepcion).not.toContain('cambió el horario de atención');
    expect(recepcion).toContain('reservó la clase de las 6:00 PM');
    expect(await leerUltimo(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW)).toEqual([]);
  });

  it('Ajustes: el horario y los reformers salen a quien ve todas las clases; paquetes, políticas, textos e ícono, nunca', async () => {
    // Las cuatro que no salen son las más nuevas: si salieran, taparían a las otras dos (se enseñan cuatro).
    await db.insert(auditLog).values([
      { actorId: null, action: 'horario.guardar', entity: 'horario', entityId: '1-manana', summary: 'Cambió el lunes en la mañana desde el lun 15 dic: Cami, 8:00 AM y 9:00 AM', createdAt: at('2026-12-09', '09:40') },
      { actorId: null, action: 'reformer.fuera', entity: 'reformer', entityId: randomUUID(), summary: 'Sacó de uso el reformer 3 · 1 reserva cambió de lugar', createdAt: at('2026-12-09', '09:41') },
      { actorId: null, action: 'paquete.crear', entity: 'paquete', entityId: randomUUID(), summary: 'Creó el paquete 20 clases · $3,000.00', createdAt: at('2026-12-09', '09:50') },
      { actorId: null, action: 'politica.cambiar', entity: 'politica', entityId: 'cancelarHoras', summary: 'Cambió Cancela sin perder su clase: de 12 a 24 horas', createdAt: at('2026-12-09', '09:51') },
      { actorId: null, action: 'textos.fondo', entity: 'textos', entityId: 'terminos', summary: 'Cambió los Términos', createdAt: at('2026-12-09', '09:52') },
      { actorId: null, action: 'icono.cambiar', entity: 'icono', entityId: 'tierra', summary: 'Cambió el ícono de la app: Tierra', createdAt: at('2026-12-09', '09:53') },
    ]);
    const ajustes = ['sacó de uso el reformer 3 · 1 reserva cambió de lugar', 'cambió el lunes en la mañana desde el lun 15 dic: Cami, 8:00 AM y 9:00 AM'];
    // Gerencia (todos los permisos): solo las dos, la más nueva primero.
    expect((await leerUltimo(db, await makeEquipo(db, 'duena'), NOW)).map((x) => x.texto)).toEqual(ajustes);
    // Solo con «Ver todas las clases» basta.
    expect((await leerUltimo(db, await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] }), NOW)).map((x) => x.texto)).toEqual(ajustes);
    // Con todo menos «Ver todas las clases» (aunque pueda cambiar el horario, los paquetes y lo demás): nada.
    const sinClases = DEFAULT_ROLE_TEMPLATES.duena.filter((p) => p !== 'clases.ver_todas');
    expect(await leerUltimo(db, await makeEquipo(db, 'duena', { permissions: [...sinClases] }), NOW)).toEqual([]);
  });

  it('«Ver como» no ocupa lugar: con siete seguidos, Gerencia ve el cambio más viejo', async () => {
    const dani = await makeMember(db, { name: 'Dani López', permissions: [] });
    await db.insert(auditLog).values({ actorId: null, action: 'estudio.guardar', entity: 'estudio', summary: 'Cambió el horario de atención', createdAt: at('2026-12-09', '08:00') });
    await db.insert(auditLog).values(
      Array.from({ length: 7 }, (_, i) => [
        { actorId: dani.id, action: VER_COMO.empieza, entity: 'user', entityId: dani.id, summary: 'Empezó a ver el panel como Gaby', createdAt: at('2026-12-09', `09:${String(10 + 2 * i)}`) },
        { actorId: dani.id, action: VER_COMO.termina, entity: 'user', entityId: dani.id, summary: 'Dejó de ver el panel como Gaby', createdAt: at('2026-12-09', `09:${String(11 + 2 * i)}`) },
      ]).flat(),
    );
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r).toEqual([expect.objectContaining({ quien: 'LÜMA', texto: 'cambió el horario de atención', cuando: 'hace 2 h' })]);
  });

  it('Recepción ve lo de alumnas aunque haya muchos cambios más nuevos que no puede ver (el permiso va antes del tope)', async () => {
    await db.insert(auditLog).values({ actorId: null, action: 'alumna.alta', entity: 'alumna', summary: 'Dio de alta a Ana Pérez', createdAt: at('2026-12-09', '08:00') });
    await db.insert(auditLog).values(
      Array.from({ length: 41 }, (_, i) => ({ actorId: null, action: 'estudio.guardar', entity: 'estudio', summary: `Cambió el dato ${i}`, createdAt: new Date(+at('2026-12-09', '09:00') + i * 1000) })),
    );
    const r = await leerUltimo(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(r).toEqual([expect.objectContaining({ quien: 'LÜMA', texto: 'dio de alta a Ana Pérez', cuando: 'hace 2 h' })]);
  });

  it('las repetidas seguidas se juntan con «(N veces)»', async () => {
    const valores = [9, 8, 7].map((m) => ({ actorId: null, action: 'estudio.guardar', entity: 'estudio', summary: 'Cambió el horario de atención', createdAt: at('2026-12-09', `09:0${m}`) }));
    await db.insert(auditLog).values(valores);
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r).toEqual([expect.objectContaining({ quien: 'LÜMA', texto: 'cambió el horario de atención (3 veces)', cuando: 'hace 51 min' })]);
  });

  it('devolver y ajustar salen sin el motivo, y así se juntan las repetidas', async () => {
    const dani = await makeMember(db, { name: 'Dani López', permissions: [] });
    await db.insert(auditLog).values([
      { actorId: dani.id, action: 'alumna.devolver', entity: 'alumna', summary: 'Le regresó a Ana una clase · Se enfermó', createdAt: at('2026-12-09', '09:50') },
      { actorId: dani.id, action: 'alumna.devolver', entity: 'alumna', summary: 'Le regresó a Ana una clase · Salud o viaje', createdAt: at('2026-12-09', '09:40') },
      { actorId: dani.id, action: 'alumna.ajustar', entity: 'alumna', summary: 'Ajustó el paquete de Ana: hasta el 15 ene · Salud o viaje', createdAt: at('2026-12-09', '09:30') },
    ]);
    const r = await leerUltimo(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(r.map((x) => `${x.quien} ${x.texto}`)).toEqual(['Dani le regresó a Ana una clase (2 veces)', 'Dani ajustó el paquete de Ana: hasta el 15 ene']);
  });

  it('lo de Caja sale sin el dinero', async () => {
    const dani = await makeMember(db, { name: 'Dani López', permissions: [] });
    await db.insert(auditLog).values([
      { actorId: dani.id, action: 'caja.corregir', entity: 'alumna', summary: 'Corrigió cómo se pagó L-0044, ahora L-0045 · $2,100: $1,000 en efectivo y $1,100 con tarjeta', createdAt: at('2026-12-09', '09:50') },
    ]);
    const r = await leerUltimo(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(r.map((x) => `${x.quien} ${x.texto}`)).toEqual(['Dani corrigió cómo se pagó L-0044, ahora L-0045']);
  });

  it('una marca de una cuenta que ya no existe sale sin quién', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const id = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const { bookingId } = await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-09', '08:00') }, at('2026-12-08', '10:00'));
    await markAttendance(db, { kind: 'equipo', id: coach.id }, { bookingId, mark: 'llego' }, at('2026-12-09', '09:02'));
    // Como deja la base `attendance_by` al borrar la cuenta (`on delete set null`).
    await db.update(booking).set({ attendanceBy: null }).where(eq(booking.id, bookingId));
    const r = await leerUltimo(db, await makeEquipo(db, 'duena'), NOW);
    expect(r.find((x) => x.id.startsWith('l:'))).toMatchObject({ quien: '', texto: 'Se pasó lista de las 8:00 AM' });
  });
});
