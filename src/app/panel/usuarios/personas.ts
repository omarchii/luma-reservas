import type { PermissionKey } from '@/lib/permissions/catalog';
import { FILTRO_SIN_PUESTO, FILTRO_SOPORTE } from '@/lib/puestos/direccion';
import { fraseDePuesto } from '@/lib/puestos/frase';
import { ETIQUETA_EN_FILTRO, esPuestoDeSiempre, ordenEnFiltro, SIN_PUESTO_NOMBRE, SOPORTE_NOMBRE, type PuestoVista } from '@/lib/puestos/nombres';

// Sin base: lo usan la vista de Permisos (cliente) y sus pruebas.

export const TODAS = 'todas';

/** Una sola vez para la lista y la cuenta de una persona. */
export type EstadoDeCuenta = 'activa' | 'invitada' | 'desactivada';

export function estadoDeCuenta(m: { active: boolean; invitationPending: boolean }): EstadoDeCuenta {
  return !m.active ? 'desactivada' : m.invitationPending ? 'invitada' : 'activa';
}

/**
 * Lo que dice de una invitada. `mandada`: su invitación (o una de antes) sí salió, aunque ya haya vencido; si el correo
 * nunca salió, falta mandarla.
 */
export const textoDeInvitada = (mandada: boolean) => (mandada ? 'Invitación enviada' : 'Falta mandar su invitación');

/** Un puesto con lo que trae hoy (su plantilla). */
export type PuestoEnPermisos = PuestoVista & { permisos: PermissionKey[] };

/** Una persona de «Personas». `puesto` es la clave de su puesto, FILTRO_SIN_PUESTO o FILTRO_SOPORTE (el valor del filtro). */
export type FilaPersona = {
  id: string;
  nombre: string;
  correo: string;
  puesto: string;
  puestoNombre: string;
  quePuede: string;
  entro: string;
  estado: EstadoDeCuenta;
  /** Solo cuenta en una invitada: ¿su invitación sí salió, aunque ya haya vencido? Sin decirlo, no. */
  invitacionMandada?: boolean;
  foto: string | null;
  esTuya: boolean;
};

/** Una opción del filtro: `puesto` solo en las de un puesto (los tres y los agregados). */
export type OpcionFiltro = { valor: string; etiqueta: string; frase: string; cuantas: number; puesto: PuestoEnPermisos | null };

/** La frase de «Todas» es la del dibujo (`PFS.todas`, p5-v2.js:197). */
export const FRASE_TODAS = 'Todo el equipo';
/** Sin dibujo (duda nueva: frases de «Sin puesto» y «Soporte» en el filtro); la comprobación visual las confirma. */
export const FRASE_SIN_PUESTO = 'No puede hacer nada';
export const FRASE_SOPORTE = 'Solo tú la ves';

export function personasTexto(n: number): string {
  return n === 1 ? '1 persona' : `${n} personas`;
}

/**
 * El filtro (spec, renglón 760): Todas; Gerencia, Recepción y Coaches (ETIQUETA_EN_FILTRO) y los agregados por cuándo se
 * crearon (ordenEnFiltro), cada uno con su frase (fraseDePuesto 'filtro') y cuántas personas; «Sin puesto» si existe alguna;
 * «Soporte» solo cuando mira Soporte (duda 2: su fila solo llega entonces). Las cuentas son las mismas que cuentan las tarjetas.
 */
export function opcionesDelFiltro(puestos: readonly PuestoEnPermisos[], filas: readonly FilaPersona[]): OpcionFiltro[] {
  const cuantas = (valor: string) => filas.filter((f) => f.puesto === valor).length;
  const ops: OpcionFiltro[] = [{ valor: TODAS, etiqueta: 'Todas', frase: FRASE_TODAS, cuantas: filas.length, puesto: null }];
  for (const p of ordenEnFiltro(puestos)) {
    ops.push({
      valor: p.clave,
      etiqueta: esPuestoDeSiempre(p.clave) ? ETIQUETA_EN_FILTRO[p.clave] : p.nombre,
      frase: fraseDePuesto({ clave: p.clave, permisos: p.permisos }, 'filtro'),
      cuantas: cuantas(p.clave),
      puesto: p,
    });
  }
  const sin = cuantas(FILTRO_SIN_PUESTO);
  if (sin > 0) ops.push({ valor: FILTRO_SIN_PUESTO, etiqueta: SIN_PUESTO_NOMBRE, frase: FRASE_SIN_PUESTO, cuantas: sin, puesto: null });
  const soporte = cuantas(FILTRO_SOPORTE);
  if (soporte > 0) ops.push({ valor: FILTRO_SOPORTE, etiqueta: SOPORTE_NOMBRE, frase: FRASE_SOPORTE, cuantas: soporte, puesto: null });
  return ops;
}

/** La opción que dice la dirección; si ya no está (un puesto que se quitó, «Sin puesto» que ya no tiene a nadie), «Todas». */
export function filtroElegido(valor: string | null, opciones: readonly OpcionFiltro[]): OpcionFiltro {
  return opciones.find((o) => o.valor === valor) ?? opciones[0];
}

export function filasDe(filas: readonly FilaPersona[], valor: string): FilaPersona[] {
  return valor === TODAS ? [...filas] : filas.filter((f) => f.puesto === valor);
}
