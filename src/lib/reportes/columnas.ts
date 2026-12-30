import type { BookingRules } from '@/lib/booking/rules';
import { dayMonth } from '@/lib/booking/time';
import { DIAS_TITULO } from '@/lib/fechas-es';
import { plural } from '@/lib/text';
import type { RenglonAlumna } from './alumnas';
import { ocupacion, type ReporteClases } from './clases';
import type { RenglonMuestra, RenglonRenovacion } from './paquetes';
import type { Periodo } from './periodo';

/*
 * Lo que sale en el Excel (spec de reportes, §10.1 y §10.2): la única lista de hojas y columnas, y qué columnas de la base
 * pueden salir. Nunca se vuelca una fila entera: lo que no está nombrado aquí no sale. Nada de dinero ni de salud.
 */

/**
 * Cómo va cada celda. `dia`: 'AAAA-MM-DD'. `hora`: 'HH:MM' de Cancún. `diaHora`: un instante, que sale a la hora de Cancún.
 * `porcentaje`: 76 es 76 %. `numero` también acepta un texto («Ilimitado»).
 */
export type Tipo = 'texto' | 'numero' | 'porcentaje' | 'dia' | 'hora' | 'diaHora';
export type Valor = string | number | Date | null;
export type Columna<R> = { titulo: string; tipo: Tipo; ancho: number; valor: (r: R) => Valor };
export type DefHoja<R> = { nombre: string; columnas: Columna<R>[] };

const ILIMITADO = 'Ilimitado';
const siNo = (v: boolean) => (v ? 'Sí' : 'No');
const col = <R>(titulo: string, tipo: Tipo, ancho: number, valor: (r: R) => Valor): Columna<R> => ({ titulo, tipo, ancho, valor });

// ——— Clases ———

type PorHora = ReporteClases['porHora'][number];
type PorCoach = ReporteClases['porCoach'][number];
type Repite = ReporteClases['quienRepite'][number];

export const POR_HORA: DefHoja<PorHora> = {
  nombre: 'Por día y hora',
  columnas: [
    col('Día', 'texto', 12, (r) => DIAS_TITULO[r.diaSemana]),
    col('Hora', 'hora', 11, (r) => r.hora),
    col('Clases', 'numero', 9, (r) => r.clases),
    col('Vinieron', 'numero', 10, (r) => r.vinieron),
    col('Lugares', 'numero', 10, (r) => r.lugares),
    col('Ocupación', 'porcentaje', 11, (r) => ocupacion(r).pct),
    col('Faltaron', 'numero', 10, (r) => r.faltaron),
  ],
};
export const POR_COACH: DefHoja<PorCoach> = {
  nombre: 'Por coach',
  columnas: [
    col('Coach', 'texto', 28, (r) => r.nombreCompleto),
    col('Clases', 'numero', 9, (r) => r.clases),
    col('Vinieron', 'numero', 10, (r) => r.vinieron),
    col('Lugares', 'numero', 10, (r) => r.lugares),
    col('Ocupación', 'porcentaje', 11, (r) => ocupacion(r).pct),
    col('Faltaron', 'numero', 10, (r) => r.faltaron),
  ],
};
export const QUIEN_REPITE: DefHoja<Repite> = {
  nombre: 'Quién repite',
  columnas: [
    col('Nombre', 'texto', 28, (r) => r.nombre),
    col('Faltas', 'numero', 9, (r) => r.faltas),
    col('Cancelaciones tarde', 'numero', 20, (r) => r.tarde),
  ],
};

// ——— Alumnas ———

