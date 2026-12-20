import type { Pendiente } from './formato';

type Lugar = 'decisiones.csv' | 'mapa-paquetes.csv' | 'el panel';
const ORDEN: Lugar[] = ['decisiones.csv', 'mapa-paquetes.csv', 'el panel'];

/**
 * Dónde se resuelve cada pendiente (lo que dice `que_hacer` en pendientes.csv). `cuenta_desactivada`: reactivarla en el
 * panel o `no_traer` en decisiones.csv. `ya_importado` no sale como pendiente (es un error del seco): no suma lugar.
 */
const DONDE: Record<Pendiente['tipo'], Lugar[]> = {
  sin_correo: ['decisiones.csv'],
  par: ['decisiones.csv'],
  codigo: ['decisiones.csv'],
  cuenta_desactivada: ['decisiones.csv', 'el panel'],
  producto_sin_mapa: ['mapa-paquetes.csv'],
  correo_en_mayusculas: ['el panel'],
  lista_de_espera: ['el panel'],
  ya_importado: [],
};

/** «resuélvelo en el panel y vuelve a correr el seco (…)»: para el mensaje de aplicar y del seco cuando hay pendientes. */
export function comoResolverPendientes(pendientes: Pendiente[]): string {
  const tipos = new Set(pendientes.map((p) => p.tipo));
  const usados = new Set(pendientes.flatMap((p) => DONDE[p.tipo]));
  const lugares = ORDEN.filter((l) => usados.has(l));
  const verbo = pendientes.length === 1 ? 'resuélvelo' : 'resuélvelos';
  const resto = 'vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe)';
  if (lugares.length === 0) return `${verbo} como dice pendientes.csv del informe y vuelve a correr el seco`;
  // Solo cuentas desactivadas: es una cosa o la otra.
  const union = tipos.size === 1 && tipos.has('cuenta_desactivada') ? ' o ' : ' y ';
  const lista = lugares.length === 1 ? lugares[0] : `${lugares.slice(0, -1).join(', ')}${union}${lugares.at(-1)}`;
  return `${verbo} en ${lista}${lugares.length > 2 ? ',' : ''} y ${resto}`;
}
