'use client';

import { Copy } from 'lucide-react';
import { useState } from 'react';
import { AButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { InApp } from '@/lib/alumna/in-app';

export const COPY_FAILED = 'No pudimos copiarla. Mantén presionada la barra de arriba para copiarla.';

/** Respaldo para navegadores sin `navigator.clipboard` (los de Instagram o Facebook en Android a veces). */
function copyFallback(text: string): boolean {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    previous?.focus();
  }
}

/**
 * Dentro de Instagram o Facebook (dibujo `entrarN`, `instaF: 'primero'`): primero se le dice cómo abrirla en su
 * navegador, donde sí se guarda la sesión. Si prefiere, sigue aquí con el correo.
 */
export function InAppStep({ inApp, onStay }: { inApp: NonNullable<InApp>; onStay: () => void }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    setState('idle');
    const url = window.location.href;
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      ok = copyFallback(url);
    }
    setState(ok ? 'copied' : 'failed');
  }

  return (
    <>
      <ASheetHeader title="Ábrela en tu navegador." lead={`Dentro de ${inApp === 'instagram' ? 'Instagram' : 'Facebook'} no podemos guardar tu sesión ni recordarte tu clase.`} />
      <ol className="flex flex-col gap-3 text-base leading-normal text-ink">
        {[
          <>
            Toca <b className="font-medium">⋯</b> arriba, a la derecha.
          </>,
          <>
            Elige <b className="font-medium">Abrir en el navegador</b>.
          </>,
        ].map((text, i) => (
          <li key={i} className="flex items-center gap-3">
            <b aria-hidden className="grid size-7 flex-none place-items-center rounded-full bg-ink font-heading text-sm font-normal text-background">
              {i + 1}
            </b>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <AButton block onClick={copy} failed={state === 'failed'} aria-describedby={state === 'failed' ? 'copiar-error' : undefined}>
          <Copy aria-hidden strokeWidth={1.6} />
          Copiar la dirección
        </AButton>
        {state === 'failed' ? <AButtonError id="copiar-error">{COPY_FAILED}</AButtonError> : null}
        <p role="status" className="text-center text-sm text-(--a-txt2) empty:hidden">
          {state === 'copied' ? 'Listo, copiada.' : ''}
        </p>
      </div>
      <ASheetFooter>
        <ATextLink onClick={onStay}>Prefiero seguir aquí con mi correo</ATextLink>
      </ASheetFooter>
    </>
  );
}
