import { boolean, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Los puestos del equipo (spec del panel, parte 1, sección 9, «Servidor»). Los tres de siempre (`duena`, `recepcion`,
 * `coach`) los crea la migración de los puestos; los demás, Gerencia en Permisos (A5). A esta tabla apuntan `user.role`
 * (ON DELETE RESTRICT: un puesto con gente no se borra, aunque dos personas actúen a la vez) y `role_template.role`
 * (ON DELETE CASCADE: al quitar un puesto se va lo que tenía prendido). No importa auth.ts: así no hay ciclo.
 */
export const puesto = pgTable(
  'puesto',
  {
    /** La de los tres es su nombre de siempre; la de uno agregado, `p_` y 10 letras al azar (A5): no cambia al renombrarlo. */
    clave: text('clave').primaryKey(),
    nombre: text('nombre').notNull(),
    /** El nombre sin mayúsculas, acentos ni espacios de más (`normalizarNombre`, A3). Lo escribe el servidor; el índice único frena el repetido. */
    nombreComparar: text('nombre_comparar').notNull(),
    deSiempre: boolean('de_siempre').notNull().default(false),
    /** Tarjetas y hojas: Coach 1, Recepción 2, Gerencia 3; los agregados 1000 y luego por `creadoAt`. */
    orden: integer('orden').notNull().default(1000),
    creadoPor: text('creado_por'), // sin llave a user.id, a propósito (evita el ciclo auth ↔ puestos)
    creadoAt: timestamp('creado_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('puesto_nombre_comparar_idx').on(t.nombreComparar)],
);
export type PuestoFila = typeof puesto.$inferSelect;
