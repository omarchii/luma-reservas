'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAvisoAlVolver } from '@/components/alumna/aviso-al-volver';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { AVISO_TEXTOS } from '@/lib/alumna/textos-ruta';

/** La columna de en medio que se ve (`data-aviso-columna` de `AppColumns`): no la de una pantalla que ya se fue ni una escondida. */
export function columnaVisible(): Element | null {
  for (const c of document.querySelectorAll('[data-aviso-columna]')) if (c.isConnected && seVe(c)) return c;
  return null;
}

/** `checkVisibility` donde la hay (Safari desde 17.4); si no, que tenga caja (`display: none` no la tiene). */
function seVe(c: Element): boolean {
  return typeof c.checkVisibility === 'function' ? c.checkVisibility() : c.getClientRects().length > 0;
}

type Props = {
  /** La llave con que la pantalla anterior lo dejó (`dejarAviso`). */
  clave: string;
  /** El aviso de los textos (p14-c): texto al centro, palomita en tierra, la sombra del dibujo. Sin él, el `ge-pal` de la 4c. */
  centrado?: boolean;
  /**
   * Con qué se apagan también la pastilla de coach y las caritas (`data-aviso-llegar`, alumna.css): `textos` en todos los
   * anchos; `contrasena` en celular y computadora (en tableta la pastilla se queda, como el dibujo).
   */
  marca?: 'textos' | 'contrasena';
};

/**
 * El aviso de «Listo» que dejó la pantalla anterior (`dejarAviso` con su `clave`), en la pantalla a la que llega. Va en el
 * armazón de la app con su propia llave: no choca con los avisos de Mis clases. Es el aviso blanco de la 4c, arriba y al
 * centro de la columna de en medio, como todo «Listo» (respuesta del usuario del 2026-12-13): se pone dentro de esa
 * columna, de donde toma su centro y su tope; si no hay una que se vea (`/avisos?vista=elegir` en celular la esconde), en
 * el armazón. Mientras está, se vuelve a buscar cuando la página cambia: la columna del «Cargando» (`loading.tsx`) se
 * reemplaza por la de la pantalla.
 */
export function AvisoAlLlegar({ clave, centrado, marca }: Props) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [columna, setColumna] = useState<Element | null>(null);
  useAvisoAlVolver((texto) => {
    setColumna(columnaVisible());
    // Un cuadro después: el contenedor (`role="status"`) ya está puesto en la columna cuando llega el texto, y el lector de
    // pantalla lo dice al aparecer.
    requestAnimationFrame(() => setAviso({ texto, n: 1 }));
  }, clave);
  useEffect(() => {
    if (!aviso) return;
    const mira = () => {
      const c = columnaVisible();
      setColumna((antes) => (antes === c ? antes : c));
    };
    // Una vez al empezar: si la pantalla de cargando se reemplazó justo antes, el observador no avisaría.
    mira();
    const observa = new MutationObserver(mira);
    observa.observe(document.body, { childList: true, subtree: true });
    return () => observa.disconnect();
  }, [aviso]);
  const nodo = (
    <div data-aviso-llegar={marca} className="contents">
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} centrado={centrado} />
    </div>
  );
  return columna?.isConnected ? createPortal(nodo, columna) : nodo;
}

/**
 * «Gracias, Sofía. Ya puedes seguir.» (textos6, estado `listo`; bloque 14, C7) en la pantalla a la que regresa tras aceptar,
 * como lo dibuja p14-c (`centrado`).
 */
export function AvisoTrasTextos() {
  return <AvisoAlLlegar clave={AVISO_TEXTOS} centrado marca="textos" />;
}
