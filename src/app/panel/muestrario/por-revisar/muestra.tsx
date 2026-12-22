'use client';

import { useEffect, useRef, type ComponentProps } from 'react';
import { VistaPorRevisar } from '@/app/panel/por-revisar/vista';
import { avisarListo } from '@/components/panel/listo';
import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';

/** «Guardar» sin servidor: tarda un momento (se ve «Guardando…») y sale bien. */
const accion = () => new Promise<ActionResult>((listo) => setTimeout(() => listo({ ok: true, data: undefined }), 700));

/** «Sí, anotarlo» sin servidor: tarda un momento (se ve «Preguntando a Conekta…») y Conekta confirma todo. */
const accionDevuelto = () => new Promise<ActionResult<DevueltoFuera>>((listo) => setTimeout(() => listo({ ok: true, data: { tipo: 'anotado', anotadoCents: 210000, devueltoCents: 210000, faltaCents: 0, folios: ['D-0007'] } }), 700));

/** La vista de verdad con acciones armadas; con `listo`, ese aviso al abrir (la hoja ya se cerró). */
export function MuestraPorRevisar({ listo, ...props }: Omit<ComponentProps<typeof VistaPorRevisar>, 'accion' | 'accionDevuelto'> & { listo: string | null }) {
  const avisado = useRef(false);
  useEffect(() => {
    if (!listo || avisado.current) return;
    avisado.current = true;
    avisarListo(listo);
  }, [listo]);
  return <VistaPorRevisar {...props} accion={accion} accionDevuelto={accionDevuelto} />;
}
