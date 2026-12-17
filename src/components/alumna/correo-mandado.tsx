'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { zoomDe } from '@/lib/zoom';

/** El lienzo con que se mide la frase (uno para todas las veces). */
let lienzo: HTMLCanvasElement | null = null;

/**
 * «Lo mandamos a <correo>.» en un renglón. Si no cabe, solo el correo, entero; si ni así cabe, cortado al final con «…»
 * (`h-360-cod-*` de la 4c). Se mide la frase con la letra que de verdad pinta el aparato (la de su renglón, en un lienzo),
 * no con anchos fijos, cada vez que cambia el ancho y cuando llega la letra de la marca.
 */
export function CorreoMandado({ email }: { email: string }) {
  const caja = useRef<HTMLSpanElement>(null);
  const [solo, setSolo] = useState(false);
  const frase = `Lo mandamos a ${email}.`;
  useLayoutEffect(() => {
    const medir = () => {
      const el = caja.current;
      const ctx = el ? (lienzo ??= document.createElement('canvas')).getContext('2d') : null;
      if (!el || !ctx) return;
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      // El lienzo mide con la letra sin el zoom del monitor grande (crítica 1, PC3): se multiplica por él.
      setSolo(ctx.measureText(frase).width * zoomDe(el) > el.getBoundingClientRect().width + 0.5);
    };
    medir();
    const ro = new ResizeObserver(medir);
    if (caja.current) ro.observe(caja.current);
    document.fonts?.ready.then(medir).catch(() => {});
    return () => ro.disconnect();
  }, [frase]);
  return (
    <span ref={caja} data-correo-mandado={solo ? 'solo' : 'frase'} className="block min-w-0 truncate">
      {solo ? email : frase}
    </span>
  );
}
