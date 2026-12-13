'use client';

import { useState } from 'react';
import { useAvisoAlVolver } from '@/components/alumna/aviso-al-volver';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { AVISO_TEXTOS } from '@/lib/alumna/textos-ruta';

/**
 * «Gracias, Sofía. Ya puedes seguir.» (textos6, estado `listo`) en la pantalla a la que regresa tras aceptar. Va en el
 * armazón de la app con su propia llave: no choca con los avisos de Mis clases. Arriba y al centro, como todo «Listo» (4c).
 */
export function AvisoTrasTextos() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  useAvisoAlVolver((texto) => setAviso({ texto, n: 1 }), AVISO_TEXTOS);
  return <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />;
}
