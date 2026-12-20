import { sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, boolean, check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { photo } from './content';
import { puesto } from './puestos';

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  /** Su puesto (`puesto.clave`). Toda cuenta lleva uno (`user_con_puesto`, decisión del 2026-12-13): solo Soporte podría quedar en nulo, y la 0024 ya le da `duena`. Un puesto con gente no se borra. */
  role: text('role').references(() => puesto.clave, { onDelete: 'restrict' }),
  active: boolean('active').notNull().default(true),
  /** Tamaño de letra del panel que eligió la persona en Cuenta: 'normal' | 'grande' | 'mas-grande'. */
  textSize: text('text_size').notNull().default('normal'),
  /** Cuándo entró por última vez. Las sesiones se borran al salir; esto se queda. */
  lastSignInAt: ts('last_sign_in_at'),
  /** Cuándo cambió o puso su contraseña por última vez (Cuenta). Vacío en las cuentas de antes de 0010. */
  passwordChangedAt: ts('password_changed_at'),
  /** Era «Avisarme por correo cuando una coach propone un cambio». Sin uso desde la crítica del panel (F8, 2026-12-15): ese correo ya no sale y el interruptor se quitó; la columna se queda, sin migración. */
  emailOnRequests: boolean('email_on_requests').notNull().default(true),
  /** Cuenta de Soporte (el desarrollador): oculta para el estudio en Permisos, Equipo, conteos, "Ver como" y la bitácora. Se marca con `pnpm crear-soporte`. */
  support: boolean('support').notNull().default(false),
  /** Cuenta › Tu foto: la que sube la persona para el panel (no sale en la página). Si no tiene, se usa la de su ficha del equipo. */
  photoId: uuid('photo_id').references((): AnyPgColumn => photo.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [
  // Ninguna cuenta sin puesto, salvo Soporte (2026-12-13): si una quedara así, la migración falla y frena el despliegue.
  check('user_con_puesto', sql`${t.support} or ${t.role} is not null`),
]);

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: ts('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
}, (t) => [index('session_user_id_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: ts('access_token_expires_at'),
  refreshTokenExpiresAt: ts('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [index('account_user_id_idx').on(t.userId)]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: ts('expires_at').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

/** Límite de intentos de Better Auth (rateLimit.storage = 'database'): sobrevive a los despliegues. */
export const rateLimit = pgTable('rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});
