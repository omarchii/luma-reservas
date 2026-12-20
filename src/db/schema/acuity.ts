import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { booking, student, studentPackage } from './booking';

/*
 * La importación de Acuity (spec del 3g mínimo, §9 y §16). Cuatro tablas solo de agregar: los disparadores de su
 * migración no dejan editar, borrar ni vaciar (TRUNCATE) nada («Lo importado de Acuity no se edita ni se borra»).
 * Ninguna pantalla las lee: sirven para que una corrida no se aplique dos veces, para el cuadre y para el historial.
 */

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Por qué una reserva de Acuity no entró (`MotivoFuera`; R5 suma `codigo_no_traido` y `cuenta_no_traida`). */
export const ACUITY_MOTIVOS = [
  'sin_clase',
  'llena',
  'regla_del_paquete',
  'ya_tiene_lugar',
  'ya_paso',
  'sin_pago',
  'codigo_ajeno',
  'codigo_no_traido',
  'cuenta_no_traida',
] as const;
export type AcuityMotivo = (typeof ACUITY_MOTIVOS)[number];

/** Una corrida aplicada de la importación de Acuity. `plan_hash` único: el mismo plan no se aplica dos veces. */
export const acuityImportRun = pgTable('acuity_import_run', {
  id: uuid('id').primaryKey().defaultRandom(),
  planHash: text('plan_hash').notNull().unique(),
  /** El corte C (día de Cancún). */
  corte: date('corte').notNull(),
  /** La hora del export (T0). */
  exportAt: ts('export_at'),
  appliedAt: ts('applied_at').notNull(),
  conteos: jsonb('conteos').$type<Record<string, number>>().notNull(),
});

/** Cada alumna que tocó la corrida, una vez por corrida: `created` si se creó, `false` si ya existía. */
export const acuityImportStudent = pgTable(
  'acuity_import_student',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    email: text('email').notNull(),
    created: boolean('created').notNull(),
  },
  // El único empieza por run_id: sirve también de índice por corrida.
  (t) => [unique('acuity_import_student_run_student_unique').on(t.runId, t.studentId)],
);

/** Cada paquete traído. `code` y `package_id` únicos (R24). `remaining` (R) es nulo en Ilimitado (0 en el vencido antes del corte, también si era Ilimitado);`bookings_from_cut` es N. */
export const acuityImportPackage = pgTable(
  'acuity_import_package',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .unique()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    code: text('code').notNull().unique(),
    product: text('product').notNull(),
    remaining: integer('remaining'),
    bookingsFromCut: integer('bookings_from_cut').notNull(),
    expectedBalance: integer('expected_balance').notNull(),
    acuityExpiresOn: date('acuity_expires_on'),
  },
  (t) => [index('acuity_import_package_run_idx').on(t.runId)],
);

/**
 * Cada reserva de Acuity desde el corte, entre o no. `acuity_id` único (R24). `student_id` es nulo solo si no hay cuenta
 * que anotar: `sin_pago` de alguien que no trae nada más (R23) o `cuenta_no_traida` (apéndice R, T2). Los dos CHECK piden
 * `reason is not null` aparte: `null in (…)` da nulo, y un CHECK nulo deja pasar la fila.
 */
export const acuityImportBooking = pgTable(
  'acuity_import_booking',
  {
    runId: uuid('run_id')
      .notNull()
      .references(() => acuityImportRun.id, { onDelete: 'restrict' }),
    acuityId: text('acuity_id').notNull().unique(),
    studentId: text('student_id').references(() => student.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id').references(() => studentPackage.id, { onDelete: 'restrict' }),
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    outcome: text('outcome', { enum: ['entro', 'no_entro'] }).notNull(),
    reason: text('reason', { enum: ACUITY_MOTIVOS }),
  },
  (t) => [
    index('acuity_import_booking_run_idx').on(t.runId),
    check(
      'acuity_import_booking_outcome_check',
      sql`(${t.outcome} = 'entro' and ${t.bookingId} is not null and ${t.reason} is null) or (${t.outcome} = 'no_entro' and ${t.bookingId} is null and ${t.reason} is not null and ${t.reason} in ('sin_clase', 'llena', 'regla_del_paquete', 'ya_tiene_lugar', 'ya_paso', 'sin_pago', 'codigo_ajeno', 'codigo_no_traido', 'cuenta_no_traida'))`,
    ),
    check('acuity_import_booking_student_check', sql`${t.studentId} is not null or (${t.reason} is not null and ${t.reason} in ('sin_pago', 'cuenta_no_traida'))`),
  ],
);
