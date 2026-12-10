/**
 * Buscador de Ctrl K: qué se puede encontrar y cómo se ordena. Sin dependencias de servidor ni de React,
 * para probarlo solo.
 *
 * - seccion: un destino del menú (Inicio, Estudio, Publicar…).
 * - persona: una ficha del equipo (lo que sale en la página).
 * - cuenta: una persona que entra al panel (Permisos). Va aparte de las fichas: la misma persona
 *   puede tener las dos, y llevan a pantallas distintas.
 */
export type SearchKind = 'seccion' | 'persona' | 'cuenta';

export type SearchItem = {
  kind: SearchKind;
  label: string;
  href: string;
  /** Lo que se ve a la derecha (la descripción de la sección, el rol o el correo). También se busca en ella. */
  hint?: string;
  /** Palabras que también lo encuentran y no se ven (por ejemplo, «teléfono» lleva a Estudio). Cuentan después de la pista. */
  keywords?: readonly string[];
};

const KINDS: { kind: SearchKind; label: string }[] = [
  { kind: 'seccion', label: 'Secciones' },
  { kind: 'persona', label: 'Equipo' },
  { kind: 'cuenta', label: 'Cuentas' },
];
const KIND_ORDER = new Map(KINDS.map((k, i) => [k.kind, i]));

const MAX = 8;

export const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

// Una "palabra" deja el correo entero (ana@prueba.mx) y separa por espacios, comas y demás.
const words = (s: string) => norm(s).split(/[^\p{L}\p{N}@._+]+/u).filter(Boolean);

/**
 * 0: una palabra del nombre empieza así. 1: el nombre lo contiene. 2: una palabra de la pista empieza así. 3: una palabra
 * escondida empieza así (o la frase entera: «cerrar sesión»). -1: no.
 */
function score(item: SearchItem, q: string) {
  if (words(item.label).some((w) => w.startsWith(q))) return 0;
  if (norm(item.label).includes(q)) return 1;
  if (item.hint && words(item.hint).some((w) => w.startsWith(q))) return 2;
  if (item.keywords?.some((k) => norm(k).startsWith(q) || words(k).some((w) => w.startsWith(q)))) return 3;
  return -1;
}

/**
 * En el orden de `score` (nombre, pista y palabras escondidas), luego por tipo y por nombre. Máximo 8.
 * Sin texto, todas las secciones que la persona puede abrir (sin tope: es su menú completo).
 */
export function matchItems(items: SearchItem[], query: string): SearchItem[] {
  const q = norm(query);
  if (!q) return items.filter((i) => i.kind === 'seccion');
  return items
    .map((i) => ({ i, score: score(i, q) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || KIND_ORDER.get(a.i.kind)! - KIND_ORDER.get(b.i.kind)! || a.i.label.localeCompare(b.i.label, 'es'))
    .slice(0, MAX)
    .map((x) => x.i);
}

export type SearchGroup = { kind: SearchKind; label: string; items: SearchItem[] };

/** Los resultados en grupos (Secciones, Equipo, Cuentas), sin grupos vacíos. Las flechas siguen este orden. */
export function groupItems(items: SearchItem[]): SearchGroup[] {
  return KINDS.map((k) => ({ ...k, items: items.filter((i) => i.kind === k.kind) })).filter((g) => g.items.length > 0);
}
