// El horario del estudio día por día. Lo usan el esquema (servidor) y la ventana de Datos del estudio (navegador).
// Lo que se guarda son renglones: el texto que se lee en la página y, junto, los días y las horas de donde salió
// (`semana` y `turnos`), que es lo que la web le da a Google. El texto siempre se arma aquí: no se escribe a mano.

/** "06:00" a "24:00" (medianoche solo como cierre). */
export type Turno = [abre: string, cierra: string];
/** De lunes (0) a domingo (6). Un día sin turnos está cerrado. */
export type Semana = Turno[][];
export type HourRow = { dias: string; horas: string; semana?: number[]; turnos?: Turno[] };

export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
export const DAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export const MAX_TURNOS = 2;
export const DEFAULT_TURNOS: Turno[] = [
  ['06:00', '11:00'],
  ['17:00', '22:00'],
];

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
export const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const timeOf = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Horas que existen, cada turno cierra después de abrir y no se enciman. */
export function validTurnos(v: unknown): v is Turno[] {
  if (!Array.isArray(v) || v.length > MAX_TURNOS) return false;
  let last = -1;
  for (const t of v) {
    if (!Array.isArray(t) || t.length !== 2 || !t.every((h) => typeof h === 'string' && TIME.test(h))) return false;
    const [a, b] = [minutesOf(t[0]), minutesOf(t[1])];
    if (a <= last || b <= a) return false;
    last = b;
  }
  return true;
}

const validDays = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && new Set(v).size === v.length && v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);

// ── De días y horas a texto ──────────────────────────────────