/** Los tres grupos llevan lo mismo; solo cambia qué día es `desde`. */
const grupo = (nombre: string, desde: string, ancho = 13): DefHoja<RenglonAlumna> => ({
  nombre,
  columnas: [
    col('Nombre', 'texto', 28, (r) => r.nombre),
    col('Celular', 'texto', 19, (r) => r.telefono),
    col(desde, 'dia', ancho, (r) => r.desde),
    col('Paquete', 'texto', 20, (r) => r.paquete),
    col('Le quedan', 'numero', 11, (r) => r.leQuedan ?? ILIMITADO),
  ],
});
export const SIN_VENIR = grupo('Sin venir', 'Sin venir desde', 16);
export const NO_HAN_VUELTO = grupo('No han vuelto', 'Se le acabó');
export const VENCEN_PRONTO = grupo('Vencen pronto', 'Vence');

// ——— Paquetes ———

const RESULTADO: Record<RenglonRenovacion['resultado'] | RenglonMuestra['resultado'], string> = {
  renovo: 'Renovó',
  no_renovo: 'No renovó',
  compro: 'Compró',
  no_compro: 'No compró',
  a_tiempo: 'Todavía a tiempo',
};

export const RENOVACION: DefHoja<RenglonRenovacion> = {
  nombre: 'Renovación',
  columnas: [
    col('Nombre', 'texto', 28, (r) => r.nombre),
    col('Celular', 'texto', 19, (r) => r.telefono),
    col('Paquete', 'texto', 20, (r) => r.paquete),
    col('Se le acabó', 'dia', 13, (r) => r.fin),
    col('Resultado', 'texto', 17, (r) => RESULTADO[r.resultado]),
    col('Renovó con', 'texto', 20, (r) => r.renovadoPor),
  ],
};
export const MUESTRA: DefHoja<RenglonMuestra> = {
  nombre: 'Muestra a paquete',
  columnas: [
    col('Nombre', 'texto', 28, (r) => r.nombre),
    col('Celular', 'texto', 19, (r) => r.telefono),
    col('Clase muestra', 'dia', 14, (r) => r.dia),
    col('Resultado', 'texto', 17, (r) => RESULTADO[r.resultado]),
  ],
};

// ——— Bajar todo ———

/** `cumple`: 'MM-DD'; el año no sale de la base. Desactivada: `celular`, `correo`, `cumple` y `desde` van null desde la consulta. */
export type FilaAlumna = {
  id: string; nombre: string; apellido: string; celular: string | null; correo: string | null; cumple: string | null; desde: string | null; activa: boolean;
};
export type FilaPaquete = {
  id: string; alumnaId: string; alumna: string; paquete: string; clases: number | null; quedan: number; empieza: string; vence: string;
  origen: string; conVenta: boolean; cortesia: boolean; deAcuity: boolean; anulado: boolean;
};
export type FilaClase = {
  id: string; dia: string; hora: string; duracion: number; coach: string; cancelada: boolean; cerrada: boolean; lugares: number | null;
  vinieron: number; faltaron: number; cancelaronTarde: number;
};
export type FilaReserva = {
  id: string; claseId: string; dia: string; hora: string; coach: string; alumnaId: string; alumna: string; reformer: number; paqueteId: string;
  estado: string; marcada: boolean; hecha: Date; cancelada: Date | null;
};

/** Un paquete sin venta que vino de Acuity cuenta como comprado (§7.2). */
function comoLlego(p: FilaPaquete): string {
  if (p.origen === 'regalo') return 'Regalo';
  if (p.conVenta) return p.cortesia ? 'Cortesía' : 'Compra';
  return p.deAcuity ? 'Compra' : 'Lo dio el estudio';
}

/** Una clase que ya empezó y el reloj todavía no cierra sigue «Por venir»: su cupo aún no se guarda. */
const estadoDeClase = (c: FilaClase) => (c.cancelada ? 'Cancelada' : c.cerrada ? 'Dada' : 'Por venir');

const ESTADO_RESERVA: Record<string, string> = { reservada: 'Reservada', falta: 'Faltó', cancelada: 'Cancelada', cancelada_tarde: 'Cancelada tarde' };
const estadoDeReserva = (r: FilaReserva) => (r.estado === 'tomada' ? (r.marcada ? 'Vino' : 'Sin marcar') : ESTADO_RESERVA[r.estado]);

