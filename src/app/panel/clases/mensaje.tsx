'use client';

import { MessageSquare } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { contador, cortarMensaje } from '@/lib/panel/clases/cancelar-clase';

/*
 * El mensaje opcional para las alumnas al cancelar una clase o cerrar un día (bloque 1, `b1campo`, p1-linea.css:55-58; la
 * liga, `b1-lk`, :7-8). El servidor lo guarda como motivo (`cancel_reason`), pero el aviso a las alumnas
 * (`notices.claseCancelada`) todavía no lo lleva: si no lo lleva al unir Clases, la liga y el campo se quitan por ahora
 * (duda 27 del plan, contestada por el usuario).
 */

/** «Escribirles un mensaje» (`aUna`: «Escribirle…», si solo es una alumna): abre el campo. 14/500 con su ícono en carbón, sin subrayado fijo (en computadora sale al pasar el ratón). */
export function LigaMensaje({ alAbrir, aUna = false }: { alAbrir: () => void; aUna?: boolean }) {
  return (
    <Button variant="link" onClick={alAbrir} className="gap-1.5 self-center no-underline">
      <MessageSquare aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />
      {aUna ? 'Escribirle un mensaje' : 'Escribirles un mensaje'}
    </Button>
  );
}

type PropsDeCampo = {
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  /** El foco llega a él al salir (cuando lo abre la liga). */
  enfocar?: boolean;
  /** Mientras guarda: lo escrito se ve y no cambia. */
  soloLectura?: boolean;
};

/** El campo: blanco con línea fina, crece con lo escrito; la cuenta, abajo a la derecha. Sin `maxLength`, que cuenta distinto. */
export function CampoMensaje({ etiqueta, valor, alCambiar, enfocar = false, soloLectura = false }: PropsDeCampo) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.8125rem] font-medium">
        {etiqueta}
      </label>
      <div className="relative">
        <Textarea
          id={id}
          value={valor}
          autoFocus={enfocar}
          readOnly={soloLectura}
          rows={2}
          aria-describedby={`${id}-cuenta`}
          onChange={(e) => alCambiar(cortarMensaje(e.target.value))}
          className="block field-sizing-content min-h-[4.25rem] resize-none pt-3 pb-[1.625rem] leading-[1.4]"
        />
        <span id={`${id}-cuenta`} className="pointer-events-none absolute right-3.5 bottom-2 text-[0.75rem] text-muted-ink tabular-nums">
          {contador(valor)}
        </span>
      </div>
    </div>
  );
}
