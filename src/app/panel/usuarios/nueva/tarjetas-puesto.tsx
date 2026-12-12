'use client';

import { CircleCheck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CSSProperties } from 'react';
import { IconoPuesto } from '@/components/panel/puestos/icono-puesto';
import { CURVA_UI } from '@/lib/curva';
import { fraseDePuesto } from '@/lib/puestos/frase';
import { cn } from '@/lib/utils';
import type { PuestoParaInvitar } from './textos';

/**
 * «¿Qué va a hacer en el panel?»: un radio por puesto, en tarjetas (bloque 5, `invitarH`, p5-v2.css:191-201): una
 * por renglón y, desde 500 de ancho del formulario, de tres en tres, de pie. Con cuatro o más, chicas (bloque 7,
 * `invitar7`, p7-puesto.css:49-53): ícono o inicial y nombre, sin frase; de dos en dos desde 500. Radios de verdad: las
 * flechas cambian de puesto y el lector dice cuál está elegido. La frase de cada puesto es la de «Su puesto»
 * (`fraseDePuesto`, 'puesto'). `animar`: el brinquito del círculo, solo después de que la persona elige.
 */
export function TarjetasDePuesto({
  puestos,
  elegido,
  chicas,
  animar,
  alElegir,
}: {
  puestos: PuestoParaInvitar[];
  elegido: string | null;
  chicas: boolean;
  animar: boolean;
  alElegir: (clave: string) => void;
}) {
  const quieto = useReducedMotion();
  return (
    <div data-chicas={chicas ? '' : undefined} className={cn('grid grid-cols-1 gap-2.5', chicas ? '@min-[31.25rem]/forma:grid-cols-2' : '@min-[31.25rem]/forma:grid-cols-3')}>
      {puestos.map((p, i) => {
        const on = p.clave === elegido;
        return (
          // `.rise` va en una envoltura: su animación con `both` se quedaría con el `transform` y taparía el hundirse y el subir.
          <div key={p.clave} className="rise" style={{ '--i': i } as CSSProperties}>
            <label
              className={cn(
                'relative flex h-full cursor-pointer rounded-[1.125rem] bg-surface text-left transition-transform duration-150 ease-ui active:scale-[.98] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--em) motion-reduce:transition-none',
                on
                  ? 'shadow-[inset_0_0_0_2px_var(--ink)]'
                  : 'shadow-[inset_0_0_0_1px_var(--line-2)] lg:hover:-translate-y-0.5 lg:hover:shadow-[inset_0_0_0_1px_var(--line-2),0_14px_26px_-18px_rgba(70,48,24,.5)]',
                chicas ? 'items-center gap-3 px-3.5 py-2.5' : 'items-start gap-3.5 p-4 @min-[31.25rem]/forma:flex-col @min-[31.25rem]/forma:gap-3',
              )}
            >
              <input
                type="radio"
                name="puesto"
                value={p.clave}
                checked={on}
                onChange={() => alElegir(p.clave)}
                aria-labelledby={`puesto-${p.clave}`}
                aria-describedby={chicas ? undefined : `puesto-${p.clave}-frase`}
                className="absolute inset-0 z-[1] size-full cursor-pointer opacity-0"
              />
              <motion.span
                key={on ? 'si' : 'no'}
                initial={on && animar && !quieto ? { opacity: 0.4, scale: 0.9 } : false}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.22, ease: CURVA_UI }}
                className="grid flex-none"
              >
                <IconoPuesto clave={p.clave} nombre={p.nombre} tamano="md" className={on ? 'bg-ink text-background shadow-none' : undefined} />
              </motion.span>
              <span className={cn('flex min-w-0 flex-col gap-[3px] pr-[1.625rem]', !chicas && '@min-[31.25rem]/forma:pr-0')}>
                <b id={`puesto-${p.clave}`} className={cn('text-base font-medium wrap-anywhere', chicas && 'leading-[1.25] text-balance')}>
                  {p.nombre}
                </b>
                {chicas ? null : (
                  <em id={`puesto-${p.clave}-frase`} className="text-[0.875rem] leading-[1.45] text-muted-ink not-italic">
                    {fraseDePuesto({ clave: p.clave, permisos: p.permisos }, 'puesto')}
                  </em>
                )}
              </span>
              <CircleCheck
                aria-hidden
                strokeWidth={1.8}
                className={cn(
                  'absolute right-3.5 size-6 text-em transition-[opacity,transform] duration-200 ease-ui motion-reduce:transition-none',
                  chicas ? 'top-[calc(50%-0.75rem)]' : 'top-3.5',
                  on ? 'scale-100 opacity-100' : 'scale-[.6] opacity-0',
                )}
              />
            </label>
          </div>
        );
      })}
    </div>
  );
}
