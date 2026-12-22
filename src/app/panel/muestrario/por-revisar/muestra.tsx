'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { VistaPorRevisar } from '@/app/panel/por-revisar/vista';
import { avisarListo } from '@/components/panel/listo';
import type { ActionResult } from '@/lib/action-result';

/** «Guardar» sin servidor: tarda un momento (se ve «Guardando…») y sale bien. */
const accion = () => new Promise<ActionResult>((listo) => setTimeout(() => listo({ ok: true, data: undefined }), 700));

/** La vista de verdad con una acción armada; con `listo`, el aviso «Listo.» al abrir (la hoja ya se cerró). */
export function MuestraPorRevisar({ listo, ...props }: Omit<ComponentProps<typeof VistaPorRevisar>, 'accion'> & { listo: boolean }) {
  const avisado = useRef(false);
  useEffect(() => {
    if (!listo || avisado.current) return;
    avisado.current = true;
    avisarListo('Listo.');
  }, [listo]);
  return <VistaPorRevisar {...props} accion={accion} />;
}
