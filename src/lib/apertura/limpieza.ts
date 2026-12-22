import { createHash } from 'node:crypto';
import { inArray, sql, type SQL } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { student } from '@/db/schema';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { coachShortName } from '@/lib/booking/coach-name';
import { readState, writeState } from '@/lib/system-state';
import { isUuid } from '@/lib/validation';
import { sinCandados, type Candado } from './candados';
import type { ConsultarPagos, PagoPorConsultar, RespuestaPago } from './consulta-conekta';

/**
 * La base limpia de antes de abrir (`pnpm base:limpia`, decidido por el usuario el 2026-12-22): se van las alumnas de prueba
 * con todo lo suyo, el dinero de prueba y las clases pasadas; se queda lo del estudio. Es para una sola vez, el 28, antes
 * de Acuity y de cobrar de verdad: con una corrida de Acuity o un cobro real que no se haya nombrado, se niega. Al aplicar deja
 * una marca (`apertura.base_limpia`): si después entró alguien, repetirla se niega sin `otraVez`.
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
  { tabla: 'system_state', nombre: 'Estado del sistema', que: 'queda' },
  // Con algo en la primera, la limpieza se niega: las cuatro están vacías cuando corre.
  { tabla: 'acuity_import_run', nombre: 'Corridas de Acuity', que: 'queda' },
  { tabla: 'acuity_import_student', nombre: 'Alumnas de Acuity', que: 'queda' },
  { tabla: 'acuity_import_package', nombre: 'Paquetes de Acuity', que: 'queda' },
  { tabla: 'acuity_import_booking', nombre: 'Reservas de Acuity', que: 'queda' },
];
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
  /** Clases futuras canceladas, movidas, con otra coach o fuera del horario: se quedan así; el usuario las revisa. */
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
};
export type YaSeHizo = { en: string | null; alumnas: number; ventas: number; reservas: number; paquetes: number };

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

type ClasePorVer = { starts_at: string | Date; status: string; moved_from: string | Date | null; extra: boolean; coach: string; de_siempre: string | null };

async function clasesPorVer(tx: Tx, c: Contexto): Promise<string[]> {
  const clases = await filas<ClasePorVer>(tx, sql`
    select c.starts_at, c.status, case when c.moved_at is not null then coalesce(c.moved_from, c.starts_at) end as moved_from, c.extra, m.name as coach,
           case when s.coach_id <> c.coach_id then sm.name end as de_siempre
      from class_session c
      join team_member m on m.id = c.coach_id
      left join schedule_slot s on s.id = c.slot_id
      left join team_member sm on sm.id = s.coach_id
     where not (${claseQueSeVa(c)}) and (c.status = 'cancelada' or c.moved_at is not null or c.extra or s.coach_id <> c.coach_id)
     order by c.starts_at, c.id`);
  const hora = (v: string | Date) => timeLabel(studioTime(new Date(v)));
  return clases.map((k) => {
    const que = [
      k.status === 'cancelada' ? 'cancelada' : '',
      k.moved_from ? `movida (era a las ${hora(k.moved_from)})` : '',
      k.de_siempre ? `con otra coach (en el horario es ${coachShortName(k.de_siempre)})` : '',
      k.extra ? 'extra, fuera del horario' : '',
    ].filter(Boolean);
    return `${dayLabelShort(studioDate(new Date(k.starts_at)))}, ${hora(k.starts_at)} · ${coachShortName(k.coach)} · ${que.join(', ')}`;
  });
}

type PagoReal = { id: string; provider: string; provider_ref: string | null; amount_cents: number; status: string };
const pagosReales = (tx: Tx) => filas<PagoReal>(tx, sql`select id, provider, provider_ref, amount_cents, status from payment where provider is not null and provider <> 'simulado' order by created_at, id`);
const losNombrados = (o: Opciones) => [...new Set(o.pagosDePrueba.map((x) => x.trim().toLowerCase()))].sort();
const paraConsultar = (p: PagoReal): PagoPorConsultar => ({ id: p.id, provider: p.provider, providerRef: p.provider_ref, amountCents: Number(p.amount_cents), status: p.status });

