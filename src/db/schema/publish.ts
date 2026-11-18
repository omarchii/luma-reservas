import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Cada vez que se publica la página. `snapshot` es la copia de lo que sale en la web (ver src/lib/publish/site.ts). */
export const publication = pgTable(
  'publication',
  {
    numero: serial('numero').primaryKey(),
    /** 'publicando' | 'lista' | 'fallo' */
    status: text('status').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    /** null = la publicación de arranque (la hace el sistema al sembrar). */
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    startedAt: ts('started_at').notNull().defaultNow(),
    finishedAt: ts('finished_at'),
    /** Última vez que se le preguntó a GitHub cómo va; evita preguntar desde cada pantalla abierta. */
    checkedAt: ts('checked_at'),
    runId: text('run_id'),
    /** Cuándo empezó a trabajar la corrida en GitHub; null mientras espera en la fila. */
    runStartedAt: ts('run_started_at'),
    /** Para el desarrollador; nunca se muestra en pantalla. */
    errorDetail: text('error_detail'),
  },
  (t) => [
    uniqueIndex('publication_one_running').on(t.status).where(sql`${t.status} = 'publicando'`),
    index('publication_status_numero_idx').on(t.status, t.numero),
    check('publication_status_check', sql`${t.status} in ('publicando', 'lista', 'fallo')`),
  ],
);
