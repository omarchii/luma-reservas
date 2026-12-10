'use client';

import { toast } from 'sonner';
import { showUndo } from '@/components/kit/undo-toast';
import type { ActionResult } from '@/lib/action-result';

/**
 * «Listo» arriba, con su palomita (b1-toast, p1-linea.css:23-27 y p1-linea.js:23; la ropa la pone sonner.tsx). Con
 * `deshacer`, lleva «Deshacer» (`showUndo`, 7 s); con `hecho`, el aviso de después sale de lo que devolvió deshacer.
 * Solo donde la spec lo dice.
 */
export function avisarListo<T = unknown>(texto: string, deshacer?: () => Promise<ActionResult<T>>, hecho?: (data: T) => string): void {
  if (deshacer) showUndo(texto, deshacer, hecho, 'listo');
  else toast.success(texto);
}
