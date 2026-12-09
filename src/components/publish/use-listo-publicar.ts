'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { UNDO_MS } from '@/components/kit/undo-toast';
import { listoPublicar } from './listo-publicar';
import { usePublish } from './publish-provider';

/** Muestra el «Listo» (pieza común del paso 4) con «Publicar» a quien puede publicar. Dura lo que el aviso con «Deshacer» (`UNDO_MS`, 7 s): con teclado hay que alcanzar el botón. En «Ver como» nada se guarda: no se llama. */
export function useListoPublicar() {
  const router = useRouter();
  const { view } = usePublish();
  const puede = view.canPublish && !view.readOnly;
  return useCallback(
    (texto = 'Listo.') => {
      const l = listoPublicar(texto, puede);
      const accion = l.accion;
      toast.success(l.mensaje, accion ? { duration: UNDO_MS, action: { label: accion.label, onClick: () => router.push(accion.href) } } : undefined);
    },
    [router, puede],
  );
}
