import { Bell, Calendar, FileText, Layers2, LockKeyhole, Smartphone, Ticket, User, type LucideIcon } from 'lucide-react';
import { Whats } from '@/components/alumna/whats';
import { bajoRuta } from '@/lib/rutas';

/*
 * Lo que arma el armazón de la app de la alumna: la barra principal y el menú de la cuenta.
 * De aquí salen la barra de abajo (celular), el menú de un lado (computadora, las mismas cuatro) y la pantalla Tu cuenta.
 */

export type NavItem = {
  href: string;
  /** El mismo nombre en la barra de abajo y en el menú de un lado. */
  label: string;
  icon: LucideIcon;
  /** Otras direcciones que también son de esta sección. */
  also?: string[];
};

/** Las tres secciones (`dockH` y `menuLadoPc` en el diseño). Sus pantallas llegan con el 2c (Horario y Paquetes) y el 2d (Mis clases). */
export const NAV: NavItem[] = [
  { href: '/', label: 'Reservar', icon: Calendar, also: ['/clase'] },
  { href: '/mis-clases', label: 'Mis clases', icon: Ticket, also: ['/congelar'] },
  // Elige tu paquete (`/comprar`, la compra de la alumna) es de Paquetes: ahí se enciende.
  { href: '/paquetes', label: 'Paquetes', icon: Layers2, also: ['/comprar'] },
];

/** La cuarta: abre Tu cuenta, en celular y en computadora. */
export const ACCOUNT_NAV: NavItem = { href: '/cuenta', label: 'Cuenta', icon: User, also: ['/avisos'] };

/** Las cuatro del celular y del menú de computadora (puntos 15 y 16 de la cuarta vuelta). */
export const MAIN_NAV: NavItem[] = [...NAV, ACCOUNT_NAV];

/** ¿Esta sección es la de la pantalla que se está viendo? */
export function isCurrent(pathname: string, item: { href: string; also?: string[] }): boolean {
  return bajoRuta(pathname, item.href, { raiz: item.href === '/' }) || (item.also ?? []).some((base) => bajoRuta(pathname, base));
}

/**
 * Las tareas con su propia salida van sin la barra de abajo del celular, como el dibujo (decidido por el usuario el
 * 2026-12-05): Congelar (sale con «Regresar a Mis clases» y fija abajo el resumen y «Enviar solicitud»), cambiar de
 * clase, sus dos pasos (sale con «No cambiar»), y Elige tu paquete (`/comprar`: su botón va pegado abajo y sale con la ✕;
 * la barra lo taparía). La compra (`/compra/*`) tampoco la lleva (`enCompra`, en la barra).
 */
const SIN_BARRA = ['/congelar', '/mis-clases/cambiar', '/comprar'];

/** ¿Lleva esta pantalla la barra de abajo del celular? */
export function conBarra(pathname: string): boolean {
  return !SIN_BARRA.some((base) => bajoRuta(pathname, base));
}

export type MenuGroup = 'tu' | 'compras' | 'compartir' | 'ayuda';

export type MenuItem = {
  id: string;
  group: MenuGroup;
  /** Sin dirección, el renglón no lleva a otra página: abre su hoja en Tu cuenta (Contraseña). */
  href?: string;
  /** «Mis datos». */
  title: string;
  /** Debajo del título, en Tu cuenta (celular): «Tu nombre, tu correo y tu salud». Vacío: lo da la página (Contraseña). */
  detail: string;
  icon: LucideIcon;
  /** Orden dentro de su grupo. */
  order: number;
  /** false: no sale en Tu cuenta de computadora (solo en la del celular). */
  desktop?: boolean;
  /**
   * true: no sale si LÜMA ya está instalada (el dibujo lo quita: `o.instalada !== 'si'` en `cuGrupos`). Se esconde con
   * CSS (`@media (display-mode: standalone)`, la app abierta desde el inicio): el servidor no sabe si está instalada y
   * así no parpadea.
   */
  soloSinInstalar?: boolean;
};

/**
 * El menú de la cuenta. **Cada paquete agrega aquí su renglón** y sale solo en Tu cuenta (celular y computadora).
 * Así se ve uno (el de Mis datos, que trae el 2f):
 *
 *   { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo y tu salud', icon: User, order: 10 },
 */
