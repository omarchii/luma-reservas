import { sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, boolean, check, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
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
    /** Con lada de país: "+52 998 111 5530". */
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
    /**
     * Cuándo se le ofreció «Crea tu contraseña» al entrar con código (contraseña de la alumna, Decidido 1). Sale una sola
     * vez en todos sus aparatos; vacío si nunca.
     */
    passwordOfferedAt: ts('password_offered_at'),
    /**
     * Su contacto de emergencia (primera crítica de la alumna, PC5; Decidido 1): vive aquí, aparte de su salud, y lo cambia
     * en Mis datos. Vacío si no lo ha dado. Lo lee el equipo con el permiso de salud (`saludDe`); borrar su salud no lo toca.
     */
    emergencyName: text('emergency_name').notNull().default(''),
    /** Con lada de país, como `phone`: "+52 998 301 7722". */
    emergencyPhone: text('emergency_phone').notNull().default(''),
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

/**
 * Una versión del horario de siempre: las horas de un turno (un día de la semana, mañana o tarde, corte a las 14:00) desde
 * una fecha (plan de la 2b, decisiones 1 y 3). A cada fecha le toca, por turno, la versión de su día con el `desde` más alto
 * que no pasa de ella (`horasPara`). Una versión sin horas quita el turno desde su fecha. Las horas de antes de la 0023
 * quedaron en una versión «desde siempre» (`2000-01-01`). `created_by` es nulo en las de la carga y la migración.
 */
export const scheduleVersion = pgTable(
  'schedule_version',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** 0 = lunes … 6 = domingo. */
    weekday: integer('weekday').notNull(),
    turno: text('turno', { enum: ['manana', 'tarde'] }).notNull(),
    desde: date('desde').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('schedule_version_turno_desde_idx').on(t.weekday, t.turno, t.desde),
    check('schedule_version_weekday_check', sql`${t.weekday} between 0 and 6`),
    check('schedule_version_turno_check', sql`${t.turno} in ('manana', 'tarde')`),
  ],
);

