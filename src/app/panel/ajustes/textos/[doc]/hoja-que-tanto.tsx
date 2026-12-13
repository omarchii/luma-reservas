'use client';

import { FileText, Pencil, TriangleAlert } from 'lucide-react';
import { useRef } from 'react';
import { BotonesHoja, HojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Tipo = 'correccion' | 'fondo';

const OPCIONES: { tipo: Tipo; icono: React.ReactNode; nombre: string; renglon: string }[] = [
  { tipo: 'correccion', icono: <Pencil />, nombre: 'Solo corregí algo', renglon: 'Nadie tiene que aceptar de nuevo' },
  { tipo: 'fondo', icono: <TriangleAlert />, nombre: 'Es un cambio de fondo', renglon: 'Se les pide aceptarlo al entrar' },
];

/**
 * «¿Qué tanto cambió?» (`legal`, estado `fondo`, p3-linea.js:281-282): bajo el título, el documento y la sección; dos
 * opciones y los botones. Sin ✕: trae «Regresar al texto» (D-67). Sin renglón de apoyo (decisión del usuario, 2026-12-13).
 * `.b3-fd` dos columnas con 10, una en celular (p3-linea.css:214, 270); cada opción `.d-tj.b3-fo2` (L215-219). Con
 * flechas se cambia de opción (`radiogroup`).
 */
export function HojaQueTanto({ open, onOpenChange, bajoTitulo, tipo, onTipo, onGuardar }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  bajoTitulo: string;
  tipo: Tipo;
  onTipo: (t: Tipo) => void;
  onGuardar: () => void;
}) {
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={<FileText />}
      titulo="¿Qué tanto cambió?"
      bajoTitulo={bajoTitulo}
      botones={
        <BotonesHoja
          principal={<Button onClick={onGuardar}>{tipo === 'fondo' ? 'Guardar y pedirles que acepten' : 'Guardar sin pedirles nada'}</Button>}
          secundario={
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Regresar al texto
            </Button>
          }
        />
      }
    >
      <div role="radiogroup" aria-label="¿Qué tanto cambió?" className="grid grid-cols-1 gap-2.5 min-[37.5rem]:grid-cols-2">
        {OPCIONES.map((o, i) => {
          const on = tipo === o.tipo;
          return (
            <button
              key={o.tipo}
              ref={(el) => {
                botones.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onTipo(o.tipo)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                e.preventDefault();
                onTipo(OPCIONES[(i + 1) % 2].tipo);
                botones.current[(i + 1) % 2]?.focus();
              }}
              className={cn(
                'flex flex-col items-center gap-1 rounded-card bg-surface px-2 py-4 text-center shadow-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&>svg]:size-5 [&>svg]:text-em [&>svg]:[stroke-width:1.8]',
                on && 'shadow-[inset_0_0_0_1.5px_var(--ink)]',
              )}
            >
              {o.icono}
              <b className="text-[0.9375rem] leading-[1.25] font-semibold">{o.nombre}</b>
              <em className="text-[0.8125rem] leading-[1.3] text-muted-ink not-italic">{o.renglon}</em>
            </button>
          );
        })}
      </div>
    </HojaD33>
  );
}
