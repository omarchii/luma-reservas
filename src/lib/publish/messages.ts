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
/**
 * La pastilla de Publicar (arriba, en computadora y en el celular). `text` es lo que se ve; `label`, el nombre
 * que lee el lector de pantalla: siempre empieza con "Publicar" ("Publicar, 3 cambios sin publicar").
 */
export function pillText(view: { count: number; running: boolean }): { state: 'running' | 'changes' | 'done'; text: string; label: string } {
  if (view.running) return { state: 'running', text: 'Publicando…', label: 'Publicar, publicando…' };
  if (view.count > 0) return { state: 'changes', text: countText(view.count), label: `Publicar, ${countText(view.count)}` };
  return { state: 'done', text: 'Todo publicado', label: 'Publicar, todo publicado' };
}
export const publishButtonText = (n: number) => (n === 1 ? 'Publicar 1 cambio' : `Publicar ${n} cambios`);
export const reviewTitle = (n: number) => (n === 1 ? 'Vas a publicar 1 cambio' : `Vas a publicar ${n} cambios`);
/** Debajo de Publicar en "Ver como": se ve todo, pero no se publica ni se regresa nada. */
export const VIEW_AS_NO_PUBLISH = 'Estás viendo como otra persona: aquí no se publica.';

export const LAST_PUBLISH_FAILED = 'La última vez no se pudo publicar. Tus cambios siguen guardados; puedes intentarlo otra vez.';
/** Sin cambios pendientes no hay nada "guardado" que prometer: solo se dice que falló. */
export const LAST_PUBLISH_FAILED_SHORT = 'La última vez no se pudo publicar.';
/** Cuánto dura el aviso con Deshacer después de regresar un cambio (se pausa con el puntero o el foco encima). */
export const UNDO_MS = 20_000;
/** Qué hacer después de una falla, según dónde falló: el aviso a GitHub (internet) o el armado de la página. */
export const FAIL_HINT = {
  aviso: 'Revisa que tengas internet y vuelve a intentar. Si vuelve a pasar, avísale a quien te ayuda con el sistema.',
  construccion: 'Tu página no se pudo armar esta vez. Vuelve a intentar; si vuelve a pasar, avísale a quien te ayuda con el sistema.',
} as const;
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