/** "6AM", "5:30PM", como se lee en la página. */
function webTime(t: string) {
  const min = minutesOf(t) % 1440;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'AM' : 'PM'}`;
}

/** "6:00 a. m.", como se lee en el panel. */
export function panelTime(t: string) {
  const min = minutesOf(t) % 1440;
  const h = Math.floor(min / 60);
  return `${h % 12 || 12}:${String(min % 60).padStart(2, '0')} ${h < 12 ? 'a.' : 'p.'} m.`;
}

export const hoursLabel = (turnos: Turno[]) => (turnos.length ? turnos.map(([a, b]) => `${webTime(a)} - ${webTime(b)}`).join(' · ') : 'Cerrado');

const join = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : (names[0] ?? ''));

/** "Lunes a Sábado", "Sábado y Domingo", "Lun, Mié y Vie", "Todos los Días". */
export function daysLabel(days: number[]) {
  if (days.length === 7) return 'Todos los Días';
  if (days.length < 3) return join(days.map((d) => DAYS[d]));
  if (days.every((d, i) => i === 0 || d === days[i - 1] + 1)) return `${DAYS[days[0]]} a ${DAYS[days[days.length - 1]]}`;
  return join(days.map((d) => DAYS_SHORT[d]));
}

/** "Jueves, Viernes y Sábado" (para los avisos: siempre completos). */
export const dayNames = (days: number[]) => join(days.map((d) => DAYS[d]));

export const sameTurnos = (a: Turno[], b: Turno[]) => JSON.stringify(a) === JSON.stringify(b);

/** Un renglón por cada grupo de días con las mismas horas, los cerrados al final. */
export function rowsFromWeek(week: Semana): Required<HourRow>[] {
  const groups: { days: number[]; turnos: Turno[] }[] = [];
  week.forEach((turnos, day) => {
    const g = groups.find((x) => sameTurnos(x.turnos, turnos));
    if (g) g.days.push(day);
    else groups.push({ days: [day], turnos });
  });
  groups.sort((a, b) => Number(a.turnos.length === 0) - Number(b.turnos.length === 0) || a.days[0] - b.days[0]);
  return groups.map(({ days, turnos }) => ({ dias: daysLabel(days), horas: hoursLabel(turnos), semana: days, turnos: turnos.map(([a, b]): Turno => [a, b]) }));
}

// ── De texto a días y horas (lo que se escribía a mano antes) ──

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const NAMES = DAYS.map(norm);
const SHORT = DAYS_SHORT.map(norm);
const dayIndex = (s: string) => {
  const i = NAMES.indexOf(s);
  return i >= 0 ? i : SHORT.indexOf(s);
};

function parseDays(text: string): number[] | null {
  const t = norm(text);
  if (t === 'todos los dias') return [0, 1, 2, 3, 4, 5, 6];
  const range = t.match(/^(\S+) a (\S+)$/);
  if (range) {
    const [a, b] = [dayIndex(range[1]), dayIndex(range[2])];
    return a >= 0 && b >= a ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : null;
  }
  const days = t.split(/, | y /).map(dayIndex);
  return validDays(days) ? [...days].sort((a, b) => a - b) : null;
}

function parseHours(text: string): Turno[] | null {
  if (/^cerrad[oa]\.?$/i.test(text.trim())) return [];
  const turnos = text.split('·').map((part): Turno | null => {
    const m = part.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*-\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (!m) return null;
    const at = (h: string, min = '0', ap: string) => (Number(h) < 1 || Number(h) > 12 || Number(min) > 59 ? NaN : ((Number(h) % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(min));
    const open = at(m[1], m[2], m[3]);
    const close = at(m[4], m[5], m[6]) || 1440;
    return Number.isNaN(open) || Number.isNaN(at(m[4], m[5], m[6])) ? null : [timeOf(open), timeOf(close)];
  });
  return turnos.every((t) => t !== null) && validTurnos(turnos) ? turnos : null;
}

/** La semana que dicen los renglones. `complete`: todos se entendieron y ningún día sale dos veces. */
export function readWeek(rows: unknown): { week: Semana; complete: boolean } {
  const week: (Turno[] | null)[] = Array(7).fill(null);
  const list = Array.isArray(rows) ? rows : [];
  let complete = list.length > 0;
  for (const r of list) {
    const o = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>;
    const structured = validDays(o.semana) && validTurnos(o.turnos);
    const days = structured ? (o.semana as number[]) : typeof o.dias === 'string' ? parseDays(o.dias) : null;
    const turnos = structured ? (o.turnos as Turno[]) : typeof o.horas === 'string' ? parseHours(o.horas) : null;
    if (!days || !turnos || days.some((d) => week[d])) {
      complete = false;
      continue;
    }
    for (const d of days) week[d] = turnos;
  }
  return { week: week.map((t) => (t ?? []).map(([a, b]): Turno => [a, b])), complete };
}

/**
 * Los renglones como se guardan. Si se entienden completos, el texto se arma de nuevo y llevan sus días y horas;
 * si no (uno viejo, escrito a mano de otra forma), se quedan como están, solo con su texto.
 */
export function normalizeRows(rows: unknown): unknown {
  if (!Array.isArray(rows)) return rows;
  const { week, complete } = readWeek(rows);
  if (complete) return rowsFromWeek(week);
  return rows.map((r) => (typeof r === 'object' && r !== null ? { dias: (r as HourRow).dias, horas: (r as HourRow).horas } : r));
}

// ── La ventana ───────────────────────────────────────────────

/** Los otros días que tenían las mismas horas que `day` antes de cambiarlo: salen ya marcados al copiar. */
export function daysLike(week: Semana, day: number, before: Turno[]): number[] {
  return week.flatMap((t, d) => (d !== day && sameTurnos(t, before) ? [d] : []));
}

/** Las horas que se pueden elegir para un lado de un turno: cada 30 minutos, sin encimarse con el otro turno. */
export function timeOptions(turnos: Turno[], i: number, side: 0 | 1): string[] {
  const prev = i > 0 ? minutesOf(turnos[i - 1][1]) : 4 * 60 + 30;
  const next = i + 1 < turnos.length ? minutesOf(turnos[i + 1][0]) : 24 * 60;
  const [open, close] = [minutesOf(turnos[i][0]), minutesOf(turnos[i][1])];
  const out: string[] = [];
  for (let m = 0; m < 24 * 60; m += 30) if (side === 0 ? m > prev && m < close : m > open && m < next) out.push(timeOf(m));
  // Una hora de antes que no cae en media hora (6:15) o medianoche se queda como opción.
  const now = turnos[i][side];
  if (!out.includes(now)) out.push(now);
  return out.sort();
}

/** Agrega un segundo turno después del primero (null si ya no cabe). */
export function addTurno(turnos: Turno[]): Turno[] | null {
  const last = turnos[turnos.length - 1];
  if (!last || turnos.length >= MAX_TURNOS) return null;
  const open = Math.ceil((minutesOf(last[1]) + 60) / 30) * 30;
  const close = Math.min(open + 120, 23 * 60 + 30);
  return close > open ? [...turnos, [timeOf(open), timeOf(close)]] : null;
}