/** Una hora del horario de siempre, dentro de la versión de su turno: de aquí salen las clases de cada fecha. */
export const scheduleSlot = pgTable(
  'schedule_slot',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** La versión de su día y su turno. Borrar la versión borra sus horas. */
    versionId: uuid('version_id')
      .notNull()
      .references(() => scheduleVersion.id, { onDelete: 'cascade' }),
    /** 0 = lunes … 6 = domingo. El mismo de su versión. */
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
    // La misma hora puede estar en dos versiones (antes y después de un cambio), pero no dos veces en una.
    uniqueIndex('schedule_slot_version_time_idx').on(t.versionId, t.startTime),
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
    /** La abrió Gerencia en un hueco, fuera del horario de siempre (plan de la 2b, decisión 7). */
    extra: boolean('extra').notNull().default(false),
    /**
     * Cuándo la movió el equipo o le cambió la coach desde Clases (no por un cambio del horario). Un horario nuevo no la toca
     * (decisión 4). Las movidas antes de la 0023 tomaron su `moved_at`.
     */
    ajustadaAt: ts('ajustada_at'),
    /** Quién del equipo la canceló; nulo si fue el sistema o una cancelación de antes de la 0023. */
    cancelledBy: text('cancelled_by').references(() => user.id, { onDelete: 'set null' }),
    /**
     * Cómo se canceló: sola (`clase`), al cerrar el día o su mañana o su tarde (`dia`, `manana`, `tarde`) o por un cambio del
     * horario (`horario`). Nulo en las canceladas de antes, que cuentan como canceladas a mano.
     */
    cancelOrigen: text('cancel_origen', { enum: ['clase', 'dia', 'manana', 'tarde', 'horario'] }),
    /**
     * Solo en las `extra`: cuándo se le avisó a su coach que se abrió («Te toca una clase nueva», a los 5 minutos y por el
     * reloj), o que no hacía falta (ya empezada, su coach sin cuenta, o la abrió ella misma). Nula = aviso pendiente:
     * mientras tanto, cancelarla, moverla o cambiarle la coach no le avisa, y deshacerla no le dice nada (plan de la 2b,
     * decisión 16). Sin default: las clases de antes de la 0023 quedan en nulo y, como no son extra, no cuentan.
     */
    avisoCoachAt: ts('aviso_coach_at'),
    /**
     * Cuándo la abrió sola alguien del equipo, antes que su día (crítica 1, F1; spec §4): las alumnas la ven y la reservan
     * aunque su día siga sin abrir (`claseVisible`). Nula: sigue la regla del día. «Abrir ya» y su «Deshacer» no la tocan;
     * se vacía solo con «¿Cerrar esta clase?» (`cerrarClaseSola`).
     */
    abiertaSolaAt: ts('abierta_sola_at'),
    /** Quién la abrió sola, como `dia_abierto.por`. */
    abiertaSolaPor: text('abierta_sola_por').references(() => user.id, { onDelete: 'set null' }),
    /** Cuántos lugares tuvo la clase, guardado al cerrarla (4b §3). Vacío: sin cerrar, o la cerró una versión anterior. No cambia después. */
    cupo: integer('cupo'),
    /** El cupo se calculó después y no al terminar (4b §3). */
    cupoAproximado: boolean('cupo_aproximado').notNull().default(false),
    /** A quién le tocaba la clase (4c §3): la llena el disparador `class_session_titular` al crearla. Vacía: no se sabe. */
    coachTitularId: uuid('coach_titular_id').references(() => teamMember.id, { onDelete: 'restrict' }),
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
    check('class_session_cancel_origen_check', sql`${t.cancelOrigen} is null or ${t.cancelOrigen} in ('clase', 'dia', 'manana', 'tarde', 'horario')`),
    check('class_session_cupo_check', sql`${t.cupo} >= 0`),
  ],
);

/**
 * Un día que el equipo abrió antes de que se abriera solo (D-35; plan de la 2b, decisión 5): las alumnas lo ven y reservan
 * aunque pase de hoy + `abreDias`. `lote` junta los días de un mismo «Abrir ya toda la semana», para su «Deshacer». `por`
 * es nulo cuando lo anotó el servidor al bajar `abreDias` (para no cerrar días que ya se veían).
 */