const CLAVE = 38;

export const ALUMNAS: DefHoja<FilaAlumna> = {
  nombre: 'Alumnas',
  columnas: [
    col('Clave', 'texto', CLAVE, (r) => r.id),
    col('Nombre', 'texto', 20, (r) => r.nombre),
    col('Apellido', 'texto', 20, (r) => r.apellido),
    col('Celular', 'texto', 19, (r) => r.celular),
    col('Correo', 'texto', 30, (r) => r.correo),
    // Texto y no fecha: una celda de fecha guardaría un año por dentro.
    col('Cumpleaños', 'texto', 12, (r) => r.cumple && dayMonth(`2000-${r.cumple}`)),
    col('Alumna desde', 'dia', 14, (r) => r.desde),
    col('Cuenta activa', 'texto', 14, (r) => siNo(r.activa)),
  ],
};
export const PAQUETES: DefHoja<FilaPaquete> = {
  nombre: 'Paquetes',
  columnas: [
    col('Clave', 'texto', CLAVE, (r) => r.id),
    col('Clave de la alumna', 'texto', CLAVE, (r) => r.alumnaId),
    col('Nombre de la alumna', 'texto', 28, (r) => r.alumna),
    col('Paquete', 'texto', 20, (r) => r.paquete),
    col('Clases', 'numero', 10, (r) => r.clases ?? ILIMITADO),
    col('Le quedan', 'numero', 11, (r) => (r.clases === null ? ILIMITADO : r.quedan)),
    col('Empieza', 'dia', 13, (r) => r.empieza),
    col('Vence', 'dia', 13, (r) => r.vence),
    col('Cómo llegó', 'texto', 17, comoLlego),
    col('Anulado', 'texto', 10, (r) => siNo(r.anulado)),
  ],
};
export const CLASES: DefHoja<FilaClase> = {
  nombre: 'Clases',
  columnas: [
    col('Clave', 'texto', CLAVE, (r) => r.id),
    col('Fecha', 'dia', 13, (r) => r.dia),
    col('Hora', 'hora', 11, (r) => r.hora),
    col('Duración', 'numero', 10, (r) => r.duracion),
    col('Coach', 'texto', 28, (r) => r.coach),
    col('Estado', 'texto', 12, estadoDeClase),
    col('Lugares', 'numero', 10, (r) => r.lugares),
    col('Vinieron', 'numero', 10, (r) => r.vinieron),
    col('Faltaron', 'numero', 10, (r) => r.faltaron),
    col('Cancelaron tarde', 'numero', 17, (r) => r.cancelaronTarde),
  ],
};
export const RESERVAS: DefHoja<FilaReserva> = {
  nombre: 'Reservas',
  columnas: [
    col('Clave', 'texto', CLAVE, (r) => r.id),
    col('Clave de la clase', 'texto', CLAVE, (r) => r.claseId),
    col('Fecha', 'dia', 13, (r) => r.dia),
    col('Hora', 'hora', 11, (r) => r.hora),
    col('Coach', 'texto', 28, (r) => r.coach),
    col('Clave de la alumna', 'texto', CLAVE, (r) => r.alumnaId),
    col('Nombre de la alumna', 'texto', 28, (r) => r.alumna),
    col('Reformer', 'numero', 10, (r) => r.reformer),
    col('Clave del paquete', 'texto', CLAVE, (r) => r.paqueteId),
    col('Estado', 'texto', 16, estadoDeReserva),
    col('Cuándo se hizo', 'diaHora', 21, (r) => r.hecha),
    col('Cuándo se canceló', 'diaHora', 21, (r) => r.cancelada),
  ],
};

// ——— Notas ———

export type Nota = [string, string | Date];
export const NOTAS = 'Notas';

