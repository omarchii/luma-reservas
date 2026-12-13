'use client';

import { CircleAlert } from 'lucide-react';
import { limitState } from '@/components/kit/limit-ring';
import { Textarea } from '@/components/ui/textarea';
import { describedBy } from '@/lib/aria-campo';
import { cn } from '@/lib/utils';
import { notaNoCabe } from './hojas-textos';

type Props = {
  id: string;
  /** «Qué le decimos a Mariana». */
  nombre: string;
  valor: string;
  alCambiar: (v: string) => void;
  max: number;
  /** Lo que dijo el servidor de la nota. */
  error?: string;
  /** El renglón de apoyo bajo el campo; null si la hoja trae otro error (va solo, D-54). */
  ayuda: string | null;
  guardando: boolean;
};

/**
 * La nota para la alumna al decirle que no (bloque 9, `.p9-cp` sobre `.b1-cp`; p9-inicio.css:30-33 y p1-linea.css:55-60).
 * Propia del Inicio: el campo con límite del kit pone el contador arriba y repite lo que no cabe. Aquí «0 de 280» va dentro
 * del campo, abajo a la derecha; desde que se pasa, el borde y el contador van en tierra y «Te pasaste por N letras…» toma el
 * lugar del renglón de apoyo (la hoja no brinca). Mientras sobre algo, quien la usa apaga «Enviar la respuesta».
 */
export function NotaDePausa({ id, nombre, valor, alCambiar, max, error, ayuda, guardando }: Props) {
  const s = limitState(valor, max);
  const pasada = s.over > 0;
  const mensaje = pasada ? notaNoCabe(s.over) : error;
  const abajo = mensaje || ayuda ? `${id}-abajo` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.8125rem] leading-[1.4] font-medium">
        Qué le decimos a {nombre}
      </label>
      <div className="relative">
        <Textarea
          id={id}
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          rows={3}
          aria-invalid={pasada || !!error || undefined}
          aria-busy={guardando || undefined}
          aria-describedby={describedBy(abajo, `${id}-cuenta`)}
          // `.b1-ar` con `.p9-cp` (p1-linea.css:57; p9-inicio.css:30-31): 104 de alto lo menos, 12/16/26 y crece con lo escrito.
          className="block min-h-[6.5rem] resize-none px-4 pt-3 pb-[1.625rem] leading-[1.4] field-sizing-content"
        />
        <span id={`${id}-cuenta`} className={cn('pointer-events-none absolute right-3.5 bottom-2 text-xs leading-[1.4] text-muted-ink', pasada && 'font-medium text-em')}>
          {s.used} de {max}
        </span>
      </div>
      {mensaje ? (
        // Lo del servidor se anuncia al llegar; «Te pasaste…» cambia con cada letra: lo anuncia una vez el renglón de abajo. Los dos
        // se mecen al aparecer, como los demás errores (`.mece`); «Te pasaste…», una vez al pasarse y no con cada letra (`key`).
        <p
          key={pasada ? 'pasada' : 'servidor'}
          id={abajo}
          role={pasada ? undefined : 'alert'}
          className="mece flex items-start gap-1.5 text-[0.8125rem] leading-[1.35] font-medium text-em"
        >
          <CircleAlert className="mt-px size-4 shrink-0" strokeWidth={1.8} aria-hidden />
          <span>{mensaje}</span>
        </p>
      ) : ayuda ? (
        <p id={abajo} className="text-[0.8125rem] leading-[1.35] text-muted-ink">
          {ayuda}
        </p>
      ) : null}
      {/* Se dice una vez, al pasarse; el texto no cambia con cada letra. Al volver a caber se vacía y no se anuncia nada. */}
      <span aria-live="polite" className="sr-only">
        {pasada ? `Te pasaste de las ${max} letras. Acórtalo para enviarlo.` : ''}
      </span>
    </div>
  );
}
