'use client';

import NumberFlow from '@number-flow/react';
import { useEffect, useState } from 'react';
import { Copo } from '@/components/alumna/copo';
import type { SaldoCardTexto } from '@/lib/alumna/tu-paquete';
import { cn } from '@/lib/utils';

/**
 * Tu saldo en una tarjeta blanca (`saldoLadoPc` del diseño, forma «tarjeta»): el número grande, «clases te quedan»
 * y «de 8 · vence 30 dic». Dice lo mismo que el boleto de Paquetes (`saldoCardTexto`): por vencer, en pausa (número
 * apagado y copo), dos paquetes, empieza otro día. El número sube contando al entrar (con «reducir movimiento», NumberFlow no anima).
 */
export function SaldoCard({ texto, className }: { texto: SaldoCardTexto; className?: string }) {
  const { big, title, sub, acento, copo, apagado, sinNumero } = texto;
  const target = typeof big === 'number' ? big : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return (
    <div className={cn('flex items-center gap-3 rounded-[20px] bg-(--a-card) px-4 py-3.5', className)}>
      {/* NumberFlow trae aire arriba y abajo para su máscara: el renglón se queda en 38 px, como `.lado-p .num`. */}
      <span aria-hidden data-saldo-num className={cn('flex h-[38px] items-center font-heading text-[38px] leading-none tabular-nums', apagado && 'opacity-45')}>
        {typeof big === 'number' ? <NumberFlow value={shown} /> : big}
      </span>
      <span data-saldo-texto className="flex min-w-0 flex-col gap-0.5 text-sm leading-[1.3] whitespace-nowrap">
        <b className="font-medium">
          {/* «Aún sin paquete» se lee sin el 0. */}
          {sinNumero || big === '∞' ? null : <span className="sr-only">{big} </span>}
          {title}
        </b>
        <span className="flex items-start gap-[5px] leading-[1.45] whitespace-normal text-(--a-txt2)">
          {/* El copo nuevo va a 18 px con trazo de 1.5 (`.ic.copo` de mas-2d.css, H16), centrado en el primer renglón. */}
          {copo ? <Copo aria-hidden className="mt-px size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} /> : null}
          {/* Si no cabe en un renglón, se corta en el «·» y nunca a media fecha («de 12 ·» / «vence 3 ene»). */}
          <span className="min-w-0">
            {sub.split(' · ').map((t, i, all) =>
              t ? (
                <span key={i} className="whitespace-nowrap">
                  {t}
                  {i < all.length - 1 ? ' · ' : ''}
                </span>
              ) : null,
            )}
            {acento ? <b className="font-medium whitespace-nowrap text-em">{acento}</b> : null}
          </span>
        </span>
      </span>
    </div>
  );
}
