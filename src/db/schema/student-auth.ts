import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { student } from './booking';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/*
 * Las tablas de Better Auth para las alumnas (src/lib/alumna-auth.ts). Son las mismas que usa el equipo
 * (auth.ts), con otro nombre. La propiedad se llama `userId` porque así la busca Better Auth; la columna
 * es `student_id`.
 */

export const studentSession = pgTable(
  'student_session',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
  },
  (t) => [index('student_session_student_idx').on(t.userId)],
);

/** Con qué entra: Google guarda aquí su identificador. Quien entra con código no tiene fila. */
export const studentAccount = pgTable(
  'student_account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('student_account_student_idx').on(t.userId)],
);

/** Los códigos para entrar (guardados con hash) y el paso intermedio de Google. */
export const studentVerification = pgTable(
  'student_verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [index('student_verification_identifier_idx').on(t.identifier)],
);

/** Límite de intentos de Better Auth para las alumnas (aparte del `rate_limit` del equipo). */
export const studentRateLimit = pgTable('student_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

/**
 * Lo de salud de una alumna. Solo lo lee ella (quién más lo ve se define con el panel). Nunca va a la
 * bitácora ni al registro del servidor.
 */
export const studentHealth = pgTable(
  'student_health',
  {
    studentId: text('student_id')
      .primaryKey()
      .references(() => student.id, { onDelete: 'cascade' }),
    /** ¿Tiene alguna lesión o molestia? Sí, No o vacío = no contestó (así «No» y «no contestó» no se confunden). */
    hasInjury: boolean('has_injury'),
    /** Cuál, en sus palabras. Solo con `hasInjury` en sí; si no, vacío. */
    injury: text('injury').notNull().default(''),
    /** Vacío = no contestó. */
    pregnant: boolean('pregnant'),
    /** Ya no se usan: el contacto vive en `student` (0028). Se borran en una migración posterior. */
    emergencyName: text('emergency_name').notNull().default(''),
    emergencyPhone: text('emergency_phone').notNull().default(''),
    /** El permiso: cuándo lo dio, con qué versión del texto y cuándo lo retiró. Vale si tiene fecha y no está retirado. */
    consentAt: ts('consent_at'),
    consentVersion: text('consent_version'),
    consentWithdrawnAt: ts('consent_withdrawn_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    /** El «cuál» solo existe con «Sí». */
    check('student_health_injury_check', sql`${t.hasInjury} is true or ${t.injury} = ''`),
    /** No se retira un permiso que no se dio. */
    check('student_health_consent_check', sql`${t.consentWithdrawnAt} is null or ${t.consentAt} is not null`),
  ],
);
