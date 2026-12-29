import { createHash } from 'node:crypto';
import { inArray, sql, type SQL } from 'drizzle-orm';
import { Pool } from 'pg';
import type { Db, Tx } from '@/db';
import { student } from '@/db/schema';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { coachShortName } from '@/lib/booking/coach-name';
import { readState, writeState } from '@/lib/system-state';
import { isUuid } from '@/lib/validation';
import { sinCandados, type Candado } from './candados';
import { unicaOrden, pagoQueDice, type AvisoPorConsultar, type ConsultarAvisos, type ConsultarPagos, type PagoPorConsultar, type RespuestaAviso, type RespuestaPago } from './consulta-conekta';

/**
 * La base limpia de antes de abrir (`pnpm base:limpia`, decidido por el usuario el 2026-12-22): se van las alumnas de prueba
 * con todo lo suyo, el dinero de prueba y las clases pasadas; se queda lo del estudio. Es para una sola vez, el 28, antes
 * de Acuity y de cobrar de verdad: con una corrida de Acuity, o un cobro o un aviso de dinero reales que no se hayan nombrado, se niega. Al aplicar deja
 * una marca (`apertura.base_limpia`): si después entró alguien o se movió la caja, repetirla se niega sin `otraVez`; y con
 * dinero de caja nuevo se niega siempre.
 *
 * Todo va en una transacción. Las llaves entre tablas siguen puestas (por eso el orden de `TABLAS`); los candados de
 * `CANDADOS` se quitan por nombre solo dentro de ella (`sinCandados`).
 */

/** Lo que la consola enseña tal cual (`salirConError` imprime `lista`). Nunca lleva nombres ni correos de alumnas. */
export class ErrorLimpieza extends ErrorAcuity {}

export type Opciones = {
  /** Correos de las cuentas de alumna que se quedan. */
  conservar: readonly string[];
  /** Los ids (`payment.id`) de los pagos reales que se pueden borrar, si la pasarela confirma que ya no pueden traer dinero. */
  pagosDePrueba: readonly string[];
  /** Los ids (los que enseña el mensaje al negarse) de los avisos de dinero ajenos que se pueden borrar, si la pasarela confirma que su orden no existe o ya se resolvió. */
  avisosDePrueba: readonly string[];
  /** Ya se hizo una vez y hay alguien nuevo: borrar de todos modos. */
  otraVez: boolean;
};
type Contexto = { ahora: Date; conservar: readonly string[] };

export type Tabla = {
  tabla: string;
  /** Como se le dice al usuario. */
  nombre: string;
  /** `va`: se vacía (o casi, con `--conservar`). `parte`: se va lo que dice `seVa`. `queda`: no se toca. */
  que: 'va' | 'parte' | 'queda';
  /** Los candados que frenan su borrado. */
  candados?: readonly string[];
  /** Qué renglones se van; sin ella, todos. */
  seVa?: (c: Contexto) => SQL;
  /** Con qué entra al código del seco, por renglón. Sin ella no entra: cambia sola (sesiones, avisos) y no es de cuidado. */
  huella?: string;
};

const instante = (d: Date) => sql`${d.toISOString()}::timestamptz`;
/** La hora de la base, para decir qué clase ya empezó: la de la computadora de quien limpia puede estar corrida. */
export async function horaDeLaBase(db: Pick<Db, 'execute'>): Promise<Date> {
  const { rows } = await db.execute(sql`select floor(extract(epoch from now()) * 1000)::float8 as ms`);
  return new Date(Number((rows[0] as { ms: number }).ms));
}
/** Ya empezó: una clase a la que ninguna alumna de verdad puede entrar. */
const claseQueSeVa = (c: Contexto) => sql`starts_at <= ${instante(c.ahora)}`;
const deAlumna = (columna: 'id' | 'student_id') => (c: Contexto) =>
  c.conservar.length === 0 ? sql`true` : sql`${sql.identifier(columna)} not in (${sql.join(c.conservar.map((id) => sql`${id}`), sql`, `)})`;
/** Lo de alumnas, reservas y dinero de la bitácora (`borrado`: `pnpm alumna:borrar`). Lo demás (ajustes, equipo, horario, clases que se quedan) no se toca. */
export const BITACORA_QUE_SE_VA: readonly string[] = ['alumna', 'borrado', 'reserva', 'venta', 'aviso_pasarela', 'por_revisar', 'student_notification'];

/**
 * **Todas** las tablas de la base, con lo que les pasa. Las que se vacían van en el orden en que se borran: primero la que
 * apunta y después la apuntada. Una tabla nueva se clasifica aquí: mientras falte, `base:limpia` se niega y falla
 * tests/base-limpia.test.ts (que también revisa el orden y los candados).
 */
