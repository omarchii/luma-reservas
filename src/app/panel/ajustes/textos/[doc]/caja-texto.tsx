'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Cada renglón en su bloque (el renglón vacío, con un `<br>` para que tenga alto). */
const htmlDe = (texto: string) =>
  texto
    .split('\n')
    .map((r) => `<div>${r ? escapar(r) : '<br>'}</div>`)
    .join('');

/** Lo escrito, en texto llano: un renglón por bloque; los espacios duros que pone el navegador, normales. */
const textoDe = (el: HTMLElement) => el.innerText.replace(/ /g, ' ').replace(/\n$/, '');

/**
 * La caja del texto de una sección (`.b3-ta`, p3-linea.css:212-213; `legEd`, p3-linea.js:275): fondo de tarjeta, línea
 * interior, radio 16, relleno 14 16 6 y cada renglón en su bloque, 15/1.5 con 8 entre renglones. Como en el dibujo es un
 * `textbox` editable y no un `textarea` (en un `textarea` no hay espacio entre renglones). Lo de adentro no lo vuelve a
 * pintar React: se pone una vez al montarse (el editor se monta de nuevo al cambiar de sección o al guardar); al escribir,
 * avisa el texto llano. Lo que se pega entra como texto llano.
 */
export function CajaTexto({ id, idEtiqueta, inicial, onCambio, describedBy, invalido }: {
  id: string;
  idEtiqueta: string;
  inicial: string;
  onCambio: (texto: string) => void;
  describedBy?: string;
  invalido?: boolean;
}) {
  // El mismo objeto siempre: React no vuelve a escribir lo de adentro mientras `__html` no cambie.
  const [html] = useState(() => ({ __html: htmlDe(inicial) }));
  return (
    <div
      id={id}
      role="textbox"
      aria-multiline="true"
      aria-labelledby={idEtiqueta}
      aria-describedby={describedBy}
      aria-invalid={invalido || undefined}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      tabIndex={0}
      onInput={(e) => onCambio(textoDe(e.currentTarget))}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      }}
      dangerouslySetInnerHTML={html}
      className={cn(
        'block w-full min-w-0 rounded-[1rem] bg-surface px-4 pt-3.5 pb-1.5 text-[0.9375rem] leading-[1.5] text-ink shadow-[inset_0_0_0_1px_var(--line-2)] outline-none [overflow-wrap:anywhere] whitespace-pre-wrap',
        '[&>div]:mb-2 focus:shadow-[inset_0_0_0_1.5px_var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--em) aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)]',
      )}
    />
  );
}
