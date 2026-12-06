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
      { key: 'salud.ver_todas', label: 'Ver lo de salud en todas las clases', description: 'Lo mismo, en cualquier clase que vea y de cualquier fecha. Lesión y embarazo, solo si ellas dieron su permiso.' },
      { key: 'clases.nota', label: 'Escribir la nota de la clase', description: 'Una nota corta para el equipo; una coach la escribe solo en las clases que da. Las alumnas nunca la ven.' },
      { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Buscarla y reservar, cambiar o cancelar su clase.' },
      { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Aceptar o no las pausas que piden las alumnas.' },
      { key: 'clases.cancelar', label: 'Cancelar una clase o cerrar un día', description: 'A cada alumna se le regresa su clase y se le avisa. Una clase que no se dio, también ese mismo día.' },
      { key: 'clases.mover', label: 'Mover una clase', description: 'Cambiar su hora dentro del mismo día. Se les avisa a las alumnas.' },
      { key: 'clases.coach', label: 'Cambiar la coach de un día', description: 'Poner a otra coach en una clase, hasta que termina. Si no ha empezado, se les avisa a las alumnas.' },
    ],
  },
];