export const TABLAS: readonly Tabla[] = [
  // Dinero.
  { tabla: 'money_review', nombre: 'Por revisar', que: 'va', candados: ['money_review_no_borrar'], huella: 'id' },
  { tabla: 'payment_attempt', nombre: 'Rechazos de pago', que: 'va', candados: ['payment_attempt_no_borrar'], huella: 'id' },
  { tabla: 'payment_hold', nombre: 'Lugares apartados al pagar', que: 'va', candados: ['payment_hold_no_borrar'], huella: 'id' },
  { tabla: 'cash_movement', nombre: 'Movimientos de caja', que: 'va', candados: ['cash_movement_no_borrar'], huella: 'id' },
  { tabla: 'cash_cut_line', nombre: 'Renglones de los cortes', que: 'parte', candados: ['cash_cut_line_no_borrar'], seVa: () => sql`cut_id in (select id from cash_cut where kind <> 'arranque')`, huella: 'id' },
  { tabla: 'cash_cut', nombre: 'Cortes de caja (el de arranque se queda)', que: 'parte', candados: ['cash_cut_no_borrar'], seVa: () => sql`kind <> 'arranque'`, huella: 'id' },
  { tabla: 'receipt', nombre: 'Recibos', que: 'va', candados: ['receipt_no_borrar'], huella: 'id' },
  { tabla: 'gateway_event', nombre: 'Avisos de la pasarela', que: 'va', candados: ['gateway_event_no_borrar'], huella: 'id' },
  { tabla: 'refund', nombre: 'Devoluciones', que: 'va', candados: ['refund_no_borrar'], huella: `id || status` },
  { tabla: 'simulated_charge', nombre: 'Cobros de mentira', que: 'va', huella: 'ref' },
  { tabla: 'cortesia_vista', nombre: 'Regalos ya vistos', que: 'va', candados: ['cortesia_vista_no_change'], huella: 'sale_id' },
  { tabla: 'payment', nombre: 'Pagos', que: 'va', candados: ['payment_no_borrar'], huella: `id || status || amount_cents` },
  { tabla: 'sale_line', nombre: 'Renglones de venta', que: 'va', candados: ['sale_line_no_borrar'], huella: 'id' },
  { tabla: 'sale', nombre: 'Ventas', que: 'va', candados: ['sale_no_borrar'], huella: `id || status` },
  { tabla: 'package_sale_payment', nombre: 'Pagos de antes de la Caja', que: 'va', candados: ['package_sale_payment_no_change'], huella: 'id' },
  { tabla: 'package_sale', nombre: 'Ventas de antes de la Caja', que: 'va', candados: ['package_sale_no_change'], huella: 'id' },
  // Clases y reservas.
  { tabla: 'package_adjustment', nombre: 'Ajustes de paquetes', que: 'va', huella: 'id' },
  { tabla: 'credit_movement', nombre: 'Movimientos de clases', que: 'va', candados: ['credit_movement_no_change'], huella: 'id' },
  { tabla: 'freeze_request', nombre: 'Pausas', que: 'va', huella: 'id' },
  { tabla: 'waitlist_entry', nombre: 'Lista de espera', que: 'va', huella: 'id' },
  { tabla: 'booking', nombre: 'Reservas', que: 'va', huella: `id || status` },
  { tabla: 'student_package', nombre: 'Paquetes de alumnas', que: 'va', huella: 'id' },
  // Las alumnas.
  { tabla: 'student_notification', nombre: 'Avisos a alumnas', que: 'va' },
  { tabla: 'push_subscription', nombre: 'Aparatos con avisos', que: 'va', seVa: deAlumna('student_id') },
  { tabla: 'student_notification_pref', nombre: 'Preferencias de avisos', que: 'va', seVa: deAlumna('student_id') },
  { tabla: 'student_note', nombre: 'Notas sobre alumnas', que: 'va', seVa: deAlumna('student_id'), huella: 'student_id' },
  { tabla: 'student_health', nombre: 'Fichas de salud', que: 'va', seVa: deAlumna('student_id'), huella: 'student_id' },
  { tabla: 'student_account', nombre: 'Formas de entrar de alumnas', que: 'va', seVa: deAlumna('student_id'), huella: 'id' },
  { tabla: 'student_session', nombre: 'Sesiones de alumnas', que: 'va', seVa: deAlumna('student_id') },
  { tabla: 'student_verification', nombre: 'Códigos para entrar de alumnas', que: 'va' },
  { tabla: 'student_rate_limit', nombre: 'Límites de intentos de alumnas', que: 'va' },
  // Antes que las clases: para saber de cuáles que se borran habla la bitácora.
  {
    tabla: 'audit_log', nombre: 'Bitácora de alumnas, reservas, ventas y clases pasadas', que: 'parte', huella: 'id',
    seVa: (c) => sql`(entity in (${sql.join(BITACORA_QUE_SE_VA.map((x) => sql`${x}`), sql`, `)}) or (entity = 'clase' and entity_id in (select id::text from class_session where ${claseQueSeVa(c)})))`,
  },
  { tabla: 'student', nombre: 'Alumnas', que: 'va', seVa: deAlumna('id'), huella: 'id' },
  { tabla: 'class_session', nombre: 'Clases que ya empezaron o pasaron', que: 'parte', seVa: claseQueSeVa, huella: 'id' },
  { tabla: 'notification', nombre: 'Avisos del equipo', que: 'va' },
  // Solo las marcas de quien tomó la clase muestra y se borró: antes de abrir son todas de cuentas de prueba (el usuario, 2026-12-22).
  { tabla: 'system_state', nombre: 'Estado del sistema', que: 'parte', seVa: () => sql`key = 'muestra.borradas'`, huella: `value` },

  // Se quedan.
  { tabla: 'folio_counter', nombre: 'Contador de folios (vuelve a 1)', que: 'queda' },
  { tabla: 'package_type', nombre: 'Precios y paquetes a la venta', que: 'queda' },
  { tabla: 'team_member', nombre: 'Coaches y equipo', que: 'queda' },
  { tabla: 'profile_change_request', nombre: 'Cambios pedidos a las fichas', que: 'queda' },
  { tabla: 'reformer', nombre: 'Reformers', que: 'queda' },
  { tabla: 'schedule_version', nombre: 'Versiones del horario', que: 'queda' },
  { tabla: 'schedule_slot', nombre: 'Horas del horario', que: 'queda' },
  { tabla: 'dia_abierto', nombre: 'Días abiertos antes', que: 'queda' },
  { tabla: 'setting', nombre: 'Ajustes y textos', que: 'queda' },
  { tabla: 'photo', nombre: 'Fotos', que: 'queda' },
  { tabla: 'gallery_slot', nombre: 'Galería', que: 'queda' },
  { tabla: 'publication', nombre: 'Publicaciones de la página', que: 'queda' },
  { tabla: 'user', nombre: 'Cuentas del equipo', que: 'queda' },
  { tabla: 'session', nombre: 'Sesiones del equipo', que: 'queda' },
  { tabla: 'account', nombre: 'Formas de entrar del equipo', que: 'queda' },
  { tabla: 'verification', nombre: 'Códigos para entrar del equipo', que: 'queda' },
  { tabla: 'rate_limit', nombre: 'Límites de intentos del equipo', que: 'queda' },
  { tabla: 'permission', nombre: 'Permisos', que: 'queda' },
  { tabla: 'role_template', nombre: 'Permisos de cada puesto', que: 'queda' },
  { tabla: 'user_permission', nombre: 'Permisos de cada cuenta', que: 'queda' },
  { tabla: 'puesto', nombre: 'Puestos', que: 'queda' },
  // Con algo en la primera, la limpieza se niega: las cuatro están vacías cuando corre.
  { tabla: 'acuity_import_run', nombre: 'Corridas de Acuity', que: 'queda' },
  { tabla: 'acuity_import_student', nombre: 'Alumnas de Acuity', que: 'queda' },
  { tabla: 'acuity_import_package', nombre: 'Paquetes de Acuity', que: 'queda' },
  { tabla: 'acuity_import_booking', nombre: 'Reservas de Acuity', que: 'queda' },
  // Pago a coaches. Con un periodo cerrado o algo decidido de una clase, la limpieza se niega (`NOMINA_QUE_FRENA`).
  { tabla: 'nomina_frecuencia', nombre: 'Pago a coaches: cada cuándo', que: 'queda' },
  { tabla: 'nomina_tarifa', nombre: 'Pago a coaches: tarifas', que: 'queda' },
  { tabla: 'nomina_sueldo', nombre: 'Pago a coaches: sueldos', que: 'queda' },
  { tabla: 'nomina_sueldo_periodo', nombre: 'Pago a coaches: sueldos de un periodo', que: 'queda' },
  { tabla: 'nomina_regla', nombre: 'Pago a coaches: reglas de bono', que: 'queda' },
  { tabla: 'nomina_bono', nombre: 'Pago a coaches: bonos a mano', que: 'queda' },
  { tabla: 'nomina_salida', nombre: 'Pago a coaches: salidas y regresos del equipo', que: 'queda' },
  { tabla: 'nomina_clase', nombre: 'Pago a coaches: lo decidido de una clase', que: 'queda' },
  { tabla: 'nomina_cierre', nombre: 'Pago a coaches: periodos cerrados', que: 'queda' },
  { tabla: 'nomina_cierre_coach', nombre: 'Pago a coaches: cada coach de un periodo cerrado', que: 'queda' },
  { tabla: 'nomina_cierre_renglon', nombre: 'Pago a coaches: renglones de un periodo cerrado', que: 'queda' },
  { tabla: 'nomina_correccion', nombre: 'Pago a coaches: correcciones', que: 'queda' },
  { tabla: 'nomina_diferencia', nombre: 'Pago a coaches: diferencias', que: 'queda' },
  { tabla: 'nomina_pago', nombre: 'Pago a coaches: periodos pagados', que: 'queda' },
];
/** Las que nombran una clase o ya son la foto de lo pagado: sin este freno, la llave a la clase tronaría a medio borrado. */
const NOMINA_QUE_FRENA: readonly string[] = ['nomina_cierre', 'nomina_clase'];
export const ACUITY: readonly string[] = ['acuity_import_run', 'acuity_import_student', 'acuity_import_package', 'acuity_import_booking'];
const SE_BORRAN = TABLAS.filter((t) => t.que !== 'queda');

