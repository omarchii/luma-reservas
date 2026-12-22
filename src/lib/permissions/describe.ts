import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from './catalog';
import { esPuestoDeSiempre } from '@/lib/puestos/nombres';
import { capitalizar, joinEs } from '@/lib/text';

/** Cómo se dice cada permiso dentro de una frase ("Gaby puede …"). */
const PHRASE: Record<PermissionKey, string> = {
  'estudio.ver': 'ver los datos del estudio',
  'estudio.editar': 'cambiar los datos del estudio',
  'equipo.editar': 'cambiar el equipo',
  'perfil.proponer': 'proponer cambios a su perfil',
  'perfil.aprobar': 'aprobar los cambios de las coaches',
  'galeria.editar': 'cambiar las fotos de la galería',
  'cuentas.gestionar': 'manejar las cuentas del equipo',
  'web.publicar': 'publicar en la página',
  'clases.ver_todas': 'ver todas las clases',
  'clases.ver_propias': 'ver sus clases',
  'lista.pasar': 'pasar lista en sus clases',
  'lista.corregir': 'corregir una lista',
  'salud.ver_propias': 'ver lo de salud en sus clases',
  'salud.ver_todas': 'ver lo de salud en todas las clases',
  'clases.nota': 'escribir la nota de las clases que da',
  'clases.nota_todas': 'escribir la nota en todas las clases',
  'reservas.alumnas': 'reservar por una alumna',
  'pausas.contestar': 'contestar pausas',
  'clases.cancelar': 'cancelar una clase o cerrar un día',
  'clases.mover': 'mover una clase',
  'clases.coach': 'cambiar la coach de un día',
  'alumnas.ver': 'ver las alumnas',
  'alumnas.alta': 'dar de alta a una alumna',
  'alumnas.datos': 'corregir los datos de una alumna',
  'alumnas.nota': 'escribir la nota de una alumna',
  'paquetes.vender': 'cobrar y dar un paquete',
  'paquetes.cortesia': 'dar un paquete de cortesía',
  'clases.devolver': 'devolver una clase',
  'clases.devolver_vencido': 'devolver una clase con el paquete vencido',
  'saldo.ajustar': 'ajustar clases y vigencia',
  'clases.abrir': 'agregar una clase o abrir un día antes',
  'ajustes.ver': 'ver los paquetes y las políticas',
  'horario.editar': 'cambiar el horario y los reformers',
  'paquetes.editar': 'cambiar los paquetes',
  'politicas.editar': 'cambiar las políticas',
  'cobros.editar': 'cambiar los cobros y recibos',
  'textos.editar': 'cambiar los textos y el ícono',
  'caja.hoy': 'ver las ventas de hoy',
  'caja.ingresos': 'ver todas las ventas y el total',
  'caja.corregir': 'corregir cómo pagó, el mismo día',
  'caja.corregir.otros': 'corregir ventas de otros días',
  'caja.anular': 'cambiar o anular una venta',
  'caja.reembolsar': 'devolver dinero',
  'caja.corte': 'hacer el corte de caja',
  'codigos.editar': 'crear y cambiar códigos de descuento',
  'codigos.dar': 'dar códigos de clase muestra',
  'pagos.asignar': 'asignar los pagos sin identificar',
};

/** Lo mismo, corto, para la columna "Qué puede cambiar" de Permisos. */
const SHORT: Record<PermissionKey, string> = {
  'estudio.ver': 'ver los datos del estudio',
  'estudio.editar': 'datos del estudio',
  'equipo.editar': 'el equipo',
  'perfil.proponer': 'su perfil',
  'perfil.aprobar': 'aprobar perfiles',
  'galeria.editar': 'la galería',
  'cuentas.gestionar': 'las cuentas',
  'web.publicar': 'publicar',
  'clases.ver_todas': 'todas las clases',
  'clases.ver_propias': 'sus clases',
  'lista.pasar': 'pasar lista',
  'lista.corregir': 'corregir listas',
  'salud.ver_propias': 'salud en sus clases',
  'salud.ver_todas': 'salud en todas las clases',
  'clases.nota': 'la nota de sus clases',
  'clases.nota_todas': 'la nota en todas las clases',
  'reservas.alumnas': 'reservar por alumnas',
  'pausas.contestar': 'pausas',
  'clases.cancelar': 'cancelar clases',
  'clases.mover': 'mover clases',
  'clases.coach': 'cambiar la coach',
  'alumnas.ver': 'las alumnas',
  'alumnas.alta': 'dar de alta alumnas',
  'alumnas.datos': 'datos de alumnas',
  'alumnas.nota': 'notas de alumnas',
  'paquetes.vender': 'cobrar paquetes',
  'paquetes.cortesia': 'cortesías',
  'clases.devolver': 'devolver clases',
  'clases.devolver_vencido': 'devolver con el paquete vencido',
  'saldo.ajustar': 'ajustar clases y vigencia',
  'clases.abrir': 'agregar clases y abrir días',
  'ajustes.ver': 'ver paquetes y políticas',
  'horario.editar': 'el horario y los reformers',
  'paquetes.editar': 'los paquetes',
  'politicas.editar': 'las políticas',
  'cobros.editar': 'los cobros y recibos',
  'textos.editar': 'los textos y el ícono',
  'caja.hoy': 'las ventas de hoy',
  'caja.ingresos': 'todas las ventas',
  'caja.corregir': 'corregir cómo pagó',
  'caja.corregir.otros': 'corregir otros días',
  'caja.anular': 'cambiar y anular ventas',
  'caja.reembolsar': 'devolver dinero',
  'caja.corte': 'el corte de caja',
  'codigos.editar': 'códigos de descuento',
  'codigos.dar': 'códigos de muestra',
  'pagos.asignar': 'pagos sin identificar',
};

