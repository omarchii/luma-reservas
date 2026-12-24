'use client';

import { forwardRef, useId, useImperativeHandle, useState } from 'react';
import { pagoDePruebaAccion } from '@/app/alumna/_acciones/compra-prueba';
import { ETIQUETAS } from '@/app/dev/pasarela/[ref]/botones';
import type { MotivoRechazo } from '@/db/schema';
import type { ActionResult } from '@/lib/action-result';
import { PAGO } from '@/lib/alumna/compra-textos';
import type { AccionDePrueba } from '@/lib/compra/pago-de-prueba';
import { cn } from '@/lib/utils';

/*
 * El lugar de la pieza de cobro dentro de Pago (T3 paso 5), con el tamaño que midió el dibujo para la de Conekta
 * (`.go-ck` de `mas-3e-o.css`): a todo el ancho de la columna y hasta 550 (342 × 342 a 390, 312 × 342 a 360, 512 × 374 a
 * 768, 496 × 374 a 1024, 550 × 374 desde 1280); su blanco, esquinas de 6, sombra, y 16 de margen en celular y 24 en
 * tableta y computadora. La pieza real de Conekta la monta la 3b-2 aquí mismo: este archivo no escribe nada de Conekta.
 * Por ahora, fuera de producción, la pieza de prueba del simulado (respuesta 2 del usuario): elige qué hace el pago y
 * nuestro botón «Pagar» se lo manda (`enviar`). Herramienta de pruebas, como /dev/pasarela: HTML simple.
 */

/**
 * Cómo le fue a la pieza al mandar el pago. Es dinero, así que manda la duda (spec 3b §17, caso 3):
 * - `fallo`: **solo** con la certeza de que el pago no salió (la pieza lo sabe: no llegó a mandar nada, o se lo dijeron).
 * - `enviado`: salió.
 * - `sin_red`: no llegó respuesta. Pudo salir y perderse la respuesta: se trata como `enviado`.
 * Todo lo que no sea seguro (se acabó el tiempo, un error que no dice si cobró, una promesa que se rechaza) es `sin_red` o
 * `enviado`, nunca `fallo`. Ninguno dice que se cobró: eso lo dice el servidor.
 */
export type EnvioPieza = 'enviado' | 'sin_red' | 'fallo';
export type PiezaCobroRef = { enviar(): Promise<EnvioPieza> };

/**
 * Lo que contestó `pagoDePruebaAccion`: sin respuesta (null), `sin_red`; `ok: false` es un error que no dice si se movió, así que
 * va como `enviado`; solo `false`, seguro que no movió nada, es `fallo`.
 */
export function envioDe(r: ActionResult<boolean> | null): EnvioPieza {
  if (r === null) return 'sin_red';
  return r.ok && !r.data ? 'fallo' : 'enviado';
}

export const PIEZA = 'block w-full max-w-[550px] h-[342px] rounded-[6px] bg-[#FDFEFF] p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,.1),0_2px_4px_-1px_rgba(0,0,0,.06)] min-[600px]:h-[374px] min-[600px]:p-6';

type Props = {
  saleId: string;
  /** La pieza de prueba del simulado (solo fuera de producción). Sin ella, el lugar vacío que llenará la 3b-2. */
  prueba: boolean;
  motivos: readonly MotivoRechazo[];
  /** Mientras paga: su contenido baja a 45 % y no se toca. */
  quieta: boolean;
};

export const PiezaCobro = forwardRef<PiezaCobroRef, Props>(function PiezaCobro({ saleId, prueba, motivos, quieta }, ref) {
  const [accion, setAccion] = useState<AccionDePrueba>('pagar');
  const [motivo, setMotivo] = useState<MotivoRechazo>(motivos[0] ?? 'fondos');
  const nombre = useId();

  useImperativeHandle(
    ref,
    () => ({
      async enviar() {
        if (!prueba) return 'fallo';
        return envioDe(await pagoDePruebaAccion(saleId, accion === 'rechazar_intento' ? { accion, motivo } : { accion }).catch(() => null));
      },
    }),
    [prueba, saleId, accion, motivo],
  );

  return (
    // Mientras paga se atenúa solo el contenido de la pieza, sin transición (`.go-ck-q .go-ck-c{opacity:.45}`, M8).
    <section aria-label={PAGO.piezaAria} data-pieza-cobro className={cn(PIEZA, quieta && 'pointer-events-none')}>
      {prueba ? (
        <fieldset className={cn('flex h-full flex-col gap-3 font-sans text-sm leading-5 text-ink', quieta && 'opacity-45')} disabled={quieta}>
          <legend className="mb-2 text-xs font-semibold tracking-[.08em] uppercase">Pago de prueba</legend>
          {(['pagar', 'rechazar_intento', 'vencer'] as const).map((a) => (
            <label key={a} className="flex items-center gap-2">
              <input type="radio" name={nombre} value={a} checked={accion === a} onChange={() => setAccion(a)} />
              <span>{ETIQUETAS[a]}</span>
            </label>
          ))}
          {accion === 'rechazar_intento' ? (
            <label className="flex items-center gap-2">
              <span>Motivo</span>
              <select value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoRechazo)} className="rounded-[4px] border border-[#D8D8E8] bg-white px-2 py-1">
                {motivos.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </fieldset>
      ) : null}
    </section>
  );
});
