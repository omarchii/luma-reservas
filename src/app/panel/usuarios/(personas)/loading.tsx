'use client';

import { useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { Forma } from '@/components/panel/forma';
import { leerPermisos } from '@/lib/puestos/direccion';
import { cn } from '@/lib/utils';
import { loDeDetras, mientrasCarga, soltarSiNoEsPermisos } from '../lista-detras';
import { VistaPermisos } from '../users-view';

const REDONDA = '[&>[data-hueso]]:rounded-full';

/** «Personas»: en celular, renglones altos (foto, nombre, correo y estado); en computadora, los de la tabla. */
function FormaPersonas() {
  return (
    <>
      <Forma alto={88} renglones={5} className="lg:hidden" />
      <Forma alto={56} renglones={7} className="hidden lg:flex" />
    </>
  );
}

/** «Puestos»: la misma rejilla de las tarjetas (lado-puestos.tsx): una, dos o tres columnas, acostadas (116) o de pie (178). */
function FormaPuestos() {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[30rem]:gap-4 @min-[51.25rem]:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Forma key={i} alto={116} renglones={1} className="[&>[data-hueso]]:rounded-[1.125rem] @min-[30rem]:[&>[data-hueso]]:h-[11.125rem]!" />
        ))}
      </div>
    </div>
  );
}

/**
 * Cargando con la forma de Permisos (spec 3, «Cargando»): el título, la pista con su botón y, según el lado que dice la
 * dirección, la lista o las tarjetas. Vive en el grupo `(personas)`, que no cambia la dirección, para no cubrir la cuenta de una
 * persona, Agregar persona ni la página de un puesto. Cada `Forma` dice «Cargando…»: solo la del título se anuncia.
 * Al cerrar la cuenta de una persona en celular, en su lugar sigue la lista que ya se veía detrás de la hoja.
 */
export default function CargandoPermisos() {
  const { lado } = leerPermisos(useSearchParams());
  const [detras] = useState(loDeDetras);
  useLayoutEffect(() => {
    if (detras && window.scrollY !== detras.alto) window.scrollTo(0, detras.alto);
    return soltarSiNoEsPermisos;
  }, [detras]);
  useLayoutEffect(() => mientrasCarga(), []); // con la red lenta, lo de detrás no caduca mientras esto se ve
  if (detras) {
    return (
      <>
        <p role="status" className="sr-only">
          Cargando…
        </p>
        <div aria-hidden inert>
          <VistaPermisos filas={detras.filas} puestos={detras.puestos} detras={detras.busqueda} />
        </div>
      </>
    );
  }
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-6">
      {/* El alto de la cabecera de verdad, para que lo de abajo no brinque al llegar. */}
      <div className="flex min-h-[3.25rem] flex-col justify-end gap-2.5 lg:min-h-[4.75rem]">
        <Forma alto={34} renglones={1} className="max-w-[20rem]" />
        <div aria-hidden className="hidden lg:block">
          <Forma alto={20} renglones={1} className="max-w-[24rem]" />
        </div>
      </div>
      <div aria-hidden className="flex flex-col gap-4 lg:gap-6">
        {/* Como el renglón de verdad (users-view.tsx): todo junto desde 640 y, más angosto, la pista a todo lo ancho. */}
        <div className="@container/arriba">
          <div className="flex flex-col gap-3.5 @min-[40rem]/arriba:flex-row @min-[40rem]/arriba:items-center @min-[40rem]/arriba:justify-between">
            <Forma alto={52} renglones={1} className={cn(REDONDA, '@min-[40rem]/arriba:w-[15.125rem]')} />
            <Forma alto={44} renglones={1} className={cn(REDONDA, 'w-[11.5rem] self-end @min-[40rem]/arriba:self-auto')} />
          </div>
        </div>
        {lado === 'puestos' ? <FormaPuestos /> : <FormaPersonas />}
      </div>
    </AnchoPagina>
  );
}
