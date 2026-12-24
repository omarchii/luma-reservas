import { and, eq, ne } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, notification, profileChangeRequest, studentNotification, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { clasesDeHoy } from '@/lib/equipo/inicio/hoy';
import { FUENTES, leerTeEsperan, ordenarTarjetas, type Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import { faltaLista } from '@/lib/panel/lugares';
import { aRevisarTx } from '@/lib/dinero/revisar';
import { submitProfileChange } from '@/lib/team/requests';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba } from './helpers/dinero';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
const NOW = at('2026-12-09', '08:40');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});
const tipos = (t: Tarjeta[]) => t.map((x) => x.tipo);

/** Una solicitud de pausa en revisión, como la crea `equipo-pausas.test.ts`. */
async function crearPausaEnRevision(db: Db, now: Date, reason: 'viaje' | 'enfermedad' | 'otro' = 'viaje') {
  const sofia = await makeStudent(db);
  const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
  return requestFreeze(db, alumna(sofia), { studentId: sofia, packageId, fromDate: '2026-12-14', toDate: '2026-12-21', reason, reasonNote: reason === 'otro' ? 'Una operación' : null }, now);
}

describe('el orden', () => {
  it('primero las de clase por su hora; luego las demás, de la más vieja a la más nueva', () => {
    const t = (o: Partial<Tarjeta> & { tipo: Tarjeta['tipo'] }) => o as unknown as Tarjeta;
    const r = ordenarTarjetas([
      t({ tipo: 'publicar', cuantos: 3, createdAt: null }),
      t({ tipo: 'pausa', createdAt: at('2026-12-08', '10:00') }),
      t({ tipo: 'su_clase', startsAt: at('2026-12-10', '09:00') }),
      t({ tipo: 'perfil', createdAt: at('2026-12-07', '10:00') }),
      t({ tipo: 'pasa_lista', startsAt: at('2026-12-09', '09:00') }),
      t({ tipo: 'no_se_entero', startsAt: at('2026-12-09', '19:00') }),
    ]);
    expect(tipos(r)).toEqual(['pasa_lista', 'no_se_entero', 'su_clase', 'perfil', 'pausa', 'publicar']);
  });

  it('los pagos por revisar van primero, antes que las de clase: es dinero (DIBUJO-q §4.1)', () => {
    const t = (o: Partial<Tarjeta> & { tipo: Tarjeta['tipo'] }) => o as unknown as Tarjeta;
    const r = ordenarTarjetas([
      t({ tipo: 'pausa', createdAt: at('2026-12-08', '10:00') }),
      t({ tipo: 'pasa_lista', startsAt: at('2026-12-09', '09:00') }),
      t({ tipo: 'pagos', cuantas: 5 }),
      t({ tipo: 'publicar', cuantos: 3, createdAt: null }),
    ]);
    expect(tipos(r)).toEqual(['pagos', 'pasa_lista', 'pausa', 'publicar']);
  });

  it('con la misma hora: pasa lista, no se ha enterado, su clase cambió', () => {
    const t = (o: Partial<Tarjeta> & { tipo: Tarjeta['tipo'] }) => o as unknown as Tarjeta;
    const h = at('2026-12-09', '09:00');
    const r = ordenarTarjetas([t({ tipo: 'su_clase', startsAt: h }), t({ tipo: 'no_se_entero', startsAt: h }), t({ tipo: 'pasa_lista', startsAt: h })]);
    expect(tipos(r)).toEqual(['pasa_lista', 'no_se_entero', 'su_clase']);
  });

  it('con la misma hora y el mismo tipo: por el nombre de la alumna y luego por el aviso, sin importar cómo lleguen', () => {
    const h = at('2026-12-09', '09:00');
    const n = (name: string, lastName: string, avisoId: string) =>
      ({ tipo: 'no_se_entero', startsAt: h, avisoId, alumna: { id: avisoId, name, lastName } }) as unknown as Tarjeta;
    const lista = [n('Zoe', 'Alba', 'a'), n('Ana', 'Zeta', 'b'), n('Ana', 'Alba', 'd'), n('Ana', 'Alba', 'c')];
    const ids = (t: Tarjeta[]) => t.map((x) => (x as Extract<Tarjeta, { tipo: 'no_se_entero' }>).avisoId);
    expect(ids(ordenarTarjetas(lista))).toEqual(['c', 'd', 'b', 'a']);
    expect(ids(ordenarTarjetas([...lista].reverse()))).toEqual(['c', 'd', 'b', 'a']);
  });
});

