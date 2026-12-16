import { MESES } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';

/*
 * La fecha de nacimiento en tres campos (primera crítica de la alumna, PC1; aprobado: «tres campos, el mes se escribe o se
 * escoge»). Lo que cada campo deja escribir y lo que dice, sin pantalla: lo usan `CampoFecha` y su prueba. Se porta como
 * «el tecleo» de `mas-3e-l.js`: lo que no cabe no entra (y el campo se sacude), al completar pasa al siguiente y con «1» en
 * el mes espera (puede ser 1, 10, 11 o 12).
 */

/** «Enero»…«Diciembre». */
export const MESES_NOMBRE: string[] = MESES.map((m) => capitalizar(m));
export const ANIO_MIN = 1900;

export type Parte = 'dia' | 'mes' | 'anio';
/** Lo escrito. `mes`: el número ya escogido (0 si aún no); `mesTexto`: lo que se ve en su campo (el nombre, si ya escogió). */
export type PartesFecha = { dia: string; mes: number; mesTexto: string; anio: string };
export const FECHA_VACIA: PartesFecha = { dia: '', mes: 0, mesTexto: '', anio: '' };

const digitos = (v: string) => v.replace(/\D/g, '');
const sinAcentos = (v: string) => v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Cuántos días tiene el mes. Sin mes, 31; febrero sin año, 29 (puede ser bisiesto). */
export function diasDelMes(mes: number, anio = 0): number {
  if (!mes) return 31;
  if (mes === 2) return anio ? (anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0) ? 29 : 28) : 29;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** Los meses que pueden ser con lo escrito: «9» o «09» → 9; «1» → 1, 10, 11 y 12; «0» → del 1 al 9; «sep» → 9; vacío → los doce. */
export function mesesPosibles(texto: string): number[] {
  const q = sinAcentos(texto);
  const todos = MESES_NOMBRE.map((_, i) => i + 1);
  if (!q) return todos;
  if (/^\d+$/.test(q)) {
    if (q === '0') return [1, 2, 3, 4, 5, 6, 7, 8, 9];
    if (q === '1') return [1, 10, 11, 12];
    const n = Number(q);
    return n >= 1 && n <= 12 && q.length < 3 ? [n] : [];
  }
  return todos.filter((n) => sinAcentos(MESES_NOMBRE[n - 1]).startsWith(q));
}

export type TecleoMes = { acepta: false } | { acepta: true; mes: number; texto: string; lista: number[] | null };

/**
 * Lo que se escribió en el mes. Si ya es uno solo (un número, o tres letras o más), se escoge y se ve su nombre; si no, la
 * lista con los que pueden ser. Lo que no puede ser ningún mes no entra (`acepta: false`: el campo se queda como estaba).
 */
export function teclearMes(escrito: string): TecleoMes {
  const t = escrito.trim();
  if (!t) return { acepta: true, mes: 0, texto: '', lista: null };
  const ns = mesesPosibles(t);
  if (ns.length === 0) return { acepta: false };
  if (ns.length === 1 && (/^\d+$/.test(t) || t.length >= 3)) return { acepta: true, mes: ns[0], texto: MESES_NOMBRE[ns[0] - 1], lista: null };
  return { acepta: true, mes: 0, texto: escrito, lista: ns };
}

/** Al dejar el mes con algo escrito sin escoger: si solo puede ser uno, ese; «1» es enero. */
export function mesAlSalir(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  const ns = mesesPosibles(t);
  return ns.length === 1 || t === '1' ? ns[0] : null;
}

export type Tecleo = { valor: string; acepta: boolean };

/** El día: 1 a 31 y limitado al mes (y al año, si ya está). Pasa al mes con dos números o con uno de 4 a 9. */
export function teclearDia(escrito: string, mes: number, anio: string): Tecleo & { pasa: boolean } {
  const s = digitos(escrito).slice(0, 2);
  const tope = diasDelMes(mes, anio.length === 4 ? Number(anio) : 0);
  if (s === '00' || Number(s) > tope) return { valor: s.slice(0, 1), acepta: false, pasa: false };
  return { valor: s, acepta: true, pasa: s.length === 2 || Number(s) > 3 };
}

/** ¿Lo escrito puede llegar a ser un año de 1900 a `hasta`? */
export function prefijoDeAnio(s: string, hasta: number): boolean {
  if (!s) return true;
  for (let y = ANIO_MIN; y <= hasta; y++) if (String(y).startsWith(s)) return true;
  return false;
}

/** El año: se quitan los números del final que ya no pueden ser un año de 1900 a hoy. Con cuatro, está completo. */
export function teclearAnio(escrito: string, hasta: number): Tecleo & { completo: boolean } {
  const y0 = digitos(escrito).slice(0, 4);
  let y = y0;
  while (y && !prefijoDeAnio(y, hasta)) y = y.slice(0, -1);
  return { valor: y, acepta: y === y0, completo: y.length === 4 };
}

export type AvisoFecha = { campo: 'dia' | 'anio'; texto: string };

/** Lo que dice mientras escribe, sin esperar al botón: el día que no cabe en el mes, o una fecha que todavía no llega. */
export function avisoDeFecha(p: PartesFecha, hoy: string): AvisoFecha | null {
  const d = Number(p.dia) || 0;
  const a = p.anio.length === 4 ? Number(p.anio) : 0;
  const m = p.mes;
  if (d && m && d > diasDelMes(m, a)) return { campo: 'dia', texto: `${MESES_NOMBRE[m - 1]}${m === 2 && a ? ` de ${a}` : ''} tiene ${diasDelMes(m, a)} días.` };
  const [hy, hm, hd] = hoy.split('-').map(Number);
  if (a === hy && m && (m > hm || (m === hm && d > hd))) return { campo: 'anio', texto: 'Esa fecha todavía no llega.' };
  return null;
}

const FALTA: Record<Parte, string> = { dia: 'Falta el día.', mes: 'Falta el mes.', anio: 'Falta el año.' };

/**
 * Al tocar el botón: qué partes faltan y qué dice. Todas: «Escribe tu fecha de nacimiento.»; una: «Falta el día.» y sus
 * iguales. Dos: se marcan las dos y se dice la primera (respuesta del usuario al plan, 2026-12-15).
 */
export function faltaDeFecha(p: PartesFecha): { partes: Parte[]; texto: string } | null {
  const partes = (['dia', 'mes', 'anio'] as const).filter((k) => (k === 'dia' ? !(Number(p.dia) >= 1) : k === 'mes' ? !p.mes : p.anio.length !== 4));
  if (partes.length === 0) return null;
  if (partes.length === 3) return { partes: [...partes], texto: 'Escribe tu fecha de nacimiento.' };
  return { partes: [...partes], texto: FALTA[partes[0]] };
}

/** "1995-05-04", o vacío si falta algo. */
export function fechaIso(p: PartesFecha): string {
  if (!(Number(p.dia) >= 1) || !p.mes || p.anio.length !== 4) return '';
  return `${p.anio}-${String(p.mes).padStart(2, '0')}-${p.dia.padStart(2, '0')}`;
}

/** "1995-03-14" → los tres campos llenos (Tu cumpleaños abre con la suya). Sin fecha, vacíos. */
export function partesDeIso(iso: string | null): PartesFecha {
  if (!iso) return FECHA_VACIA;
  const [anio, mes, dia] = iso.split('-');
  const m = Number(mes);
  return { dia: String(Number(dia)), mes: m, mesTexto: MESES_NOMBRE[m - 1], anio };
}
