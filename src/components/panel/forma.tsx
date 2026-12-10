'use client';

import { motion, useReducedMotion } from 'motion/react';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/**
 * Cargando con la forma de lo que viene (c-hueso, libre-c.css:49 y 53): huesos de `alto` px (en rem, para la letra
 * grande) que bajan a .55 y regresan en 1,4 s; con movimiento reducido, quietos. Sin círculo que gira (spec 3).
 */
export function Forma({ alto = 64, renglones = 3, className }: { alto?: number; renglones?: number; className?: string }) {
  const quieto = useReducedMotion();
  return (
    <div role="status" className={cn('flex flex-col gap-2.5', className)}>
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: Math.max(1, renglones) }, (_, i) => (
        <motion.span
          key={i}
          aria-hidden
          data-hueso=""
          className="block rounded-[0.5rem] bg-hueso"
          style={{ height: `${alto / 16}rem` }}
          animate={quieto ? undefined : { opacity: [1, 0.55, 1] }}
          transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity }}
        />
      ))}
    </div>
  );
}
