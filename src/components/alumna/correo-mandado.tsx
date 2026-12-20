'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/**
 * «Lo mandamos a <correo>.» en un renglón. Si no cabe, solo el correo, entero; si ni así cabe, cortado al final con «…»
 * (`h-360-cod-*` de la 4c). La frase se mide en el mismo renglón, con un renglón escondido que pinta el navegador con su letra
 * (la que de verdad sale, no la de un lienzo): su ancho y el del renglón son de la misma clase (px de pantalla, con el zoom del
 * monitor grande ya dentro), así que se comparan tal cual. Se vuelve a medir cuando cambia el ancho y cada vez que termina de
 * cargar una letra: el lienzo medía a veces con otra letra y dejaba solo el correo aunque la frase cupiera (la Red,
 * `acceso-cuenta-codigo-768`, y Entrar en computadora con `spam-espera-compu`).
 */
export function CorreoMandado({ email }: { email: string }) {
  const caja = useRef<HTMLSpanElement>(null);
  const [solo, setSolo] = useState(false);
  const frase = `Lo mandamos a ${email}.`;
  useLayoutEffect(() => {
    const medir = () => {
      const el = caja.current;
      if (!el) return;
      const prueba = document.createElement('span');
      prueba.setAttribute('aria-hidden', 'true');
      prueba.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;pointer-events:none';
      prueba.textContent = frase;
      el.appendChild(prueba);
      const ancho = prueba.getBoundingClientRect().width;
      prueba.remove();
      setSolo(ancho > el.getBoundingClientRect().width + 0.5);
    };
    medir();
    const ro = new ResizeObserver(medir);
    if (caja.current) ro.observe(caja.current);
    const letras = document.fonts;
    letras?.ready.then(medir).catch(() => {});
    letras?.addEventListener('loadingdone', medir);
    return () => {
      ro.disconnect();
      letras?.removeEventListener('loadingdone', medir);
    };
  }, [frase]);
  return (
    <span ref={caja} data-correo-mandado={solo ? 'solo' : 'frase'} className="relative block min-w-0 truncate">
      {solo ? email : frase}
    </span>
  );
}
