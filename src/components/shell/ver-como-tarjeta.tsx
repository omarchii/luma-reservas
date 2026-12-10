'use client';

import { Eye } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { stopViewAsAction } from '@/app/panel/ver-como/actions';
import { LIGA } from '@/components/kit/renglon-dato';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';

/**
 * «Ver como» (bloque 5, `vercomo`, p5-linea.css:172-183): una tarjeta que flota abajo, en vez de la franja de arriba.
 * En el celular va encima de la barra de partes con 12 de aire (92 con la barra de 80; sigue a `--bottom-h` por el área
 * segura) y de la tarjeta de Publicar (`--float-h`); en computadora, al centro, a 24 del borde. Nada se guarda en este
 * modo (el servidor no escribe, `runEquipoAction`): aquí solo va el aviso. Entra subiendo 8 (`b5x-entra`, p5-v2.css:224)
 * con la curva de la alumna, sin movimiento si se pidió menos.
 */
export function VerComoTarjeta({ viewAs }: { viewAs: { name: string } | { ended: true } }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        role="region"
        aria-label="Ver como"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: CURVA_UI }}
        className={cn(
          'fixed inset-x-4 bottom-[calc(var(--bottom-h)+0.75rem+var(--float-h))] z-40 flex min-h-14 items-center gap-2.5 rounded-[1.25rem] bg-surface px-4 py-1.5 text-sm leading-[1.3] text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)]',
          'lg:right-auto lg:bottom-6 lg:left-1/2 lg:w-max lg:max-w-[calc(100vw-3rem)] lg:-translate-x-1/2 lg:gap-3.5',
        )}
      >
        <Eye aria-hidden className="size-[1.375rem] flex-none text-em" />
        <p className="min-w-0 flex-1">
          {'name' in viewAs ? (
            <>
              Viendo como <b className="font-semibold">{viewAs.name}</b>
            </>
          ) : (
            <>«Ver como» terminó</>
          )}
        </p>
        <form action={stopViewAsAction} className="flex-none">
          {/* 48 de alto para el dedo; en computadora 44, y la tarjeta mide 56 como en el dibujo (ahí la liga es de 40). */}
          <button type="submit" className={cn(LIGA, 'min-h-12 text-em lg:min-h-11')}>
            Volver a mi panel
          </button>
        </form>
      </motion.div>
    </MotionConfig>
  );
}
