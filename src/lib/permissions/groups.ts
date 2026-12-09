import type { PermissionKey } from './catalog';

/** `id`: sin espacios ni acentos, para el id del título (`aria-labelledby` lee una lista de ids separados por espacio). */
export type PermissionGroup = { id: string; title: string; items: { key: PermissionKey; label: string; description: string }[] };

/** Los permisos en grupos, con las palabras de la pantalla de una cuenta. Cubren todo el catálogo (lo comprueba tests/permissions-groups.test.ts). */
export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  {
    id: 'perfil',
    title: 'Su perfil',
    items: [{ key: 'perfil.proponer', label: 'Proponer cambios a su perfil', description: 'Su foto y su texto. Gerencia los revisa antes de publicarse.' }],
  },
  {
    id: 'pagina',
    title: 'Tu página',
    items: [
      { key: 'estudio.ver', label: 'Ver los datos del estudio', description: 'Teléfono, dirección y horarios, sin cambiarlos.' },
      { key: 'estudio.editar', label: 'Editar los datos del estudio', description: 'Horario, dirección, contacto y redes.' },
      { key: 'equipo.editar', label: 'Editar el equipo', description: 'Fichas de todas, orden y quién se muestra.' },
      { key: 'galeria.editar', label: 'Editar la galería', description: 'Las fotos de tu página y sus descripciones, menos las del equipo.' },
      // Sin "guardados": esa palabra es la señal de que algo terminó de guardarse.
      { key: 'web.publicar', label: 'Publicar', description: 'Mandar a lumapilates.mx los cambios que ya están listos.' },
    ],
  },
  {
    id: 'accesos',
    title: 'Accesos',
    items: [
      { key: 'perfil.aprobar', label: 'Aprobar lo que proponen las coaches', description: 'Revisar, ajustar, aprobar o regresar solicitudes.' },
      { key: 'cuentas.gestionar', label: 'Decidir quién entra al panel', description: 'Invitar, cambiar permisos y desactivar cuentas.' },
    ],
  },
  {
    id: 'clases',
    title: 'Clases y reservas',
    items: [
      { key: 'clases.ver_todas', label: 'Ver todas las clases', description: 'Las clases de cada día, quién viene y en qué reformer.' },
      { key: 'clases.ver_propias', label: 'Ver sus clases', description: 'Solo las clases que da: quién viene y en qué reformer.' },
      { key: 'lista.pasar', label: 'Pasar lista en sus clases', description: 'Marcar quién llegó a las clases que da, ese mismo día.' },
      { key: 'lista.corregir', label: 'Corregir una lista', description: 'Cambiar quién llegó en una clase que ya terminó.' },
      { key: 'salud.ver_propias', label: 'Ver lo de salud en sus clases', description: 'Lesión, embarazo y contacto de emergencia de sus alumnas, de hoy en adelante y de los últimos días. Lesión y embarazo, solo si ellas dieron su permiso.' },
      { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lo mismo, en cualquier clase que vea, de cualquier fecha, y en la ficha de cada alumna. Lesión y embarazo, solo si ellas dieron su permiso.' },
      { key: 'clases.nota', label: 'Escribir la nota de la clase', description: 'Una nota corta para el equipo; una coach la escribe solo en las clases que da. Las alumnas nunca la ven.' },
      { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Buscarla y reservar, cambiar o cancelar su clase.' },
      { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Aceptar o no las pausas que piden las alumnas.' },
      { key: 'clases.cancelar', label: 'Cancelar una clase o cerrar un día', description: 'A cada alumna se le regresa su clase y se le avisa. Una clase que no se dio, también ese mismo día.' },
      { key: 'clases.mover', label: 'Mover una clase', description: 'Cambiar su hora dentro del mismo día. Se les avisa a las alumnas.' },
      { key: 'clases.coach', label: 'Cambiar la coach de un día', description: 'Poner a otra coach en una clase, hasta que termina. Si no ha empezado, se les avisa a las alumnas.' },
      { key: 'clases.abrir', label: 'Abrir una clase o un día antes', description: 'Fuera del horario de siempre.' },
    ],
  },
  {
    id: 'alumnas',
    title: 'Alumnas',
    items: [
      { key: 'alumnas.ver', label: 'Ver las alumnas', description: 'La lista y la ficha de cada una, con su teléfono.' },
      { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Registrar a una alumna nueva.' },
      { key: 'alumnas.datos', label: 'Corregir sus datos', description: 'Nombre, celular y correo.' },
      { key: 'alumnas.nota', label: 'Escribir la nota de una alumna', description: 'Su coach la ve en sus clases. La alumna nunca.' },
      { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Y anotar cómo pagó.' },
      { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Sin cobrar.' },
      { key: 'clases.devolver', label: 'Devolver una clase', description: 'La que perdió por faltar o cancelar tarde.' },
      { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Y darle días para tomarla.' },
      { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Cuántas le quedan y cuándo vence.' },
    ],
  },
  {
    id: 'ajustes',
    title: 'Ajustes',
    items: [
      { key: 'ajustes.ver', label: 'Ver paquetes y políticas', description: 'Sin cambiarlos.' },
      { key: 'horario.editar', label: 'Cambiar el horario y los reformers', description: 'El horario de siempre y los lugares.' },
      { key: 'paquetes.editar', label: 'Cambiar los paquetes', description: 'Precios, vigencias y cuáles se venden.' },
      { key: 'politicas.editar', label: 'Cambiar las políticas', description: 'Cancelar, lista de espera, pausas y avisos.' },
      { key: 'textos.editar', label: 'Cambiar los textos y el ícono', description: 'Términos, privacidad y el ícono de la app.' },
    ],
  },
];
