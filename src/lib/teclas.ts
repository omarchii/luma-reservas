/** A qué opción lleva una tecla desde la `i` (null: esa tecla no mueve). Las flechas dan la vuelta. */
export function moverEn(tecla: string, i: number, ultimo: number): number | null {
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return i === ultimo ? 0 : i + 1;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return i === 0 ? ultimo : i - 1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return ultimo;
  return null;
}
