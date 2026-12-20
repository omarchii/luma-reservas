/** Lo que ya le salió en este aparato tras su primera reserva. Si el navegador no guarda nada, puede volver a salir. */
const KEY = { recordatorio: 'luma-alumna-recordatorio', instalar: 'luma-alumna-instalar' } as const;

export function visto(k: keyof typeof KEY): boolean {
  try {
    return localStorage.getItem(KEY[k]) === '1';
  } catch {
    return false;
  }
}

export function marcarVisto(k: keyof typeof KEY): void {
  try {
    localStorage.setItem(KEY[k], '1');
  } catch {
    // Sin almacenamiento: no pasa nada, solo puede volver a salir.
  }
}

const ESPERA_AVISOS = 'luma-alumna-avisos-espera';

/** El día (de Cancún) en que otra hoja al abrir hizo esperar a «¿Te recordamos tus clases?», o null. */
export function esperoAvisos(): string | null {
  try {
    return localStorage.getItem(ESPERA_AVISOS);
  } catch {
    return null;
  }
}

/** Ese día los avisos esperan: el regalo (o la meta, o el lugar liberado) va primero y los avisos otro día (`DIBUJO-l` §4). */
export function marcarEsperaAvisos(hoy: string): void {
  try {
    localStorage.setItem(ESPERA_AVISOS, hoy);
  } catch {
    // Sin almacenamiento: puede salir el mismo día, después de la otra hoja.
  }
}
