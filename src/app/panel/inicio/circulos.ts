import { partesDe } from '@/components/shell/nav-items';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { HREF_ALUMNAS, HREF_SEMANA, hrefDeClase } from '@/lib/equipo/inicio/enlaces';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';

/*
 * Qué círculos salen en «Hacer algo» (spec del panel, parte 2, 5.3): por permiso, no por puesto, y solo con destino. Para
 * sumar uno: su clave, su renglón en `REGLAS` (el orden de la lista es el de la pantalla) y su ícono en hacer-algo.tsx.
 */

export type ClaveCirculo = 'reservar' | 'nueva' | 'cancelar' | 'vender' | 'lista' | 'semana' | 'perfil' | 'galeria' | 'equipo' | 'estudio';
/** `href` null: abre su hoja aquí mismo (hacer-algo.tsx). */
export type Circulo = { clave: ClaveCirculo; nombre: string; href: string | null };

/** Lo que ya tiene pantalla, para esta persona: se prende solo cuando llega la suya. */
export type Destinos = {
  /** La pantalla de Clases, del registro del menú (`existe`, nav-items.ts) y con su permiso. */
  clases: boolean;
  /** La de Alumnas, igual. */
  alumnas: boolean;
  /** El alta: la pieza «Es una alumna nueva» que Alumnas pone en `ENTRADAS_ALUMNAS`. */
  alta: boolean;
};

export function destinosDe(permisos: ReadonlySet<PermissionKey>): Destinos {
  const partes = new Set(partesDe(permisos).map((p) => p.parte));
  return { clases: partes.has('clases'), alumnas: partes.has('alumnas'), alta: ENTRADAS_ALUMNAS.AlumnaNueva !== null };
}

type Caso = {
  permisos: ReadonlySet<PermissionKey>;
  destinos: Destinos;
  /** Su cuenta está ligada a una ficha del equipo: sin ella, Mi perfil no tiene qué enseñar. */
  conFicha: boolean;
  hoy: string;
  /** Su clase que sigue (`claseQueSigue`). */
  sigue: { id: string; localDate: string } | null;
};

const REGLAS: { clave: ClaveCirculo; nombre: string; sale: (c: Caso) => boolean; href: (c: Caso) => string | null }[] = [
  // Reservar es en una clase que se ve (`acceso`): sin ver clases, la hoja no tendría ninguna.
  { clave: 'reservar', nombre: 'Reservar', sale: ({ permisos: p }) => p.has('reservas.alumnas') && (p.has('clases.ver_todas') || p.has('clases.ver_propias')), href: () => null },
  { clave: 'nueva', nombre: 'Nueva alumna', sale: (c) => c.permisos.has('alumnas.alta') && c.destinos.alta, href: () => null },
  // «Cancelar» abre su hoja aquí mismo (crítica 1, F9; spec §10): cancelar la reserva de una alumna (`reservas.alumnas`) o
  // toda la clase (`clases.cancelar`); en las dos hay que ver clases (lee el día con `diaAction`). Así también Recepción.
  {
    clave: 'cancelar',
    nombre: 'Cancelar',
    sale: ({ permisos: p, destinos }) => (p.has('clases.cancelar') || p.has('reservas.alumnas')) && (p.has('clases.ver_todas') || p.has('clases.ver_propias')) && destinos.clases,
    href: () => null,
  },
  {
    clave: 'vender',
    nombre: 'Vender paquete',
    sale: (c) => !c.permisos.has('clases.cancelar') && (c.permisos.has('paquetes.vender') || c.permisos.has('paquetes.cortesia')) && c.destinos.alumnas,
    // Vender es desde la ficha de una alumna: aquí se elige a quién.
    href: () => HREF_ALUMNAS,
  },
  { clave: 'lista', nombre: 'Pasar lista', sale: (c) => c.permisos.has('lista.pasar') && c.destinos.clases && c.sigue !== null, href: (c) => hrefDeClase(c.sigue!) },
  // Quien ve todas las clases no tiene «Mis clases»: ahí la semana es la del estudio.
  { clave: 'semana', nombre: 'Mi semana', sale: (c) => c.permisos.has('clases.ver_propias') && !c.permisos.has('clases.ver_todas') && c.destinos.clases, href: () => HREF_SEMANA },
  // Solo en el Inicio de un puesto sin clases ni alumnas (dibujo `iniciop`): así el de Gerencia, Recepción y Coach no cambia.
  { clave: 'galeria', nombre: 'Galería', sale: ({ permisos: p }) => sinClasesNiAlumnas(p) && p.has('galeria.editar'), href: () => '/panel/galeria' },
  { clave: 'equipo', nombre: 'Equipo', sale: ({ permisos: p }) => sinClasesNiAlumnas(p) && p.has('equipo.editar'), href: () => '/panel/equipo' },
  { clave: 'estudio', nombre: 'Estudio', sale: ({ permisos: p }) => sinClasesNiAlumnas(p) && p.has('estudio.ver'), href: () => '/panel/estudio' }, // solo `estudio.ver`: la página lo pide (2026-12-13)
  // El último: en el Inicio de un puesto va después de los suyos (bloque 13, parte 13); en los demás, igual que antes.
  { clave: 'perfil', nombre: 'Mi perfil', sale: (c) => c.permisos.has('perfil.proponer') && c.conFicha, href: () => '/panel/mi-perfil' },
];

export const circulosDe = (c: Caso): Circulo[] => REGLAS.filter((r) => r.sale(c)).map((r) => ({ clave: r.clave, nombre: r.nombre, href: r.href(c) }));

/** Su clase que sigue hoy: la primera suya que no ha terminado; si ya acabaron todas, la última, mientras se pueda pasar lista. */
export function claseQueSigue(clases: ClaseEquipo[]): ClaseEquipo | null {
  const suyas = clases.filter((c) => c.acceso.esSuya && c.status === 'programada').sort((a, b) => +a.startsAt - +b.startsAt);
  return suyas.find((c) => !c.terminada) ?? suyas.findLast((c) => c.acceso.pasarLista) ?? null;
}

/**
 * Cuántos atajos tiene el Inicio de un puesto sin clases ni alumnas, para armar su forma antes de leerlos (sus columnas y su
 * cargando). Los mismos de `SeccionHacerAlgo`: ninguno de estos depende de la clase que sigue ni de los días de reservar.
 */
export const atajosDelPuesto = (permisos: ReadonlySet<PermissionKey>, conFicha: boolean) =>
  circulosDe({ permisos, destinos: destinosDe(permisos), conFicha, hoy: '', sigue: null }).length;
