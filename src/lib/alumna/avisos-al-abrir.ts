/**
 * «¿Te recordamos tus clases?» al abrir LÜMA desde su inicio (C10 de la crítica 1, `l-avs` de `DIBUJO-l`): sale una sola
 * vez, la primera vez que la abre instalada, aunque no haya reservado. El iPhone solo deja pedir el permiso con la app
 * instalada y tras un toque: por eso la hoja y su botón. Si al abrir sale otra hoja (el lugar que se liberó, la meta o el
 * regalo), los avisos esperan a otro día (`DIBUJO-l` §4). En computadora no sale: no está dibujada ahí.
 */
export type AlAbrir = {
  instalada: boolean;
  /** `Notification.permission`, o null si el navegador no tiene avisos. */
  permiso: NotificationPermission | null;
  /** Ya se le preguntó en este aparato, aquí o en Reserva hecha (la misma marca, `visto('recordatorio')`). */
  yaPreguntado: boolean;
  computadora: boolean;
  /** Al abrir sale otra hoja. */
  otraHoja: boolean;
  /** El día de Cancún en que otra hoja la hizo esperar, o null. */
  espero: string | null;
  hoy: string;
};

export type QuePasaAlAbrir = 'preguntar' | 'esperar' | 'nada';

export function avisosAlAbrir(a: AlAbrir): QuePasaAlAbrir {
  if (!a.instalada || a.computadora || a.permiso !== 'default' || a.yaPreguntado) return 'nada';
  if (a.otraHoja) return 'esperar';
  return a.espero === a.hoy ? 'nada' : 'preguntar';
}

/** «3 horas», «1 hora»: las del recordatorio (ajuste del estudio). */
export const horasDe = (n: number) => `${n} ${n === 1 ? 'hora' : 'horas'}`;

/**
 * El aviso al contestar la pregunta del iPhone (`DIBUJO-l` §6). Si la cierra sin contestar, como si dijera que no. Sin avisos
 * en el navegador, nada.
 */
export function avisoTrasPermiso(permiso: NotificationPermission | 'no-disponible', horas: string): string | null {
  if (permiso === 'granted') return `Listo: te avisamos ${horas} antes.`;
  if (permiso === 'denied' || permiso === 'default') return 'Sin avisos. Préndelos en Cuenta, Avisos.';
  return null;
}
