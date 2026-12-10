'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { GUARDAR_ATTR, pedirSalir } from '@/components/kit/guardar';
import { showAviso } from '@/components/kit/undo-toast';
import { listoPublicar } from './listo-publicar';
import { usePublish } from './publish-provider';

/**
 * Muestra el «Listo» (pieza común del paso 4) con «Publicar» a quien puede publicar. Con botón va por `showAviso`:
 * dura lo que el aviso con «Deshacer» (`UNDO_MS`, 7 s) y se pausa con el foco del teclado o el cursor, para que
 * quien llega con Tab alcance el botón (WCAG 2.2.1); «Publicar» lleva una sola vez. En «Ver como» nada se guarda: no se llama.
 */
export function useListoPublicar() {
  const router = useRouter();
  const { view } = usePublish();
  const puede = view.canPublish && !view.readOnly;
  return useCallback(
    (texto = 'Listo.') => {
      const l = listoPublicar(texto, puede);
      const accion = l.accion;
      if (accion) {
        // Si siguió escribiendo después de guardar, pregunta como la ✕ o un enlace. El aviso ya no existe al cerrarse la
        // hoja: el foco va al botón de guardar.
        const ir = () => router.push(accion.href);
        const publicar = () => {
          if (!pedirSalir(ir, document.querySelector<HTMLElement>(`[${GUARDAR_ATTR}]`))) ir();
        };
        showAviso(l.mensaje, { label: accion.label, onClick: publicar }, 'listo');
      } else toast.success(l.mensaje);
    },
    [router, puede],
  );
}
