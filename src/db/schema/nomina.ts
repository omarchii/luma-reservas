import { sql } from 'drizzle-orm';
import { type AnyPgColumn, bigint, boolean, check, date, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { Regla, Renglon } from '@/lib/nomina/tipos';
import { classSession } from './booking';
import { teamMember } from './content';

const ts = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid('id').primaryKey().defaultRandom();
/** El id que manda la pantalla en cada envío: un doble toque guarda uno solo. */
const envio = () => uuid('id').primaryKey();
const orden = () => bigint('orden', { mode: 'number' }).notNull().generatedAlwaysAsIdentity();
const coach = () => uuid('coach_id').notNull().references(() => teamMember.id, { onDelete: 'restrict' });
/** Quién y cuándo: el nombre como estaba, sin llave a la cuenta. */
const quien = { por: text('por').notNull(), porId: text('por_id').notNull(), createdAt: ts('created_at').notNull() };
export const TOPE_NOMINA_CENTS = 9_999_900;

export const nominaFrecuencia = pgTable('nomina_frecuencia', {
  id: id(), orden: orden(),
  /** Vacía: la de todas. */
  coachId: uuid('coach_id').references(() => teamMember.id, { onDelete: 'restrict' }),
  cada: text('cada', { enum: ['semana', 'quincena', 'la_de_todas'] }).notNull(),
  /** Vacío: desde el día de inicio, y se mueve con él. */
  desde: date('desde'), ...quien,
}, (t) => [
  unique('nomina_frecuencia_desde_key').on(t.coachId, t.desde).nullsNotDistinct(),
  check('nomina_frecuencia_cada_check', sql`${t.cada} in ('semana', 'quincena', 'la_de_todas') and (${t.cada} <> 'la_de_todas' or (${t.coachId} is not null and ${t.desde} is not null))`),
]);

export const nominaTarifa = pgTable('nomina_tarifa', {
  id: id(), orden: orden(), coachId: coach(),
  /** Vacía: «Sin tarifa desde…». */
  cents: integer('cents'),
  desde: date('desde').notNull(),
  /** Solo en la escrita para días ya cerrados: no sigue sola a los abiertos. */
  hasta: date('hasta'), ...quien,
}, (t) => [
  index('nomina_tarifa_coach_idx').on(t.coachId, t.desde),
  check('nomina_tarifa_cents_check', sql`${t.cents} between 0 and ${sql.raw(String(TOPE_NOMINA_CENTS))}`),
  check('nomina_tarifa_hasta_check', sql`${t.hasta} is null or (${t.hasta} >= ${t.desde} and ${t.cents} is not null)`),
]);

export const nominaSueldo = pgTable('nomina_sueldo', {
  id: id(), orden: orden(), coachId: coach(),
  cada: text('cada', { enum: ['semana', 'quincena'] }), cents: integer('cents'),
  desde: date('desde'), ...quien,
}, (t) => [
  index('nomina_sueldo_coach_idx').on(t.coachId),
  check('nomina_sueldo_cada_check', sql`(${t.cada} is null) = (${t.cents} is null) and (${t.cada} is null or ${t.cada} in ('semana', 'quincena'))`),
  check('nomina_sueldo_cents_check', sql`${t.cents} between 1 and ${sql.raw(String(TOPE_NOMINA_CENTS))}`),
]);

export const nominaSueldoPeriodo = pgTable('nomina_sueldo_periodo', {
  id: id(), coachId: coach(),
  desde: date('desde').notNull(), hasta: date('hasta').notNull(), cada: text('cada', { enum: ['semana', 'quincena'] }).notNull(),
  cents: integer('cents').notNull(), motivo: text('motivo'),
  /** Sobre qué se escribió: el sueldo y los días fuera del equipo en ese periodo (`diasFuera`; '' si ninguno). Si ya no es eso, se confirma. */
  deCents: integer('de_cents').notNull(), fuera: text('fuera').notNull(), ...quien,
}, (t) => [
  unique('nomina_sueldo_periodo_key').on(t.coachId, t.desde, t.hasta, t.cada),
  check('nomina_sueldo_periodo_check', sql`${t.cada} in ('semana', 'quincena') and ${t.hasta} >= ${t.desde} and ${t.cents} between 0 and ${sql.raw(String(TOPE_NOMINA_CENTS))} and (${t.motivo} is null or char_length(${t.motivo}) between 1 and 140)`),
  check('nomina_sueldo_periodo_base_check', sql`${t.deCents} between 1 and ${sql.raw(String(TOPE_NOMINA_CENTS))} and ${t.fuera} ~ '^(([0-9]{4}-[0-9]{2}-[0-9]{2}[.]{2}[0-9]{4}-[0-9]{2}-[0-9]{2})(,[0-9]{4}-[0-9]{2}-[0-9]{2}[.]{2}[0-9]{4}-[0-9]{2}-[0-9]{2})*)?$'`),
]);

export const nominaRegla = pgTable('nomina_regla', {
  id: id(), orden: orden(),
  condicion: text('condicion', { enum: ['vinieron', 'por_alumna', 'se_lleno', 'dia_hora', 'cubrio', 'n_clases'] }).notNull(),
  n: integer('n'), por: text('por_periodo', { enum: ['semana', 'quincena'] }),
  dias: integer('dias').array().notNull().default(sql`'{}'::integer[]`), horas: text('horas').array().notNull().default(sql`'{}'::text[]`),
  cents: integer('cents').notNull(),
  /** Vacío: todas, también las que lleguen después. */
  coachIds: uuid('coach_ids').array().notNull().default(sql`'{}'::uuid[]`),
  /** Vacío solo en `n_clases`: desde el primer periodo. */
  desde: date('desde'), hasta: date('hasta'),
  porQuien: text('por').notNull(), porId: text('por_id').notNull(), createdAt: ts('created_at').notNull(),
}, (t) => [
  // «is true»: con un dato vacío la cuenta da vacío, y Postgres deja pasar un CHECK vacío.
  check('nomina_regla_datos_check', sql`(case ${t.condicion}
    when 'vinieron' then ${t.n} >= 1 and ${t.por} is null and cardinality(${t.dias}) = 0 and cardinality(${t.horas}) = 0
    when 'por_alumna' then ${t.n} >= 1 and ${t.por} is null and cardinality(${t.dias}) = 0 and cardinality(${t.horas}) = 0
    when 'se_lleno' then ${t.n} is null and ${t.por} is null and cardinality(${t.dias}) = 0 and cardinality(${t.horas}) = 0
    when 'cubrio' then ${t.n} is null and ${t.por} is null and cardinality(${t.dias}) = 0 and cardinality(${t.horas}) = 0
    when 'dia_hora' then ${t.n} is null and ${t.por} is null and cardinality(${t.dias}) + cardinality(${t.horas}) > 0
    when 'n_clases' then ${t.n} >= 1 and ${t.por} in ('semana', 'quincena') and cardinality(${t.dias}) = 0 and cardinality(${t.horas}) = 0
    else false end) is true`),
  check('nomina_regla_dias_check', sql`${t.dias} <@ array[0, 1, 2, 3, 4, 5, 6]`),
  // Con el largo, ni una hora vacía ni dos pegadas en una: pasarían la expresión y la regla no pagaría nunca.
  check('nomina_regla_horas_check', sql`cardinality(${t.horas}) = 0 or (array_to_string(${t.horas}, ',', '?') ~ '^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9])*$' and char_length(array_to_string(${t.horas}, ',', '?')) = cardinality(${t.horas}) * 6 - 1)`),
  // Un vacío en la lista no es de nadie: la regla no le pagaría a ninguna, o no a todas las escogidas.
  check('nomina_regla_coach_ids_check', sql`array_position(${t.coachIds}, null) is null`),
  check('nomina_regla_cents_check', sql`${t.cents} between 1 and ${sql.raw(String(TOPE_NOMINA_CENTS))}`),
  check('nomina_regla_hasta_check', sql`(${t.desde} is not null or ${t.condicion} = 'n_clases') and (${t.hasta} is null or ${t.desde} is null or ${t.hasta} >= ${t.desde})`),
]);

export const nominaBono = pgTable('nomina_bono', {
  id: envio(), coachId: coach(), dia: date('dia').notNull(), cents: integer('cents').notNull(), motivo: text('motivo').notNull(), ...quien,
}, (t) => [
  index('nomina_bono_dia_idx').on(t.dia),
  check('nomina_bono_check', sql`${t.cents} between 1 and ${sql.raw(String(TOPE_NOMINA_CENTS))} and char_length(${t.motivo}) between 1 and 140`),
]);

/** Cuándo salió del equipo y cuándo volvió. La llena un disparador sobre `team_member.removed_at`: devolverla borra esa fecha. */
export const nominaSalida = pgTable('nomina_salida', { id: id(), coachId: coach(), salioAt: ts('salio_at').notNull(), volvioAt: ts('volvio_at') }, (t) => [
  uniqueIndex('nomina_salida_abierta_idx').on(t.coachId).where(sql`${t.volvioAt} is null`),
]);

/** Lo que Gerencia decidió de una clase, con la coach y el estado que tenía. `anulada_at` la pone la base cuando la clase cambia. */
export const nominaClase = pgTable('nomina_clase', {
  id: id(), claseId: uuid('clase_id').notNull().references(() => classSession.id, { onDelete: 'restrict' }), coachId: coach(),
  tipo: text('tipo', { enum: ['pago', 'suplencia'] }).notNull(),
  estado: text('estado', { enum: ['vacia', 'cancelada'] }), pagar: boolean('pagar'), motivo: text('motivo'),
  anuladaAt: ts('anulada_at'), ...quien,
}, (t) => [
  uniqueIndex('nomina_clase_viva_idx').on(t.claseId, t.tipo).where(sql`${t.anuladaAt} is null`),
  check('nomina_clase_check', sql`(case ${t.tipo}
    when 'pago' then ${t.estado} in ('vacia', 'cancelada') and ${t.pagar} is not null and char_length(${t.motivo}) between 1 and 140
    when 'suplencia' then ${t.estado} is null and ${t.pagar} is null and ${t.motivo} is null
    else false end) is true`),
]);

/** La foto: tres tablas que no se editan, no se borran y no se vacían. */
export const nominaCierre = pgTable('nomina_cierre', {
  id: envio(), desde: date('desde').notNull(), hasta: date('hasta').notNull(), cada: text('cada', { enum: ['semana', 'quincena'] }).notNull(), corto: boolean('corto').notNull(),
  totalCents: integer('total_cents').notNull(), contarFaltas: boolean('contar_faltas').notNull(), pagarVacias: boolean('pagar_vacias').notNull(),
  reglas: jsonb('reglas').$type<Regla[]>().notNull(),
  /** Se cerró en blanco junto con este. */
  juntoCon: uuid('junto_con').references((): AnyPgColumn => nominaCierre.id, { onDelete: 'restrict' }), ...quien,
}, (t) => [
  unique('nomina_cierre_periodo_key').on(t.desde, t.hasta, t.cada),
  check('nomina_cierre_check', sql`${t.cada} in ('semana', 'quincena') and ${t.hasta} >= ${t.desde} and ${t.totalCents} >= 0 and (${t.juntoCon} is null or ${t.totalCents} = 0)`),
]);
export const nominaCierreCoach = pgTable('nomina_cierre_coach', {
  id: id(), cierreId: uuid('cierre_id').notNull().references(() => nominaCierre.id, { onDelete: 'restrict' }), coachId: coach(), nombre: text('nombre').notNull(),
  sueldoCents: integer('sueldo_cents').notNull(), clasesCents: integer('clases_cents').notNull(), reglasCents: integer('reglas_cents').notNull(),
  bonosCents: integer('bonos_cents').notNull(), ajustesCents: integer('ajustes_cents').notNull(), totalCents: integer('total_cents').notNull(),
  clases: integer('clases').notNull(), suplencias: integer('suplencias').notNull(),
}, (t) => [
  unique('nomina_cierre_coach_key').on(t.cierreId, t.coachId),
  // Restricción y no índice: la pide ya creada la llave compuesta de `nomina_pago`.
  unique('nomina_cierre_coach_total_key').on(t.id, t.totalCents),
  index('nomina_cierre_coach_coach_idx').on(t.coachId),
  check('nomina_cierre_coach_total_check', sql`${t.totalCents} >= 0 and ${t.totalCents} = ${t.sueldoCents} + ${t.clasesCents} + ${t.reglasCents} + ${t.bonosCents} + ${t.ajustesCents}`),
]);
export const nominaCierreRenglon = pgTable('nomina_cierre_renglon', {
  id: id(), cierreCoachId: uuid('cierre_coach_id').notNull().references(() => nominaCierreCoach.id, { onDelete: 'restrict' }),
  lugar: integer('lugar').notNull(), clave: text('clave').notNull(),
  claseId: uuid('clase_id').references(() => classSession.id, { onDelete: 'restrict' }),
  cents: integer('cents').notNull(), datos: jsonb('datos').$type<Renglon>().notNull(),
}, (t) => [
  unique('nomina_cierre_renglon_clave_key').on(t.cierreCoachId, t.clave),
  index('nomina_cierre_renglon_clase_idx').on(t.claseId),
  check('nomina_cierre_renglon_datos_check', sql`((${t.datos} ->> 'cents')::integer = ${t.cents} and ${t.datos} ->> 'clave' = ${t.clave}) is true`),
]);

export const nominaCorreccion = pgTable('nomina_correccion', {
  id: envio(), cierreId: uuid('cierre_id').notNull().references(() => nominaCierre.id, { onDelete: 'restrict' }), coachId: coach(),
  /** Un día del periodo que la recibe. */
  dia: date('dia').notNull(), cents: integer('cents').notNull(), motivo: text('motivo').notNull(), ...quien,
}, (t) => [check('nomina_correccion_check', sql`${t.cents} <> 0 and abs(${t.cents}) <= ${sql.raw(String(TOPE_NOMINA_CENTS))} and char_length(${t.motivo}) between 1 and 140`)]);

export const nominaDiferencia = pgTable('nomina_diferencia', {
  id: id(),
  /** El envío: junta los renglones que se decidieron juntos, y con él se regresan. */
  lote: uuid('lote').notNull(),
  cierreId: uuid('cierre_id').notNull().references(() => nominaCierre.id, { onDelete: 'restrict' }), coachId: coach(),
  /** `clase:<id>` o `n_clases`. */
  clave: text('clave').notNull(), que: text('que', { enum: ['paso', 'asi', 'no_pagada'] }).notNull(),
  cents: integer('cents').notNull(), dia: date('dia'), sinTarifa: boolean('sin_tarifa').notNull().default(false),
  /** La causa sin decir quién dio la clase: es lo que lee la coach. */
  detalle: jsonb('detalle').$type<{ causa: string; dia: string | null }>().notNull(),
  decisionId: uuid('decision_id').references(() => nominaClase.id, { onDelete: 'restrict' }), ...quien,
}, (t) => [
  unique('nomina_diferencia_lote_key').on(t.lote, t.clave),
  index('nomina_diferencia_cierre_idx').on(t.cierreId, t.coachId),
  check('nomina_diferencia_check', sql`(case ${t.que}
    when 'paso' then ${t.cents} <> 0 and ${t.dia} is not null and not ${t.sinTarifa} and ${t.decisionId} is null
    when 'asi' then ${t.dia} is null and (${t.cents} <> 0 or ${t.sinTarifa}) and ${t.decisionId} is null
    when 'no_pagada' then ${t.cents} = 0 and ${t.dia} is not null and ${t.decisionId} is not null
    else false end) is true`),
]);

export const nominaPago = pgTable('nomina_pago', {
  /** Una fila por coach y periodo cerrado. */
  cierreCoachId: uuid('cierre_coach_id').primaryKey(), totalCents: integer('total_cents').notNull(), fecha: date('fecha').notNull(),
  transferenciaCents: integer('transferencia_cents'), efectivoCents: integer('efectivo_cents'), otroCents: integer('otro_cents'), nota: text('nota'),
  /** El último envío guardado: reconoce un doble toque y sirve de versión para «cambió mientras lo veías». */
  envio: uuid('envio').notNull(), ...quien,
  corregidaPor: text('corregida_por'), corregidaPorId: text('corregida_por_id'), corregidaAt: ts('corregida_at'),
}, (t) => [
  foreignKey({ name: 'nomina_pago_total_fk', columns: [t.cierreCoachId, t.totalCents], foreignColumns: [nominaCierreCoach.id, nominaCierreCoach.totalCents] }).onDelete('restrict'),
  check('nomina_pago_total_check', sql`${t.totalCents} > 0`),
  check('nomina_pago_formas_check', sql`(${t.transferenciaCents} is null or ${t.transferenciaCents} > 0) and (${t.efectivoCents} is null or ${t.efectivoCents} > 0) and (${t.otroCents} is null or ${t.otroCents} > 0) and num_nonnulls(${t.transferenciaCents}, ${t.efectivoCents}, ${t.otroCents}) <= 2`),
  check('nomina_pago_suma_check', sql`num_nonnulls(${t.transferenciaCents}, ${t.efectivoCents}, ${t.otroCents}) = 0 or coalesce(${t.transferenciaCents}, 0) + coalesce(${t.efectivoCents}, 0) + coalesce(${t.otroCents}, 0) = ${t.totalCents}`),
  check('nomina_pago_nota_check', sql`${t.nota} is null or char_length(${t.nota}) between 1 and 140`),
]);
