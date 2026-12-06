import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, check, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { teamMember } from './content';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/**
 * La alumna. No comparte nada con `user`, que es la gente del equipo. Sus sesiones, cuentas y códigos
 * están en student-auth.ts (segunda instancia de Better Auth).
 */
export const student = pgTable(
  'student',
  {
    id: text('id').primaryKey(),
    /** Su nombre de pila. Con Google llega el nombre completo; ella lo acomoda en «¿Cómo te llamas?». */
    name: text('name').notNull(),
    lastName: text('last_name').notNull().default(''),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    /** Con lada de país: "+52 998 214 5530". */
    phone: text('phone'),
    birthDate: date('birth_date'),
    /** Cuándo aceptó Términos y Privacidad y qué versión. Sin esto (y sin sus datos) no puede reservar. */
    termsAcceptedAt: ts('terms_accepted_at'),
    termsVersion: text('terms_version'),
    /** Cuándo se le pidió lo de salud, la haya llenado o saltado: no se le vuelve a pedir. */
    healthAskedAt: ts('health_asked_at'),
    /** Desde cuándo es alumna (día de Cancún). Se llena al completar sus datos. */
    memberSince: date('member_since'),
    /** Cuándo le salió por última vez el aviso de «sin clases». Le vuelve a tocar si después recibe un paquete (2c, lectura 9). */
    noClassesNoticeAt: ts('no_classes_notice_at'),
    /** Cómo prefiere ver el horario: 'dia' o 'semana'. Vacío si no ha elegido. Lo usa el 2c. */
    scheduleView: text('schedule_view', { enum: ['dia', 'semana'] }),
    /** Una cuenta desactivada no entra ni reserva. */
    active: boolean('active').notNull().default(true),
    /** La meta de Tu camino más alta que ya se le celebró (0 = ninguna). La celebración sale una vez (2d). */
    celebratedGoal: integer('celebrated_goal').notNull().default(0),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('student_schedule_view_check', sql`${t.scheduleView} in ('dia', 'semana')`),
    check('student_celebrated_goal_check', sql`${t.celebratedGoal} >= 0`),
  ],
);

/** Los reformers del salón. El cupo de una clase es cuántos están en uso. */
export const reformer = pgTable('reformer', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: integer('number').notNull().unique(),
  /** Dónde está, como se le dice a la alumna: "al centro del salón". */
  label: text('label').notNull().default(''),
  inUse: boolean('in_use').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
});

/** El horario semanal: de aquí salen las clases de cada fecha. */
export const scheduleSlot = pgTable(
  'schedule_slot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** 0 = lunes … 6 = domingo. */
    weekday: integer('weekday').notNull(),
    /** Hora de Cancún, "07:00". */
    startTime: text('start_time').notNull(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'restrict' }),
    durationMinutes: integer('duration_minutes').notNull().default(50),
    active: boolean('active').notNull().default(true),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('schedule_slot_day_time_idx').on(t.weekday, t.startTime),
    check('schedule_slot_weekday_check', sql`${t.weekday} between 0 and 6`),
    check('schedule_slot_time_check', sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ],
);

