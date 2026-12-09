export const PERMISSION_CATALOG = [
  { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Puede ver teléfono, dirección y horarios, sin cambiarlos.' },
  { key: 'estudio.editar', label: 'Cambiar los datos del estudio', description: 'Teléfono, dirección, horario de atención y redes.' },
  { key: 'equipo.editar', label: 'Cambiar el equipo', description: 'Agregar, editar, ordenar u ocultar a coaches y fundadoras.' },
  { key: 'perfil.proponer', label: 'Proponer cambios a su propio perfil', description: 'Sus cambios llegan a revisión antes de salir en la página.' },
  { key: 'perfil.aprobar', label: 'Aprobar cambios de perfil de las coaches', description: 'Revisa lo que proponen las coaches y lo acepta o lo rechaza.' },
  { key: 'galeria.editar', label: 'Cambiar las fotos de la galería', description: 'Las fotos de tu página, menos las del equipo.' },
  { key: 'cuentas.gestionar', label: 'Manejar las cuentas del equipo', description: 'Agregar personas, darles o quitarles permisos y desactivarlas.' },
  { key: 'web.publicar', label: 'Publicar en la página', description: 'Hace que los cambios hechos en el panel se vean en lumapilates.mx.' },
  { key: 'clases.ver_todas', label: 'Ver todas las clases', description: 'Las clases de cada día, quién viene y en qué reformer.' },
  { key: 'clases.ver_propias', label: 'Ver sus clases', description: 'Las clases que da: quién viene y en qué reformer.' },
  { key: 'lista.pasar', label: 'Pasar lista en sus clases', description: 'Marca quién llegó a las clases que da, ese mismo día.' },
  { key: 'lista.corregir', label: 'Corregir una lista', description: 'Cambia quién llegó en una clase que ya terminó.' },
  { key: 'salud.ver_propias', label: 'Ver lo de salud en sus clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de las clases que da, de hoy en adelante y de los últimos días. Lesión y embarazo, solo si ellas dieron su permiso.' },
  { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lesión, embarazo y contacto de emergencia de las alumnas de cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
  { key: 'clases.nota', label: 'Escribir la nota de la clase', description: 'Una nota corta para el equipo en las clases que ve; una coach la escribe solo en las clases que da. Las alumnas nunca la ven.' },
  { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Busca a una alumna y reserva, cambia o cancela su clase.' },
  { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Acepta o no las solicitudes de pausa de las alumnas.' },
  { key: 'clases.cancelar', label: 'Cancelar una clase o cerrar un día', description: 'Cancela una clase o todas las de un día; a cada alumna se le regresa su clase y se le avisa. Una clase que no se dio, también ese mismo día.' },
  { key: 'clases.mover', label: 'Mover una clase', description: 'Cambia la hora de una clase dentro del mismo día; se les avisa a las alumnas.' },
  { key: 'clases.coach', label: 'Cambiar la coach de un día', description: 'Pone a otra coach en una clase, hasta que termina. Si no ha empezado, se les avisa a las alumnas.' },
  { key: 'clases.abrir', label: 'Abrir una clase o un día antes', description: 'Abre una clase fuera del horario de siempre, deja reservar un día antes de que se abra solo y vuelve a abrir un día que se cerró.' },
  { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista de alumnas y la ficha de cada una, con su teléfono, su paquete y lo que ha pasado.' },
  { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registra a una alumna nueva con su nombre, celular y correo.' },
  { key: 'alumnas.datos', label: 'Corregir los datos de una alumna', description: 'Cambia su nombre, su celular o su correo. Si cambia el correo, se le avisa al de antes.' },
  { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Una nota para el equipo en su ficha; la ve su coach en sus clases. La alumna nunca la ve.' },
  { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Anota qué paquete se llevó y cómo pagó: efectivo, tarjeta o transferencia.' },
  { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Le da un paquete sin cobrar.' },
  { key: 'clases.devolver', label: 'Devolver una clase', description: 'Le regresa una clase que perdió por faltar o cancelar tarde, con su motivo.' },
  { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Le regresa una clase de un paquete que ya venció y le da días para tomarla.' },
  { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cambia cuántas clases le quedan y el día en que vence su paquete, con su motivo.' },
  { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Ve los paquetes con sus precios y las políticas del estudio, sin cambiarlos.' },
  { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre de cada turno y desde cuándo vale, cuántos días antes reservan las alumnas y los reformers en uso. El horario nuevo solo llega a los días que las alumnas aún no ven.' },
  { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden. Lo que ya se compró conserva su precio.' },
  { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Las reglas para cancelar, la lista de espera, las pausas y los avisos.' },
  { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Los términos, el aviso de privacidad y el ícono de la app. Si un cambio es de fondo, a las alumnas les llega un aviso.' },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]['key'];

const KEYS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
export function isPermissionKey(value: string): value is PermissionKey {
  return KEYS.has(value);
}

export const ROLE_KEYS = ['duena', 'recepcion', 'coach'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

/** Orden para mostrar los roles en pantalla: de lo más común a lo que da más acceso. */
export const ROLE_ORDER: readonly RoleKey[] = ['coach', 'recepcion', 'duena'];
/** A quién se le ofrece ligar su cuenta con su ficha en Equipo. Recepción no tiene ficha en la página. No da permisos. */
export const ROLES_WITH_CARD: readonly RoleKey[] = ['coach', 'duena'];
/** Para qué sirve ligarla: la foto, siempre; proponer cambios, solo las coaches. */
export const cardHint = (role: RoleKey) => (role === 'coach' ? 'Así su foto sale sola en el panel y podrá proponer cambios a su presentación y su foto.' : 'Así su foto sale sola en el panel.');

export function toRoleKey(value: string | null | undefined): RoleKey | null {
  return ROLE_KEYS.find((k) => k === value) ?? null;
}

/** Lo que las pantallas necesitan del catálogo (sin las partes internas). */
export const PERMISSION_OPTIONS = PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }));

export const ROLE_LABELS: Record<RoleKey, string> = {
  duena: 'Gerencia',
  recepcion: 'Recepción',
  coach: 'Coach',
};

/** Solo se usan la primera vez que aparece un rol o un permiso; después manda lo guardado en la base. */
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach', 'clases.abrir',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
    'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar',
  ],
  recepcion: [
    'clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
    'ajustes.ver',
  ],
  coach: ['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'],
};

export function permissionLabel(key: PermissionKey) {
  return PERMISSION_CATALOG.find((p) => p.key === key)!.label;
}

/** Ordena según el catálogo, para mostrar siempre las casillas en el mismo orden. */
export function sortByCatalog(keys: Iterable<PermissionKey>): PermissionKey[] {
  const set = new Set(keys);
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => set.has(k));
}
