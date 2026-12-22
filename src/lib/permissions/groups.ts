import type { PermissionKey } from './catalog';

/**
 * Los 7 grupos de Permisos, en su orden (spec del panel, sección 12; dibujo `PG`, p3-linea.js:308-321; Caja, spec del dinero
 * §14, con sus textos de ELECCIONES-CAJA-PERMISOS.md, 2026-12-16, entre Alumnas y Ajustes como en el menú; sus cinco
 * primeros y «Cambiar los cobros y recibos», del dibujo J4, p15-j.js:96-101, 2026-12-17). Los usan la cuenta de una persona,
 * la página del puesto y Agregar persona (B0, `GrupoPermisos`). Cubren todo el catálogo, cada permiso una vez (lo comprueba
 * tests/permissions-groups.test.ts). Los textos son los del dibujo, salvo los nombres que fija la sección 12. Cinco van solo
 * con su nombre, sin `description` (D-54; el usuario, 2026-12-09): la nota en todas, cancelar, cambiar de coach y los dos
 * de salud. La regla completa de cada uno la dice `catalog.ts`.
 */
export const GRUPO_IDS = ['clases', 'salud', 'alumnas', 'caja', 'ajustes', 'pagina', 'accesos'] as const;
export type GrupoId = (typeof GRUPO_IDS)[number];

/** `id`: sin espacios ni acentos, para el id del título (`aria-labelledby` lee una lista de ids separados por espacio). */
export type PermissionGroup = { id: GrupoId; title: string; items: { key: PermissionKey; label: string; description?: string }[] };

export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  {
    id: 'clases',
    title: 'Clases',
    items: [
      { key: 'clases.ver_todas', label: 'Ver todas las clases', description: 'Las de cada día y quién viene.' },
      { key: 'clases.ver_propias', label: 'Ver sus clases', description: 'Solo las que da.' },
      { key: 'lista.pasar', label: 'Pasar lista en sus clases', description: 'Marcar quién llegó, ese día.' },
      { key: 'lista.corregir', label: 'Corregir una lista', description: 'Cuando la clase ya terminó.' },
      { key: 'clases.nota', label: 'Escribir la nota de las clases que da', description: 'Las alumnas nunca la ven.' },
      { key: 'clases.nota_todas', label: 'Escribir la nota en todas las clases' },
      { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Reservar, cambiar o cancelar.' },
      { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Aceptar o no las que piden.' },
      { key: 'clases.cancelar', label: 'Cancelar una clase o un día' },
      { key: 'clases.mover', label: 'Mover una clase', description: 'A otra hora del mismo día.' },
      { key: 'clases.coach', label: 'Cambiar de coach un día' },
      { key: 'clases.abrir', label: 'Agregar una clase o abrir un día antes', description: 'Fuera del horario de siempre.' },
    ],
  },
  {
    id: 'salud',
    title: 'Salud',
    items: [
      { key: 'salud.ver_propias', label: 'Ver lo de salud en sus clases' },
      { key: 'salud.ver_todas', label: 'Ver lo de salud de todas' },
    ],
  },
  {
    id: 'alumnas',
    title: 'Alumnas',
    items: [
      { key: 'alumnas.ver', label: 'Ver a las alumnas', description: 'Su ficha y su teléfono.' },
      { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Con su nombre, celular y correo.' },
      { key: 'alumnas.datos', label: 'Corregir sus datos', description: 'Nombre, celular y correo.' },
      { key: 'paquetes.vender', label: 'Cobrar y dar un paquete', description: 'En efectivo, tarjeta o transferencia.' },
      { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Sin cobrarlo.' },
      { key: 'clases.devolver', label: 'Devolver una clase', description: 'La que faltó o canceló tarde.' },
      { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Y darle días para usarla.' },
      { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Con su motivo.' },
      { key: 'alumnas.nota', label: 'Escribir la nota de la alumna', description: 'Solo la ve el equipo.' },
    ],
  },
  {
    id: 'caja',
    title: 'Caja',
    items: [
      { key: 'caja.hoy', label: 'Ver las ventas de hoy', description: 'Sin el total del día.' },
      { key: 'caja.ingresos', label: 'Ver todas las ventas y el total', description: 'De cualquier día.' },
      { key: 'caja.corregir', label: 'Corregir cómo pagó, el mismo día', description: 'Solo las ventas de hoy.' },
      { key: 'caja.corregir.otros', label: 'Corregir ventas de otros días', description: 'Cómo pagó, en cualquier fecha.' },
      { key: 'caja.anular', label: 'Cambiar o anular una venta', description: 'Si no ha usado sus clases.' },
      { key: 'caja.reembolsar', label: 'Devolver dinero', description: 'Todo o una parte.' },
      { key: 'caja.corte', label: 'Hacer el corte', description: 'El fondo y el efectivo que entra o sale.' },
      { key: 'codigos.editar', label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan y hasta cuándo.' },
      { key: 'codigos.dar', label: 'Dar un código de clase muestra', description: 'De un solo uso, por celular.' },
      { key: 'pagos.asignar', label: 'Asignar los pagos sin identificar', description: 'A qué venta van, o si se devuelven.' },
    ],
  },
  {
    id: 'ajustes',
    title: 'Ajustes',
    items: [
      { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Sin cambiarlos.' },
      { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre y los lugares.' },
      { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden.' },
      { key: 'cobros.editar', label: 'Cambiar los cobros y recibos', description: 'Formas de pago, IVA y datos del recibo.' },
      { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Las reglas para cancelar, la lista de espera, las pausas, los avisos y el cobro en línea.' },
      { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Términos, privacidad y el ícono de la app.' },
    ],
  },
  {
    id: 'pagina',
    title: 'Tu página',
    items: [
      { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Sin cambiarlos.' },
      { key: 'estudio.editar', label: 'Editar los datos del estudio', description: 'Horario de atención, dirección y redes.' },
      { key: 'equipo.editar', label: 'Editar el equipo', description: 'Fichas, orden y quién se muestra.' },
      { key: 'galeria.editar', label: 'Editar la galería', description: 'Las fotos de tu página.' },
      // Sin "guardados": esa palabra es la señal de que algo terminó de guardarse.
      { key: 'web.publicar', label: 'Publicar', description: 'Mandar los cambios a lumapilates.mx.' },
      { key: 'perfil.proponer', label: 'Proponer cambios a su perfil', description: 'Su foto y su texto.' },
    ],
  },
  {
    id: 'accesos',
    title: 'Accesos',
    items: [
      { key: 'perfil.aprobar', label: 'Aprobar lo que proponen', description: 'Los cambios de perfil del equipo.' },
      { key: 'cuentas.gestionar', label: 'Decidir quién entra al panel', description: 'Invitar, cambiar permisos y dar de baja.' },
    ],
  },
];
