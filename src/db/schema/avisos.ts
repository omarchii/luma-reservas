import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { student } from './booking';
import { studentSession } from './student-auth';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Los interruptores de avisos de la alumna (spec, sección 7). Sin fila, todo encendido. */
export const studentNotificationPref = pgTable('student_notification_pref', {
  studentId: text('student_id')
    .primaryKey()
    .references(() => student.id, { onDelete: 'cascade' }),
  /** Por dónde. */
  email: boolean('email').notNull().default(true),
  app: boolean('app').notNull().default(true),
  /** De qué: Recordatorio de tu clase, Se liberó un lugar, Tu paquete está por vencer. */
  recordatorio: boolean('recordatorio').notNull().default(true),
  lugar: boolean('lugar').notNull().default(true),
  paquete: boolean('paquete').notNull().default(true),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/**
 * Cada aparato que recibe avisos de la app (push web). Va ligado a la sesión con que se guardó:
 * al cerrar esa sesión (o «Cerrar en todos mis dispositivos») se borra solo.
 */
export const pushSubscription = pgTable(
  'push_subscription',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => studentSession.id, { onDelete: 'cascade' }),
    /** La dirección del servicio de push (Google, Apple, Mozilla o Microsoft). */
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    /** Para reconocerlo, sin guardar el navegador entero: "iPhone", "iPad", "Android" o "Computadora". */
    device: text('device').notNull().default(''),
    createdAt: ts('created_at').notNull().defaultNow(),
    /** La última vez que la app se abrió en ese aparato. */
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    lastSentAt: ts('last_sent_at'),
  },
  (t) => [index('push_subscription_student_idx').on(t.studentId)],
);
