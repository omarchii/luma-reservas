// tests/pg/casos-fable-critica-alumna.pg.test.ts
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { booking, cortesiaVista, student, studentNotification } from '@/db/schema';
import { getEmergencyContacts, saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { avisoDeFecha, partesDeIso } from '@/lib/alumna/fecha-nacimiento';
import { getHealth, saveHealth, withdrawHealth } from '@/lib/alumna/health';
import { updateProfile } from '@/lib/alumna/profile';
import { textoRegalo } from '@/lib/alumna/regalo-texto';
import { listInbox, unreadCount } from '@/lib/avisos/bandeja';
import { book } from '@/lib/booking/book';
import { cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { alumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import { alumnaPorCorreo } from '@/lib/equipo/alumna-datos';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { claseParaEquipo, diaParaEquipo, saludDe } from '@/lib/equipo/dia';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { historialAlumna } from '@/lib/equipo/historial';
import { buscarAlumnas, cambiarPorAlumna, cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { SESSION_CLOSED } from '@/lib/messages';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { ponContacto } from '../helpers/contacto';
import { makeEquipo } from '../helpers/equipo';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';

/*
 * Casos para romper de la primera crítica de la alumna (T22 del plan 2026-12-15-critica-alumna-1). Con Postgres real: la
 * `0028` sobre una copia con datos, el contacto de emergencia (que ahora vive en `student`), «Te regalamos clases», los
 * avisos que ya no van a la campana, y la fecha y el contacto mandados directo a la acción. Lo que es lógica sin base (los
 * avisos el mismo día que el regalo, el agente de usuario) va en tests/casos-fable-critica-alumna.test.ts.
 *
 * Los que fallan porque la app está mal van con `it.fails` y su «HALLAZGO»: no se arreglan aquí.
 */

// Las acciones leen quién es de su sesión: aquí la sesión es `sesion.id` (null: sin sesión). La base es la de la prueba.
const sesion = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ unstable_rethrow: () => undefined }));
vi.mock('@/lib/alumna/session', () => ({
  getAlumna: async () => (sesion.id ? { id: sesion.id, profileComplete: true, firstTime: null, textosPendientes: false } : null),
}));
const { cortesiasSinVer, marcarCortesiasVistas } = await import('@/lib/alumna/cortesia');
const { cortesiaVistaAction } = await import('@/app/alumna/_acciones/regalo');
const { saveEmergencyContactAction, updateProfileAction } = await import('@/app/alumna/_acciones/perfil');
const { withdrawHealthAction } = await import('@/app/alumna/_acciones/salud');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let hasta0026: string;
const abiertas: Db[] = [];
const proceso = globalThis as unknown as { __lumaDb?: Db };
let dbDeAntes: Db | undefined;

const NOW = at('2026-12-15', '10:00');
const HOY = '2026-12-15';

beforeAll(async () => {
  ctx = await startRealPostgres();
  hasta0026 = carpetaAntesDe('contrasena-ofrecida');
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  // `db` de '@/db' (el de las acciones) es la base compartida del proceso: aquí, la de la prueba.
  dbDeAntes = proceso.__lumaDb;
  proceso.__lumaDb = ctx.db;
});
afterEach(async () => {
  sesion.id = null;
  await ctx.closeExtras();
});
afterAll(async () => {
  proceso.__lumaDb = dbDeAntes;
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  await ctx?.stop();
  if (hasta0026) rmSync(hasta0026, { recursive: true, force: true });
});

/** Corre algo como esa alumna (su sesión) y la cierra. */
async function como<T>(id: string | null, fn: () => Promise<T>): Promise<T> {
  sesion.id = id;
  try {
    return await fn();
  } finally {
    sesion.id = null;
  }
}

const regalar = async (studentId: string, typeKey: string, now = NOW, db: Db = ctx.db) =>
  venderPaquete(db, gerencia, { studentId, ventaId: randomUUID(), typeKey, vio: await vioDe(ctx.db, typeKey), pago: { cortesia: true } }, now);
const vistasDe = (saleId: string) => ctx.db.select().from(cortesiaVista).where(eq(cortesiaVista.saleId, saleId));
const filaDe = async (id: string) => (await ctx.db.select().from(student).where(eq(student.id, id)))[0];
const titulos = async (studentId: string) =>
  (await ctx.db.select({ t: studentNotification.title }).from(studentNotification).where(eq(studentNotification.studentId, studentId)).orderBy(asc(studentNotification.createdAt), asc(studentNotification.id))).map((r) => r.t);
const reservaDe = async (studentId: string, classId: string) =>
  (await ctx.db.select({ id: booking.id, reformerId: booking.reformerId }).from(booking).where(and(eq(booking.studentId, studentId), eq(booking.classId, classId), eq(booking.status, 'reservada'))))[0];
/** Todo lo que trae una respuesta, en texto: también lo de adentro de un Map o un Set. */
const texto = (v: unknown) => JSON.stringify(v, (_k, x: unknown) => (x instanceof Map || x instanceof Set ? [...x] : x)) ?? '';
/** La respuesta de un servicio del panel, o su error, en texto. */
const loQueVe = async (fn: () => Promise<unknown>) => texto(await fn().catch((e: unknown) => `error: ${e instanceof Error ? e.message : String(e)}`));

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 1. La 0028 sobre una copia con datos
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const PT = (n: number) => `00000000-0000-4000-8000-0000000000a${n}`;
const PK = (n: number) => `00000000-0000-4000-8000-0000000000b${n}`;
const VENTA = (n: number) => `00000000-0000-4000-8000-0000000000c${n}`;
const NOMBRE_80 = `Ña-${'ü'.repeat(73)}-Ó'N`;

type Fila = Record<string, unknown>;
const tablasDe = async (db: Db) =>
  (await db.execute<{ t: string }>(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)).rows.map((r) => r.t);
const columnasDe = async (db: Db, tabla: string) =>
  (await db.execute<{ c: string }>(sql`select column_name as c from information_schema.columns where table_schema = 'public' and table_name = ${tabla}`)).rows.map((r) => r.c);
const filasDe = async (db: Db, tabla: string) => (await db.execute<{ j: Fila }>(sql.raw(`select to_jsonb(x) as j from "${tabla}" x`))).rows.map((r) => r.j);
const solo = (fila: Fila, columnas: string[]) => Object.fromEntries(columnas.map((c) => [c, fila[c]]));
const ordenadas = (filas: Fila[]) => filas.map((f) => JSON.stringify(f, Object.keys(f).sort())).sort();

describe('1 · la 0028 sobre una copia de la base con datos', () => {
  let db: Db;
  let antes: Map<string, { columnas: string[]; filas: Fila[] }>;

  beforeAll(async () => {
    await ctx.db.execute(sql.raw('create database "casos0026"'));
    db = createDb(ctx.url.replace(/\/luma$/, '/casos0026'));
    abiertas.push(db);
    await migrate(db, { migrationsFolder: hasta0026 });

    // m1 con salud y contacto · m2 borró su salud (permiso retirado) y su contacto se quedó, como hacía la app · m3 sin fila
    // de salud · m4 con salud y sin contacto · m5 con un contacto raro (80 letras con acentos y apóstrofo, celular sin lada)
    // · m6 dada de baja, con contacto.
    await db.execute(sql`insert into student (id, name, email, email_verified, active) values
      ('m1', 'Sofía', 'm1@prueba.mx', true, true), ('m2', 'Carla', 'm2@prueba.mx', true, true), ('m3', 'Elsa', 'm3@prueba.mx', true, true),
      ('m4', 'Dana', 'm4@prueba.mx', true, true), ('m5', 'Inés', 'm5@prueba.mx', true, true), ('m6', 'Baja', 'm6@prueba.mx', true, false)`);
    await db.execute(sql`insert into student_health (student_id, has_injury, injury, pregnant, emergency_name, emergency_phone, consent_at, consent_version, consent_withdrawn_at) values
      ('m1', true, 'Rodilla izquierda', false, 'Laura Martínez', '+52 998 301 7722', '2026-11-01T15:00:00Z', '2026-11', null),
      ('m2', null, '', null, 'Mamá de Carla', '+52 998 222 0002', '2026-11-02T15:00:00Z', '2026-11', '2026-11-20T15:00:00Z'),
      ('m4', false, '', true, '', '', '2026-11-03T15:00:00Z', '2026-11', null),
      ('m5', false, '', false, ${NOMBRE_80}, '9983017722', '2026-11-04T15:00:00Z', '2026-11', null),
      ('m6', false, '', false, 'Tía de Baja', '+1 415 555 2671', '2026-11-05T15:00:00Z', '2026-11', null)`);
    await db.execute(sql`insert into package_type (id, key, name, price_cents, classes, validity_days, sort_order) values
      (${PT(1)}, 'p8', '8 clases', 210000, 8, 30, 1), (${PT(2)}, 'ili', 'Ilimitado', 340000, null, 30, 2)`);
    // Cortesías viejas: una vigente (m1), una vencida (m3), una de Ilimitado (m4) y otra vigente de la dada de baja (m6); y
    // una venta cobrada (m2).
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values
      (${PK(1)}, 'm1', ${PT(1)}, '8 clases', 8, '2026-12-01', '2027-06-30', 30, 'recepcion'),
      (${PK(2)}, 'm2', ${PT(1)}, '8 clases', 8, '2026-12-01', '2027-06-30', 30, 'recepcion'),
      (${PK(3)}, 'm3', ${PT(1)}, '8 clases', 8, '2026-09-01', '2026-09-30', 30, 'recepcion'),
      (${PK(4)}, 'm4', ${PT(2)}, 'Ilimitado', null, '2026-12-01', '2027-06-30', 30, 'recepcion'),
      (${PK(6)}, 'm6', ${PT(1)}, '8 clases', 8, '2026-12-01', '2027-06-30', 30, 'recepcion')`);
    await db.execute(sql`insert into package_sale (id, package_id, student_id, total_cents, list_price_cents, cortesia, created_at) values
      (${VENTA(1)}, ${PK(1)}, 'm1', 0, 210000, true, '2026-12-01T15:00:00Z'),
      (${VENTA(2)}, ${PK(2)}, 'm2', 210000, 210000, false, '2026-12-01T15:00:00Z'),
      (${VENTA(3)}, ${PK(3)}, 'm3', 0, 210000, true, '2026-09-01T15:00:00Z'),
      (${VENTA(4)}, ${PK(4)}, 'm4', 0, 340000, true, '2026-12-01T15:00:00Z'),
      (${VENTA(6)}, ${PK(6)}, 'm6', 0, 210000, true, '2026-12-01T15:00:00Z')`);
    // Su pago, como la deja la caja del 2: la migración del dinero (3a) frena una venta cuyos pagos no suman su total.
    await db.execute(sql`insert into package_sale_payment (sale_id, method, amount_cents, created_at) values (${VENTA(2)}, 'efectivo', 210000, '2026-12-01T15:00:00Z')`);
    // Los tres títulos, leídos y sin leer, y avisos de otros tipos que no se tocan.
    await db.execute(sql`insert into student_notification (student_id, kind, title, href, dedupe_key, read_at) values
      ('m1', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:1', null),
      ('m1', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:2', '2026-12-02T15:00:00Z'),
      ('m1', 'reserva_cambiada', 'Cambiaste tu reserva', '/mis-clases', 'cambio:1:1', null),
      ('m1', 'reserva_cambiada', 'El estudio cambió tu reserva', '/mis-clases', 'cambio:1:2', null),
      ('m1', 'recordatorio', 'Tu clase es mañana', '/mis-clases', 'recordatorio:1', null),
      ('m2', 'reserva_cambiada', 'El estudio cambió tu reserva', '/mis-clases', 'cambio:2:1', '2026-12-02T15:00:00Z'),
      ('m2', 'reserva_cambiada', 'Cambiaste tu reserva', '/mis-clases', 'cambio:2:2', '2026-12-02T15:00:00Z'),
      ('m2', 'reserva_cancelada', 'El estudio canceló tu reserva', '/mis-clases', 'cancelada:2', null),
      ('m3', 'paquete_vence', 'Tu paquete vence el 30 de septiembre', '/cuenta', 'vence:3', null),
      ('m6', 'reserva_hecha', 'Reserva confirmada', '/mis-clases', 'reserva:6', null)`);

    antes = new Map();
    for (const t of await tablasDe(db)) antes.set(t, { columnas: await columnasDe(db, t), filas: await filasDe(db, t) });

    // Una sola corrida, de la 0027 a la última, como al desplegar.
    await migrate(db, { migrationsFolder: CARPETA_MIGRACIONES });
  });

  it('nadie pierde nada: cada tabla trae las mismas filas con lo mismo en sus columnas de antes; solo faltan los dos avisos acordados', async () => {
    const seVa = (f: Fila) => f.kind === 'reserva_hecha' || (f.kind === 'reserva_cambiada' && f.title === 'Cambiaste tu reserva');
    // La foto de antes sí trae lo sembrado.
    expect(['student', 'student_health', 'student_package', 'package_sale', 'student_notification'].map((t) => antes.get(t)?.filas.length)).toEqual([6, 5, 5, 5, 10]);
    const distintas: string[] = [];
    for (const [tabla, a] of antes) {
      // El contacto se muda: en `student_health` sus dos columnas se vacían (se comparan aparte, abajo).
      const columnas = tabla === 'student_health' ? a.columnas.filter((c) => c !== 'emergency_name' && c !== 'emergency_phone') : a.columnas;
      const esperadas = tabla === 'student_notification' ? a.filas.filter((f) => !seVa(f)) : a.filas;
      const ahora = (await filasDe(db, tabla)).map((f) => solo(f, columnas));
      if (JSON.stringify(ordenadas(ahora)) !== JSON.stringify(ordenadas(esperadas.map((f) => solo(f, columnas))))) distintas.push(tabla);
    }
    expect(distintas).toEqual([]);
    // Se fueron cinco avisos (tres «Reserva confirmada» y dos «Cambiaste tu reserva») y quedan estos cinco.
    const quedan = new Set((await filasDe(db, 'student_notification')).map((f) => `${String(f.student_id)} · ${String(f.title)}`));
    expect(quedan).toEqual(new Set(['m1 · El estudio cambió tu reserva', 'm1 · Tu clase es mañana', 'm2 · El estudio cambió tu reserva', 'm2 · El estudio canceló tu reserva', 'm3 · Tu paquete vence el 30 de septiembre']));
    expect(await filasDe(db, 'student_notification')).toHaveLength(5);
  });

  it('el contacto llega entero a quien lo tenía, también si borró su salud, si está de baja o si es raro; y la copia vieja queda vacía', async () => {
    const contactos = await getEmergencyContacts(db, ['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
    expect([...contactos].sort(([a], [b]) => a.localeCompare(b))).toEqual([
      ['m1', { nombre: 'Laura Martínez', telefono: '+52 998 301 7722' }],
      ['m2', { nombre: 'Mamá de Carla', telefono: '+52 998 222 0002' }],
      ['m5', { nombre: NOMBRE_80, telefono: '9983017722' }],
      ['m6', { nombre: 'Tía de Baja', telefono: '+1 415 555 2671' }],
    ]);
    const viejas = await db.execute<{ n: number }>(sql`select count(*)::int as n from student_health where emergency_name <> '' or emergency_phone <> ''`);
    expect(viejas.rows[0].n).toBe(0);
    // Su salud, como estaba: la de m1 con su lesión y la de m2 retirada (nadie lee lesión ni embarazo).
    expect(await getHealth(db, 'm1')).toMatchObject({ hasInjury: true, injury: 'Rodilla izquierda', pregnant: false });
    const m2 = await getHealth(db, 'm2');
    expect(m2).toMatchObject({ hasInjury: null, injury: '', pregnant: null, consentAt: null });
    expect(m2?.withdrawnAt?.toISOString()).toBe('2026-11-20T15:00:00.000Z');
    // El equipo (con el permiso) ve el contacto de quien retiró su permiso, sin su salud.
    expect((await saludDe(db, ['m2'])).get('m2')).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Mamá de Carla', telefono: '+52 998 222 0002' } });
  });

  it('las cortesías viejas no sacan la hoja (ni la vigente, ni la vencida, ni la de Ilimitado); la que se da después, sí', async () => {
    for (const id of ['m1', 'm2', 'm3', 'm4', 'm6']) expect(await cortesiasSinVer(db, id, '2026-12-17')).toEqual([]);
    const vistas = await db.execute<{ venta: string; alumna: string }>(sql`select sale_id::text as venta, student_id as alumna from cortesia_vista order by 1`);
    expect(vistas.rows).toEqual([
      { venta: VENTA(1), alumna: 'm1' },
      { venta: VENTA(3), alumna: 'm3' },
      { venta: VENTA(4), alumna: 'm4' },
      { venta: VENTA(6), alumna: 'm6' },
    ]);
    await db.execute(sql`insert into student_package (id, student_id, type_id, name, classes, starts_on, expires_on, validity_days, origin) values (${PK(7)}, 'm1', ${PT(1)}, '8 clases', 8, '2026-12-17', '2027-01-15', 30, 'recepcion')`);
    // Desde el 3a, una cortesía nueva es una venta en sale con su renglón, en una transacción (package_sale ya no acepta altas).
    await db.transaction(async (tx) => {
      await tx.execute(sql`insert into sale (id, student_id, channel, status, list_total_cents, discount_cents, total_cents, cortesia, created_at, paid_at) values (${VENTA(7)}, 'm1', 'caja', 'pagada', 210000, 210000, 0, true, now(), now())`);
      await tx.execute(sql`insert into sale_line (sale_id, position, kind, package_type_id, name, classes, validity_days, is_trial, list_price_cents, discount_cents, total_cents, cortesia, package_id) values (${VENTA(7)}, 1, 'paquete', ${PT(1)}, '8 clases', 8, 30, false, 210000, 210000, 0, true, ${PK(7)})`);
    });
    // Con su alta, como toda venta: la hoja dice lo que le queda (el saldo del paquete, T22).
    await db.execute(sql`insert into credit_movement (package_id, student_id, delta, reason, actor_kind) values (${PK(7)}, 'm1', 8, 'alta', 'equipo')`);
    expect(await cortesiasSinVer(db, 'm1', '2026-12-17')).toEqual([{ saleId: VENTA(7), clases: 8, vence: '2027-01-15' }]);
  });

  it('la campana después: el número de nuevos baja con lo borrado y lo que queda se lee', async () => {
    // m1 tenía cuatro sin leer (una «Reserva confirmada», «Cambiaste…», «El estudio cambió…» y el recordatorio): quedan dos.
    expect(await unreadCount(db, 'm1')).toBe(2);
    expect((await listInbox(db, 'm1')).map((n) => n.title).sort()).toEqual(['El estudio cambió tu reserva', 'Tu clase es mañana']);
    expect(await unreadCount(db, 'm6')).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 2 y 3. El contacto vive en `student`: borrar la salud no lo toca, y solo lo ve quien tiene el permiso de salud
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('2 · borrar los datos de salud después de la 0028', () => {
  it('por la acción: el contacto se queda, el equipo lo sigue viendo y la copia vieja de student_health nunca se llena', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await saveHealth(ctx.db, sofia, { hasInjury: true, injury: 'Rodilla', pregnant: false, consent: true }, NOW);
    await saveEmergencyContact(ctx.db, sofia, { emergencyName: 'Laura Martínez', emergencyPhone: '998 301 7722' }, NOW);
    expect((await saludDe(ctx.db, [sofia])).get(sofia)).toEqual({ lesion: 'Rodilla', embarazo: false, emergencia: { nombre: 'Laura Martínez', telefono: '+52 998 301 7722' } });

    expect(await como(sofia, () => withdrawHealthAction())).toMatchObject({ ok: true });
    expect(await filaDe(sofia)).toMatchObject({ emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 301 7722' });
    expect((await saludDe(ctx.db, [sofia])).get(sofia)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Laura Martínez', telefono: '+52 998 301 7722' } });
    // Dos veces, y volver a guardar su salud: el contacto sigue.
    await withdrawHealth(ctx.db, sofia, NOW);
    await saveHealth(ctx.db, sofia, { hasInjury: false, injury: '', pregnant: true, consent: true }, NOW);
    expect(await filaDe(sofia)).toMatchObject({ emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 301 7722' });
    const vieja = await ctx.db.execute<{ n: string; t: string }>(sql`select emergency_name as n, emergency_phone as t from student_health where student_id = ${sofia}`);
    expect(vieja.rows).toEqual([{ n: '', t: '' }]);
  });

  it('sin sesión no borra nada', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await saveHealth(ctx.db, sofia, { hasInjury: true, injury: 'Rodilla', pregnant: false, consent: true }, NOW);
    expect(await como(null, () => withdrawHealthAction())).toEqual({ ok: false, message: SESSION_CLOSED });
    expect(await getHealth(ctx.db, sofia)).toMatchObject({ hasInjury: true, injury: 'Rodilla' });
  });
});

describe('3 · el panel sin el permiso de salud no ve el contacto; con el permiso, sí', () => {
  const MARCA = 'ZZ-CONTACTO-ZZ';
  const TEL = '+52 998 765 4321';
  /** Ni el nombre ni el número, con o sin espacios. */
  const loTrae = (t: string) => t.includes(MARCA) || t.replace(/\D/g, '').includes('9987654321');

  it('con todos los permisos menos los de salud: ninguna lectura del panel lo trae, ni buscando por él', async () => {
    const sinSalud = await makeEquipo(ctx.db, 'duena', { permissions: DEFAULT_ROLE_TEMPLATES.duena.filter((k) => !k.startsWith('salud.')) });
    const recepcion = await makeEquipo(ctx.db, 'recepcion');
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await ctx.db.update(student).set({ lastName: 'Pech', phone: '+52 998 111 5530' }).where(eq(student.id, sofia));
    await ponContacto(ctx.db, sofia, MARCA, TEL);
    await saveHealth(ctx.db, sofia, { hasInjury: true, injury: 'Rodilla', pregnant: false, consent: true }, NOW);
    await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const clase = await makeClass(ctx.db, studio, '2026-12-16', '08:00');
    const { bookingId } = await book(ctx.db, alumna(sofia), { studentId: sofia, classId: clase }, NOW);
    const [{ email }] = await ctx.db.select({ email: student.email }).from(student).where(eq(student.id, sofia));

    // Primero, que la marca se vería si saliera: con el permiso, la ficha y la clase la traen.
    const fichaConPermiso = await fichaAlumna(ctx.db, gerencia, sofia, NOW);
    expect(fichaConPermiso.salud?.emergencia).toEqual({ nombre: MARCA, telefono: TEL });
    expect(loTrae(texto(await claseParaEquipo(ctx.db, gerencia, clase, NOW)))).toBe(true);

    for (const e of [sinSalud, recepcion]) {
      const lecturas: Record<string, () => Promise<unknown>> = {
        ficha: () => fichaAlumna(ctx.db, e, sofia, NOW),
        clase: () => claseParaEquipo(ctx.db, e, clase, NOW),
        dia: () => diaParaEquipo(ctx.db, e, '2026-12-16', NOW),
        alumnaDeLaClase: () => alumnaDeLaClase(ctx.db, e, { classId: clase, bookingId }, NOW),
        lista: () => listaAlumnas(ctx.db, e, { filtro: 'todas', q: '' }, NOW),
        listaBuscando: () => listaAlumnas(ctx.db, e, { filtro: 'todas', q: 'Sofía' }, NOW),
        historial: () => historialAlumna(ctx.db, e, sofia, NOW),
        porCorreo: () => alumnaPorCorreo(ctx.db, e, email),
        buscar: () => buscarAlumnas(ctx.db, e, 'Sofía', '2026-12-16', NOW),
      };
      const conMarca: string[] = [];
      const conError: string[] = [];
      for (const [nombre, leer] of Object.entries(lecturas)) {
        const t = await loQueVe(leer);
        if (loTrae(t)) conMarca.push(nombre);
        if (t.startsWith('"error: ')) conError.push(nombre);
      }
      expect(conMarca, `sin permiso de salud (${e.role})`).toEqual([]);
      // Quien tiene todo menos salud leyó de verdad cada una (ninguna se quedó en un «no puedes»).
      if (e === sinSalud) expect(conError).toEqual([]);
      // Y sí leyó de verdad: la ficha trae su nombre y `salud` en null.
      const ficha = await fichaAlumna(ctx.db, e, sofia, NOW);
      expect(ficha.salud).toBeNull();
      // Buscar por el nombre o el celular de su contacto no la encuentra (no es un dato para buscar).
      expect((await buscarAlumnas(ctx.db, e, MARCA, undefined, NOW)).map((a) => a.id)).not.toContain(sofia);
      expect((await buscarAlumnas(ctx.db, e, '998 765 4321', undefined, NOW)).map((a) => a.id)).not.toContain(sofia);
      expect((await listaAlumnas(ctx.db, e, { filtro: 'todas', q: MARCA }, NOW)).alumnas.map((a) => a.id)).not.toContain(sofia);
      expect((await listaAlumnas(ctx.db, e, { filtro: 'todas', q: '9987654321' }, NOW)).alumnas.map((a) => a.id)).not.toContain(sofia);
    }
  });

  it('la coach: lo ve en su clase de mañana; no en una suya de hace más días de los que la regla deja, ni en la de otra coach', async () => {
    const coach = await makeEquipo(ctx.db, 'coach', { coachId: studio.coachId });
    const rules = await getBookingRules(ctx.db);
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await ponContacto(ctx.db, sofia, MARCA, TEL);
    // Sin fila de salud: el contacto se ve igual (decisión 7).
    await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const manana = await makeClass(ctx.db, studio, '2026-12-16', '09:00');
    await book(ctx.db, alumna(sofia), { studentId: sofia, classId: manana }, NOW);
    const suya = await claseParaEquipo(ctx.db, coach, manana, NOW);
    expect(suya.lugares.map((l) => l.reserva?.salud?.emergencia).filter(Boolean)).toEqual([{ nombre: MARCA, telefono: TEL }]);

    // Una clase suya de hace `saludDiasAtras` + 5 días, reservada entonces: ya no enseña lo de salud, tampoco el contacto.
    const vieja = await makeStudent(ctx.db, 'Vieja');
    await ponContacto(ctx.db, vieja, MARCA, TEL);
    const dia = addDays(HOY, -(rules.saludDiasAtras + 5));
    const entonces = at(addDays(dia, -1), '10:00');
    await grantPackage(ctx.db, SISTEMA, { studentId: vieja, typeKey: '12' }, entonces);
    const pasada = await makeClass(ctx.db, studio, dia, '09:00');
    await book(ctx.db, alumna(vieja), { studentId: vieja, classId: pasada }, entonces);
    expect(loTrae(await loQueVe(() => claseParaEquipo(ctx.db, coach, pasada, NOW)))).toBe(false);
    expect(loTrae(await loQueVe(() => diaParaEquipo(ctx.db, coach, dia, NOW)))).toBe(false);

    // Otra coach, sin ligar a esa ficha: ni la clase.
    const otra = await makeEquipo(ctx.db, 'coach');
    expect(loTrae(await loQueVe(() => claseParaEquipo(ctx.db, otra, manana, NOW)))).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 4 y 5. «Te regalamos clases»
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('4 · la hoja del regalo sale una vez y con lo de verdad', () => {
  it('una cortesía dada con la app abierta: la carga de antes no la trae, la siguiente sí, y marcada ya no vuelve', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    const { ventaId } = await regalar(sofia, '12');
    const r = await cortesiasSinVer(ctx.db, sofia, HOY);
    expect(r).toMatchObject([{ saleId: ventaId, clases: 12 }]);
    expect(r[0].vence > HOY).toBe(true);
    expect(await como(sofia, () => cortesiaVistaAction({ ids: r.map((x) => x.saleId) }))).toMatchObject({ ok: true });
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    // La hoja que se quedó abierta en otra pestaña y se cierra después: no la vuelve a sacar ni cambia cuándo la vio.
    const [vista] = await vistasDe(ventaId);
    expect(await como(sofia, () => cortesiaVistaAction({ ids: [ventaId] }))).toMatchObject({ ok: true });
    expect(await vistasDe(ventaId)).toEqual([vista]);
  });

  it('dos cortesías a la vez (dos personas del equipo): las dos se guardan, la hoja suma las clases y un «¡Gracias!» marca las dos', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const [a, b] = await Promise.all([regalar(sofia, '12', NOW, ctx.newDb()), regalar(sofia, '3', NOW, ctx.newDb())]);
    const r = await cortesiasSinVer(ctx.db, sofia, HOY);
    expect(r.map((x) => x.saleId).sort()).toEqual([a.ventaId, b.ventaId].sort());
    const t = textoRegalo(r);
    expect(t).toMatchObject({ n: 15, titulo: 'Te regalamos clases.', vence: null });
    expect(t.filas?.map((f) => f.que).sort()).toEqual(['12 clases', '3 clases']);
    expect(await como(sofia, () => cortesiaVistaAction({ ids: r.map((x) => x.saleId) }))).toMatchObject({ ok: true });
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
  });

  it('una que llega con la hoja de otra abierta: el «¡Gracias!» de la primera no se lleva la segunda', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const primera = await regalar(sofia, '12', at('2026-12-14', '10:00'));
    const enLaHoja = await cortesiasSinVer(ctx.db, sofia, HOY);
    const segunda = await regalar(sofia, '3');
    await como(sofia, () => cortesiaVistaAction({ ids: enLaHoja.map((x) => x.saleId) }));
    expect((await cortesiasSinVer(ctx.db, sofia, HOY)).map((x) => [x.saleId, x.clases])).toEqual([[segunda.ventaId, 3]]);
    expect(await vistasDe(primera.ventaId)).toHaveLength(1);
  });

  it('ajustada en su vencimiento antes de verla: la hoja dice el día nuevo', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const { ventaId, packageId } = await regalar(sofia, '12');
    await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId, vence: '2027-02-01', motivo: 'correccion' }, NOW);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([{ saleId: ventaId, clases: 12, vence: '2027-02-01' }]);
  });

  // HALLAZGO (T17, `cortesiasSinVer`), ARREGLADO: las clases de la hoja salían de `student_package.classes` (lo que traía el
  // paquete al darlo) y «Ajustar» no cambia esa columna: escribe un movimiento. Con 12 regaladas por error y corregidas a 3
  // antes de que ella abriera la app, la hoja decía «12 clases · Ya están en tu cuenta»; con la cortesía quitada entera (le
  // dejó 0), salía igual. Ahora lee el saldo del paquete (lo que le queda) y con 0 no sale (usuario, 2026-12-17). El ajuste
  // se hace en el `beforeAll` para que cada caso solo pueda fallar por lo que dice la hoja.
  describe('ajustada en sus clases antes de verla', () => {
    let corregida: { alumna: string; ventaId: string };
    let quitada: { alumna: string };
    beforeAll(async () => {
      const sofia = await makeStudent(ctx.db, 'Sofía');
      const a = await regalar(sofia, '12');
      const trasCorregir = await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId: a.packageId, quedan: 3, motivo: 'correccion' }, NOW);
      corregida = { alumna: sofia, ventaId: a.ventaId };
      const ana = await makeStudent(ctx.db, 'Ana');
      const b = await regalar(ana, '12');
      const trasQuitar = await ajustarPaquete(ctx.db, gerencia, { studentId: ana, packageId: b.packageId, quedan: 0, motivo: 'correccion' }, NOW);
      quitada = { alumna: ana };
      // Lo que quedó en su cuenta, como lo dice su ficha: 3 y 0.
      expect([trasCorregir.quedan, trasQuitar.quedan]).toEqual([3, 0]);
    });

    it('lo que hay en su cuenta es lo ajustado: 3 clases a una y ninguna a la otra', async () => {
      const ficha = async (id: string) => (await fichaAlumna(ctx.db, gerencia, id, NOW)).paquete?.quedan;
      expect([await ficha(corregida.alumna), await ficha(quitada.alumna)]).toEqual([3, 0]);
    });

    it('HALLAZGO · 12 dadas por error y corregidas a 3: la hoja dice 3', async () => {
      const r = await cortesiasSinVer(ctx.db, corregida.alumna, HOY);
      expect(r.map((x) => [x.saleId, x.clases])).toEqual([[corregida.ventaId, 3]]);
    });

    it('HALLAZGO · devuelta entera (le dejaron 0): la hoja no sale', async () => {
      expect(await cortesiasSinVer(ctx.db, quitada.alumna, HOY)).toEqual([]);
    });
  });

  it('quitada entera antes de verla y luego le dan clases otra vez en ese paquete: sale con las que le quedan', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const { ventaId, packageId } = await regalar(sofia, '12');
    await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId, quedan: 0, motivo: 'correccion' }, NOW);
    // Con 0 no se lista ni se marca vista: leer no escribe.
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    expect(await vistasDe(ventaId)).toEqual([]);
    await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId, quedan: 2, motivo: 'correccion' }, NOW);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([{ saleId: ventaId, clases: 2, vence: expect.any(String) }]);
  });

  it('vencida antes de verla (le adelantaron el último día): no sale; si se lo regresan, sale con el día nuevo', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const { ventaId, packageId } = await regalar(sofia, '12', at('2026-12-10', '10:00'));
    await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId, vence: '2026-12-14', motivo: 'correccion' }, NOW);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([]);
    await ajustarPaquete(ctx.db, gerencia, { studentId: sofia, packageId, quedan: 12, vence: '2026-12-20', motivo: 'correccion' }, NOW);
    expect(await cortesiasSinVer(ctx.db, sofia, HOY)).toEqual([{ saleId: ventaId, clases: 12, vence: '2026-12-20' }]);
  });

  it.todo('con la app abierta y sin recargar: la hoja sale al volver a la app (el armazón se vuelve a leer con `PonerseAlDia`); pide navegador, y el orden «Ya entraste», lugar liberado, meta y regalo vive en el layout, sin función que probar');
  it.todo('el «¡Gracias!» y una relectura del armazón a la vez (la marca todavía sin guardar) con otro regalo recién dado: la hoja nueva sumaría el regalo ya visto; pide navegador');
});

describe('5 · marcar como vista la cortesía de otra alumna, con su id directo a la acción', () => {
  it('no se puede: la de Ana sigue sin ver, y la respuesta es la misma que con un id que no existe', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    const deAna = (await regalar(ana, '12')).ventaId;
    const conLaDeAna = await como(sofia, () => cortesiaVistaAction({ ids: [deAna] }));
    const conUnaQueNoExiste = await como(sofia, () => cortesiaVistaAction({ ids: [randomUUID()] }));
    expect(conLaDeAna).toEqual(conUnaQueNoExiste);
    expect(await vistasDe(deAna)).toEqual([]);
    expect((await cortesiasSinVer(ctx.db, ana, HOY)).map((x) => x.saleId)).toEqual([deAna]);
    // Ni mandando de más: `studentId` en lo que llega no cuenta, la alumna es la de la sesión.
    await como(sofia, () => cortesiaVistaAction({ ids: [deAna], studentId: ana, alumnaId: ana }));
    expect(await vistasDe(deAna)).toEqual([]);
  });

  it('sin sesión, o con algo que no es una lista de ventas: no marca nada', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const suya = (await regalar(sofia, '12')).ventaId;
    expect(await como(null, () => cortesiaVistaAction({ ids: [suya] }))).toEqual({ ok: false, message: SESSION_CLOSED });
    for (const raro of [null, undefined, 'x', [], { ids: suya }, { ids: [] }, { ids: [suya, 7] }, { ids: Array.from({ length: 21 }, () => suya) }, { ids: [`${suya}' or 1=1 --`] }]) {
      expect(await como(sofia, () => cortesiaVistaAction(raro)), texto(raro)).toMatchObject({ ok: false });
    }
    expect(await vistasDe(suya)).toEqual([]);
  });

  it('una venta cobrada suya no se marca: `cortesia_vista` es solo de cortesías', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const precio = 60000;
    const pagada = (
      await venderPaquete(
        ctx.db,
        gerencia,
        { studentId: sofia, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(ctx.db, '3'), pago: { cortesia: false, precioVisto: precio, pagos: [{ method: 'efectivo', amountCents: precio }] } },
        NOW,
      )
    ).ventaId;
    expect(await marcarCortesiasVistas(ctx.db, sofia, { ids: [pagada] }, NOW)).toBe(0);
    expect(await vistasDe(pagada)).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 7. Lo que hace ella no va a la campana
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('7 · mover y cancelar una reserva, por ella y por el estudio', () => {
  it('por ella (reservar, cambiar de clase, de reformer y cancelar): nada en la campana', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const a = await makeClass(ctx.db, studio, '2026-12-17', '10:00');
    const b = await makeClass(ctx.db, studio, '2026-12-18', '10:00');
    const r1 = await book(ctx.db, alumna(sofia), { studentId: sofia, classId: a }, NOW);
    const r2 = await moveBooking(ctx.db, alumna(sofia), { studentId: sofia, bookingId: r1.bookingId, toClassId: b }, NOW);
    const otro = studio.reformers.find((x) => x.id !== r2.reformerId)!;
    await changeReformer(ctx.db, alumna(sofia), { studentId: sofia, bookingId: r2.bookingId, reformerId: otro.id }, NOW);
    await cancelBooking(ctx.db, alumna(sofia), { studentId: sofia, bookingId: r2.bookingId }, NOW);
    expect(await titulos(sofia)).toEqual([]);
    expect(await unreadCount(ctx.db, sofia)).toBe(0);
  });

  it('por el estudio: «Reserva confirmada» al reservarle, «El estudio cambió tu reserva» al cambiarla (de clase y de reformer) y «El estudio canceló tu reserva»', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const a = await makeClass(ctx.db, studio, '2026-12-17', '11:00');
    const b = await makeClass(ctx.db, studio, '2026-12-18', '11:00');
    await reservarPorAlumna(ctx.db, gerencia, { studentId: sofia, classId: a }, NOW);
    const enA = await reservaDe(sofia, a);
    await cambiarPorAlumna(ctx.db, gerencia, { studentId: sofia, bookingId: enA.id, toClassId: b }, NOW);
    const enB = await reservaDe(sofia, b);
    const otro = studio.reformers.find((x) => x.id !== enB.reformerId)!;
    // Un minuto después: la clave de «El estudio cambió tu reserva» lleva la reserva y la hora del cambio.
    const luego = new Date(NOW.getTime() + 60_000);
    await changeReformer(ctx.db, { kind: 'equipo', id: gerencia.id }, { studentId: sofia, bookingId: enB.id, reformerId: otro.id }, luego);
    await cancelarPorAlumna(ctx.db, gerencia, { studentId: sofia, bookingId: enB.id, expected: 'a_tiempo' }, luego);
    expect(await titulos(sofia)).toEqual(['Reserva confirmada', 'El estudio cambió tu reserva', 'El estudio cambió tu reserva', 'El estudio canceló tu reserva']);
  });

  it('mezclado: el estudio la cambia y luego ella se cambia otra vez y cancela: a la campana solo llegó lo del estudio', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const a = await makeClass(ctx.db, studio, '2026-12-17', '12:00');
    const b = await makeClass(ctx.db, studio, '2026-12-18', '12:00');
    const c = await makeClass(ctx.db, studio, '2026-12-19', '12:00');
    const r1 = await book(ctx.db, alumna(sofia), { studentId: sofia, classId: a }, NOW);
    await cambiarPorAlumna(ctx.db, gerencia, { studentId: sofia, bookingId: r1.bookingId, toClassId: b }, NOW);
    const enB = await reservaDe(sofia, b);
    const r3 = await moveBooking(ctx.db, alumna(sofia), { studentId: sofia, bookingId: enB.id, toClassId: c }, NOW);
    await cancelBooking(ctx.db, alumna(sofia), { studentId: sofia, bookingId: r3.bookingId }, NOW);
    expect(await titulos(sofia)).toEqual(['El estudio cambió tu reserva']);
    // En toda la base de esta prueba no quedó ningún «Cambiaste tu reserva».
    const viejos = await ctx.db.select({ id: studentNotification.id }).from(studentNotification).where(inArray(studentNotification.title, ['Cambiaste tu reserva']));
    expect(viejos).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 8 y 9. La fecha y el contacto, directo a la acción
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('8 · la fecha de nacimiento mandada directo a la acción', () => {
  const REVISA = { ok: false, field: 'birthDate', message: 'Revisa tu fecha de nacimiento.' };
  const ESCRIBE = { ok: false, field: 'birthDate', message: 'Escribe tu fecha de nacimiento.' };

  it('29 de febrero solo en año bisiesto (2000 sí, 1900 no), 31 en mes de 30, 1899 y el futuro: se rechazan y no se guarda nada', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await ctx.db.update(student).set({ birthDate: '1995-03-14' }).where(eq(student.id, sofia));
    const manda = (birthDate: unknown) => como(sofia, () => updateProfileAction({ birthDate }));

    for (const mala of ['2023-02-29', '1900-02-29', '2100-02-29', '1995-02-30', '1995-04-31', '1995-06-31', '1995-09-31', '1995-11-31', '1899-12-31', '1899-02-28', '0000-01-01', '0095-03-14', '9999-12-31', '2027-01-01', '1995-13-01', '1995-00-10', '1995-01-00', '1995-01-32']) {
      expect(await manda(mala), mala).toEqual(REVISA);
    }
    for (const sinForma of ['', '1995-3-14', '14/03/1995', '1995-03-14T00:00', ' 1995-03-14', '1995-03-14\n', '１９９５-０３-１４', '1995-03-14; drop table student']) {
      expect(await manda(sinForma), JSON.stringify(sinForma)).toEqual(ESCRIBE);
    }
    for (const otra of [19950314, null, ['1995-03-14'], { toString: '1995-03-14' }]) expect(await manda(otra), texto(otra)).toMatchObject({ ok: false });
    expect((await filaDe(sofia)).birthDate).toBe('1995-03-14');

    // Las que sí existen entran: el 29 de febrero de un bisiesto (también 2000, divisible entre 400) y el primer día que se acepta.
    for (const buena of ['2024-02-29', '2000-02-29', '1904-02-29', '1900-01-01', '1900-02-28']) {
      expect(await manda(buena), buena).toMatchObject({ ok: true });
      expect((await filaDe(sofia)).birthDate).toBe(buena);
    }
  });

  it('«del futuro» es por el día de Cancún, no por el del servidor: a las 22:30 de Cancún mañana todavía no llega', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    // 22:30 del 15 en Cancún: en UTC ya es el 16.
    const noche = at('2026-12-15', '22:30');
    expect(noche.toISOString().slice(0, 10)).toBe('2026-12-16');
    await expect(updateProfile(ctx.db, sofia, { birthDate: '2026-12-16' }, noche)).rejects.toMatchObject({ field: 'birthDate', message: 'Revisa tu fecha de nacimiento.' });
    await updateProfile(ctx.db, sofia, { birthDate: '2026-12-15' }, noche);
    expect((await filaDe(sofia)).birthDate).toBe('2026-12-15');
  });

  it('lo que la pantalla deja pasar, el servidor lo acepta, y al revés: todos los días de siete años', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const distintas: string[] = [];
    for (const anio of [1900, 1904, 2000, 2023, 2024, 2025, 2026]) {
      for (let mes = 1; mes <= 12; mes++) {
        for (let dia = 1; dia <= 31; dia++) {
          const iso = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
          const pantalla = avisoDeFecha(partesDeIso(iso), HOY) === null;
          const servidor = await updateProfile(ctx.db, sofia, { birthDate: iso }, NOW).then(
            () => true,
            () => false,
          );
          if (pantalla !== servidor) distintas.push(`${iso}: pantalla ${pantalla ? 'sí' : 'no'}, servidor ${servidor ? 'sí' : 'no'}`);
        }
      }
    }
    expect(distintas).toEqual([]);
  });
});

describe('9 · el contacto de emergencia mandado directo a la acción', () => {
  const manda = (id: string | null, raw: unknown) => como(id, () => saveEmergencyContactAction(raw));
  const contactoDe = async (id: string) => {
    const f = await filaDe(id);
    return [f.emergencyName, f.emergencyPhone];
  };

  it('81 letras o un celular corto: se rechaza con su texto, en su campo, y no se guarda', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await ponContacto(ctx.db, sofia, 'Laura Martínez', '+52 998 301 7722');
    const CEL = 'Revisa el celular de tu contacto: le faltan o le sobran números.';
    expect(await manda(sofia, { emergencyName: 'a'.repeat(81), emergencyPhone: '998 301 7722' })).toEqual({ ok: false, field: 'emergencyName', message: 'Es muy largo. Usa hasta 80 letras.' });
    for (const corto of ['998 301 772', '998301', '+52 998 301 77', '+1 415 555', '99830177225555555', '+52 998 301 7722 ext 5', '9'.repeat(41), 'no tengo']) {
      expect(await manda(sofia, { emergencyName: 'Rosa Pech', emergencyPhone: corto }), corto).toEqual({ ok: false, field: 'emergencyPhone', message: CEL });
    }
    expect(await manda(sofia, { emergencyName: 'Rosa Pech', emergencyPhone: '   ' })).toEqual({ ok: false, field: 'emergencyPhone', message: 'Escribe su celular.' });
    expect(await manda(sofia, { emergencyName: '   ', emergencyPhone: '998 301 7722' })).toEqual({ ok: false, field: 'emergencyName', message: 'Escribe su nombre.' });
    for (const raro of [null, 'x', [], { emergencyName: ['Rosa'], emergencyPhone: '998 301 7722' }, { emergencyName: 'Rosa' }, { emergencyPhone: 9983017722, emergencyName: 'Rosa' }]) {
      expect(await manda(sofia, raro), texto(raro)).toMatchObject({ ok: false });
    }
    expect(await contactoDe(sofia)).toEqual(['Laura Martínez', '+52 998 301 7722']);
    // Con 80 justas (y espacios alrededor, que no cuentan) sí entra.
    expect(await manda(sofia, { emergencyName: `  ${'ñ'.repeat(80)}  `, emergencyPhone: '998 301 7722' })).toMatchObject({ ok: true });
    expect(await contactoDe(sofia)).toEqual(['ñ'.repeat(80), '+52 998 301 7722']);
  });

  it('solo cambia su contacto y solo el suyo: lo demás que llegue no toca su cuenta ni la de otra', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    const ana = await makeStudent(ctx.db, 'Ana');
    await ponContacto(ctx.db, ana, 'Mamá de Ana', '+52 998 222 0002');
    const antes = await filaDe(sofia);
    const r = await manda(sofia, {
      emergencyName: 'Rosa Pech', emergencyPhone: '998 301 7722',
      id: ana, studentId: ana, name: 'Otra', lastName: 'Otra', email: 'otra@prueba.mx', phone: '+52 998 000 0000', birthDate: '1990-01-01',
      active: false, emailVerified: true, termsAcceptedAt: null, healthAskedAt: null, memberSince: '2020-01-01', passwordOfferedAt: null,
    });
    expect(r).toMatchObject({ ok: true });
    const loDemas = (f: Record<string, unknown>) => Object.fromEntries(Object.entries(f).filter(([k]) => !['emergencyName', 'emergencyPhone', 'updatedAt'].includes(k)));
    expect(await contactoDe(sofia)).toEqual(['Rosa Pech', '+52 998 301 7722']);
    expect(loDemas(await filaDe(sofia))).toEqual(loDemas(antes));
    expect(await contactoDe(ana)).toEqual(['Mamá de Ana', '+52 998 222 0002']);
    // Sin sesión, nada.
    expect(await manda(null, { emergencyName: 'X', emergencyPhone: '998 301 7722' })).toEqual({ ok: false, message: SESSION_CLOSED });
  });

  it('los dos vacíos lo quitan, también el que la 0028 copió a medias', async () => {
    const sofia = await makeStudent(ctx.db, 'Sofía');
    await ponContacto(ctx.db, sofia, 'Rosa Pech', '');
    // Sin tocar nada y «Guardar»: le pide el celular (no se guarda uno sin el otro) y lo copiado se queda como está.
    expect(await manda(sofia, { emergencyName: 'Rosa Pech', emergencyPhone: '' })).toEqual({ ok: false, field: 'emergencyPhone', message: 'Escribe su celular.' });
    expect(await contactoDe(sofia)).toEqual(['Rosa Pech', '']);
    expect(await manda(sofia, { emergencyName: '', emergencyPhone: '' })).toMatchObject({ ok: true });
    expect(await contactoDe(sofia)).toEqual(['', '']);
    expect((await getEmergencyContacts(ctx.db, [sofia])).size).toBe(0);
  });

  // El nombre que no se ve (espacios de ancho cero) va en tests/casos-fable-critica-alumna.test.ts, contra el esquema y sin
  // base: lo que se prueba es lo que la validación deja pasar.
});