/** Una clase con su fecha. Sale del horario semanal, pero cada una se puede mover o cancelar sola. */
export const classSession = pgTable(
  'class_session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slotId: uuid('slot_id').references(() => scheduleSlot.id, { onDelete: 'set null' }),
    /** El día de Cancún en que cae: de él dependen el Ilimitado, las pausas y la vigencia. */
    localDate: date('local_date').notNull(),
    startsAt: ts('starts_at').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    coachId: uuid('coach_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'restrict' }),
    /** 'programada' | 'cancelada' */
    status: text('status').notNull().default('programada'),
    cancelledAt: ts('cancelled_at'),
    cancelReason: text('cancel_reason'),
    /** Cuándo la cerró el reloj al terminar (reservas en pie marcadas como tomadas). */
    closedAt: ts('closed_at'),
    /** Nota de la clase, solo para el equipo (1 a 140). Nunca llega a la alumna (prueba en tests/equipo-nota.test.ts). */
    staffNote: text('staff_note'),
    staffNoteAt: ts('staff_note_at'),
    staffNoteBy: text('staff_note_by').references(() => user.id, { onDelete: 'set null' }),
    /** Cuándo la movió el equipo a otra hora del mismo día, y a qué hora empezaba la primera vez. */
    movedAt: ts('moved_at'),
    movedFrom: ts('moved_from'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    // Una clase por renglón del horario y fecha: el reloj puede crearla muchas veces sin duplicar.
    uniqueIndex('class_session_slot_date_idx').on(t.slotId, t.localDate),
    // Un solo salón: no hay dos clases en pie a la misma hora.
    uniqueIndex('class_session_start_idx').on(t.startsAt).where(sql`${t.status} = 'programada'`),
    index('class_session_date_idx').on(t.localDate),
    check('class_session_status_check', sql`${t.status} in ('programada', 'cancelada')`),
    check('class_session_staff_note_check', sql`${t.staffNote} is null or char_length(${t.staffNote}) between 1 and 140`),
  ],
);

/** Lo que vende el estudio. */
export const packageType = pgTable('package_type', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Nombre corto fijo ('muestra', 'suelta', '8', '12', '16', 'ilimitado'): por él lo reconoce la carga. */
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  /** En centavos de peso. */
  priceCents: integer('price_cents').notNull(),
  /** Número de clases; vacío = ilimitado. */
  classes: integer('classes'),
  validityDays: integer('validity_days').notNull(),
  /** La clase muestra: una sola vez por alumna. */
  isTrial: boolean('is_trial').notNull().default(false),
  recommended: boolean('recommended').notNull().default(false),
  sortOrder: integer('sort_order').notNull(),
  visible: boolean('visible').notNull().default(true),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** El paquete de una alumna. Su saldo no se guarda aquí: es la suma de sus movimientos. */
export const studentPackage = pgTable(
  'student_package',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    typeId: uuid('type_id')
      .notNull()
      .references(() => packageType.id, { onDelete: 'restrict' }),
    /** Copia del nombre y de las clases al darlo: si el estudio cambia el tipo, este no cambia. */
    name: text('name').notNull(),
    classes: integer('classes'),
    startsOn: date('starts_on').notNull(),
    /** Último día en que se puede tomar una clase. Una pausa aceptada lo recorre. */
    expiresOn: date('expires_on').notNull(),
    /** Los días de su vigencia, copiados del tipo al darlo: con ellos se recalcula el vencimiento de uno en fila (regla 1, 2d). */
    validityDays: integer('validity_days').notNull(),
    /**
     * El paquete al que espera en fila (regla 1, 2d); null = no espera a nadie. Mientras no empieza, su inicio y su
     * vencimiento son provisionales y los mueve `acomodarFila`; una vez que empezó, ya no se mueven.
     */
    followsId: uuid('follows_id').references((): AnyPgColumn => studentPackage.id, { onDelete: 'restrict' }),
    /** 'script' | 'recepcion' (pago y regalo llegan en el 3). */
    origin: text('origin').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('student_package_student_idx').on(t.studentId, t.expiresOn),
    check('student_package_origin_check', sql`${t.origin} in ('script', 'recepcion')`),
    check('student_package_dates_check', sql`${t.expiresOn} >= ${t.startsOn}`),
  ],
);

/** Una reserva. status: 'reservada' | 'cancelada' | 'cancelada_tarde' | 'tomada' | 'falta'. */
export const booking = pgTable(
  'booking',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    classId: uuid('class_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'restrict' }),
    reformerId: uuid('reformer_id')
      .notNull()
      .references(() => reformer.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('reservada'),
    cancelledAt: ts('cancelled_at'),
    /** Pase de lista (panel): 'llego' | 'falta'; vacío = sin marcar. Al cerrar la clase, falta → `falta` y lo demás → `tomada` (regla 9). */
    attendance: text('attendance'),
    attendanceAt: ts('attendance_at'),
    attendanceBy: text('attendance_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    // Los dos choques que la base no deja pasar (spec, regla 6).
    uniqueIndex('booking_class_reformer_idx').on(t.classId, t.reformerId).where(sql`${t.status} in ('reservada', 'tomada', 'falta')`),
    uniqueIndex('booking_class_student_idx').on(t.classId, t.studentId).where(sql`${t.status} in ('reservada', 'tomada', 'falta')`),
    index('booking_student_idx').on(t.studentId, t.status),
    check('booking_status_check', sql`${t.status} in ('reservada', 'cancelada', 'cancelada_tarde', 'tomada', 'falta')`),
    check('booking_attendance_check', sql`${t.attendance} in ('llego', 'falta')`),
  ],
);

/**
 * Cada movimiento de clases de un paquete. No se edita ni se borra (lo impide un disparador de la migración 0016).
 * delta: +N al darlo, −1 al reservar, +1 al regresar una clase; 0 en el Ilimitado, que no cuenta clases.
 */
export const creditMovement = pgTable(
  'credit_movement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    /** Quién lo hizo: 'alumna' | 'equipo' | 'sistema', y su id (de `student` o de `user`). */
    actorKind: text('actor_kind').notNull(),
    actorId: text('actor_id'),
    note: text('note'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('credit_movement_package_idx').on(t.packageId),
    index('credit_movement_student_idx').on(t.studentId, t.createdAt),
    check(
      'credit_movement_reason_check',
      sql`${t.reason} in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste')`,
    ),
    check('credit_movement_actor_check', sql`${t.actorKind} in ('alumna', 'equipo', 'sistema')`),
  ],
);

/** La fila de una clase llena. status: 'esperando' | 'ofrecida' | 'aceptada' | 'vencida' | 'retirada'. */
export const waitlistEntry = pgTable(
  'waitlist_entry',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    /** Orden de llegada. */
    position: integer('position').notNull().generatedAlwaysAsIdentity(),
    status: text('status').notNull().default('esperando'),
    /** El reformer que se le ofrece, apartado mientras dura la oferta. */
    reformerId: uuid('reformer_id').references(() => reformer.id, { onDelete: 'restrict' }),
    offeredAt: ts('offered_at'),
    offerExpiresAt: ts('offer_expires_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('waitlist_class_student_idx').on(t.classId, t.studentId).where(sql`${t.status} in ('esperando', 'ofrecida')`),
    uniqueIndex('waitlist_class_reformer_idx').on(t.classId, t.reformerId).where(sql`${t.status} = 'ofrecida'`),
    index('waitlist_class_idx').on(t.classId, t.status, t.position),
    index('waitlist_offer_idx').on(t.status, t.offerExpiresAt),
    check('waitlist_status_check', sql`${t.status} in ('esperando', 'ofrecida', 'aceptada', 'vencida', 'retirada')`),
  ],
);

/**
 * Una solicitud de pausa. status: 'en_revision' | 'aceptada' | 'no_aceptada' | 'retirada' | 'quitada'
 * ('quitada': se quitó entera antes de empezar; cuenta como usada).
 */
export const freezeRequest = pgTable(
  'freeze_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    fromDate: date('from_date').notNull(),
    toDate: date('to_date').notNull(),
    /** 'viaje' | 'enfermedad' | 'otro' */
    reason: text('reason').notNull(),
    /** Con «Otro», lo que escribió en pocas palabras (2d). Puede traer algo de salud: nunca a la bitácora ni al registro. */
    reasonNote: text('reason_note'),
    status: text('status').notNull().default('en_revision'),
    /** Lo que le escribe el equipo si no se acepta. */
    teamNote: text('team_note'),
    decidedBy: text('decided_by').references(() => user.id, { onDelete: 'set null' }),
    decidedAt: ts('decided_at'),
    /** Cuándo tocó «Entendido» en «No se pudo»: después ya no sale en Mis clases (2d). */
    seenAt: ts('seen_at'),
    /** Cuándo la quitó (regla 8, «Quitar la pausa», 2d). Si ya había empezado, sigue `aceptada` con `toDate` en el día anterior. */
    liftedAt: ts('lifted_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('freeze_one_open_idx').on(t.packageId).where(sql`${t.status} = 'en_revision'`),
    index('freeze_student_idx').on(t.studentId, t.status),
    check('freeze_reason_check', sql`${t.reason} in ('viaje', 'enfermedad', 'otro')`),
    check('freeze_reason_note_check', sql`${t.reasonNote} is null or (${t.reason} = 'otro' and char_length(${t.reasonNote}) between 1 and 140)`),
    check('freeze_status_check', sql`${t.status} in ('en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada')`),
    check('freeze_dates_check', sql`${t.toDate} >= ${t.fromDate}`),
  ],
);

/**
 * La bandeja de la campana de la alumna. Cada aviso entra aquí en la misma transacción que lo causa (2a);
 * después el ciclo de envíos (src/lib/avisos/entrega.ts) lo manda por correo y por la app.
 */
export const studentNotification = pgTable(
  'student_notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'cascade' }),
    /** Tipo de aviso (NoticeKind en src/lib/booking/notices.ts). */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    /** A dónde lleva al tocarlo, dentro de la app de la alumna. */
    href: text('href').notNull(),
    /** Para no repetir el mismo aviso: "recordatorio:<reserva>", "meta:10". */
    dedupeKey: text('dedupe_key').notNull(),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
    /** Cuándo lo tomó una vuelta de envíos (para que dos vueltas a la vez no lo manden dos veces). */
    claimedAt: ts('claimed_at'),
    /** Cuándo terminó su envío: salió, estaba apagado o ya no servía. Vacío: falta mandarlo. */
    deliveredAt: ts('delivered_at'),
    /** Cómo salió por correo y por la app (EmailResult y PushResult en src/lib/avisos/canales.ts). */
    emailResult: text('email_result'),
    pushResult: text('push_result'),
  },
  (t) => [
    uniqueIndex('student_notification_dedupe_idx').on(t.studentId, t.dedupeKey),
    index('student_notification_inbox_idx').on(t.studentId, t.createdAt),
    // Lo que falta mandar: el ciclo lo busca cada minuto.
    index('student_notification_pending_idx').on(t.createdAt).where(sql`${t.deliveredAt} is null`),
    check('student_notification_email_result_check', sql`${t.emailResult} in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'no_hizo_falta')`),
    check('student_notification_push_result_check', sql`${t.pushResult} in ('enviado', 'fallo', 'apagado', 'no_aplica', 'vencido', 'sin_aparato')`),
  ],
);
