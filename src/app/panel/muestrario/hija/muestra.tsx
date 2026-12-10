'use client';

import { useState } from 'react';
import { useHijaAbierta } from '@/components/shell/hija-abierta';
import { Button } from '@/components/ui/button';

/** Una pantalla con una hija abierta dentro: «dónde estás» en computadora, la ✕ sin campana en celular. */
export function MuestraHija({ abierta: alAbrir }: { abierta: boolean }) {
  const [abierta, setAbierta] = useState(alAbrir);
  useHijaAbierta(
    abierta ? { migas: [{ etiqueta: 'Muestrario', href: '/panel/muestrario/hija' }, { etiqueta: 'Pieza abierta' }], alCerrar: () => setAbierta(false) } : null,
  );
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">La hija abierta</h1>
      <div>
        <Button variant="outline" onClick={() => setAbierta(!abierta)}>
          {abierta ? 'Cerrar la hija' : 'Abrir la hija'}
        </Button>
      </div>
      {abierta && <p>La hija está abierta.</p>}
    </>
  );
}