/** Los candados que se quitan, por nombre, solo durante la limpieza: los de borrar, y dos de editar (folios y arranque). */
export const CANDADOS: readonly Candado[] = [
  ...SE_BORRAN.flatMap((t) => (t.candados ?? []).map((candado) => ({ tabla: t.tabla, candado }))),
  { tabla: 'cash_cut_line', candado: 'cash_cut_line_no_editar' },
  { tabla: 'folio_counter', candado: 'folio_counter_avanza' },
];

export type Conteo = { tabla: string; nombre: string; que: Tabla['que']; van: number; quedan: number };
export type Seco = {
  /** El código para `--aplicar`; null si hay impedimentos. */
  codigo: string | null;
  /** Por qué no se puede aplicar. Vacía: sí se puede. */
  impedimentos: string[];
  tablas: Conteo[];
  /** Clases futuras canceladas, movidas, con otra coach, fuera del horario, abiertas solas o con algo escrito (sin decir qué): se quedan así; el usuario las revisa. */
  clasesPorVer: string[];
  /** El siguiente folio de cada tipo, hoy. */
  folios: { pago: number; devolucion: number };
  /** Lo que el corte de arranque dice que había (de las ventas de antes de la Caja). */
  arranqueCents: number;
  /** Cuentas de alumna que se quedan. */
  conservadas: number;
  soloLectura: boolean;
  /** Qué confirmó la pasarela de cada pago nombrado. */
  pagos: { id: string; sePuede: RespuestaPago['sePuede'] }[];
  /** Si ya se hizo antes: cuándo, y cuánto de lo que hay ahora se iría. null: es la primera vez. */
  yaSeHizo: YaSeHizo | null;
  /** El dinero que se va, por forma. `cents` con signo: un retiro o una devolución resta. */
  dinero: Dinero[];
  /** La hora de alta (de Cancún) de cada alumna que se iría. */
  altas: string[];
  /** Pruebas que Conekta le mandó al webhook: se van y no detienen. */
  avisosDePrueba: number;
  /** Avisos que la app no reconoce y que son de la orden de un pago nombrado y confirmado: se van y no detienen. Por tipo de Conekta. */
  avisosDelPago: { tipo: string; avisos: number }[];
  /** Qué confirmó la pasarela de cada aviso nombrado con `avisosDePrueba`: con null, no se puede. */
  avisosNombrados: { id: string; tipo: string; sePuede: RespuestaAviso['sePuede'] }[];
  /** Marcas de «ya tomó la clase muestra» de cuentas borradas (`muestra.borradas`): se van. null si no se entienden. */
  marcasDeMuestra: { correos: number; celulares: number } | null;
};
export type YaSeHizo = { en: string | null; alumnas: number; ventas: number; reservas: number; paquetes: number; movimientos: number; cortes: number };
export type Dinero = { forma: string; cents: number; pagos: number };

const filas = async <T>(tx: Tx, q: SQL) => (await tx.execute(q)).rows as T[];

