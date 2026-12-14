'use client';

import { useEffect, useRef, useState } from 'react';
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

/** Un punto de la selección como «antes de este nodo» (o al final de la caja), para que sobreviva a mover nodos. */
type Punto = { nodo: Node; desplazamiento: number } | { antesDe: Node | null };

function guardarPunto(raiz: HTMLElement, nodo: Node | null, desplazamiento: number): Punto | null {
  if (!nodo) return null;
  if (nodo === raiz) return { antesDe: raiz.childNodes[desplazamiento] ?? null };
  return { nodo, desplazamiento };
}

function lugarDe(raiz: HTMLElement, p: Punto): [Node, number] {
  if ('nodo' in p) return [p.nodo, p.desplazamiento];
  if (!p.antesDe) return [raiz, raiz.childNodes.length];
  const padre = p.antesDe.parentNode!;
  return [padre, Array.prototype.indexOf.call(padre.childNodes, p.antesDe)];
}

/**
 * Cada renglón en su `<div>` (los 8 entre renglones). Al borrar todo, el navegador escribe lo siguiente suelto en la caja
 * («Uno<div>dos</div>»): lo suelto se mete en su bloque y el cursor se queda donde iba.
 */
function envolverSueltos(raiz: HTMLElement) {
  const suelto = (n: Node) => n.nodeName !== 'DIV' && !(n.nodeType === Node.TEXT_NODE && (n as Text).data === '');
  // El `<br>` (o los espacios) que deja el navegador al borrar todo no se envuelve: el bloque nuevo quedaría fuera del
  // historial de deshacer y, al deshacer, se quedaría vacío arriba de los renglones (con sus 8 de margen).
  const conTexto = (n: Node) => suelto(n) && n.nodeName !== 'BR' && !(n.nodeType === Node.TEXT_NODE && !(n as Text).data.trim());
  if (!Array.prototype.some.call(raiz.childNodes, conTexto)) return;
  const sel = window.getSelection();
  const dentro = !!sel && sel.rangeCount > 0 && raiz.contains(sel.anchorNode);
  const ancla = dentro ? guardarPunto(raiz, sel.anchorNode, sel.anchorOffset) : null;
  const foco = dentro ? guardarPunto(raiz, sel.focusNode, sel.focusOffset) : null;
  let bloque: HTMLDivElement | null = null;
  for (const n of Array.from(raiz.childNodes)) {
    if (!suelto(n)) {
      bloque = null;
      continue;
    }
    if (!bloque) {
      bloque = document.createElement('div');
      raiz.insertBefore(bloque, n);
    }
    bloque.appendChild(n);
  }
  if (sel && ancla && foco) sel.setBaseAndExtent(...lugarDe(raiz, ancla), ...lugarDe(raiz, foco));
}

/** El lugar del texto bajo el puntero (donde se suelta lo arrastrado). */
function rangoEn(x: number, y: number): Range | null {
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (!p) return null;
    const r = document.createRange();
    r.setStart(p.offsetNode, p.offset);
    return r;
  }
  const d = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
  return d.caretRangeFromPoint?.(x, y) ?? null;
}

/**
 * La caja del texto de una sección (`.b3-ta`, p3-linea.css:212-213; `legEd`, p3-linea.js:275): fondo de tarjeta, línea
 * interior, radio 16, relleno 14 16 6 y cada renglón en su bloque, 16/1.5 con 8 entre renglones (a 16, no a 15 como el
 * bloque 3: lo contestó el usuario el 2026-12-13, bloque 14, parte D); con error, la línea interior de 1.5 en tierra. Como en el dibujo es un
 * `textbox` editable y no un `textarea` (en un `textarea` no hay espacio entre renglones). Lo de adentro no lo vuelve a
 * pintar React: se pone una vez al montarse (el editor se monta de nuevo al cambiar de sección o al guardar); al escribir,
 * avisa el texto llano. Lo guardado es texto llano, así que lo que se ve también: sin negritas, cursivas ni subrayado
 * (Ctrl+B, I y U no hacen nada) y lo que se pega o se suelta entra como texto llano.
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
  const ref = useRef<HTMLDivElement>(null);
  // Si el arrastre empezó en la caja, soltarlo mueve el texto (no lo copia).
  const arrastre = useRef(false);

  // `beforeinput` del navegador (el `onBeforeInput` de React no trae `inputType`): ningún formato entra.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sinFormato = (e: InputEvent) => {
      if (e.inputType.startsWith('format')) e.preventDefault();
    };
    el.addEventListener('beforeinput', sinFormato);
    return () => el.removeEventListener('beforeinput', sinFormato);
  }, []);

  return (
    <div
      ref={ref}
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
      onInput={(e) => {
        if (!(e.nativeEvent as InputEvent).isComposing) envolverSueltos(e.currentTarget);
        onCambio(textoDe(e.currentTarget));
      }}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      }}
      onDragStart={() => void (arrastre.current = true)}
      onDragEnd={() => void (arrastre.current = false)}
      onDrop={(e) => {
        e.preventDefault();
        const moviendo = arrastre.current;
        arrastre.current = false;
        const texto = e.dataTransfer.getData('text/plain');
        const destino = rangoEn(e.clientX, e.clientY);
        if (!texto || !destino || !e.currentTarget.contains(destino.startContainer)) return;
        const sel = window.getSelection();
        if (!sel) return;
        if (moviendo && sel.rangeCount > 0) {
          // Soltado sobre lo mismo que se arrastra: nada cambia. Si no, se quita de donde estaba (`destino` se recorre solo).
          if (sel.getRangeAt(0).isPointInRange(destino.startContainer, destino.startOffset)) return;
          document.execCommand('delete');
        }
        sel.removeAllRanges();
        sel.addRange(destino);
        document.execCommand('insertText', false, texto);
      }}
      dangerouslySetInnerHTML={html}
      // Vacía mide lo que un renglón (p3-linea.css:212-213: 14 + 24 + 8 + 6 = 52), como el renglón vacío del dibujo.
      className={cn(
        'block min-h-13 w-full min-w-0 rounded-[1rem] bg-surface px-4 pt-3.5 pb-1.5 text-base leading-[1.5] text-ink shadow-[inset_0_0_0_1px_var(--line-2)] outline-none [overflow-wrap:anywhere] whitespace-pre-wrap',
        // El bloque que deshacer deja vacío (sin hijos) no ocupa lugar; el renglón vacío a propósito es `<div><br></div>`.
        '[&>div]:mb-2 [&>div:empty]:hidden focus:shadow-[inset_0_0_0_1.5px_var(--ink)] aria-invalid:shadow-[inset_0_0_0_1.5px_var(--em)] aria-invalid:focus:shadow-[inset_0_0_0_1.5px_var(--em)]',
      )}
    />
  );
}
