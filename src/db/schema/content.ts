import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

// Todas las tablas guardan la hora con zona horaria (las de 1A se unificaron en 1D, migración 0007).
const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Una foto ya procesada: versión chica y grande en el almacén (disco o R2). */
export const photo = pgTable('photo', {
  id: uuid('id').primaryKey().defaultRandom(),
  smallKey: text('small_key').notNull(),
  largeKey: text('large_key').notNull(),
  /** La foto como se subió (enderezada, sin datos de la cámara, WebP, hasta 4096 px), para volver a recortarla. Vacío en las de antes de 0010. */
  originalKey: text('original_key'),
  /**
   * El recorte de esta foto, en píxeles de la original guardada: con él, "Acomodar" abre donde estaba.
   * Vacío sin original (las de antes de 0010) y en las de antes de 0011: esas abren centradas.
   */
  crop: jsonb('crop').$type<{ x: number; y: number; width: number; height: number }>(),
  /**
   * Solo en fotos de antes de 0015, que llevaban una versión aparte para el celular. Ya no se usa ni se llena: queda
   * para que la limpieza sepa qué archivo borrar con ellas.
   */
  mobile: jsonb('mobile').$type<{ key: string; width: number; height: number; crop: { x: number; y: number; width: number; height: number } | null; auto: boolean }>(),
  /**
   * Las fotos de los lugares de la página van enteras: qué parte queda a la vista, en % (object-position).
   * Vacío en las del equipo y Mi cuenta, que sí van recortadas.
   */
  focus: jsonb('focus').$type<{ x: number; y: number }>(),
  /** Medidas de la versión grande. */
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  /** Para qué se subió (PHOTO_PURPOSES): equipo, cuenta, lugar_N (un lugar de la página) o, en las de antes, galeria_vertical y galeria_cuadrada. Una foto solo va donde corresponde. */
  purpose: text('purpose').notNull(),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [check('photo_purpose_check', sql`${t.purpose} in ('equipo', 'galeria_vertical', 'galeria_cuadrada', 'cuenta') or ${t.purpose} ~ '^lugar_([1-9]|1[0-3])$'`)]);

/** Ajustes del estudio: una fila por grupo (contacto, direccion, horario, redes, reservas). */
export const setting = pgTable('setting', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  version: integer('version').notNull().default(1),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Coaches y fundadoras que muestra la web. Se ocultan, no se borran. */
export const teamMember = pgTable('team_member', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  certification: text('certification').notNull().default(''),
  bio: text('bio').notNull().default(''),
  /** 'fundadora' | 'instructora' */
  kind: text('kind').notNull(),
  photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
  sortOrder: integer('sort_order').notNull(),
  visible: boolean('visible').notNull().default(true),
  /** "Quitar del equipo": deja de verse en el panel y sale de la página al momento (pide reconstruirla). No se borra. */
  removedAt: ts('removed_at'),
  /** Cuenta de la coach que puede proponer cambios a esta ficha. */
  userId: text('user_id')
    .unique()
    .references(() => user.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [check('team_member_kind_check', sql`${t.kind} in ('fundadora', 'instructora')`)]);

/**
 * Lo que propone una coach para su ficha. Un campo en null = "no lo cambia".
 * status: 'en_revision' | 'aprobada' | 'rechazada' | 'retirada'.
 */
export const profileChangeRequest = pgTable(
  'profile_change_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamMemberId: uuid('team_member_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'cascade' }),
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    status: text('status').notNull(),
    bio: text('bio'),
    certification: text('certification'),
    photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: ts('reviewed_at'),
    rejectReason: text('reject_reason'),
    /**
     * Cómo estaba la ficha antes de aprobar y la versión que quedó, más lo que mandó la coach (`proposal`, antes de
     * los ajustes de la dueña): para "Deshacer la aprobación".
     */
    before: jsonb('before').$type<{
      bio: string;
      certification: string;
      photoId: string | null;
      version: number;
      proposal: { bio: string | null; certification: string | null };
    }>(),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('pcr_one_open_per_member').on(t.teamMemberId).where(sql`${t.status} = 'en_revision'`),
    index('pcr_status_idx').on(t.status),
    index('pcr_member_idx').on(t.teamMemberId),
    check('pcr_status_check', sql`${t.status} in ('en_revision', 'aprobada', 'rechazada', 'retirada')`),
  ],
);

/** Los 13 lugares con foto de la página (lib/gallery/slots.ts): 1 a 3 son la galería de Inicio. */
export const gallerySlot = pgTable('gallery_slot', {
  slot: integer('slot').primaryKey(),
  photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
  alt: text('alt').notNull().default(''),
  version: integer('version').notNull().default(1),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [check('gallery_slot_check', sql`${t.slot} between 1 and 13`)]);

/** Avisos dentro del panel (la campanita). Uno por persona que lo recibe. */
export const notification = pgTable(
  'notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Quién originó el aviso (su foto sale en Avisos). null = lo originó el panel, o la persona ya no existe. */
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    /** Frase lista para mostrar: "Gaby pidió cambiar la presentación". */
    message: text('message').notNull(),
    /** A dónde lleva al tocarlo, siempre dentro de /panel. */
    href: text('href').notNull(),
    /** A qué se refiere (por ejemplo, el id de la solicitud), para cerrarlo cuando ya se resolvió. */
    refId: text('ref_id'),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('notification_user_read_idx').on(t.userId, t.readAt),
    index('notification_ref_idx').on(t.refId),
    index('notification_user_created_idx').on(t.userId, t.createdAt),
  ],
);
