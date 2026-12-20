import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import { ACUITY_MOTIVOS, acuityImportBooking, acuityImportPackage, acuityImportRun, acuityImportStudent } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { isUniqueViolation } from '@/lib/errors';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { intento, mensajeDe } from './helpers/dinero-filas';

/*
 * Las cuatro tablas de la importación de Acuity (spec del 3g mínimo, §9 y §16 R5, R23 y R24; plan, T2 y apéndice R): los
 * únicos que frenan una segunda corrida, el CHECK de `outcome` con los motivos de `MotivoFuera`, el de `student_id` nulo
 * solo en `sin_pago` y `cuenta_no_traida`, y los disparadores que no dejan editar ni borrar nada. Cada caso rompe una sola
 * regla y corre en una transacción que se deshace (`intento`).
 */

const AHORA = at('2026-12-20', '10:00');
const SOLO_AGREGAR = 'Lo importado de Acuity no se edita ni se borra';

let db: Db;
let ana: string;
let pkg: string;
let otroPkg: string;
let reserva: string;
let run: string;

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  const studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, AHORA);
  otroPkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, AHORA);
  const clase = await makeClass(db, studio, '2026-12-21', '08:00');
  reserva = (await fillClass(db, clase, AHORA))[0].bookingId;
  [{ id: run }] = await db
    .insert(acuityImportRun)
    .values({ planHash: 'hash-base', corte: '2026-12-30', exportAt: AHORA, appliedAt: AHORA, conteos: { alumnas: 1 } })
    .returning({ id: acuityImportRun.id });
  await db.insert(acuityImportStudent).values({ runId: run, studentId: ana, email: 'ana@ejemplo.mx', created: true });
  await db.insert(acuityImportPackage).values({
    runId: run,
    packageId: pkg,
    code: 'P-1',
    product: '12 clases',
    remaining: 4,
    bookingsFromCut: 2,
    expectedBalance: 4,
    acuityExpiresOn: '2027-01-20',
  });
  await db.insert(acuityImportBooking).values({ runId: run, acuityId: 'A-1', studentId: ana, packageId: pkg, bookingId: reserva, outcome: 'entro' });
});

const fReserva = (o: Partial<typeof acuityImportBooking.$inferInsert> = {}): typeof acuityImportBooking.$inferInsert => ({
  runId: run,
  acuityId: `A-${randomUUID()}`,
  studentId: ana,
  packageId: pkg,
  bookingId: null,
  outcome: 'no_entro',
  reason: 'llena',
  ...o,
});

const nada = async () => null;