export const diaAbierto = pgTable('dia_abierto', {
  localDate: date('local_date').primaryKey(),
  lote: uuid('lote'),
  por: text('por').references(() => user.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
});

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
  /** La clase muestra: una sola vez por persona, por cuenta y por celular (`lib/booking/muestra.ts`). */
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
    /** 'script' | 'recepcion' | 'venta' (dado por una venta pagada, de cualquier canal) | 'regalo' (al activar una tarjeta, 3e). */
    origin: text('origin').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull().defaultNow(),
    /**
     * La anulación (spec del dinero §3.9): un paquete anulado no cuenta como vigente en ningún lado, ni para la muestra.
     * Se anota una vez y no cambia (disparador `student_package_anulado_una_vez`, A2). Quién, sin llave, como el dinero.
     */
    voidedAt: ts('voided_at'),
    voidedBy: text('voided_by'),
    voidReason: text('void_reason'),
  },
  (t) => [
    index('student_package_student_idx').on(t.studentId, t.expiresOn),
    check('student_package_origin_check', sql`${t.origin} in ('script', 'recepcion', 'venta', 'regalo')`),
    check('student_package_dates_check', sql`${t.expiresOn} >= ${t.startsOn}`),
    check(
      'student_package_void_check',
      sql`(${t.voidedAt} is null) = (${t.voidReason} is null) and (${t.voidedAt} is not null or ${t.voidedBy} is null)`,
    ),
    check('student_package_void_reason_check', sql`char_length(${t.voidReason}) between 1 and 140`),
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
      sql`${t.reason} in ('alta', 'reserva', 'cancelacion', 'cancelacion_tarde', 'cambio', 'pausa', 'clase_cancelada', 'devolucion', 'ajuste', 'anulacion')`,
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
    /**
     * Cuándo lo tomó una vuelta de envíos (para que dos vueltas a la vez no lo manden dos veces). Si su correo espera otra
     * hora, va movido para que se vuelva a tomar a esa hora (`src/lib/avisos/entrega.ts`).
     */
    claimedAt: ts('claimed_at'),
    /** Cuándo terminó su envío: salió, estaba apagado o ya no servía. Vacío: falta mandarlo. */
    deliveredAt: ts('delivered_at'),
    /**
     * Cómo salió por correo y por la app (EmailResult y PushResult en src/lib/avisos/canales.ts). Un correo en `fallo` sin
     * `delivered_at` se está reintentando.
     */
    emailResult: text('email_result'),
    pushResult: text('push_result'),
    /**
     * Los datos sueltos del aviso para armar su correo (crítica 1, F8; spec §11.3), con versión: los lee `leerDatosAviso`
     * (`src/lib/avisos/datos.ts`). Nulo en los avisos de antes de la 0029 y en los que no tienen correo.
     */
    datos: jsonb('datos').$type<unknown>(),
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

/**
 * La nota del equipo sobre una alumna (panel, D-36): la escriben Gerencia y Recepción y la ve su coach en sus clases.
 * Tabla aparte, no columna de `student`: las lecturas de la alumna toman filas enteras de `student` y así nunca se la llevan.
 */
export const studentNote = pgTable(
  'student_note',
  {
    studentId: text('student_id')
      .primaryKey()
      .references(() => student.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [check('student_note_text_check', sql`char_length(${t.text}) between 1 and 280`)],
);

/** Las formas de pago del mostrador. La cortesía no es forma de pago: es una venta a $0 sin pagos (`cortesia`). */
export const PAY_METHODS = ['efectivo', 'tarjeta', 'transferencia'] as const;
export type PayMethod = (typeof PAY_METHODS)[number];

/**
 * Un paquete vendido en el panel (D-38): cuánto se cobró, cuánto costaba, si fue cortesía y quién lo vendió. El equipo
 * cobra por fuera (terminal, efectivo, transferencia); aquí queda anotado. Cómo pagó va en `package_sale_payment` (una o
 * varias formas: decidido por el usuario el 2026-12-07, pregunta 6). El `id` lo manda la pantalla (`ventaId`): si llega dos
 * veces, la segunda devuelve la que ya existe. Solo de agregar: un disparador impide editarla o borrarla. El recibo, el
 * corte del día y devolver dinero son del 3c. `created_at` sin default: lo pone el servicio con su `now`.
 */
export const packageSale = pgTable(
  'package_sale',
  {
    id: uuid('id').primaryKey(),
    packageId: uuid('package_id')
      .notNull()
      .unique()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    /** Lo que se cobró (la suma de sus pagos); 0 en cortesía. Que la suma cuadre lo valida el servicio, no la base. */
    totalCents: integer('total_cents').notNull(),
    /** El precio del paquete ese día: sirve para valorar cortesías y descuentos en el corte. */
    listPriceCents: integer('list_price_cents').notNull(),
    cortesia: boolean('cortesia').notNull().default(false),
    /**
     * Quién vendió (id de `user`). Sin llave foránea, como `credit_movement.actor_id`: con `onDelete: 'set null'` borrar a
     * alguien del equipo haría un UPDATE que el disparador de solo agregar no deja (el repo borra cuentas del equipo).
     */
    soldBy: text('sold_by'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    index('package_sale_student_idx').on(t.studentId, t.createdAt),
    index('package_sale_created_idx').on(t.createdAt),
    check('package_sale_total_check', sql`${t.totalCents} >= 0`),
    check('package_sale_list_price_check', sql`${t.listPriceCents} >= 0`),
    check('package_sale_cortesia_check', sql`${t.cortesia} = (${t.totalCents} = 0)`),
  ],
);

/** Cómo se pagó una venta: una línea por forma de pago (efectivo, tarjeta, transferencia). Solo de agregar. */
export const packageSalePayment = pgTable(
  'package_sale_payment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => packageSale.id, { onDelete: 'restrict' }),
    method: text('method', { enum: PAY_METHODS }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    // Una línea por forma de pago; sirve también de índice por venta.
    uniqueIndex('package_sale_payment_sale_method_idx').on(t.saleId, t.method),
    check('package_sale_payment_method_check', sql`${t.method} in ('efectivo', 'tarjeta', 'transferencia')`),
    check('package_sale_payment_amount_check', sql`${t.amountCents} > 0`),
  ],
);

export const ADJUST_REASONS = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion'] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];

/**
 * Devolver una clase o ajustar un paquete desde el panel (D-37), con su motivo, lo que movió y quién. Los movimientos de
 * clases siguen en `credit_movement`; esto guarda el porqué y lo que hace falta para deshacer. No se borra: deshacer lo marca.
 * `orden` crece siempre (identidad): el «último cambio» de un paquete se busca por él, no por la hora, que puede empatar.
 */
export const packageAdjustment = pgTable(
  'package_adjustment',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orden: bigint('orden', { mode: 'number' }).notNull().generatedAlwaysAsIdentity(),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    packageId: uuid('package_id')
      .notNull()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    /** 'devolver' | 'ajustar'. */
    kind: text('kind', { enum: ['devolver', 'ajustar'] }).notNull(),
    /** La clase que se le devolvió (solo en 'devolver'). */
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    reason: text('reason', { enum: ADJUST_REASONS }).notNull(),
    /** Cuántas clases movió (+1 al devolver; lo que haga falta al ajustar; 0 si solo cambió el vencimiento). */
    classesDelta: integer('classes_delta').notNull().default(0),
    /**
     * Con el paquete vencido (al devolver, o al revivirlo con Ajustar): las clases sin usar que se le quitaron antes del +1 o
     * del +N, para que quede con esas solas. «Deshacer» se las regresa.
     */
    vencidasQuitadas: integer('vencidas_quitadas').notNull().default(0),
    expiresBefore: date('expires_before').notNull(),
    expiresAfter: date('expires_after').notNull(),
    /** Cuántos movimientos tenía el paquete justo después del cambio: si hoy tiene otro número, algo pasó y no se deshace. */
    movimientosDespues: integer('movimientos_despues').notNull(),
    /** Si `acomodarFila` movió otro paquete con este cambio: entonces no se ofrece deshacer (no regresaría la fila). */
    filaMovida: boolean('fila_movida').notNull().default(false),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: ts('created_at').notNull(),
    undoneAt: ts('undone_at'),
    undoneBy: text('undone_by').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('package_adjustment_student_idx').on(t.studentId, t.createdAt),
    index('package_adjustment_package_idx').on(t.packageId, t.createdAt),
    index('package_adjustment_package_orden_idx').on(t.packageId, t.orden),
    uniqueIndex('package_adjustment_devolver_idx').on(t.bookingId).where(sql`${t.kind} = 'devolver' and ${t.undoneAt} is null`),
    check('package_adjustment_kind_check', sql`${t.kind} in ('devolver', 'ajustar')`),
    check('package_adjustment_reason_check', sql`${t.reason} in ('se_enfermo', 'error_nuestro', 'cortesia', 'otro', 'salud_viaje', 'correccion')`),
    check('package_adjustment_booking_check', sql`(${t.kind} = 'devolver') = (${t.bookingId} is not null)`),
    check('package_adjustment_vencidas_check', sql`${t.vencidasQuitadas} >= 0`),
    check('package_adjustment_movimientos_check', sql`${t.movimientosDespues} >= 0`),
  ],
);
