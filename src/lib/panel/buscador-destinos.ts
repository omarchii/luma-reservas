import { AVISOS_HREF, partesDe } from '@/components/shell/nav-items';
import { gruposPara } from '@/lib/panel/ajustes-registro';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { SearchItem } from '@/lib/search';

/** Lo que dice a la derecha cada destino: el dibujo del buscador (`BU5`, fuente\p5-linea.js:302-305). */
const PISTAS: Readonly<Record<string, string>> = {
  Inicio: 'Tu día de un vistazo',
  Clases: 'El día, la semana y la lista',
  'Mis clases': 'Las que das y su lista',
  Alumnas: 'Sus fichas y sus paquetes',
  Caja: 'Los cobros de hoy',
  Reportes: 'Cómo va el estudio',
  'El horario de siempre': 'Ajustes · las clases',
  Paquetes: 'Ajustes · lo que vendes',
  Políticas: 'Ajustes · las reglas',
  Permisos: 'Ajustes · quién entra y qué puede hacer',
  Estudio: 'Tu página · contacto, dirección y redes',
  Equipo: 'Tu página · las fichas',
  Galería: 'Tu página · las fotos',
  Publicar: 'Tu página · mandar los cambios',
  'Mi perfil': 'Tu foto y tu presentación',
  Avisos: 'Lo que te espera',
  Cuenta: 'Tus datos y tu contraseña',
};

const MI_PERFIL = '/panel/mi-perfil';
const CUENTA = '/panel/cuenta';

function seccion(etiqueta: string, href: string, grupo?: string): SearchItem {
  // Un renglón de Ajustes que el dibujo no trae dice su grupo: «Ajustes · las clases».
  const hint = PISTAS[etiqueta] ?? (grupo ? `Ajustes · ${grupo.charAt(0).toLowerCase()}${grupo.slice(1)}` : undefined);
  return { kind: 'seccion', label: etiqueta, href, ...(hint ? { hint } : {}) };
}

/**
 * Lo que el buscador ofrece sin preguntarle al servidor (spec del panel §5: sus destinos siguen al menú). En el orden del
 * dibujo: las partes del menú, los renglones de Ajustes por grupo, Mi perfil, Avisos y Cuenta. «Ajustes» va con las
 * partes, sin frase a la derecha (el dibujo no lo trae).
 */
export function destinosDeBusqueda(perms: ReadonlySet<PermissionKey>): SearchItem[] {
  const partes = partesDe(perms);
  const de = (href: string) => partes.filter((p) => p.href === href).map((p) => seccion(p.etiqueta, p.href));
  return [
    ...partes.filter((p) => p.href !== MI_PERFIL && p.href !== CUENTA).map((p) => seccion(p.etiqueta, p.href)),
    // En el orden de la página de Ajustes (GRUPOS_AJUSTES): «Tu página» primero (duda 24).
    ...gruposPara(perms).flatMap((g) => g.renglones.map((r) => seccion(r.etiqueta, r.href, g.grupo))),
    ...de(MI_PERFIL),
    seccion('Avisos', AVISOS_HREF),
    ...de(CUENTA),
  ];
}

/** Además de secciones, encuentra personas: solo entonces hace falta pedir la lista. */
export function buscaPersonas(perms: ReadonlySet<PermissionKey>) {
  return perms.has('equipo.editar') || perms.has('cuentas.gestionar');
}