describe('las tablas de la importación de Acuity (spec §9)', () => {
  it('las cuatro existen', async () => {
    const r = await db.execute<{ t: string }>(sql`select table_name as t from information_schema.tables where table_name like 'acuity_import_%'`);
    expect(r.rows.map((x) => x.t).sort()).toEqual(['acuity_import_booking', 'acuity_import_package', 'acuity_import_run', 'acuity_import_student']);
  });

  it('el CHECK de outcome trae los mismos motivos que ACUITY_MOTIVOS, con los dos de R5', async () => {
    const r = await db.execute<{ def: string }>(sql`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'acuity_import_booking_outcome_check'`);
    const motivos = [...r.rows[0].def.matchAll(/'([^']+)'::text/g)].map((x) => x[1]).filter((v) => v !== 'entro' && v !== 'no_entro');
    expect([...new Set(motivos)].sort()).toEqual([...ACUITY_MOTIVOS].sort());
    expect(ACUITY_MOTIVOS).toContain('codigo_no_traido');
    expect(ACUITY_MOTIVOS).toContain('cuenta_no_traida');
  });

  it('el CHECK de student_id trae solo sin_pago y cuenta_no_traida', async () => {
    const r = await db.execute<{ def: string }>(sql`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'acuity_import_booking_student_check'`);
    expect([...r.rows[0].def.matchAll(/'([^']+)'::text/g)].map((x) => x[1]).sort()).toEqual(['cuenta_no_traida', 'sin_pago']);
  });
});

/** [qué se intenta, cómo]: cada uno repite lo que ya está y da violación única. */
const UNICOS: [string, (tx: Tx) => Promise<unknown>][] = [
  ['el mismo plan_hash', (tx) => tx.insert(acuityImportRun).values({ planHash: 'hash-base', corte: '2026-12-30', appliedAt: AHORA, conteos: {} })],
  [
    'el mismo código',
    (tx) => tx.insert(acuityImportPackage).values({ runId: run, packageId: otroPkg, code: 'P-1', product: '3 clases', remaining: 1, bookingsFromCut: 0, expectedBalance: 1 }),
  ],
  [
    'el mismo paquete',
    (tx) => tx.insert(acuityImportPackage).values({ runId: run, packageId: pkg, code: 'P-2', product: '12 clases', remaining: 1, bookingsFromCut: 0, expectedBalance: 1 }),
  ],
  ['el mismo id de Acuity', (tx) => tx.insert(acuityImportBooking).values(fReserva({ acuityId: 'A-1' }))],
  ['la misma alumna dos veces en una corrida', (tx) => tx.insert(acuityImportStudent).values({ runId: run, studentId: ana, email: 'ana2@ejemplo.mx', created: false })],
];

describe('una segunda corrida choca con los únicos (spec §9, R24)', () => {
  it.each(UNICOS)('%s', async (_que, probar) => {
    const err = await intento(db, nada, probar);
    expect(isUniqueViolation(err), mensajeDe(err)).toBe(true);
  });
});

/** [nombre de la regla que frena, qué se intenta, la fila]. */
const CASOS: [string, string, Partial<typeof acuityImportBooking.$inferInsert>][] = [
  ['acuity_import_booking_outcome_check', 'entró sin reserva', { outcome: 'entro', reason: null }],
  ['acuity_import_booking_outcome_check', 'entró con motivo', { outcome: 'entro', reason: 'llena', bookingId: null }],
  ['acuity_import_booking_outcome_check', 'no entró, pero con reserva', { outcome: 'no_entro', reason: 'llena', bookingId: 'reserva' }],
  ['acuity_import_booking_outcome_check', 'no entró sin motivo', { outcome: 'no_entro', reason: null }],
  ['acuity_import_booking_outcome_check', 'no entró con un motivo que no existe', { reason: 'otro' as 'llena' }],
  ['acuity_import_booking_student_check', 'sin alumna, y no es sin_pago ni cuenta_no_traida', { studentId: null, reason: 'llena' }],
  ['acuity_import_booking_student_check', 'entró sin alumna', { studentId: null, outcome: 'entro', reason: null, bookingId: 'reserva' }],
];

const fila = (o: Partial<typeof acuityImportBooking.$inferInsert>) => fReserva({ ...o, ...(o.bookingId === 'reserva' ? { bookingId: reserva } : {}) });

describe('los CHECK de acuity_import_booking (plan T2, apéndice R)', () => {
  it.each(ACUITY_MOTIVOS)('no entró con %s: vale', async (reason) => {
    expect(await intento(db, nada, (tx) => tx.insert(acuityImportBooking).values(fReserva({ reason })))).toBeNull();
  });

  it.each(['sin_pago', 'cuenta_no_traida'] as const)('sin alumna con %s: vale (R23, R5)', async (reason) => {
    expect(await intento(db, nada, (tx) => tx.insert(acuityImportBooking).values(fReserva({ studentId: null, packageId: null, reason })))).toBeNull();
  });

  it('entró con su reserva y sin motivo: vale', async () => {
    expect(await intento(db, nada, (tx) => tx.insert(acuityImportBooking).values(fila({ outcome: 'entro', reason: null, bookingId: 'reserva' })))).toBeNull();
  });

  it.each(CASOS)('%s: %s', async (nombre, _que, o) => {
    const err = await intento(db, nada, (tx) => tx.insert(acuityImportBooking).values(fila(o)));
    expect(mensajeDe(err)).toContain(`"${nombre}"`);
  });
});

/** [tabla, el cambio que se intenta]. */
const CAMBIOS: [string, (tx: Tx) => Promise<unknown>][] = [
  ['acuity_import_run: editar', (tx) => tx.update(acuityImportRun).set({ conteos: {} }).where(eq(acuityImportRun.id, run))],
  ['acuity_import_run: borrar', (tx) => tx.delete(acuityImportRun).where(eq(acuityImportRun.id, run))],
  ['acuity_import_student: editar', (tx) => tx.update(acuityImportStudent).set({ created: false }).where(eq(acuityImportStudent.runId, run))],
  ['acuity_import_student: borrar', (tx) => tx.delete(acuityImportStudent).where(eq(acuityImportStudent.runId, run))],
  ['acuity_import_package: editar', (tx) => tx.update(acuityImportPackage).set({ expectedBalance: 0 }).where(eq(acuityImportPackage.code, 'P-1'))],
  ['acuity_import_package: borrar', (tx) => tx.delete(acuityImportPackage).where(eq(acuityImportPackage.code, 'P-1'))],
  ['acuity_import_booking: editar', (tx) => tx.update(acuityImportBooking).set({ packageId: otroPkg }).where(eq(acuityImportBooking.acuityId, 'A-1'))],
  ['acuity_import_booking: borrar', (tx) => tx.delete(acuityImportBooking).where(eq(acuityImportBooking.acuityId, 'A-1'))],
];

const TABLAS = ['acuity_import_run', 'acuity_import_student', 'acuity_import_package', 'acuity_import_booking'];

describe('solo de agregar: nada se edita ni se borra (spec §9)', () => {
  it.each(CAMBIOS)('%s', async (_que, probar) => {
    const err = await intento(db, nada, probar);
    expect(mensajeDe(err)).toContain(SOLO_AGREGAR);
  });

  it.each(TABLAS)('%s tampoco se vacía con TRUNCATE', async (tabla) => {
    const err = await intento(db, nada, (tx) => tx.execute(sql.raw(`truncate "${tabla}" cascade`)));
    expect(mensajeDe(err)).toContain(SOLO_AGREGAR);
  });
});
