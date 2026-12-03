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
