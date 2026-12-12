'use client';

import { motion, useReducedMotion } from 'motion/react';
import { CURVA_UI } from '@/lib/curva';

/** Un hueso (`c-hueso`, libre-c.css:49, 53): `--hueso`, baja a .55 y regresa en 1,4 s; con movimiento reducido, quieto. */
function Hueso({ className, quieto }: { className: string; quieto: boolean }) {
  return (
    <motion.i
      aria-hidden
      data-hueso=""
      className={`block bg-hueso ${className}`}
      animate={quieto ? undefined : { opacity: [1, 0.55, 1] }}
      transition={quieto ? undefined : { duration: 1.4, ease: CURVA_UI, repeat: Infinity }}
    />
  );
}

/**
 * Cargando la lista de Alumnas con su forma (`p.lista.que=carga`, p2-linea.js:80): cinco tarjetas de renglón (`b2-al`,
 * p2-linea.css:16, 23-24) con la foto de 40 y dos renglones (46 % de 16 y 70 % de 12). «Cargando a las alumnas» va solo
 * para el lector (`aria-label`), como el dibujo. La usan `loading.tsx` (al entrar) y la lista si llega sin datos.
 */
export function FormaDeLista() {
  const quieto = !!useReducedMotion();
  return (
    <div aria-busy="true" aria-label="Cargando a las alumnas" className="flex flex-col gap-2 lg:gap-1.5">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex min-h-[4.75rem] items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-3 shadow-card">
          <Hueso quieto={quieto} className="size-10 shrink-0 rounded-full" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Hueso quieto={quieto} className="mt-1 h-4 w-[46%] rounded-[0.5rem]" />
            <Hueso quieto={quieto} className="mt-1 h-3 w-[70%] rounded-[0.5rem]" />
          </span>
        </div>
      ))}
    </div>
  );
}
