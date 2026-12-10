import { pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { puesto } from './puestos';

/** Catálogo: una fila por permiso. Se sincroniza desde src/lib/permissions/catalog.ts. */
export const permission = pgTable('permission', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
  description: text('description').notNull(),
});

/** Con qué empieza cada puesto: qué casillas vienen marcadas al darle ese puesto a alguien. Al quitar el puesto, se va. */
export const roleTemplate = pgTable(
  'role_template',
  {
    role: text('role')
      .notNull()
      .references(() => puesto.clave, { onDelete: 'cascade' }),
    permissionKey: text('permission_key')
      .notNull()
      .references(() => permission.key, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.role, t.permissionKey] })],
);

/** Permisos reales de cada persona. Cambiar una plantilla no toca esta tabla. */
export const userPermission = pgTable(
  'user_permission',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    permissionKey: text('permission_key')
      .notNull()
      .references(() => permission.key, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.permissionKey] })],
);
