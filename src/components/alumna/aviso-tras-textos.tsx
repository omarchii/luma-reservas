'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAvisoAlVolver } from '@/components/alumna/aviso-al-volver';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { AVISO_TEXTOS } from '@/lib/alumna/textos-ruta';

/**
 * «Gracias, Sofía. Ya puedes seguir.» (textos6, estado `listo`; bloque 14, C7) en la pantalla a la que regresa tras aceptar.
 * Va en el armazón de la app con su propia llave: no choca con los avisos de Mis clases. Es el aviso blanco de la 4c, como
 * lo dibuja p14-c (`centrado`: texto al centro, palomita en tierra, la sombra del dibujo), arriba
 * y al centro de la columna de en medio, como todo «Listo» (respuesta del usuario del 2026-12-13): se pone dentro de esa
 * columna (`data-aviso-columna` de `AppColumns`), de donde toma su centro y su tope; si la página no la tiene, en el armazón.
 */
export function AvisoTrasTextos() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [columna, setColumna] = useState<Element | null>(null);
  useAvisoAlVolver((texto) => {
    setColumna(document.querySelector('[data-aviso-columna]'));
    // Un cuadro después: el contenedor (`role="status"`) ya está puesto en la columna cuando llega el texto, y el lector de
    // pantalla lo dice al aparecer.
    requestAnimationFrame(() => setAviso({ texto, n: 1 }));
  }, AVISO_TEXTOS);
  const nodo = <AvisoListo aviso={aviso} onClose={() => setAviso(null)} centrado />;
  return columna?.isConnected ? createPortal(nodo, columna) : nodo;
}