export const MENU: MenuItem[] = [
  { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo y tu salud', icon: User, order: 10 },
  // Acceso de la alumna (`k-cta-*`, página 2, aprobada en `1797328445-6973`): entre Mis datos y Avisos; en computadora, la primera
  // tarjeta del mosaico (cuatro en una fila). Sin dirección: abre la hoja del código. El detalle («Crear una» o «Cambiarla») lo
  // da la página, que sabe si ya tiene contraseña.
  { id: 'contrasena', group: 'tu', title: 'Contraseña', detail: '', icon: LockKeyhole, order: 15 },
  // Tarea 19 del 2e-avisos (I1): lleva a elegir qué te avisan, no a la bandeja (esa se abre desde la campana). Texto e ícono de `cuGrupos`.
  { id: 'avisos', group: 'tu', href: '/cuenta/avisos', title: 'Avisos', detail: 'Qué te avisamos y por dónde', icon: Bell, order: 20 },
  // Tarea 15 (2f). Texto e ícono del dibujo (`cuGrupos` de mas-comp.js). Solo celular: en computadora, Tu cuenta lleva la tarjeta con el QR.
  { id: 'instalar', group: 'ayuda', href: '/instalar', title: 'Pon LÜMA en tu inicio', detail: 'Para abrirla de un toque y recibir avisos', icon: Smartphone, order: 10, desktop: false, soloSinInstalar: true },
  // Tarea 13 (2f). Texto e ícono del dibujo (`cuGrupos` de mas-comp.js: «whats», «Te contestamos por WhatsApp»). Sale también en el mosaico de computadora.
  { id: 'escribenos', group: 'ayuda', href: '/cuenta/escribenos', title: 'Escríbenos', detail: 'Te contestamos por WhatsApp', icon: Whats, order: 20 },
  // Tarea 14 (2f). Texto e ícono del dibujo (`cuGrupos` de mas-comp.js: «doc», «Los mismos de la web»). Sale también en el mosaico de computadora.
  { id: 'politicas', group: 'ayuda', href: '/cuenta/politicas', title: 'Términos y privacidad', detail: 'Los mismos de la web', icon: FileText, order: 30 },
];

/*
 * Pagos y recibos no va en `MENU`: no sale siempre, y su renglón lleva textos de la compra (`compra-textos.ts`), que no deben
 * subir con este archivo a todas las pantallas (la barra y el menú lo importan). Lo agrega `menuDe` de `menu-pagos.ts`, que
 * solo importa Tu cuenta.
 */

/** El id del renglón de la contraseña: no lleva a otra página, abre su hoja (`ContrasenaRenglon`). */
export const CONTRASENA_ID = 'contrasena';

/** El id del renglón de Mis datos, que trae el 2f. */
export const DATOS_ID = 'datos';

/** El renglón de Mis datos, si el menú ya lo trae. Sin él, la tarjeta «tú» de Tu cuenta no lleva a ningún lado. */
export const datosItem = (items: MenuItem[] = MENU): MenuItem | undefined => items.find((i) => i.id === DATOS_ID);

const GROUPS: { id: MenuGroup; label: string }[] = [
  { id: 'tu', label: 'Tú' },
  { id: 'compras', label: 'Tus compras' },
  { id: 'compartir', label: 'Para compartir' },
  { id: 'ayuda', label: 'Ayuda' },
];

const inGroup = (items: MenuItem[], group: MenuGroup) => items.filter((i) => i.group === group).sort((a, b) => a.order - b.order);

/** Tu cuenta (celular): los grupos con sus renglones en orden. Un grupo vacío no sale. */
export function menuGroups(items: MenuItem[] = MENU): { id: MenuGroup; label: string; items: MenuItem[] }[] {
  return GROUPS.map((g) => ({ ...g, items: inGroup(items, g.id) })).filter((g) => g.items.length > 0);
}

/** Tu cuenta en computadora (la arma el 2f): una sola lista, en el orden de los grupos. El menú de un lado ya no la usa. */
export function desktopMenu(items: MenuItem[] = MENU): MenuItem[] {
  return GROUPS.flatMap((g) => inGroup(items, g.id)).filter((i) => i.desktop !== false);
}

/** Lo más ancho que sale una fila del mosaico: cinco tarjetas. */
export const MOSAICO_COLUMNAS = 5;

/**
 * Las tarjetas del mosaico de Tu cuenta en computadora: una fila si son 4 o menos; si no, dos, la primera con la mitad
 * (hacia arriba). Una fila no pasa de 5 tarjetas: con más de 10 se agregan filas de 5.
 */
export function mosaicoFilas<T>(items: T[]): T[][] {
  if (items.length === 0) return [];
  const por = Math.min(MOSAICO_COLUMNAS, items.length <= 4 ? items.length : Math.ceil(items.length / 2));
  const filas: T[][] = [];
  for (let i = 0; i < items.length; i += por) filas.push(items.slice(i, i + por));
  return filas;
}