/** Las tablas de la base que `TABLAS` no nombra (una migración nueva que nadie clasificó). */
export async function tablasSinClasificar(tx: Pick<Db, 'execute'>): Promise<string[]> {
  const conocidas = new Set(TABLAS.map((t) => t.tabla));
  const { rows } = await tx.execute(sql`select table_name as n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return (rows as { n: string }[]).map((r) => r.n).filter((n) => !conocidas.has(n));
}

async function contar(tx: Tx, c: Contexto): Promise<{ conteos: Conteo[]; marcas: string[] }> {
  const conteos: Conteo[] = [];
  const marcas: string[] = [];
  for (const t of TABLAS) {
    const cual = t.que === 'queda' ? sql`false` : (t.seVa?.(c) ?? sql`true`);
    const huella = t.huella ? sql`md5(coalesce(string_agg((${sql.raw(t.huella)})::text, ',' order by (${sql.raw(t.huella)})::text) filter (where ${cual}), ''))` : sql`''`;
    const [r] = await filas<{ van: number; total: number; marca: string }>(tx, sql`select count(*) filter (where ${cual})::int as van, count(*)::int as total, ${huella} as marca from ${sql.identifier(t.tabla)}`);
    conteos.push({ tabla: t.tabla, nombre: t.nombre, que: t.que, van: Number(r.van), quedan: Number(r.total) - Number(r.van) });
    if (t.huella) marcas.push(`${t.tabla}:${r.van}:${r.marca}`);
  }
  return { conteos, marcas };
}

/** «Lun 28 dic, 9:00 PM», en Cancún. */
export const diaYHora = (v: string | Date) => `${dayLabelShort(studioDate(new Date(v)))}, ${timeLabel(studioTime(new Date(v)))}`;

type ClasePorVer = { starts_at: string | Date; status: string; moved_from: string | Date | null; extra: boolean; sola: boolean; nota: boolean; motivo: boolean; coach: string; de_siempre: string | null };

async function clasesPorVer(tx: Tx, c: Contexto): Promise<string[]> {
  const clases = await filas<ClasePorVer>(tx, sql`
    select c.starts_at, c.status, case when c.moved_at is not null then coalesce(c.moved_from, c.starts_at) end as moved_from, c.extra, m.name as coach,
           c.abierta_sola_at is not null as sola, c.staff_note is not null as nota, c.cancel_reason is not null as motivo,
           case when s.coach_id <> c.coach_id then sm.name end as de_siempre
      from class_session c
      join team_member m on m.id = c.coach_id
      left join schedule_slot s on s.id = c.slot_id
      left join team_member sm on sm.id = s.coach_id
     where not (${claseQueSeVa(c)}) and (c.status = 'cancelada' or c.moved_at is not null or c.extra or s.coach_id <> c.coach_id
            or c.abierta_sola_at is not null or c.staff_note is not null or c.cancel_reason is not null)
     order by c.starts_at, c.id`);
  const hora = (v: string | Date) => timeLabel(studioTime(new Date(v)));
  const escrito = (que: string) => `${que} (${que.startsWith('con nota') ? 'léela' : 'léelo'} en el panel)`;
  return clases.map((k) => {
    const que = [
      k.status === 'cancelada' ? 'cancelada' : '',
      k.moved_from ? `movida (era a las ${hora(k.moved_from)})` : '',
      k.de_siempre ? `con otra coach (en el horario es ${coachShortName(k.de_siempre)})` : '',
      k.extra ? 'extra, fuera del horario' : '',
      // Podrían nombrar a una alumna: se dice que hay algo escrito, no qué.
      k.motivo ? escrito('con motivo escrito') : '',
      k.nota ? escrito('con nota del equipo') : '',
      k.sola ? 'abierta sola' : '',
    ].filter(Boolean);
    return `${diaYHora(k.starts_at)} · ${coachShortName(k.coach)} · ${que.join(', ')}`;
  });
}

const FORMAS: Record<string, string> = { efectivo: 'Efectivo', terminal: 'Terminal', transferencia: 'Transferencia', en_linea: 'En línea', spei: 'SPEI', traspaso: 'Traspaso de otra venta (no es dinero nuevo)' };
const DE_CAJA: Record<string, string> = { entrada: 'Entradas de efectivo a la caja', retiro: 'Retiros de efectivo de la caja', devolucion: 'Devoluciones de caja' };

/**
 * El dinero que se va: los pagos por forma y lo que se movió en la caja sin un pago. Los de antes de la Caja
 * (`package_sale_payment`) no se suman: ya están copiados en `payment`. `caja`: lo que no pasó por ninguna pasarela.
 */
async function elDinero(tx: Tx): Promise<(Dinero & { caja: boolean })[]> {
  const pagos = await filas<{ method: string; provider: string | null; status: string; cents: number; n: number }>(tx, sql`
    select method, provider, status, sum(amount_cents)::float8 as cents, count(*)::int as n from payment where amount_cents > 0 group by 1, 2, 3 order by 2 nulls first, 1, 3`);
  const caja = await filas<{ kind: string; cents: number; n: number }>(tx, sql`
    select kind, sum(amount_cents)::float8 as cents, count(*)::int as n from cash_movement where kind in ('entrada', 'retiro', 'devolucion') group by 1 order by 1`);
  return [
    ...pagos.map((p) => ({
      forma: `${FORMAS[p.method] ?? p.method}${p.provider === null ? '' : p.provider === 'simulado' ? ', de mentira' : ', de Conekta'}${p.status === 'pagado' ? '' : p.status === 'anulado' ? ' (anulado)' : ` (${p.status}, no se cobró aquí)`}`,
      cents: Number(p.cents),
      pagos: Number(p.n),
      caja: p.provider === null,
    })),
    ...caja.map((m) => ({ forma: DE_CAJA[m.kind], cents: Number(m.cents), pagos: Number(m.n), caja: true })),
  ];
}

/**
 * La segunda limpieza borra lo del usuario, que paga en línea: dinero de caja de después de la primera es de alguien de
 * verdad, o al menos no se sabe. `--otra-vez` no lo borra. (La primera vez no aplica: ahí la caja es de prueba.)
 */
async function impedimentosDeLaCaja(tx: Tx, y: YaSeHizo | null, o: Opciones, dinero: readonly (Dinero & { caja: boolean })[]): Promise<string[]> {
  if (y === null || !o.otraVez) return [];
  const [{ n }] = await filas<{ n: number }>(tx, sql`
    select count(*)::int as n from cash_cut c where kind <> 'arranque' and (opening_float_cents <> 0 or float_left_cents <> 0
      or exists (select 1 from cash_cut_line l where l.cut_id = c.id and (l.expected_cents <> 0 or l.counted_cents <> 0)))`);
  const hay = [...dinero.filter((d) => d.caja).map((d) => `  · ${renglonDeDinero(d)}`), ...(Number(n) > 0 ? [`  · ${cuantos(Number(n), 'corte')} de caja con dinero`] : [])];
  return hay.length > 0 ? ['Hay dinero de caja de después de la primera limpieza, y en la segunda no se espera ninguno. Eso no se borra, ni con --otra-vez:', ...hay] : [];
}

/** Lo que la app sabe de un aviso de Conekta que detiene la limpieza. */
type AvisoSuelto = { id: string; provider: string; event_id: string; type: string; crudo: string | null; raw: unknown; ligado: boolean; received_at: string | Date };
/**
 * La prueba que Conekta le manda al webhook. Es el único aviso que la app no reconoce y que no detiene: llega antes de la
 * primera limpieza y no es de ningún pago. Su tipo está escrito de dos formas: `webhook_ping`, «Ocurre cada vez que se hace
 * ping a un webhook» (/docs/webhook, 2026-07-29), y `webhook.ping`, «Send a webhook.ping event» (/reference/testwebhook,
 * 2026-04-22). Se aceptan las dos y ninguna otra.
 */
const PRUEBA_DEL_WEBHOOK = sql`(provider = 'conekta' and type = 'otro' and payment_id is null and refund_id is null and coalesce(raw->>'type', '') in ('webhook_ping', 'webhook.ping'))`;
/**
 * Los avisos reales que pueden ser de dinero y no quedaron ligados a un pago nombrado (sin aplicar, o de un cobro que aquí no
 * existe). Un `otro` solo se deja pasar si quedó `ignorado`, que es como la app deja los que sabe que no mueven dinero (orden
 * creada, cargo creado): los que no conoce (`order.fraudulent`, uno nuevo) quedan en «Por revisar» y también detienen.
 */
const COLUMNAS_DE_AVISO = sql`id, provider, event_id, type, raw->>'type' as crudo, raw, (payment_id is not null or refund_id is not null) as ligado, received_at`;
const avisosSueltos = (tx: Tx, nombrados: readonly string[]) =>
  filas<AvisoSuelto>(tx, sql`
    select ${COLUMNAS_DE_AVISO} from gateway_event
     where provider <> 'simulado' and not ${PRUEBA_DEL_WEBHOOK} and (type <> 'otro' or result is distinct from 'ignorado')
       and (payment_id is null or ${nombrados.length > 0 ? sql`payment_id::text not in (${sql.join(nombrados.map((x) => sql`${x}`), sql`, `)})` : sql`true`})
     order by received_at, id`);
/** Un contracargo o un fraude es dinero en disputa: aunque la orden diga que ya se devolvió, no se sabe en qué queda. */
const esDisputa = (a: AvisoSuelto) => /\.(fraudulent|chargeback|charged_back)(\.|$)/.test(a.crudo ?? '');
const objetoDe = (a: AvisoSuelto): Record<string, unknown> | null => {
  const o = (a.raw as { data?: { object?: unknown } | null } | null)?.data?.object;
  return o && typeof o === 'object' ? (o as Record<string, unknown>) : null;
};
/** La orden de un aviso, como la lee `avisoDeConekta`: la de un `charge.*` va en `order_id` y la de un `order.*` en `id`. Null si no trae, o si apunta a dos. */
function ordenDe(a: AvisoSuelto): unknown {
  const o = objetoDe(a);
  if (!o) return null;
  if (a.crudo?.startsWith('charge.')) return String(o.id).startsWith('ord_') ? null : o.order_id;
  if (a.crudo?.startsWith('order.')) return o.order_id === undefined || o.order_id === null || o.order_id === o.id ? o.id : null;
  return null;
}
/**
 * ¿Ese aviso `otro` es de la orden de ese pago? La app no liga los que no reconoce (`charge.score_updated`, por ejemplo), así
 * que se lee de lo que quedó guardado. Solo si es exactamente la suya y nada en el aviso apunta a otra orden o a otro pago; con
 * cualquier duda, no.
 */
function esDeSuOrden(a: AvisoSuelto, p: PagoReal): boolean {
  if (a.type !== 'otro' || a.ligado || a.provider !== p.provider || !p.provider_ref || esDisputa(a)) return false;
  const pagoId = (objetoDe(a)?.metadata as { pago_id?: unknown } | null | undefined)?.pago_id;
  if (pagoId !== undefined && pagoId !== null && pagoId !== p.id) return false;
  return ordenDe(a) === p.provider_ref;
}
/** El tipo que manda Conekta, si tiene esa forma; si no, el de aquí. */
const tipoDeAviso = (a: AvisoSuelto) => (a.crudo && /^[a-z_]+(\.[a-z_]+)*$/.test(a.crudo) ? a.crudo : a.type);
const FORMA_DE_ID = /^[\w-]{1,64}$/;
/** El id y el tipo como los manda Conekta (con ellos se busca en su panel); si no tienen esa forma, los de aquí. Es el id que se nombra. */
const idDeAviso = (a: AvisoSuelto) => (FORMA_DE_ID.test(a.event_id) ? a.event_id : a.id);
const renglonDeAviso = (a: AvisoSuelto) => `  · ${idDeAviso(a)} · ${tipoDeAviso(a)} · ${diaYHora(a.received_at)}`;

type PagoReal = { id: string; provider: string; provider_ref: string | null; amount_cents: number; status: string };
const pagosReales = (tx: Tx) => filas<PagoReal>(tx, sql`select id, provider, provider_ref, amount_cents, status from payment where provider is not null and provider <> 'simulado' order by created_at, id`);
const losNombrados = (o: Opciones) => [...new Set(o.pagosDePrueba.map((x) => x.trim().toLowerCase()))].sort();
const paraConsultar = (p: PagoReal): PagoPorConsultar => ({ id: p.id, provider: p.provider, providerRef: p.provider_ref, amountCents: Number(p.amount_cents), status: p.status });

/** Los avisos que dicen que hubo dinero: si Conekta dice que esa orden nunca se cobró, no cuadra. */
const DICE_QUE_HUBO_DINERO = new Set(['cobro.pagado', 'spei.recibido', 'reembolso.hecho', 'reembolso.externo']);
/** Los que dicen que está en disputa, o que una devolución no salió o se echó para atrás. */
const EN_DUDA = new Set(['contracargo', 'reembolso.revertido', 'reembolso.fallido']);
const avisosPedidos = (o: Opciones) => [...new Set(o.avisosDePrueba.map((x) => x.trim()))].sort();
const VA_CON_SU_PAGO = 'ese aviso es de un pago de esta base: no se nombra aparte. Nombra el pago con --pago-de-prueba; si ya lo nombraste y el aviso sigue saliendo, espera unos minutos y repite el seco (la app puede no haberlo ligado todavía). Si sigue, no se puede limpiar así: revísalo en «Por revisar» y en el panel de Conekta.';
/** `noEsta`: no hay ningún aviso con ese id. */
type AvisoPedido = { id: string } & ({ aviso: AvisoSuelto; pregunta: AvisoPorConsultar } | { motivo: string; noEsta?: boolean });

async function esDeUnPago(tx: Tx, orden: string | null, pagoId: string | null): Promise<boolean> {
  return (await filas(tx, sql`select 1 from payment where provider_ref = ${orden} or id::text = ${pagoId} limit 1`)).length > 0;
}

/** Busca cada aviso nombrado y dice qué se le pregunta a la pasarela, o por qué no se puede ni preguntar. */
async function losAvisosPedidos(tx: Tx, o: Opciones): Promise<AvisoPedido[]> {
  const pedidos = avisosPedidos(o);
  if (pedidos.length === 0) return [];
  const sueltos = new Set((await avisosSueltos(tx, [])).map((a) => a.id));
  const uno = async (id: string): Promise<AvisoPedido> => {
    const no = (motivo: string) => ({ id, motivo });
    const hay = FORMA_DE_ID.test(id) ? (await filas<AvisoSuelto>(tx, sql`select ${COLUMNAS_DE_AVISO} from gateway_event where event_id = ${id} or id::text = ${id}`)).filter((a) => idDeAviso(a) === id) : [];
    if (hay.length === 0) {
      if (isUuid(id) && (await esDeUnPago(tx, null, id.toLowerCase()))) return no('ese id es un pago, no un aviso: va con --pago-de-prueba.');
      return { id, motivo: 'ese --aviso-de-prueba no es un aviso de esta base: revisa el id.', noEsta: true };
    }
    if (hay.length > 1) return no('hay más de un aviso con ese id y no se sabe cuál es.');
    const [a] = hay;
    if (a.ligado) return no(VA_CON_SU_PAGO);
    if (!sueltos.has(a.id)) return no('ese aviso no detiene la limpieza: no hay que nombrarlo.');
    if (a.provider !== 'conekta') return no('ese aviso no es de Conekta: no hay forma de preguntar por él.');
    if (esDisputa(a) || EN_DUDA.has(a.type)) return no('ese aviso es de dinero en disputa (un contracargo, un fraude o una devolución que no salió): no se puede pasar.');
    const orden = ordenDe(a);
    const objeto = objetoDe(a);
    if (!objeto || typeof orden !== 'string' || unicaOrden(a.raw) !== orden) return no('ese aviso no trae una sola orden de Conekta que se pueda consultar.');
    const pago = pagoQueDice(objeto);
    if ('duda' in pago) return no('ese aviso no dice claro de qué pago es.');
    if (await esDeUnPago(tx, orden, pago.pagoId)) return no(VA_CON_SU_PAGO);
    const { livemode } = a.raw as { livemode?: unknown };
    const claro = typeof livemode === 'boolean' && (objeto.livemode === undefined || objeto.livemode === livemode);
    return { id, aviso: a, pregunta: { id, eventoId: a.event_id === id ? id : null, tipo: a.crudo!, orden, pagoId: pago.pagoId, livemode: claro ? livemode : null } };
  };
  const out: AvisoPedido[] = [];
  for (const id of pedidos) out.push(await uno(id));
  return out;
}

/** Lo que contestó la pasarela, junto con aquello por lo que se preguntó: si cambió mientras tanto, no vale. */
type Consultas = { pagos: { pago: PagoPorConsultar; respuesta: RespuestaPago }[]; avisos: { aviso: AvisoPorConsultar; respuesta: RespuestaAviso }[] };
const SIN_CONSULTAS: Consultas = { pagos: [], avisos: [] };

/** Pregunta a la pasarela por los pagos y los avisos nombrados, **fuera** de toda transacción. Los que no son de la base no se preguntan. */
async function consultarNombrados(db: Db, o: Opciones, consultarPagos: ConsultarPagos, consultarAvisos: ConsultarAvisos): Promise<Consultas> {
  const ids = losNombrados(o).filter((id) => isUuid(id));
  if (ids.length === 0 && o.avisosDePrueba.length === 0) return SIN_CONSULTAS;
  const { pagos, avisos } = await db.transaction(
    async (tx) => ({
      pagos: (await pagosReales(tx)).filter((p) => ids.includes(p.id)).map(paraConsultar),
      avisos: (await losAvisosPedidos(tx, o)).flatMap((a) => ('pregunta' in a ? [a.pregunta] : [])),
    }),
    { accessMode: 'read only' },
  );
  const dePagos = pagos.length > 0 ? await consultarPagos(pagos) : [];
  const deAvisos = avisos.length > 0 ? await consultarAvisos(avisos) : [];
  return {
    pagos: pagos.map((pago, i) => ({ pago, respuesta: dePagos[i] ?? { sePuede: null, motivo: 'No hubo respuesta por ese pago.' } })),
    avisos: avisos.map((aviso, i) => ({ aviso, respuesta: deAvisos[i] ?? { sePuede: null, motivo: 'No hubo respuesta por ese aviso.' } })),
  };
}
/** Sin quien pregunte, ningún aviso pasa. */
const nadiePregunta: ConsultarAvisos = async () => [];

/** Lo que detiene de los avisos nombrados, y los que sí pasan. Los que se niegan ya se dicen aquí: no se repiten en la lista de los demás. */
async function revisarAvisosNombrados(tx: Tx, o: Opciones, consultas: Consultas, y: YaSeHizo | null): Promise<{ impedimentos: string[]; vistos: Set<string>; nombrados: Seco['avisosNombrados'] }> {
  const impedimentos: string[] = [];
  const vistos = new Set<string>();
  const nombrados: Seco['avisosNombrados'] = [];
  for (const a of await losAvisosPedidos(tx, o)) {
    if ('motivo' in a) {
      if (a.noEsta && y !== null && FORMA_DE_ID.test(a.id)) impedimentos.push(`${a.id}: ese --aviso-de-prueba ya no está en esta base. ${cuandoSeHizo(y)}: si lo nombraste en ella, ya se borró. Corre el seco sin nombrarlo.`);
      // Lo que no es un id no se repite: podría ser un correo mal puesto.
      else impedimentos.push(FORMA_DE_ID.test(a.id) ? `${a.id}: ${a.motivo}` : 'Un --aviso-de-prueba no es un aviso de esta base: revisa el id.');
      continue;
    }
    vistos.add(a.aviso.id);
    const c = consultas.avisos.find((x) => x.aviso.id === a.id);
    const r = c?.respuesta;
    nombrados.push({ id: a.id, tipo: tipoDeAviso(a.aviso), sePuede: r?.sePuede ?? null });
    if (!c || !r || JSON.stringify(c.aviso) !== JSON.stringify(a.pregunta)) impedimentos.push(`${a.id}: ese aviso cambió mientras se preguntaba a Conekta. Vuelve a intentarlo.`);
    else if (r.sePuede === null) impedimentos.push(`${a.id}: ese aviso no se puede pasar. ${r.motivo}`);
    // El aviso de un cargo no dice de qué pago es: lo dice su orden.
    else if (await esDeUnPago(tx, null, r.pagoId)) impedimentos.push(`${a.id}: ${VA_CON_SU_PAGO}`);
    else if (r.sePuede === 'nunca_cobrado' && DICE_QUE_HUBO_DINERO.has(a.aviso.type)) impedimentos.push(`${a.id}: ese aviso dice que hubo dinero y Conekta dice que su orden nunca se cobró. No cuadra: revísalo en el panel de Conekta.`);
  }
  return { impedimentos, vistos, nombrados };
}

/**
 * Un contracargo, un fraude o una devolución que no salió, ya ligado a ese pago o a su devolución. No basta con lo que diga hoy
 * su orden: Conekta no escribe si el `chargeback` de un cargo sigue ahí cuando la disputa se cierra.
 */
async function avisoEnDisputa(tx: Tx, pagoId: string): Promise<AvisoSuelto | undefined> {
  const suyos = await filas<AvisoSuelto>(tx, sql`
    select ${COLUMNAS_DE_AVISO} from gateway_event
     where payment_id = ${pagoId} or refund_id in (select id from refund where payment_id = ${pagoId})
     order by received_at, id`);
  return suyos.find((a) => EN_DUDA.has(a.type) || esDisputa(a));
}

/** Los seguros del dinero, de Acuity y del pago a coaches, y los avisos que no detienen por ser de un pago nombrado. */
async function impedimentosDe(tx: Tx, o: Opciones, consultas: Consultas, y: YaSeHizo | null): Promise<{ impedimentos: string[] } & Pick<Seco, 'avisosDelPago' | 'avisosNombrados'>> {
  const out: string[] = [];
  for (const tabla of ACUITY) {
    const [{ n }] = await filas<{ n: number }>(tx, sql`select count(*)::int as n from ${sql.identifier(tabla)}`);
    if (Number(n) > 0) {
      out.push('Ya se trajo Acuity a esta base: hay alumnas de verdad y la limpieza no se puede usar.');
      break;
    }
  }
  for (const tabla of NOMINA_QUE_FRENA) {
    const [{ n }] = await filas<{ n: number }>(tx, sql`select count(*)::int as n from ${sql.identifier(tabla)}`);
    if (Number(n) > 0) {
      out.push('Ya hay pago a coaches: la limpieza no aplica.');
      break;
    }
  }

  const reales = await pagosReales(tx);
  const nombrados = losNombrados(o);
  const otros = reales.filter((p) => !nombrados.includes(p.id));
  if (otros.length > 0) {
    out.push(
      `Hay ${otros.length} ${otros.length === 1 ? 'pago en línea real' : 'pagos en línea reales'} de Conekta que no se ${otros.length === 1 ? 'nombró' : 'nombraron'} con --pago-de-prueba:`,
      ...otros.map((p) => `  · ${p.id} · ${pesos(p.amount_cents)} · ${p.status}`),
    );
  }
  /** Los nombrados de los que la pasarela ya dijo, sin dudas, que no pueden traer dinero. */
  const confirmados: PagoReal[] = [];
  for (const id of nombrados) {
    const p = reales.find((x) => x.id === id);
    // Lo que no es un id no se repite: podría ser un correo mal puesto.
    if (!p) {
      const esta = isUuid(id) ? (await filas(tx, sql`select 1 from payment where id = ${id}`)).length > 0 : true;
      if (y !== null && !esta) {
        out.push(`${id}: ese --pago-de-prueba ya no está en esta base. ${cuandoSeHizo(y)}: si lo nombraste en ella, ya se borró y no hay que repetirla. Para ver cómo quedó, corre el seco sin nombrarlo y sin --otra-vez.`);
        continue;
      }
      out.push(`${isUuid(id) ? `${id}: ese` : 'Un'} --pago-de-prueba no es un pago en línea real de esta base: revisa el id.`);
      continue;
    }
    const c = consultas.pagos.find((x) => x.pago.id === id);
    if (!c || JSON.stringify(c.pago) !== JSON.stringify(paraConsultar(p))) out.push(`${id}: cambió mientras se preguntaba a Conekta. Vuelve a intentarlo.`);
    else if (c.respuesta.sePuede === null) out.push(`${id}: no se puede borrar. ${c.respuesta.motivo}`);
    else if (c.respuesta.sePuede === 'nunca_cobrado' && p.status === 'pagado') out.push(`${id}: aquí está pagado y Conekta dice que nunca se cobró. No cuadra: revísalo en el panel de Conekta.`);
    else {
      const disputa = await avisoEnDisputa(tx, p.id);
      if (disputa) out.push(`${id}: no se puede borrar. Hay un aviso de dinero en disputa de ese pago (${idDeAviso(disputa)} · ${tipoDeAviso(disputa)}): revísalo en el panel de Conekta.`);
      else confirmados.push(p);
    }
  }
  const deAvisos = await revisarAvisosNombrados(tx, o, consultas, y);
  out.push(...deAvisos.impedimentos);
  const delPago = new Map<string, number>();
  const avisos = (await avisosSueltos(tx, nombrados)).filter((a) => {
    if (deAvisos.vistos.has(a.id)) return false;
    if (!confirmados.some((p) => esDeSuOrden(a, p))) return true;
    delPago.set(tipoDeAviso(a), (delPago.get(tipoDeAviso(a)) ?? 0) + 1);
    return false;
  });
  if (avisos.length > 0) {
    const uno = avisos.length === 1;
    out.push(
      `Hay ${avisos.length} ${uno ? 'aviso' : 'avisos'} de Conekta que ${uno ? 'puede ser' : 'pueden ser'} de dinero y no ${uno ? 'es' : 'son'} de un pago nombrado: ${uno ? 'revísalo' : 'revísalos'} en «Por revisar» y en el panel de Conekta. Si es de una prueba y no de un pago de aquí, se nombra con --aviso-de-prueba y su id:`,
      ...avisos.map(renglonDeAviso),
    );
  }
  return { impedimentos: out, avisosDelPago: [...delPago].sort(([a], [b]) => (a < b ? -1 : 1)).map(([tipo, n]) => ({ tipo, avisos: n })), avisosNombrados: deAvisos.nombrados };
}

const cuantos = (n: number, uno: string) => `${n} ${uno}${n === 1 ? '' : 's'}`;
/** «2 alumnas, 1 venta, 0 reservas, 1 paquete», y lo de la caja solo si hay. */
export function loNuevo(y: YaSeHizo): string {
  const caja = [y.movimientos > 0 ? `${cuantos(y.movimientos, 'movimiento')} de caja` : '', y.cortes > 0 ? `${cuantos(y.cortes, 'corte')} de caja` : ''].filter(Boolean);
  return [cuantos(y.alumnas, 'alumna'), cuantos(y.ventas, 'venta'), cuantos(y.reservas, 'reserva'), cuantos(y.paquetes, 'paquete'), ...caja].join(', ');
}
/** «Efectivo: $2100.00 (1)». */
export const renglonDeDinero = (d: Dinero) => `${d.forma}: ${pesos(d.cents)} (${d.pagos})`;

/**
 * ¿Ya se hizo antes? La primera vez dejó vacías las ventas, las reservas, los paquetes y la caja, y solo las alumnas de `--conservar`:
 * todo lo que hoy se iría de ahí es de alguien que entró después, o una cuenta que se había conservado. Se cuenta así, y no
 * por fecha, para que una hora corrida no esconda a nadie. Una compra nueva de una cuenta conservada también cuenta.
 */
async function siYaSeHizo(tx: Tx, conteos: readonly Conteo[]): Promise<YaSeHizo | null> {
  const marca = await readState<unknown>(tx, 'apertura.base_limpia');
  if (marca === null) return null;
  const en = (marca as { en?: unknown }).en;
  const van = (tabla: string) => conteos.find((c) => c.tabla === tabla)?.van ?? 0;
  return { en: typeof en === 'string' && !Number.isNaN(Date.parse(en)) ? en : null, alumnas: van('student'), ventas: van('sale') + van('package_sale'), reservas: van('booking'), paquetes: van('student_package'), movimientos: van('cash_movement'), cortes: van('cash_cut') };
}
/** «La limpieza ya se hizo el Lun 28 dic, 9:00 PM», en Cancún. */
export const cuandoSeHizo = (y: YaSeHizo) => `La limpieza ya se hizo${y.en ? ` el ${diaYHora(y.en)}` : ''}`;
function impedimentosDeOtraVez(y: YaSeHizo | null, o: Opciones): string[] {
  if (y === null) return o.otraVez ? ['--otra-vez no va la primera vez: esta base todavía no se ha limpiado.'] : [];
  if (o.otraVez || y.alumnas + y.ventas + y.reservas + y.paquetes + y.movimientos + y.cortes === 0) return [];
  return [`${cuandoSeHizo(y)}, y ahora se borraría lo de después: ${loNuevo(y)}. Si algo de eso es de verdad, no la corras. Si de veras hay que borrarlo, agrega --otra-vez.`];
}

export const pesos = (cents: number) => `${Number(cents) < 0 ? '-' : ''}$${(Math.abs(Number(cents)) / 100).toFixed(2)}`;

/** Cuántas marcas de la clase muestra hay (`muestra-marcas.ts`): de correo y de celular, sin poder saber cuáles van juntas. */
async function lasMarcasDeMuestra(tx: Tx): Promise<Seco['marcasDeMuestra']> {
  const out = { correos: 0, celulares: 0 };
  for (const m of Object.values((await readState<Record<string, unknown>>(tx, 'muestra.borradas')) ?? {})) {
    const { correos, celulares } = (m ?? {}) as { correos?: unknown; celulares?: unknown };
    if (!Array.isArray(correos) || !Array.isArray(celulares)) return null;
    out.correos += correos.length;
    out.celulares += celulares.length;
  }
  return out;
}

/** Los ids de las cuentas que se quedan, o los impedimentos (sin escribir ningún correo). */
async function cuentasQueSeQuedan(tx: Tx, correos: readonly string[]): Promise<{ ids: string[]; faltan: string[] }> {
  const pedidos = [...new Set(correos.map((x) => x.trim().toLowerCase()))];
  if (pedidos.length === 0) return { ids: [], faltan: [] };
  const hay = await tx.select({ id: student.id, email: sql<string>`lower(${student.email})` }).from(student).where(inArray(sql`lower(${student.email})`, pedidos));
  const correosQueHay = new Set(hay.map((x) => x.email));
  return {
    ids: hay.map((x) => x.id).sort(),
    faltan: pedidos.flatMap((x, i) => (correosQueHay.has(x) ? [] : [`El correo número ${i + 1} de --conservar no es de ninguna alumna.`])),
  };
}

/** Más que los topes de la transacción (60 s): si en este tiempo no se dijo nada, del otro lado ya no hay nadie. */
const SIN_RESPUESTA_MS = 75_000;
/** Para abrir la conexión, que va antes de que haya un tope que ponerle. */
const ABRIR_MS = 30_000;
type Enlace = { setTimeout(ms: number, f: () => void): void; destroy(e: Error): void };
/**
 * Que una conexión cortada salga como un error de la consulta en curso. Sin esto, `pg` avisa además con un error suelto que
 * tumba el proceso; y si se corta sin avisar, el comando se queda esperando para siempre. Se llama antes de la primera
 * consulta. Con PGlite no hace nada.
 */
export function cuidarConexion(db: Db, topeMs = SIN_RESPUESTA_MS, abrirMs = ABRIR_MS): void {
  const pool = (db as unknown as { $client: unknown }).$client;
  if (!(pool instanceof Pool)) return;
  pool.options.connectionTimeoutMillis = abrirMs;
  const cortes = new WeakMap<object, (ms: number) => void>();
  pool.on('connect', (c) => {
    c.on('error', () => {});
    const enlace = (c as unknown as { connection?: { stream?: Enlace } }).connection?.stream;
    const cortar = () => enlace?.destroy(Object.assign(new Error('La base dejó de contestar'), { code: 'ETIMEDOUT' }));
    cortes.set(c, (ms) => enlace?.setTimeout(ms, cortar)); // con 0, Node quita el tope
  });
  // Solo mientras se usa: en lo que se escribe SI, la conexión espera en el pool sin límite.
  pool.on('acquire', (c) => cortes.get(c)?.(topeMs));
  pool.on('release', (_e, c) => cortes.get(c)?.(0));
}

/** La base cerró la conexión (25P03 es su tope de inactividad), o se cortó la red. */
const CORTES = new Set(['57P01', '57P02', '25P03', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EPIPE']);
/** ¿Se cortó la conexión? Entonces no se sabe si alcanzó a guardarse: el «sí» de la base pudo perderse en el camino. */
export function seCortoLaConexion(e: unknown): boolean {
  for (let x = e, n = 0; x && n < 10; x = (x as { cause?: unknown }).cause, n++) {
    const { code, message } = x as { code?: unknown; message?: unknown };
    if (typeof code === 'string' && (CORTES.has(code) || code.startsWith('08'))) return true;
    // Los que lanza `pg` sin código.
    if (typeof message === 'string' && /^(Connection terminated|timeout exceeded when trying to connect|timeout expired|Client has encountered a connection error|Client was closed)/.test(message)) return true;
  }
  return false;
}

type Lectura = { seco: Seco; contexto: Contexto };

/** Lee todo en la transacción `tx`. La usan el seco y, otra vez, la limpieza antes de borrar. */
async function leer(tx: Tx, o: Opciones, ahora: Date, consultas: Consultas): Promise<Lectura> {
  const nuevas = await tablasSinClasificar(tx);
  const cuentas = await cuentasQueSeQuedan(tx, o.conservar);
  const contexto: Contexto = { ahora, conservar: cuentas.ids };
  const { conteos, marcas } = await contar(tx, contexto);
  const folios = await filas<{ kind: 'pago' | 'devolucion'; n: number }>(tx, sql`select kind, next_number as n from folio_counter`);
  const folio = (k: string) => Number(folios.find((f) => f.kind === k)?.n ?? 0);
  const [arranque] = await filas<{ suma: number }>(tx, sql`select coalesce(sum(expected_cents), 0)::int as suma from cash_cut_line where cut_id in (select id from cash_cut where kind = 'arranque')`);
  const [modo] = await filas<{ v: string }>(tx, sql`select current_setting('transaction_read_only') as v`);
  const porVer = await clasesPorVer(tx, contexto);
  const yaSeHizo = await siYaSeHizo(tx, conteos);
  const dinero = await elDinero(tx);
  const altas = await filas<{ en: string | Date }>(tx, sql`select created_at as en from student where ${deAlumna('id')(contexto)} order by created_at, id`);
  const [pruebas] = await filas<{ n: number }>(tx, sql`select count(*)::int as n from gateway_event where ${PRUEBA_DEL_WEBHOOK}`);

  const delDinero = await impedimentosDe(tx, o, consultas, yaSeHizo);
  const impedimentos = [
    ...nuevas.map((n) => `La tabla ${n} es nueva y nadie ha dicho si se va o se queda: hay que clasificarla en src/lib/apertura/limpieza.ts.`),
    ...cuentas.faltan,
    ...impedimentosDeOtraVez(yaSeHizo, o),
    ...(await impedimentosDeLaCaja(tx, yaSeHizo, o, dinero)),
    ...delDinero.impedimentos,
  ];
  const codigo = createHash('sha256')
    .update(JSON.stringify([3, contexto.conservar, losNombrados(o), avisosPedidos(o), yaSeHizo, o.otraVez, marcas, porVer, folio('pago'), folio('devolucion'), Number(arranque.suma)]))
    .digest('hex')
    .slice(0, 12);
  return {
    contexto,
    seco: {
      codigo: impedimentos.length > 0 ? null : codigo,
      impedimentos,
      tablas: conteos,
      clasesPorVer: porVer,
      folios: { pago: folio('pago'), devolucion: folio('devolucion') },
      arranqueCents: Number(arranque.suma),
      conservadas: cuentas.ids.length,
      soloLectura: modo.v === 'on',
      pagos: consultas.pagos.map((c) => ({ id: c.pago.id, sePuede: c.respuesta.sePuede })),
      yaSeHizo,
      dinero: dinero.map(({ forma, cents, pagos }) => ({ forma, cents, pagos })),
      altas: altas.map((a) => diaYHora(a.en)),
      avisosDePrueba: Number(pruebas.n),
      avisosDelPago: delDinero.avisosDelPago,
      avisosNombrados: delDinero.avisosNombrados,
      marcasDeMuestra: await lasMarcasDeMuestra(tx),
    },
  };
}

/** El seco: solo lee, en una transacción de solo lectura (la base misma no dejaría escribir). */
export async function verSeco(db: Db, o: Opciones, ahora: Date, consultar: ConsultarPagos, consultarAvisos: ConsultarAvisos = nadiePregunta): Promise<Seco> {
  const consultas = await consultarNombrados(db, o, consultar, consultarAvisos);
  return db.transaction(async (tx) => (await leer(tx, o, ahora, consultas)).seco, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

/**
 * La limpieza, en una sola transacción: aparta las tablas (la app puede leer, y lo que quiera escribir espera), vuelve a leer
 * y a sacar el código, borra, y comprueba antes de confirmar. Si algo no cuadra lanza, y no cambia nada. Devuelve cómo quedó.
 */
export async function aplicarLimpieza(db: Db, o: Opciones, codigo: string, ahora: Date, consultar: ConsultarPagos, consultarAvisos: ConsultarAvisos = nadiePregunta): Promise<Seco> {
  const consultas = await consultarNombrados(db, o, consultar, consultarAvisos);
  return db.transaction(
    async (tx) => {
      await tx.execute(sql`set local lock_timeout = '15s'`);
      // Si la computadora se duerme o se cae la red con las tablas apartadas, la base la suelta sola: sin esto, nadie podría
      // reservar ni pagar hasta que alguien matara la conexión. Solo valen en esta transacción.
      await tx.execute(sql`set local idle_in_transaction_session_timeout = '60s'`);
      await tx.execute(sql`set local statement_timeout = '60s'`);
      // Antes de la primera lectura: con «repeatable read», lo que se ve queda fijo desde ella (Postgres, LOCK TABLE).
      for (const tabla of [...SE_BORRAN.map((t) => t.tabla), 'folio_counter', ...ACUITY]) await tx.execute(sql`lock table ${sql.identifier(tabla)} in share row exclusive mode`);
      const { seco: antes, contexto } = await leer(tx, o, ahora, consultas);
      if (antes.impedimentos.length > 0) throw new ErrorLimpieza([...antes.impedimentos, 'No se cambió nada.']);
      if (antes.codigo !== codigo) {
        throw new ErrorLimpieza(['Ese código no es el de ahora: algo cambió desde el seco (o se copió mal). Corre otra vez el seco, revísalo y usa su código.', 'No se cambió nada.']);
      }

      await sinCandados(tx, CANDADOS, async () => {
        for (const t of SE_BORRAN) await tx.execute(sql`delete from ${sql.identifier(t.tabla)} where ${t.seVa?.(contexto) ?? sql`true`}`);
        // Solo quedan los renglones del corte de arranque: se quedan, pero lo que traían era de ventas de prueba que ya no están.
        await tx.execute(sql`update cash_cut_line set expected_cents = 0, counted_cents = 0, difference_cents = 0`);
        await tx.execute(sql`update folio_counter set next_number = 1`);
      });
      // En las cuentas que se quedan, lo que salía de sus clases de prueba (la meta ya celebrada y el aviso de «sin clases»).
      await tx.execute(sql`update student set celebrated_goal = 0, no_classes_notice_at = null`);

      const { seco: despues } = await leer(tx, { ...o, pagosDePrueba: [], avisosDePrueba: [], otraVez: false }, ahora, SIN_CONSULTAS);
      const mal = [
        ...despues.impedimentos,
        ...despues.tablas.flatMap((d) => {
          const a = antes.tablas.find((x) => x.tabla === d.tabla)!;
          return [d.van > 0 ? `${d.nombre}: todavía hay ${d.van} que debían irse.` : '', d.quedan !== a.quedan ? `${d.nombre}: debían quedar ${a.quedan} y quedaron ${d.quedan}.` : ''].filter(Boolean);
        }),
        despues.folios.pago !== 1 || despues.folios.devolucion !== 1 ? 'Los folios no quedaron en 1.' : '',
        despues.arranqueCents !== 0 ? 'El corte de arranque no quedó en ceros.' : '',
        JSON.stringify(despues.clasesPorVer) !== JSON.stringify(antes.clasesPorVer) ? 'Las clases futuras cambiaron.' : '',
      ].filter(Boolean);
      if (mal.length > 0) throw new ErrorLimpieza(['La comprobación final no cuadró:', ...mal, 'Se deshizo todo: no se cambió nada.']);
      await writeState(tx, 'apertura.base_limpia', { en: ahora.toISOString(), codigo });
      return despues;
    },
    { isolationLevel: 'repeatable read' },
  );
}
