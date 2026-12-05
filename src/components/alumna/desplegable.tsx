'use client';

import { ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Lo que se abre al tocarlo (`.ac` de linea.css): tarjeta blanca de radio 16. El renglón va con la pregunta a 20 y
 * 24 px, y con el círculo carbón de 40 px y su flecha, que gira al abrir (y el círculo pasa a tierra). Lo de dentro
 * crece y se encoge en 0.35 s (`.ac-c`: `grid-template-rows` de 0fr a 1fr); al cerrar se queda visible hasta que
 * termina de encogerse y solo entonces deja de estar para todos (`visibility`, con el retraso del dibujo). Sin
 * animación si pidió reducir el movimiento. Lo usan:
 * - Términos y privacidad en celular (una sección cada uno, con `nivel={2}`);
 * - «Pon LÜMA en tu inicio» («¿No te aparece…?» y «¿No pasa nada al tocarlo?»).
 * `nivel` pone el renglón dentro de un título, para que el lector de pantalla lo encuentre entre los títulos.
 */
export function ADesplegable({
  id,
  pregunta,
  nivel,
  className,
  children,
}: {
  /** El id de lo de dentro (`aria-controls`). */
  id: string;
  pregunta: ReactNode;
  nivel?: 2 | 3;
  /** Lo de dentro: se suma a `px-6 pb-5`. */
  className?: string;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const boton = (
    <button
      type="button"
      aria-expanded={abierto}
      aria-controls={id}
      onClick={() => setAbierto((v) => !v)}
      className="group flex w-full items-center justify-between gap-4 rounded-[16px] px-6 py-5 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      <span>{pregunta}</span>
      {/* `.fxc` del dibujo: el círculo pasa a tierra abierto y al apretarlo. */}
      <span
        aria-hidden
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full text-background transition-colors duration-300 group-active:bg-luma-tierra motion-reduce:transition-none',
          abierto ? 'bg-luma-tierra' : 'bg-ink',
        )}
      >
        <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} />
      </span>
    </button>
  );
  const Titulo = nivel === 2 ? 'h2' : nivel === 3 ? 'h3' : null;
  return (
    <div className="rounded-[16px] bg-(--a-card)">
      {/* Los h2 de la app van en Young Serif (globals.css): aquí el título es el renglón, en la letra del texto. */}
      {Titulo ? <Titulo className="font-sans text-[17px] leading-normal font-medium tracking-normal">{boton}</Titulo> : boton}
      <div
        id={id}
        className={cn(
          'grid motion-reduce:transition-none',
          abierto
            ? 'visible grid-rows-[1fr] [transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1)]'
            : 'invisible grid-rows-[0fr] [transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1),visibility_0s_linear_.35s]',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className={cn('px-6 pb-5', className)}>{children}</div>
        </div>
      </div>
    </div>
  );
}