/** «Sus clases» va dentro de «todas las clases», y la nota de las que da, dentro de la de todas: con la de todas, la otra sobra. */
const COVERED_BY: Partial<Record<PermissionKey, PermissionKey>> = {
  'clases.ver_propias': 'clases.ver_todas',
  'salud.ver_propias': 'salud.ver_todas',
  'clases.nota': 'clases.nota_todas',
};
const covered = (set: ReadonlySet<PermissionKey>, k: PermissionKey) => {
  const by = COVERED_BY[k];
  return by !== undefined && set.has(by);
};

/** Todo, salvo proponer cambios a su perfil (quien puede cambiar el equipo no lo necesita) y la versión "sus clases" si trae la de todas. */
function hasEverything(set: ReadonlySet<PermissionKey>) {
  return PERMISSION_CATALOG.every((p) => set.has(p.key) || p.key === 'perfil.proponer' || covered(set, p.key));
}

/** En orden del catálogo; "ver" sobra si también puede cambiar, y "sus clases" si trae la de todas. */
function shownKeys(set: ReadonlySet<PermissionKey>): PermissionKey[] {
  const verSobra = (k: PermissionKey) =>
    (k === 'estudio.ver' && set.has('estudio.editar')) || (k === 'ajustes.ver' && set.has('paquetes.editar') && set.has('politicas.editar'));
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => set.has(k) && !verSobra(k) && !covered(set, k));
}

export function describePermissions(name: string, perms: Iterable<PermissionKey>): string {
  const set = new Set(perms);
  if (hasEverything(set)) return `${name} puede hacer todo en el panel.`;
  const shown = shownKeys(set);
  if (shown.length === 0) return `${name} todavía no puede cambiar nada. Puede entrar y ver sus avisos.`;
  return `${name} puede ${joinEs(shown.map((k) => PHRASE[k]))}. Nada más.`;
}

/** "Su perfil y la galería" · "Todo" · "Nada todavía". */
export function shortPermissions(perms: Iterable<PermissionKey>): string {
  const set = new Set(perms);
  if (hasEverything(set)) return 'Todo';
  const shown = shownKeys(set);
  if (shown.length === 0) return 'Nada todavía';
  const text = joinEs(shown.map((k) => SHORT[k]));
  return capitalizar(text);
}

/** `role`: la clave del puesto. Sin `template`, la de fábrica (solo la tienen los tres); un agregado sin `template`, nada. */
function baseFor(role: string | null, template?: readonly PermissionKey[]) {
  return new Set<PermissionKey>(template ?? (esPuestoDeSiempre(role) ? DEFAULT_ROLE_TEMPLATES[role] : []));
}

/**
 * Lo que tiene de más frente a la plantilla de su puesto: se marca "Extra para una coach".
 * `template` es la plantilla guardada del puesto (getRoleTemplate); sin ella, la de fábrica.
 */
export function extrasForRole(role: string | null, perms: Iterable<PermissionKey>, template?: readonly PermissionKey[]): PermissionKey[] {
  const base = baseFor(role, template);
  return [...perms].filter((k) => !base.has(k));
}

/** Lo que le falta frente a la plantilla de su puesto (para "Volver a lo normal"). */
export function missingForRole(role: string | null, perms: Iterable<PermissionKey>, template?: readonly PermissionKey[]): PermissionKey[] {
  const set = new Set(perms);
  return [...baseFor(role, template)].filter((k) => !set.has(k));
}

/** "cambiar las fotos de la galería": para "Listo. Gaby ya puede …". */
export function permissionPhrase(key: PermissionKey): string {
  return PHRASE[key];
}