describe('quién ve cada tarjeta', () => {
  it('pasa lista: solo a quien da esa clase, mientras falte marcar a alguna', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-09', '09:00');
    await fillClass(db, cls, at('2026-12-08', '10:00'));
    expect(await leerTeEsperan(db, coach, NOW)).toEqual([expect.objectContaining({ tipo: 'pasa_lista', classId: cls, vienen: 5 })]);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW))).not.toContain('pasa_lista');
    await db.update(booking).set({ attendance: 'llego', attendanceAt: NOW });
    expect(await leerTeEsperan(db, coach, NOW)).toEqual([]);
  });

  it('pasa lista y «Las clases de hoy» no se contradicen: la lista falta mientras alguna siga sin marcar, también cerrada por el reloj y la vea quien la vea', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const recepcion = await makeEquipo(db, 'recepcion');
    const cls = await makeClass(db, studio, '2026-12-09', '09:00');
    const vacia = await makeClass(db, studio, '2026-12-09', '07:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    const tarde = at('2026-12-09', '12:00');
    await closeFinishedClasses(db, tarde);
    const falta = async (e: typeof coach, id: string) => faltaLista((await clasesDeHoy(db, e, tarde)).find((c) => c.id === id)!);
    const comprobar = async (esperado: boolean) => {
      expect(tipos(await leerTeEsperan(db, coach, tarde)).includes('pasa_lista')).toBe(esperado);
      expect([await falta(coach, cls), await falta(recepcion, cls)]).toEqual([esperado, esperado]);
    };
    expect(await falta(coach, vacia)).toBe(false); // Nadie reservó: no hay lista que pasar.
    await comprobar(true);
    await db.update(booking).set({ attendance: 'llego', attendanceAt: tarde }).where(ne(booking.studentId, llena[0].studentId));
    await comprobar(true);
    await db.update(booking).set({ attendance: 'falta', attendanceAt: tarde }).where(eq(booking.studentId, llena[0].studentId));
    await comprobar(false);
  });

  it('no se ha enterado: con su aviso en «no le llegó»; se va al abrirlo ella, con «Ya se enteró» o al llegar la hora', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
    const rec = await makeEquipo(db, 'recepcion');
    const [t] = (await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero');
    expect(t).toMatchObject({ tipo: 'no_se_entero', que: 'clase_cancelada', alumna: { id: llena[0].studentId } });
    // Las otras cuatro siguen `enviando`: no cuentan.
    expect((await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero')).toHaveLength(1);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW))).not.toContain('no_se_entero');
    expect(tipos(await leerTeEsperan(db, rec, at('2026-12-09', '19:00')))).not.toContain('no_se_entero');
    const avisoId = (t as Extract<Tarjeta, { tipo: 'no_se_entero' }>).avisoId;
    // Ella lo abre en su app: se va; sin abrir, vuelve.
    await db.update(studentNotification).set({ readAt: NOW }).where(eq(studentNotification.id, avisoId));
    expect(tipos(await leerTeEsperan(db, rec, NOW))).not.toContain('no_se_entero');
    await db.update(studentNotification).set({ readAt: null }).where(eq(studentNotification.id, avisoId));
    expect(tipos(await leerTeEsperan(db, rec, NOW))).toContain('no_se_entero');
    await db.insert(auditLog).values({ actorId: rec.id, action: 'aviso.enterada', entity: 'student_notification', entityId: avisoId, summary: 'x' });
    expect(tipos(await leerTeEsperan(db, rec, NOW))).not.toContain('no_se_entero');
  });

  it('no se ha enterado: también mientras se reintenta su correo; al salir, se va', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '07:00'));
    const suyo = eq(studentNotification.studentId, llena[0].studentId);
    await db.update(studentNotification).set({ emailResult: 'fallo', pushResult: 'sin_aparato' }).where(suyo);
    const rec = await makeEquipo(db, 'recepcion');
    expect((await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero')).toMatchObject([{ alumna: { id: llena[0].studentId } }]);
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'enviado' }).where(suyo);
    expect(tipos(await leerTeEsperan(db, rec, NOW))).not.toContain('no_se_entero');
  });

  it('no se ha enterado: cuenta su último aviso; si el último sí le llegó, no hay tarjeta', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    const s = llena[0].studentId;
    await moveClass(db, SISTEMA, { classId: cls, time: '20:00' }, at('2026-12-08', '12:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' })
      .where(and(eq(studentNotification.studentId, s), eq(studentNotification.kind, 'clase_movida')));
    const rec = await makeEquipo(db, 'recepcion');
    expect(tipos(await leerTeEsperan(db, rec, NOW))).toContain('no_se_entero'); // el movida es el último y no le llegó
    // Con la reserva en pie (no cancelar: tras cancelar, el «se movió» ya no sale por ningún camino y la prueba no
    // ejercitaría la elección del último; segunda revisión, N4). Un cambio de coach después de mover no lo reemplaza.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: cls, coachId: ross.id }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'enviado' })
      .where(and(eq(studentNotification.studentId, s), eq(studentNotification.kind, 'coach_cambiada')));
    // Con el código de antes (cualquier aviso en «no le llegó») sale la tarjeta del «se movió»; con el último, no.
    expect((await leerTeEsperan(db, rec, NOW)).filter((x) => x.tipo === 'no_se_entero' && x.alumna.id === s)).toHaveLength(0);
  });

  it('no se ha enterado: también el aviso de la fila de espera («Cambió la hora de la clase»)', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    await fillClass(db, cls, at('2026-12-08', '10:00'));
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-12-08', '10:00'));
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-12-08', '10:00'));
    await moveClass(db, SISTEMA, { classId: cls, time: '20:00' }, at('2026-12-08', '12:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' })
      .where(and(eq(studentNotification.studentId, sofia), eq(studentNotification.kind, 'espera_movida')));
    const r = (await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW)).filter((x) => x.tipo === 'no_se_entero');
    expect(r).toEqual([expect.objectContaining({ que: 'espera_movida', alumna: expect.objectContaining({ id: sofia }), clase: { id: cls, localDate: '2026-12-09', time: '20:00' } })]);
  });

  it('no se ha enterado: con el permiso pero sin ver la clase (de otra coach), no le sale y no truena', async () => {
    const cls = await makeClass(db, studio, '2026-12-09', '19:00');
    const llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otra = await makeEquipo(db, 'coach', { coachId: ross.id, permissions: ['clases.ver_propias', 'reservas.alumnas'] });
    expect(await leerTeEsperan(db, otra, NOW)).toEqual([]);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW))).toContain('no_se_entero'); // el aviso sí está
  });

  it('su clase cambió: a la coach, si es de hoy o mañana y no lo ha leído; una por clase', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const cls = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: cls, time: '10:00' }, NOW);
    await moveClass(db, SISTEMA, { classId: cls, time: '11:00' }, NOW);
    const r = (await leerTeEsperan(db, coach, NOW)).filter((x) => x.tipo === 'su_clase');
    expect(r).toEqual([expect.objectContaining({ classId: cls, message: 'Tu clase de las 10:00 AM del jueves 10 pasó a las 11:00 AM.' })]);
    expect((r[0] as Extract<Tarjeta, { tipo: 'su_clase' }>).notificationIds).toHaveLength(2);
    expect(tipos(await leerTeEsperan(db, coach, at('2026-12-11', '06:00')))).not.toContain('su_clase'); // ya no es hoy ni mañana
    // A otra persona del equipo no le sale el aviso de la coach.
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW))).not.toContain('su_clase');
    await db.update(notification).set({ readAt: NOW });
    expect(tipos(await leerTeEsperan(db, coach, NOW))).not.toContain('su_clase');
  });

  it('pausas por contestar: con «Contestar pausas»', async () => {
    const { requestId } = await crearPausaEnRevision(db, NOW);
    expect(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW)).toEqual([
      expect.objectContaining({ tipo: 'pausa', id: requestId, desde: '2026-12-14', hasta: '2026-12-21', reason: 'viaje' }),
    ]);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW))).not.toContain('pausa');
  });

  it.each(['enfermedad', 'otro'] as const)('una pausa que no es de viaje (%s): el motivo no viaja y no se distingue', async (motivo) => {
    await crearPausaEnRevision(db, NOW, motivo);
    const r = await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW);
    expect(r).toEqual([expect.objectContaining({ tipo: 'pausa', desde: '2026-12-14', hasta: '2026-12-21', reason: null })]);
    expect(JSON.stringify(r)).not.toMatch(new RegExp(`${motivo}|operación`)); // tampoco lo que escribió
  });

  it('cambios de perfil: el nombre corto, como en el resto del panel', async () => {
    await db.update(teamMember).set({ name: 'Valeria de Santiago Ruiz' }).where(eq(teamMember.id, studio.coachId));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await submitProfileChange(db, coach, { bio: 'Uno.', certification: '', photoId: null });
    expect(await FUENTES.perfiles(db, await makeEquipo(db, 'duena'))).toEqual([expect.objectContaining({ nombre: 'Valeria' })]);
  });

  it('cambios de perfil: con lo que cambió y la fecha en que se pidió, no la de su última corrección', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const { id } = await submitProfileChange(db, coach, { bio: 'Uno.', certification: '', photoId: null });
    const pedida = at('2026-12-07', '10:00');
    await db.update(profileChangeRequest).set({ createdAt: pedida, updatedAt: pedida }).where(eq(profileChangeRequest.id, id));
    await submitProfileChange(db, coach, { bio: 'Dos.', certification: 'Pilates Reformer', photoId: null }); // la corrige
    const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
    expect(r.updatedAt.getTime()).toBeGreaterThan(pedida.getTime());
    expect(await FUENTES.perfiles(db, await makeEquipo(db, 'duena'))).toEqual([
      { tipo: 'perfil', id, createdAt: pedida, nombre: 'Gaby', teamMemberId: studio.coachId, changes: ['la presentación', 'la certificación'] },
    ]);
  });

  it('cambios de perfil: solo con su permiso; «publicar» no sale del servidor', async () => {
    const f = { pausas: async () => [], pagos: async () => [], perfiles: async () => [{ tipo: 'perfil', id: 'r', createdAt: NOW, nombre: 'Mary Tere', teamMemberId: 't', changes: ['la foto'] }] as Tarjeta[] };
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'duena'), NOW, f))).toEqual(['perfil']);
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion'), NOW, f))).toEqual([]);
  });

  /** Un pago que llegó y no cuadra, en «Por revisar». El aviso se guarda antes: dentro de la transacción la base de prueba tiene una sola conexión. */
  const abrir = async () => {
    const gatewayEventId = await avisoGuardadoDePrueba(db, { result: 'no_cuadra', processedAt: NOW });
    await db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_no_cuadra', gatewayEventId }));
  };

  it('pagos por revisar: una sola tarjeta con cuántas son, la primera; con «Ver los ingresos»', async () => {
    for (let i = 0; i < 5; i++) await abrir();
    await crearPausaEnRevision(db, NOW);
    const duena = await makeEquipo(db, 'duena');
    const r = await leerTeEsperan(db, duena, NOW);
    expect(r[0]).toEqual({ tipo: 'pagos', cuantas: 5 });
    expect(r.filter((x) => x.tipo === 'pagos')).toHaveLength(1);
    expect(tipos(r)).toContain('pausa');
    // Sin el permiso (la coach, o recepción sin «Ver los ingresos»), no sale.
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), NOW))).not.toContain('pagos');
    expect(tipos(await leerTeEsperan(db, await makeEquipo(db, 'recepcion', { permissions: ['pausas.contestar'] }), NOW))).not.toContain('pagos');
  });

  it('pagos por revisar: con una, cuantas 1; sin ninguna, no sale', async () => {
    const duena = await makeEquipo(db, 'duena');
    expect(tipos(await leerTeEsperan(db, duena, NOW))).not.toContain('pagos');
    await abrir();
    expect((await leerTeEsperan(db, duena, NOW))[0]).toEqual({ tipo: 'pagos', cuantas: 1 });
  });

  it('pagos por revisar: si su lectura falla, «Te esperan» falla entera (sale «Esta parte no cargó.»)', async () => {
    const pausa = { tipo: 'pausa', id: 'p', createdAt: NOW, alumna: { name: 'Mariana', lastName: 'Ortiz' }, desde: '2026-12-14', hasta: '2026-12-21', reason: 'viaje' } as Tarjeta;
    const f = { pausas: async () => [pausa], perfiles: async () => [], pagos: async () => Promise.reject(new Error('sin base')) };
    const duena = await makeEquipo(db, 'duena');
    await expect(leerTeEsperan(db, duena, NOW, f)).rejects.toThrow('sin base');
  });
});