const conAno = (dia: string) => `${dayMonth(dia)} ${dia.slice(0, 4)}`;
const notaPeriodo = (p: Periodo): Nota => [
  'Periodo',
  `${p.desde === p.hasta ? conAno(p.desde) : `Del ${conAno(p.desde)} al ${conAno(p.hasta)}`}${p.enCurso ? '. Va en curso: llega hasta hoy' : ''}`,
];
const seBajo = (now: Date): Nota => ['Se bajó', now];
const FALTARON: Nota = ['Faltaron', 'Cuenta aunque después se le haya devuelto la clase.'];
const NO_VINO_MARCADA = 'Incluye a quien nadie marcó.';

export const notasClases = (r: ReporteClases, p: Periodo, now: Date): Nota[] => [
  seBajo(now),
  notaPeriodo(p),
  ['Clases', 'Las que se dieron, también las que no tuvieron ninguna reserva.'],
  ['Vinieron', NO_VINO_MARCADA],
  ...(r.total.sinMarcar > 0
    ? [['Sin marcar', `En ${plural(r.total.sinMarcar, 'lugar', 'lugares')} nadie marcó si llegó; ${r.total.sinMarcar === 1 ? 'cuenta como que vino' : 'cuentan como que vinieron'}.`] satisfies Nota]
    : []),
  ['Lugares', `Cuántos lugares tuvieron esas clases.${r.aproximadas > 0 ? ' En alguna es aproximado: se calculó después, no al terminar.' : ''}`],
  ['Ocupación', 'Vinieron ÷ lugares.'],
  FALTARON,
  ['Quién repite', 'Alumnas con cuenta activa con 2 o más faltas o cancelaciones tarde en el periodo. Cada clase cuenta una sola vez: si canceló tarde y luego faltó a la misma, es una falta; si al final vino, no cuenta.'],
  ['Canceladas por el estudio', r.canceladasPorEstudio === 0 ? 'Ninguna.' : `${r.canceladasPorEstudio}. No ${r.canceladasPorEstudio === 1 ? 'cuenta' : 'cuentan'} en lo demás.`],
];

export const notasAlumnas = (r: Pick<BookingRules, 'sinVenirDias' | 'renuevaDias' | 'venceAvisoDias'>, now: Date): Nota[] => [
  seBajo(now),
  ['Periodo', 'No lleva: siempre es de hoy.'],
  ['Quiénes salen', 'Solo cuentas activas.'],
  ['Sin venir', `Tienen clases y llevan ${r.sinVenirDias} días o más sin venir.`],
  ['No han vuelto', `Tuvieron paquete, se les acabó hace ${r.renuevaDias} días o más y no tienen otro. Quien solo tuvo clases sueltas no entra.`],
  ['Vencen pronto', `Lo que les queda vence en ${plural(r.venceAvisoDias, 'día', 'días')} o menos.`],
];

export const notasPaquetes = (r: Pick<BookingRules, 'renuevaDias' | 'nuevaDias'>, p: Periodo, now: Date): Nota[] => [
  seBajo(now),
  notaPeriodo(p),
  ['Renovación', 'Los paquetes que se acabaron en el periodo. No entran la muestra, la clase suelta, las cortesías ni los anulados.'],
  ['Renovó', `Compró otro paquete a más tardar ${r.renuevaDias} días después de que se le acabó, o antes de que se acabara. La clase suelta también vale.`],
  ['Paquetes, no alumnas', 'Quien acabó dos en el periodo cuenta dos veces.'],
  ['Muestra a paquete', `Las que tomaron su clase muestra en el periodo. Compró: a más tardar ${plural(r.nuevaDias, 'día', 'días')} después de esa clase, o antes de tomarla. La clase suelta también vale; la cortesía, no.`],
  ['Todavía a tiempo', 'No ha comprado otro y no ha pasado el plazo.'],
  ['Cuenta desactivada', 'Va sin celular.'],
];

