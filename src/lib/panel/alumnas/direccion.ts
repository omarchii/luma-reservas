import type { Filtro } from '@/lib/equipo/senas';

/*
 * La dirección de Alumnas (spec 7; parte 2, sección 4). `?filtro=<clave>` es un contrato con el Inicio (`hrefDeFiltro`,
 * src/lib/equipo/inicio/enlaces.ts): no se cambia. `&q=` es la búsqueda y `&alumna=<id>` la ficha abierta, junto a la
 * lista en computadora y encima en celular. Lo que no se entiende se ignora: un filtro que no existe es «Todas».
 */

/** Los ocho filtros, en el orden del servidor (`FILTROS`, src/lib/equipo/senas.ts:12). Copia: `senas.ts` lee la base. */
export const FILTROS_DIRECCION = ['todas', 'sin_clases', 'vencen_pronto', 'sin_venir', 'no_han_vuelto', 'solo_muestra', 'en_pausa', 'nuevas'] as const satisfies readonly Filtro[];
/** El id de una alumna (`STUDENT_ID`, src/lib/validation.ts:23): copia, para no traer zod al navegador. */
export const ID_ALUMNA = /^[A-Za-z0-9_-]{1,64}$/;
/** Lo más largo que acepta `listaAlumnasAction` (`texto.max(200)`). */
export const Q_MAX = 200;

export type DireccionAlumnas = { filtro: Filtro; q: string; alumna: string | null };

const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function leerDireccionAlumnas(sp: Record<string, string | string[] | undefined>): DireccionAlumnas {
  const filtro = primero(sp.filtro) ?? '';
  const alumna = primero(sp.alumna);
  return {
    filtro: (FILTROS_DIRECCION as readonly string[]).includes(filtro) ? (filtro as Filtro) : 'todas',
    q: (primero(sp.q) ?? '').trim().slice(0, Q_MAX),
    alumna: alumna && ID_ALUMNA.test(alumna) ? alumna : null,
  };
}

/** Arma solo lo que se le pasa (`filtro`, `q`, `alumna`, en ese orden). Para `{ filtro }` da lo mismo que `hrefDeFiltro`. */
export function hrefAlumnas(d: Partial<DireccionAlumnas>): string {
  const p: string[] = [];
  if (d.filtro) p.push(`filtro=${d.filtro}`);
  if (d.q) p.push(`q=${encodeURIComponent(d.q)}`);
  if (d.alumna) p.push(`alumna=${d.alumna}`);
  return p.length > 0 ? `/panel/alumnas?${p.join('&')}` : '/panel/alumnas';
}

/** La ficha de una alumna, desde cualquier lugar del panel («Su ficha» en Clases, tarea 15). */
export const hrefDeAlumna = (id: string) => hrefAlumnas({ alumna: id });

/** La lista como se ve (sin «todas» ni búsqueda vacía) y, con `alumna`, esa ficha encima. Lo usan abrir y cerrar la ficha. */
export function hrefDeLaLista(d: DireccionAlumnas, alumna?: string): string {
  return hrefAlumnas({ filtro: d.filtro === 'todas' ? undefined : d.filtro, q: d.q || undefined, alumna });
}

/**
 * De dónde vino la ficha abierta (lo lleva `AlumnasVista`): `lista`, la abrió `abrirFicha` con push y detrás está la lista
 * como se ve; `fuera`, se llegó con la ficha en la dirección (una clase, el Inicio, un aviso, una liga) y detrás está la
 * pantalla de donde venía; `null`, la lista de detrás ya no es la que se ve (se cambió el filtro o la búsqueda con la ficha
 * abierta desde la lista).
 */
export type OrigenDeFicha = 'lista' | 'fuera' | null;

/**
 * Qué hace cerrar la ficha: `atras` (`router.back()`) o `lista` (`router.replace` a la lista como se ve). A5 da un solo
 * `alCerrar` para la ✕ y el gesto (celular) y para el primer paso de «dónde estás» (computadora), así que lo decide el ancho:
 * en celular la ✕ regresa a la pantalla de donde venía si hay una del panel (D-56; spec 4, «Celular»: la ficha abierta desde
 * una clase regresa a la clase); en computadora «Alumnas» es una miga y lleva a la lista. Sin pantalla anterior, a la madre.
 */
export function alCerrarLaFicha(origen: OrigenDeFicha, o: { computadora: boolean; hayAnterior: boolean }): 'atras' | 'lista' {
  if (origen === 'lista') return 'atras';
  if (origen === 'fuera' && !o.computadora && o.hayAnterior) return 'atras';
  return 'lista';
}
