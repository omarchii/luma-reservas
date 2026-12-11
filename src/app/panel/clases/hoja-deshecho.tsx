'use client';

import { CalendarX, CircleCheck, LockOpen } from 'lucide-react';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { PropsDeHoja } from './contexto';

/**
 * «Quedó como estaba, menos esto» (bloque 8, `des8`, p8-clases.js:131-135; ELECCIONES-P8 C, aprobado el 2026-12-11): al
 * «Deshacer» la semana, lo que no regresó. En una tarjeta blanca (D-44; `d-tj b8-rens`, libre-d.css:5 y 63,
 * p8-clases.css:14-18), un renglón por día que sigue abierto y por hora que no entró, cada uno con su ícono en el círculo
 * marfil (`d-ci`, libre-d.css:20-21). Solo «Entendido». Al cerrar, el foco va al título de la semana si se ve.
 */
export function HojaDeshecho({ hoja: { renglones }, open, onOpenChange }: PropsDeHoja<'deshecho'>) {
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      sinCerrar // como el dibujo `des8`: se sale con «Entendido» (DESIGN_RULES §6, la ✕ solo donde no hay otra salida)
      finalFocus={() => document.querySelector<HTMLElement>('[data-vista="semana"] h1') ?? true}
      icono={<CircleCheck />}
      titulo="Quedó como estaba, menos esto"
      botones={<BotonesHoja principal={<Button onClick={() => onOpenChange(false)}>Entendido</Button>} />}
    >
      {/* 18 de relleno en celular y 24 en computadora; 16 entre renglones. */}
      <ul className="flex flex-col gap-4 rounded-[1.5rem] bg-surface p-[1.125rem] text-left shadow-card lg:p-6">
        {renglones.map((r) => (
          <li key={r.titulo} className="flex items-center gap-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&>svg]:size-5">
              {r.tipo === 'abierto' ? <LockOpen strokeWidth={1.8} /> : <CalendarX strokeWidth={1.8} />}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <b className="text-[0.9375rem] leading-[1.3] font-medium">{r.titulo}</b>
              <span className="text-[0.875rem] leading-[1.35] text-muted-ink">{r.porque}</span>
            </span>
          </li>
        ))}
      </ul>
    </HojaD33>
  );
}