export const notasTodo = (now: Date): Nota[] => [
  seBajo(now),
  ['Periodo', 'No lleva: es todo lo guardado hasta ese momento, también lo que está por venir.'],
  ['Cuenta desactivada', 'Lleva solo su clave, su nombre y su estado.'],
  ['Cumpleaños', 'Día y mes, sin el año.'],
  ['Le quedan', 'Sin contar las que ya reservó. Si el paquete ya venció, son las que no usó.'],
  ['Duración', 'En minutos.'],
  ['Lugares', 'Se guardan cuando termina la clase: las que están por venir y las canceladas van sin lugares.'],
  ['Canceladas', 'La hoja Clases incluye como «Cancelada» las horas que quitó un horario nuevo. El reporte de Clases no las cuenta.'],
  ['Vinieron', NO_VINO_MARCADA],
  FALTARON,
  ['Sin marcar', 'Nadie marcó si llegó; cuenta como que vino.'],
  ['Hora', 'Todas las horas son de Cancún.'],
];

// ——— Qué puede salir de la base ———

/**
 * Cada columna de las tablas que se leen para el Excel, también las que leen las cuentas de los reportes. `permitida`: sale
 * en una hoja, o de ella sale lo que se escribe (el estado, el saldo, los lugares). `prohibida`: su valor no sale en ningún
 * archivo (§10.2). Una columna nueva rompe la prueba hasta que alguien la ponga aquí; con duda, `prohibida`.
 */
