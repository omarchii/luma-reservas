import type { PuestoDeSiempre } from '@/lib/puestos/nombres';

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
  { key: 'clases.nota', label: 'Escribir la nota de las clases que da', description: 'Una nota corta para el equipo, solo en las clases que da. Las alumnas nunca la ven.' },
  { key: 'clases.nota_todas', label: 'Escribir la nota en todas las clases', description: 'Una nota corta para el equipo, en cualquier clase que vea. Las alumnas nunca la ven.' },
  { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Busca a una alumna y reserva, cambia o cancela su clase.' },
  { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Acepta o no las solicitudes de pausa de las alumnas.' },
  { key: 'clases.cancelar', label: 'Cancelar una clase o cerrar un día', description: 'Cancela una clase o todas las de un día; a cada alumna se le regresa su clase y se le avisa. Una clase que no se dio, también ese mismo día.' },
  { key: 'clases.mover', label: 'Mover una clase', description: 'Cambia la hora de una clase dentro del mismo día; se les avisa a las alumnas.' },
  { key: 'clases.coach', label: 'Cambiar la coach de un día', description: 'Pone a otra coach en una clase, hasta que termina. Si no ha empezado, se les avisa a las alumnas.' },
  { key: 'clases.abrir', label: 'Agregar una clase o abrir un día antes', description: 'Agrega una clase fuera del horario de siempre, deja reservar un día antes de que se abra solo y vuelve a abrir un día que se cerró.' },
  { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista de alumnas y la ficha de cada una, con su teléfono, su paquete y lo que ha pasado.' },
  { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registra a una alumna nueva con su nombre, celular y correo.' },
  { key: 'alumnas.datos', label: 'Corregir los datos de una alumna', description: 'Cambia su nombre, su celular o su correo. Si cambia el correo, se le avisa al de antes.' },
  { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Una nota para el equipo en su ficha; la ve su coach en sus clases. La alumna nunca la ve.' },
  { key: 'paquetes.vender', label: 'Cobrar y dar un paquete', description: 'Cobra un paquete en efectivo, con tarjeta o por transferencia y se lo da a la alumna en ese momento.' },
  { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Le da un paquete sin cobrar.' },
  { key: 'clases.devolver', label: 'Devolver una clase', description: 'Le regresa una clase que perdió por faltar o cancelar tarde, con su motivo.' },
  { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Le regresa una clase de un paquete que ya venció y le da días para tomarla.' },
  { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cambia cuántas clases le quedan y el día en que vence su paquete, con su motivo.' },
  { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Ve los paquetes con sus precios y las políticas del estudio, sin cambiarlos.' },
  { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre de cada turno y desde cuándo vale, cuántos días antes reservan las alumnas y los reformers en uso. El horario nuevo solo llega a los días que las alumnas aún no ven.' },
  { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden. Lo que ya se compró conserva su precio.' },
  { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Las reglas para cancelar, la lista de espera, las pausas, los avisos y el cobro en línea.' },
  { key: 'cobros.editar', label: 'Cambiar los cobros y recibos', description: 'Las formas de pago, el IVA y los datos del recibo.' },
  { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Los términos, el aviso de privacidad y el ícono de la app. Si un cambio es de fondo, a las alumnas les llega un aviso.' },
  // Caja (spec del dinero §14, aprobados el 2026-12-08, y `codigos.dar` de la spec 3b §10, 2026-12-16; textos de ELECCIONES-CAJA-PERMISOS.md, 2026-12-16).
  // Los cinco primeros, con los nombres del dibujo J4 (3c, aprobado el 2026-12-17).
  { key: 'caja.hoy', label: 'Ver las ventas de hoy', description: 'Las ventas del día en Caja, sin el total.' },
  { key: 'caja.ingresos', label: 'Ver todas las ventas y el total', description: 'Las ventas y el total de cualquier día, los cortes pasados y el reporte por forma de pago.' },
  { key: 'caja.corregir', label: 'Corregir cómo pagó, el mismo día', description: 'Cambia cómo se pagó una venta de hoy sin cambiar el total; por ejemplo, de efectivo a tarjeta. El recibo sale de nuevo, con otro folio.' },
  { key: 'caja.corregir.otros', label: 'Corregir ventas de otros días', description: 'Cambia cómo se pagó una venta de cualquier fecha. El cambio se nota en el total del día en que se corrige.' },
  { key: 'caja.anular', label: 'Cambiar o anular una venta', description: 'Cambia el paquete o la alumna de una venta, o la anula, mientras no haya usado sus clases.' },
  { key: 'caja.reembolsar', label: 'Devolver dinero', description: 'Devuelve todo o una parte de lo que pagó una alumna, en caja o a su tarjeta, y decide qué pasa con sus clases.' },
  { key: 'caja.corte', label: 'Hacer el corte de caja', description: 'Cuenta el dinero de la caja y cierra el corte, deja el fondo y anota el efectivo que entra o sale, con su motivo.' },
  { key: 'codigos.editar', label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan, hasta cuándo, cuántas veces se usan y en qué paquetes.' },
  { key: 'codigos.dar', label: 'Dar un código de clase muestra', description: 'Da a una persona nueva el código de un solo uso con el que toma su clase muestra en línea. No crea descuentos.' },
  { key: 'pagos.asignar', label: 'Asignar los pagos sin identificar', description: 'Decide a qué venta va un pago que llegó sin saber de quién era, o si se devuelve.' },
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOG)[number]['key'];

const KEYS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
export function isPermissionKey(value: string): value is PermissionKey {
  return KEYS.has(value);
}

/** Lo que las pantallas necesitan del catálogo (sin las partes internas). */
export const PERMISSION_OPTIONS = PERMISSION_CATALOG.map(({ key, label, description }) => ({ key, label, description }));

/**
 * La plantilla de fábrica de los tres de siempre (spec del panel, sección 9, «Sale lo fijo»): `syncCatalog` la escribe la
 * primera vez y, en cada versión, les suma los permisos nuevos. Un puesto agregado no tiene plantilla de fábrica: empieza
 * con lo que Gerencia le prendió. Los nombres de los puestos están en la tabla `puesto` (src/lib/puestos/) y la ficha del
 * equipo se ofrece a cualquiera (decisión 12).
 */
export const DEFAULT_ROLE_TEMPLATES: Record<PuestoDeSiempre, readonly PermissionKey[]> = {
  duena: [
    'estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar',
    'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'clases.nota_todas', 'reservas.alumnas', 'pausas.contestar',
    'clases.cancelar', 'clases.mover', 'clases.coach', 'clases.abrir',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
    'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'cobros.editar', 'textos.editar',
    'caja.hoy', 'caja.ingresos', 'caja.corregir', 'caja.corregir.otros', 'caja.anular', 'caja.reembolsar', 'caja.corte', 'codigos.editar', 'codigos.dar', 'pagos.asignar',
  ],
  recepcion: [
    'clases.ver_todas', 'clases.nota', 'clases.nota_todas', 'reservas.alumnas', 'pausas.contestar',
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'clases.devolver',
    'ajustes.ver',
    'caja.hoy', 'caja.corregir', 'caja.corte', 'codigos.dar',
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
