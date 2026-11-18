// Sin dependencias del servidor: lo usan también los componentes del navegador.

import { joinEs } from '@/lib/text';

export const PUBLISH_FAILED = 'No se pudo publicar. Tus cambios siguen guardados. Intenta de nuevo.';
export const ALREADY_PUBLISHING = 'Ya se está publicando. Cuando termine podrás publicar lo que falte.';
export const NOTHING_TO_PUBLISH = 'Tu página está al día. No hay nada nuevo por publicar.';
export const MISSING_ALT = 'Primero describe la foto que falta en la galería. Después podrás publicar.';
export const CHANGE_GONE = 'Alguien más cambió esto hace un momento. Ya ves lo nuevo.';
export const NOT_REVERTIBLE = 'Este cambio no se puede regresar desde aquí. Cámbialo desde su pantalla.';
export const WAIT_PUBLISHING = 'Espera a que termine de publicarse tu página.';
export const PUBLISH_DONE = '¡Listo! Tu página ya está actualizada';

export const countText = (n: number) => (n === 1 ? '1 cambio sin publicar' : `${n} cambios sin publicar`);
export const publishButtonText = (n: number) => (n === 1 ? 'Publicar 1 cambio' : `Publicar ${n} cambios`);
export const reviewTitle = (n: number) => (n === 1 ? 'Vas a publicar 1 cambio' : `Vas a publicar ${n} cambios`);
/** Debajo de Publicar en "Ver como": se ve todo, pero no se publica ni se regresa nada. */
export const VIEW_AS_NO_PUBLISH = 'Estás viendo como otra persona: aquí no se publica.';

export const LAST_PUBLISH_FAILED = 'La última vez no se pudo publicar. Tus cambios siguen guardados; puedes intentarlo otra vez.';
export const savedWaitText = (n: number) =>
  n === 1 ? 'Ya está guardado. Una dueña lo revisa y lo publica en tu página.' : 'Ya están guardados. Una dueña los revisa y los publica en tu página.';
export const savedNotVisibleText = (n: number) =>
  n === 1 ? 'Ya está guardado. Todavía no se ve en tu página.' : 'Ya están guardados. Todavía no se ven en tu página.';

/**
 * "hoy, 10:32, por Ximena" (o sin "por" si la hizo el sistema): el final de las tres frases de la última
 * publicación ("publicada …", "Tu página se publicó …", "Última publicación: …"), cada una con su comienzo.
 */
export const whenByText = (when: string, by: string | null) => `${when}${by ? `, por ${by}` : ''}`;

export const invalidSettingsMessage = (labels: string[]) =>
  `Antes de publicar, revisa Datos del estudio: ${joinEs(labels)} ${labels.length === 1 ? 'tiene un dato' : 'tienen datos'} que no sirve${labels.length === 1 ? '' : 'n'}.`;
