import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** Datos del sistema que no son de nadie: última limpieza, vencimiento del token, plantillas ya iniciadas. */
export const systemState = pgTable('system_state', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
