import { CAMBIA_ALGO_PRIMERO } from '@/components/kit/guardar';
import { partesDe } from '@/components/shell/nav-items';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PermissionGroup } from '@/lib/permissions/groups';
import { limpiarNombre } from '@/lib/puestos/nombres';

/*
 * La página del puesto (spec del panel, parte 1, sección 9, «La página del puesto»; bloque 5, `puesto5`,
 * p5-cuentas.js:140-161). Sin React ni base: se prueba sola (tests/puestos-pagina.test.ts).
 */

export const NO_SE_PUDO_QUITAR = 'No se pudo quitar. Revisa tu internet y vuelve a intentar.';
export const VALE_PARA_DESPUES = 'Vale para quien invites después. Quien ya tiene cuenta se queda como está.';
export const NOMBRE_NO_SE_CAMBIA = 'El nombre de este puesto no se cambia';
/**
 * Desde qué ancho de la página caben, en computadora, los grupos a la izquierda (360) y sus permisos a la derecha: a 1024 con
 * el menú abierto quedan 712 y el dibujo trae las dos columnas (`b5-pu2`, p5-linea.css:255); en Windows la barra de
 * desplazamiento se come 15 a 17 (695), y a 680 la columna de los permisos todavía cabe sin partirse. En rem: con la letra
 * más grande ahí ya no caben y los grupos se abren.
 */
export const DOS_COLUMNAS_DESDE_REM = 42.5;

export function mismosPermisos(a: ReadonlySet<PermissionKey>, b: readonly PermissionKey[]): boolean {
  const otro = new Set(b);
  return a.size === otro.size && [...otro].every((k) => a.has(k));
}

/** «Inicio», «Inicio y Cuenta», «Inicio, Clases y Cuenta». */
export function juntar(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** «Va a ver N partes del panel» y cuáles (aquí sí cuentan Inicio y Cuenta, como en `partesDe`); sin nada prendido, «Todavía no puede hacer nada», sin segundo renglón. */
export function resumenDePartes(prendidos: ReadonlySet<PermissionKey>): { titulo: string; detalle: string | null } {
  if (prendidos.size === 0) return { titulo: 'Todavía no puede hacer nada', detalle: null };
  const partes = partesDe(prendidos).map((p) => p.etiqueta);
  return { titulo: `Va a ver ${partes.length} partes del panel`, detalle: `${juntar(partes)}.` };
}

/** El grupo que abre: el primero con algo prendido; sin nada, el primero (Clases), como el dibujo (p5-cuentas.js:147). */
export function grupoInicial(grupos: readonly PermissionGroup[], prendidos: ReadonlySet<PermissionKey>): string {
  return (grupos.find((g) => g.items.some((i) => prendidos.has(i.key))) ?? grupos[0]).id;
}

/**
 * El botón (spec, «El botón» y «Cambiar con qué empieza»): `listo`, se puede apretar; `texto`, lo que dice prendido;
 * `apagado`, lo que dice apagado. Va a `BotonGuardar` como `cambios`, `texto` y `sinCambios`.
 */
export function botonDelPuesto(p: { nuevo: boolean; nombreEditable: boolean; nombre: string; prendidos: number; cambios: boolean }): {
  listo: boolean;
  texto: string;
  apagado: string;
} {
  const texto = p.nuevo ? 'Crear el puesto' : 'Guardar';
  const apagado =
    !p.nuevo && !p.cambios
      ? CAMBIA_ALGO_PRIMERO
      : p.nombreEditable && !limpiarNombre(p.nombre)
        ? 'Ponle nombre primero'
        : p.prendidos === 0
          ? 'Prende algo primero'
          : '';
  return { listo: apagado === '', texto, apagado };
}

export const listoAlCrear = (nombre: string) => `Listo. «${nombre}» ya está entre tus puestos.`;

/** Si cambió el nombre, el «Listo» lleva el nombre nuevo, haya cambiado algo más o no. */
export function listoAlGuardar(nombreAntes: string, guardado: { nombre: string; cambioNombre: boolean }): string {
  return guardado.cambioNombre ? `Listo. Guardamos «${guardado.nombre}».` : `Listo. Guardamos con qué empieza ${nombreAntes}.`;
}

export const listoAlQuitar = (nombre: string) => `Listo. Quitamos el puesto de ${nombre}.`;

/** La hoja de quitar: pregunta, o dice quién tiene el puesto (antes de abrirla o mientras tanto). */
export type HojaQuitar =
  | { tipo: 'preguntar'; nombre: string }
  | { tipo: 'tieneGente'; nombre: string; total: number; personas: { id: string; nombre: string }[] };

export type GenteDelPuesto = { total: number; personas: { id: string; nombre: string }[] };

/** Con qué abre «Quitar este puesto» (spec, «Quitar, si alguien lo tiene» y «si nadie lo tiene»): con gente, quién; si no, la pregunta. */
export function hojaAlQuitar(nombre: string, gente?: GenteDelPuesto): HojaQuitar {
  return gente && gente.total > 0 ? { tipo: 'tieneGente', nombre, ...gente } : { tipo: 'preguntar', nombre };
}

/**
 * Los textos de la hoja de quitar. `apoyo` sale en todos los anchos; `apoyoVentana`, solo desde 600 (en celular, un renglón de
 * apoyo como máximo: queda «Nadie lo tiene.»; ELECCIONES-P10, «Quitar un puesto»). Con gente la hoja solo enseña: lleva la ✕ y
 * no trae botón para salir (D-67), así que no hay `secundario`.
 */
export function textosQuitar(h: HojaQuitar): { titulo: string; apoyo: string[]; apoyoVentana?: string[]; principal: string; secundario?: string } {
  if (h.tipo === 'preguntar') {
    return { titulo: `¿Quitar el puesto de ${h.nombre}?`, apoyo: ['Nadie lo tiene.'], apoyoVentana: ['Lo puedes volver a crear cuando quieras.'], principal: 'Sí, quitarlo', secundario: 'No, dejarlo' };
  }
  if (h.total === 1) {
    const quien = h.personas[0]?.nombre ?? 'esa persona';
    return { titulo: `${h.nombre} todavía tiene a 1 persona`, apoyo: [`Pasa a ${quien} a otro puesto y luego lo quitas.`], principal: `Ver a ${quien}` };
  }
  return { titulo: `${h.nombre} todavía tiene a ${h.total} personas`, apoyo: ['Pásalas a otro puesto y luego lo quitas.'], principal: 'Ver a quiénes' };
}