export const CLASIFICACION: Record<string, Record<string, 'permitida' | 'prohibida'>> = {
  student: {
    id: 'permitida', name: 'permitida', last_name: 'permitida', email: 'permitida', phone: 'permitida', member_since: 'permitida', active: 'permitida',
    // Solo el día y el mes: el año no sale nunca.
    birth_date: 'permitida',
    email_verified: 'prohibida', image: 'prohibida', terms_accepted_at: 'prohibida', terms_version: 'prohibida', health_asked_at: 'prohibida',
    no_classes_notice_at: 'prohibida', password_offered_at: 'prohibida', emergency_name: 'prohibida', emergency_phone: 'prohibida', schedule_view: 'prohibida',
    celebrated_goal: 'prohibida', created_at: 'prohibida', updated_at: 'prohibida',
  },
  student_package: {
    id: 'permitida', student_id: 'permitida', name: 'permitida', classes: 'permitida', starts_on: 'permitida', expires_on: 'permitida', origin: 'permitida', voided_at: 'permitida',
    type_id: 'prohibida', validity_days: 'prohibida', follows_id: 'prohibida', created_by: 'prohibida', created_at: 'prohibida', voided_by: 'prohibida', void_reason: 'prohibida',
  },
  class_session: {
    id: 'permitida', local_date: 'permitida', starts_at: 'permitida', duration_minutes: 'permitida', coach_id: 'permitida', status: 'permitida', closed_at: 'permitida',
    cupo: 'permitida', cupo_aproximado: 'permitida',
    slot_id: 'prohibida', cancelled_at: 'prohibida', cancel_reason: 'prohibida', staff_note: 'prohibida', staff_note_at: 'prohibida', staff_note_by: 'prohibida',
    moved_at: 'prohibida', moved_from: 'prohibida', extra: 'prohibida', ajustada_at: 'prohibida', cancelled_by: 'prohibida', cancel_origen: 'prohibida',
    aviso_coach_at: 'prohibida', abierta_sola_at: 'prohibida', abierta_sola_por: 'prohibida', coach_titular_id: 'prohibida', created_at: 'prohibida',
  },
  booking: {
    id: 'permitida', student_id: 'permitida', class_id: 'permitida', reformer_id: 'permitida', package_id: 'permitida', status: 'permitida', cancelled_at: 'permitida',
    attendance: 'permitida', created_at: 'permitida',
    attendance_at: 'prohibida', attendance_by: 'prohibida', updated_at: 'prohibida',
  },
  reformer: { id: 'permitida', number: 'permitida', in_use: 'permitida', label: 'prohibida', created_at: 'prohibida' },
  team_member: {
    id: 'permitida', name: 'permitida',
    role: 'prohibida', certification: 'prohibida', bio: 'prohibida', kind: 'prohibida', photo_id: 'prohibida', sort_order: 'prohibida', visible: 'prohibida',
    removed_at: 'prohibida', user_id: 'prohibida', version: 'prohibida', created_at: 'prohibida', updated_at: 'prohibida',
  },
  credit_movement: {
    // `created_at`: el día en que se acabó un paquete puede ser el de un ajuste (§7.1).
    package_id: 'permitida', delta: 'permitida', created_at: 'permitida',
    id: 'prohibida', student_id: 'prohibida', reason: 'prohibida', booking_id: 'prohibida', actor_kind: 'prohibida', actor_id: 'prohibida', note: 'prohibida',
  },
  sale_line: {
    package_id: 'permitida', cortesia: 'permitida',
    id: 'prohibida', sale_id: 'prohibida', position: 'prohibida', kind: 'prohibida', package_type_id: 'prohibida', name: 'prohibida', classes: 'prohibida',
    validity_days: 'prohibida', is_trial: 'prohibida', list_price_cents: 'prohibida', discount_cents: 'prohibida', total_cents: 'prohibida', delivery_issue: 'prohibida',
  },
  acuity_import_package: {
    package_id: 'permitida',
    run_id: 'prohibida', code: 'prohibida', product: 'prohibida', remaining: 'prohibida', bookings_from_cut: 'prohibida', expected_balance: 'prohibida', acuity_expires_on: 'prohibida',
  },
  // De aquí para abajo, solo para las cuentas de los reportes.
  freeze_request: {
    // «Sin venir» desde puede ser el fin de su pausa. El motivo, nunca.
    to_date: 'permitida',
    id: 'prohibida', package_id: 'prohibida', student_id: 'prohibida', from_date: 'prohibida', reason: 'prohibida', reason_note: 'prohibida', status: 'prohibida',
    team_note: 'prohibida', decided_by: 'prohibida', decided_at: 'prohibida', seen_at: 'prohibida', lifted_at: 'prohibida', created_at: 'prohibida',
  },
  package_adjustment: {
    id: 'prohibida', orden: 'prohibida', student_id: 'prohibida', package_id: 'prohibida', kind: 'prohibida', booking_id: 'prohibida', reason: 'prohibida',
    classes_delta: 'prohibida', vencidas_quitadas: 'prohibida', expires_before: 'prohibida', expires_after: 'prohibida', movimientos_despues: 'prohibida',
    fila_movida: 'prohibida', created_by: 'prohibida', created_at: 'prohibida', undone_at: 'prohibida', undone_by: 'prohibida',
  },
  package_type: {
    id: 'prohibida', key: 'prohibida', name: 'prohibida', subtitle: 'prohibida', price_cents: 'prohibida', classes: 'prohibida', validity_days: 'prohibida', is_trial: 'prohibida',
    recommended: 'prohibida', sort_order: 'prohibida', visible: 'prohibida', created_at: 'prohibida', updated_at: 'prohibida',
  },
  sale: {
    id: 'prohibida', student_id: 'prohibida', buyer_name: 'prohibida', channel: 'prohibida', status: 'prohibida', list_total_cents: 'prohibida', discount_cents: 'prohibida',
    total_cents: 'prohibida', cortesia: 'prohibida', expires_at: 'prohibida', created_by: 'prohibida', created_at: 'prohibida', paid_at: 'prohibida', closed_at: 'prohibida',
    voided_at: 'prohibida', voided_by: 'prohibida', void_kind: 'prohibida', void_note: 'prohibida', replaced_by: 'prohibida', migrated: 'prohibida', class_id: 'prohibida',
    reformer_id: 'prohibida', terms_version: 'prohibida',
  },
  // `value`: solo los plazos en días que dicen las Notas.
  setting: { value: 'permitida', key: 'prohibida', version: 'prohibida', updated_by: 'prohibida', updated_at: 'prohibida' },
};
