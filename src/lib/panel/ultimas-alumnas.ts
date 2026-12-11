import type { buscarAlumnasAction } from '@/app/panel/clases/actions';
import type { EstadoLectura } from './lectura';

/*
 * Las últimas alumnas abiertas en este aparato (spec 6.1; sin servidor) y qué enseña la búsqueda. Se borran al cerrar sesión.
 * Puro: las pruebas pasan su propio almacén. Solo id, nombre y apellido: nada más queda en el aparato.
 */

export const ULTIMAS_KEY = 'luma_ultimas_alumnas';
export const ULTIMAS_MAX = 5;
export const ESPERA_MS = 250;
/** El aviso a las búsquedas abiertas de esta pestaña (`storage` solo llega a las otras). */
export const ULTIMAS_EVENTO = 'luma-ultimas';

type Encontradas = Extract<Awaited<ReturnType<typeof buscarAlumnasAction>>, { ok: true }>['data'];
/** Lo que devuelve `buscarAlumnasAction` por alumna (se toma su tipo, no se copia). */
export type AlumnaEncontrada = Encontradas[number];
/** Lo que necesita quien la elige. Se recuerdan solo el id, el nombre y el apellido; `quedan` es de la fecha con que se buscó. */
export type AlumnaElegida = Pick<AlumnaEncontrada, 'id' | 'name' | 'lastName' | 'quedan'>;
type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

const esTexto = (v: unknown): v is string => typeof v === 'string';
const esAlumna = (x: unknown): x is AlumnaElegida => {
  if (!x || typeof x !== 'object') return false;
  const { id, name, lastName } = x as Record<string, unknown>;
  return esTexto(id) && id !== '' && esTexto(name) && name.trim() !== '' && esTexto(lastName);
};

/** Lo guardado, sin confiar en lo que traiga: lo que no es una alumna, o viene dos veces, no se enseña. */
export function ultimasDeTexto(guardado: string | null): AlumnaElegida[] {
  if (!guardado) return [];
  try {
    const v: unknown = JSON.parse(guardado);
    if (!Array.isArray(v)) return [];
    return v
      .filter(esAlumna)
      .filter((x, i, todas) => todas.findIndex((y) => y.id === x.id) === i)
      .slice(0, ULTIMAS_MAX)
      .map(({ id, name, lastName }) => ({ id, name, lastName }));
  } catch {
    return [];
  }
}

function almacenDe(a: Almacen | null | undefined): Almacen | null {
  if (a !== undefined) return a;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function leerUltimas(almacen?: Almacen | null): AlumnaElegida[] {
  const a = almacenDe(almacen);
  try {
    return a ? ultimasDeTexto(a.getItem(ULTIMAS_KEY)) : [];
  } catch {
    return [];
  }
}

export function recordarAlumna(alumna: AlumnaElegida, almacen?: Almacen | null): AlumnaElegida[] {
  const a = almacenDe(almacen);
  const nueva = { id: alumna.id, name: alumna.name, lastName: alumna.lastName };
  const lista = [nueva, ...leerUltimas(a).filter((x) => x.id !== nueva.id)].slice(0, ULTIMAS_MAX);
  try {
    a?.setItem(ULTIMAS_KEY, JSON.stringify(lista));
  } catch {
    // Sin lugar o en modo privado: esta vez no se recuerda.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ULTIMAS_EVENTO));
  return lista;
}

type AlmacenQueBorra = Almacen & Pick<Storage, 'removeItem'>;

/** Al cerrar sesión (la tableta de recepción la usan varias personas): no queda nadie en el aparato. */
export function olvidarUltimas(almacen?: AlmacenQueBorra | null): void {
  const a = almacenDe(almacen) as AlmacenQueBorra | null;
  try {
    a?.removeItem(ULTIMAS_KEY);
  } catch {
    // Sin almacén: no había nada.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ULTIMAS_EVENTO));
}

export const debeBuscar = (q: string) => q.trim().length >= 2;

export type EstadoBusqueda =
  | { tipo: 'ultimas' }
  | { tipo: 'buscando' }
  | { tipo: 'vacio'; q: string }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'lista'; alumnas: AlumnaEncontrada[] };

/** `texto`: lo escrito (recortado); `buscada`: lo que ya se mandó a buscar (tras la espera). */
export function estadoDeBusqueda(texto: string, buscada: string, l: EstadoLectura<AlumnaEncontrada[]> | null): EstadoBusqueda {
  if (!debeBuscar(texto)) return { tipo: 'ultimas' };
  if (texto !== buscada || !l || l.tipo === 'cargando') return { tipo: 'buscando' };
  if (l.tipo === 'error') return { tipo: 'error', mensaje: l.mensaje };
  return l.datos.length === 0 ? { tipo: 'vacio', q: texto } : { tipo: 'lista', alumnas: l.datos };
}