/** Lo que contestó la pasarela, junto con el pago por el que se preguntó: si cambió mientras tanto, no vale. */
type Consulta = { pago: PagoPorConsultar; respuesta: RespuestaPago };

/** Pregunta a la pasarela por los pagos nombrados, **fuera** de toda transacción. Los que no son pagos reales no se preguntan. */
async function consultarNombrados(db: Db, o: Opciones, consultar: ConsultarPagos): Promise<Consulta[]> {
  const ids = losNombrados(o).filter((id) => isUuid(id));
  if (ids.length === 0) return [];
  const pagos = (await db.transaction((tx) => pagosReales(tx), { accessMode: 'read only' })).filter((p) => ids.includes(p.id)).map(paraConsultar);
  if (pagos.length === 0) return [];
  const respuestas = await consultar(pagos);
  return pagos.map((pago, i) => ({ pago, respuesta: respuestas[i] ?? { sePuede: null, motivo: 'No hubo respuesta por ese pago.' } }));
}

/** Los seguros del dinero y de Acuity. */
async function impedimentosDe(tx: Tx, o: Opciones, consultas: readonly Consulta[]): Promise<string[]> {
  const out: string[] = [];
  for (const tabla of ACUITY) {
    const [{ n }] = await filas<{ n: number }>(tx, sql`select count(*)::int as n from ${sql.identifier(tabla)}`);
    if (Number(n) > 0) {
      out.push('Ya se trajo Acuity a esta base: hay alumnas de verdad y la limpieza no se puede usar.');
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
  for (const id of nombrados) {
    const p = reales.find((x) => x.id === id);
    // Lo que no es un id no se repite: podría ser un correo mal puesto.
    if (!p) {
      out.push(`${isUuid(id) ? `${id}: ese` : 'Un'} --pago-de-prueba no es un pago en línea real de esta base: revisa el id.`);
      continue;
    }
    const c = consultas.find((x) => x.pago.id === id);
    if (!c || JSON.stringify(c.pago) !== JSON.stringify(paraConsultar(p))) out.push(`${id}: cambió mientras se preguntaba a Conekta. Vuelve a intentarlo.`);
    else if (c.respuesta.sePuede === null) out.push(`${id}: no se puede borrar. ${c.respuesta.motivo}`);
    else if (c.respuesta.sePuede === 'nunca_cobrado' && p.status === 'pagado') out.push(`${id}: aquí está pagado y Conekta dice que nunca se cobró. No cuadra: revísalo en el panel de Conekta.`);
  }
  // Un aviso real de dinero que no quedó ligado a un pago nombrado (sin aplicar, o de un cobro que aquí no existe). Los de
  // tipo `otro` (orden creada, prueba del webhook) no dicen que haya dinero.
  const [{ n: avisos }] = await filas<{ n: number }>(tx, sql`select count(*)::int as n from gateway_event where provider <> 'simulado' and type <> 'otro' and (payment_id is null${nombrados.length > 0 ? sql` or payment_id::text not in (${sql.join(nombrados.map((x) => sql`${x}`), sql`, `)})` : sql` or true`})`);
  if (Number(avisos) > 0) out.push(`Hay ${avisos} ${Number(avisos) === 1 ? 'aviso de dinero' : 'avisos de dinero'} de Conekta que no ${Number(avisos) === 1 ? 'es' : 'son'} de un pago nombrado: revísalos en «Por revisar» y en el panel de Conekta.`);
  return out;
}

/** «2 alumnas, 1 venta, 0 reservas, 1 paquete». */
export function loNuevo(y: YaSeHizo): string {
  const de = (n: number, una: string) => `${n} ${una}${n === 1 ? '' : 's'}`;
  return [de(y.alumnas, 'alumna'), de(y.ventas, 'venta'), de(y.reservas, 'reserva'), de(y.paquetes, 'paquete')].join(', ');
}

/**
 * ¿Ya se hizo antes? La primera vez dejó vacías las ventas, las reservas y los paquetes, y solo las alumnas de `--conservar`:
 * todo lo que hoy se iría de ahí es de alguien que entró después, o una cuenta que se había conservado. Se cuenta así, y no
 * por fecha, para que una hora corrida no esconda a nadie. Una compra nueva de una cuenta conservada también cuenta.
 */
async function siYaSeHizo(tx: Tx, conteos: readonly Conteo[]): Promise<YaSeHizo | null> {
  const marca = await readState<unknown>(tx, 'apertura.base_limpia');
  if (marca === null) return null;
  const en = (marca as { en?: unknown }).en;
  const van = (tabla: string) => conteos.find((c) => c.tabla === tabla)?.van ?? 0;
  return { en: typeof en === 'string' && !Number.isNaN(Date.parse(en)) ? en : null, alumnas: van('student'), ventas: van('sale') + van('package_sale'), reservas: van('booking'), paquetes: van('student_package') };
}
function impedimentosDeOtraVez(y: YaSeHizo | null, o: Opciones): string[] {
  if (y === null) return o.otraVez ? ['--otra-vez no va la primera vez: esta base todavía no se ha limpiado.'] : [];
  if (o.otraVez || y.alumnas + y.ventas + y.reservas + y.paquetes === 0) return [];
  const cuando = y.en ? ` el ${dayLabelShort(studioDate(new Date(y.en)))}, ${timeLabel(studioTime(new Date(y.en)))}` : '';
  return [`La limpieza ya se hizo${cuando}, y ahora se borraría lo de después: ${loNuevo(y)}. Si son alumnas de verdad, no la corras. Si de veras hay que borrarlas, agrega --otra-vez.`];
}

const pesos = (cents: number) => `$${(Number(cents) / 100).toFixed(2)}`;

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

type Lectura = { seco: Seco; contexto: Contexto };

/** Lee todo en la transacción `tx`. La usan el seco y, otra vez, la limpieza antes de borrar. */
async function leer(tx: Tx, o: Opciones, ahora: Date, consultas: readonly Consulta[]): Promise<Lectura> {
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

  const impedimentos = [
    ...nuevas.map((n) => `La tabla ${n} es nueva y nadie ha dicho si se va o se queda: hay que clasificarla en src/lib/apertura/limpieza.ts.`),
    ...cuentas.faltan,
    ...impedimentosDeOtraVez(yaSeHizo, o),
    ...(await impedimentosDe(tx, o, consultas)),
  ];
  const codigo = createHash('sha256')
    .update(JSON.stringify([2, contexto.conservar, losNombrados(o), yaSeHizo, o.otraVez, marcas, porVer, folio('pago'), folio('devolucion'), Number(arranque.suma)]))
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
      pagos: consultas.map((c) => ({ id: c.pago.id, sePuede: c.respuesta.sePuede })),
      yaSeHizo,
    },
  };
}

/** El seco: solo lee, en una transacción de solo lectura (la base misma no dejaría escribir). */
export async function verSeco(db: Db, o: Opciones, ahora: Date, consultar: ConsultarPagos): Promise<Seco> {
  const consultas = await consultarNombrados(db, o, consultar);
  return db.transaction(async (tx) => (await leer(tx, o, ahora, consultas)).seco, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

/**
 * La limpieza, en una sola transacción: aparta las tablas (la app puede leer, y lo que quiera escribir espera), vuelve a leer
 * y a sacar el código, borra, y comprueba antes de confirmar. Si algo no cuadra lanza, y no cambia nada. Devuelve cómo quedó.
 */
export async function aplicarLimpieza(db: Db, o: Opciones, codigo: string, ahora: Date, consultar: ConsultarPagos): Promise<Seco> {
  const consultas = await consultarNombrados(db, o, consultar);
  return db.transaction(
    async (tx) => {
      await tx.execute(sql`set local lock_timeout = '15s'`);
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

      const { seco: despues } = await leer(tx, { ...o, pagosDePrueba: [], otraVez: false }, ahora, []);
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
