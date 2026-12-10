import type { ChangeSide, ChangeTarget } from './diff';

export type PhotoUrls = { small: string; large: string; focus?: { x: number; y: number } };

/** Un renglón de "Vas a publicar", listo para la pantalla (fotos con dirección, no con clave). */
export type ChangeView = {
  id: string;
  target: ChangeTarget;
  summary: string;
  /** De quién o de qué es: el nombre de la persona, "la galería, foto 3"… (para describir las fotos). */
  subject: string;
  doneMessage: string;
  revertLabel: string;
  before: ChangeSide<PhotoUrls>;
  after: ChangeSide<PhotoUrls>;
  canRevert: boolean;
  fingerprint: string;
  who: string | null;
  when: string | null;
};

/** Lo que sabe el panel sobre la página publicada. */
export type PublishView = {
  canPublish: boolean;
  /** "Ver como": se ve lo mismo que la persona vista, pero Publicar y Regresar van apagados. */
  readOnly: boolean;
  count: number;
  /** Cambios sin publicar de cada pantalla, para todas las personas (también para quien no publica). */
  countByArea: { estudio: number; equipo: number; galeria: number };
  /** Vacía para quien no puede publicar: solo ve el número. */
  changes: ChangeView[];
  /** Espacios de la galería con foto y sin descripción. */
  missingAlt: number[];
  /** Grupos de Datos del estudio cuyo valor guardado ya no sirve: con alguno no se puede publicar. Vacía para quien no publica. */
  invalidSettings: string[];
  /** La que está en curso; startedAt (ISO) para retomar los pasos de "Publicando" donde van. */
  running: { numero: number; startedAt: string } | null;
  lastDone: { numero: number; when: string; by: string | null } | null;
  /** La última publicación terminó mal (y es más nueva que la última buena). */
  lastFailed: { numero: number } | null;
  /** Dónde falló la última: al pedir la publicación ('aviso') o al armar la página ('construccion'). */
  lastFailedReason: 'aviso' | 'construccion' | null;
};

/**
 * Un renglón del historial de publicaciones. `startup`: la publicación de arranque (no la pidió nadie).
 * `byName` null sin ser el arranque: la pidió alguien cuyo nombre no se muestra (Soporte).
 * `cambios`: cuántos llevó, contado al leer contra la publicación lista anterior; null en el arranque o sin copia que comparar.
 */
export type PublicationRow = { numero: number; status: 'publicando' | 'lista' | 'fallo'; when: string; byName: string | null; startup: boolean; cambios: number | null };
