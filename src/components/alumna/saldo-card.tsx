'use client';

import NumberFlow from '@number-flow/react';
import { useEffect, useState } from 'react';
import type { SaldoTexto } from '@/lib/alumna/saldo';
import { cn } from '@/lib/utils';

/**
 * Tu saldo en una tarjeta blanca (`saldoLadoPc` del diseño, forma «tarjeta»): el número grande, «clases te quedan»
 * y «de 8 · vence 30 dic». El número sube contando al entrar (con «reducir movimiento», NumberFlow no anima).
 */
export function SaldoCard({ texto, className }: { texto: SaldoTexto; className?: string }) {
  const { big, title, sub, sinNumero } = texto;
  const target = typeof big === 'number' ? big : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  return (
    <div className={cn('flex items-center gap-3 rounded-[20px] bg-(--a-card) px-4 py-3.5', className)}>
      {/* NumberFlow trae aire arriba y abajo para su máscara: el renglón se queda en 38 px, como `.lado-p .num`. */}
      <span aria-hidden data-saldo-num className="flex h-[38px] items-center font-heading text-[38px] leading-none tabular-nums">
        {typeof big === 'number' ? <NumberFlow value={shown} /> : big}
      </span>
      <span data-saldo-texto className="flex min-w-0 flex-col gap-0.5 text-sm leading-[1.3] whitespace-nowrap">
        <b className="font-medium">
          {/* «Aún sin paquete» se lee sin el 0. */}
          {sinNumero ? null : <span className="sr-only">{big} </span>}
          {title}
        </b>
        <span className="leading-[1.45] text-(--a-txt2)">{sub}</span>
      </span>
    </div>
  );
}
