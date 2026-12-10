import type { PermissionKey } from './catalog';

/**
 * Los 6 grupos de Permisos, en su orden (spec del panel, sección 12; dibujo `PG`, p3-linea.js:308-321). Los usan la cuenta
 * de una persona, la página del puesto y Agregar persona (B0, `GrupoPermisos`). Cubren todo el catálogo, cada permiso una
 * vez (lo comprueba tests/permissions-groups.test.ts). Los textos son los del dibujo, salvo los nombres que fija la
 * sección 12 y los textos donde una regla ya dijo qué tienen que decir (casos de Fable del panel 1, 5, 18 y 20).
 */
export const GRUPO_IDS = ['clases', 'salud', 'alumnas', 'ajustes', 'pagina', 'accesos'] as const;
export type GrupoId = (typeof GRUPO_IDS)[number];

/** `id`: sin espacios ni acentos, para el id del título (`aria-labelledby` lee una lista de ids separados por espacio). */
export type PermissionGroup = { id: GrupoId; title: string; items: { key: PermissionKey; label: string; description: string }[] };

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
      // Sin dibujo (duda nueva: el texto corto de «en todas»; recomendado, este).
      { key: 'clases.nota_todas', label: 'Escribir la nota en todas las clases', description: 'En cualquier clase que vea.' },
      { key: 'reservas.alumnas', label: 'Reservar por una alumna', description: 'Reservar, cambiar o cancelar.' },
      { key: 'pausas.contestar', label: 'Contestar pausas', description: 'Aceptar o no las que piden.' },
      // El dibujo dice solo «Se les regresa su clase y se les avisa.»; la regla de ese mismo día, de los casos de Fable 1 (duda nueva).
      { key: 'clases.cancelar', label: 'Cancelar una clase o un día', description: 'Se les regresa su clase y se les avisa. Una clase que no se dio, también ese mismo día.' },
      { key: 'clases.mover', label: 'Mover una clase', description: 'A otra hora del mismo día.' },
      // El dibujo dice solo «Solo esa clase.»; hasta cuándo y el aviso, de los casos de Fable 5 (duda nueva).
      { key: 'clases.coach', label: 'Cambiar de coach un día', description: 'Solo esa clase, hasta que termina. Si no ha empezado, se les avisa a las alumnas.' },
      { key: 'clases.abrir', label: 'Agregar una clase o abrir un día antes', description: 'Fuera del horario de siempre.' },
    ],
  },
  {
    id: 'salud',
    title: 'Salud',
    items: [
      // El dibujo dice «De hoy y de los últimos días.»; «en adelante», de los casos de Fable 18 (duda nueva).
      { key: 'salud.ver_propias', label: 'Ver lo de salud en sus clases', description: 'De hoy en adelante y de los últimos días.' },
      // El dibujo dice «En cualquier clase y en la ficha.»; «de cualquier fecha», de los casos de Fable 20 (duda nueva).
      { key: 'salud.ver_todas', label: 'Ver lo de salud de todas', description: 'En cualquier clase, de cualquier fecha, y en la ficha.' },
    ],
  },
  {
    id: 'alumnas',
    title: 'Alumnas',
    items: [
      { key: 'alumnas.ver', label: 'Ver a las alumnas', description: 'Su ficha y su teléfono.' },
      { key: 'alumnas.alta', label: 'Dar de alta a una alumna', description: 'Con su nombre, celular y correo.' },
      { key: 'alumnas.datos', label: 'Corregir sus datos', description: 'Nombre, celular y correo.' },
      { key: 'paquetes.vender', label: 'Vender un paquete', description: 'Y anotar cómo pagó.' },
      { key: 'paquetes.cortesia', label: 'Dar un paquete de cortesía', description: 'Sin cobrarlo.' },
      { key: 'clases.devolver', label: 'Devolver una clase', description: 'La que faltó o canceló tarde.' },
      { key: 'clases.devolver_vencido', label: 'Devolver con el paquete vencido', description: 'Y darle días para usarla.' },
      { key: 'saldo.ajustar', label: 'Ajustar clases y vigencia', description: 'Con su motivo.' },
      { key: 'alumnas.nota', label: 'Escribir la nota de la alumna', description: 'Solo la ve el equipo.' },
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
