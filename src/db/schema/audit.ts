import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  /** Frase en español simple, por ejemplo "Agregó a Gaby (Coach)". */
  summary: text('summary').notNull(),
  /** Qué campos cambió esta entrada (por ejemplo ['telefono'] o ['bio', 'photo']). null = no aplica o entrada vieja. */
  fields: text('fields').array(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // "Lo último que cambió" en Inicio ordena por fecha y luego por id.
  index('audit_log_created_at_id_idx').on(t.createdAt, t.id),
]);
