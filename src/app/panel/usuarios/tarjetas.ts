import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { ordenarPuestos } from '@/lib/puestos/nombres';
import type { FilaPersona, PuestoEnPermisos } from './personas';

// Sin base: lo usa el lado «Puestos» de Permisos (cliente).

export type TarjetaPuesto = {
  clave: string;
  nombre: string;
  empieza: string;
  fotos: { id: string; nombre: string; foto: string | null }[];
  mas: number;
  gente: string;
};

/**
 * Lo que el puesto trae hoy, no lo que tiene su gente (spec, renglón 709; `cuantos7`, p7-puesto.js:19): «Empieza con todo»
 * solo si trae todo el catálogo (duda nueva: Gerencia de fábrica no trae los tres de la coach y dice su número, como el dibujo).
 */
export function empiezaCon(n: number, total: number = PERMISSION_CATALOG.length): string {
  if (n >= total) return 'Empieza con todo';
  return n === 1 ? 'Empieza con 1 permiso' : `Empieza con ${n} permisos`;
}

/** `gente7`, p7-puesto.js:24. */
export function genteDe(n: number): string {
  return n === 0 ? 'Nadie todavía' : n === 1 ? '1 persona' : `${n} personas`;
}

/**
 * Una tarjeta por puesto, en el orden de tarjetas y hojas (decisión 25). Quién lo tiene sale de las filas de «Personas»: las
 * mismas cuentas que cuenta el filtro (activas, invitadas y desactivadas), en su orden (lectura 10); las tres primeras van
 * en fotos y las demás en «+N». Soporte nunca cuenta: su fila trae `soporte`, no la clave de un puesto. «Sin puesto» no es
 * tarjeta.
 */
export function tarjetasDePuestos(puestos: readonly PuestoEnPermisos[], filas: readonly FilaPersona[], total: number = PERMISSION_CATALOG.length): TarjetaPuesto[] {
  return ordenarPuestos(puestos).map((p) => {
    const suyas = filas.filter((f) => f.puesto === p.clave);
    return {
      clave: p.clave,
      nombre: p.nombre,
      empieza: empiezaCon(p.permisos.length, total),
      fotos: suyas.slice(0, 3).map((f) => ({ id: f.id, nombre: f.nombre, foto: f.foto })),
      mas: Math.max(0, suyas.length - 3),
      gente: genteDe(suyas.length),
    };
  });
}
