'use client';

import { useState } from 'react';
import { BuscarAlumna, ResultadosBusqueda } from '@/components/panel/buscar-alumna';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';

const nada = () => {};
/** Un nombre y un correo largos: el nombre baja de renglón y el correo se corta. */
const LARGA = { id: 'larga', name: 'María Fernanda Guadalupe', lastName: 'Villavicencio Montemayor', email: 'maria.fernanda.guadalupe.villavicencio@prueba.mx', phone: null };
const CORTA = { id: 'corta', name: 'Ana', lastName: 'Ruiz', email: 'ana.ruiz@prueba.mx', phone: null };

/** Buscar una alumna: la hoja alta, con la búsqueda de verdad, y los estados que en la hoja duran poco o no salen solos. */
export function MuestraBuscar({ abierta: alAbrir }: { abierta: boolean }) {
  const [abierta, setAbierta] = useState(alAbrir);
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">Buscar una alumna</h1>
      <Button variant="outline" className="self-start" onClick={() => setAbierta(true)}>
        Buscar una alumna
      </Button>
      <div className="flex max-w-[27.25rem] flex-col gap-6">
        <ResultadosBusqueda estado={{ tipo: 'lista', alumnas: [LARGA, CORTA] }} ultimas={[]} alElegir={nada} alReintentar={nada} />
        <ResultadosBusqueda estado={{ tipo: 'error', mensaje: NETWORK_ERROR }} ultimas={[]} alElegir={nada} alReintentar={nada} />
        <ResultadosBusqueda estado={{ tipo: 'buscando' }} ultimas={[]} alElegir={nada} alReintentar={nada} />
      </div>
      <BuscarAlumna open={abierta} onOpenChange={setAbierta} titulo="Buscar una alumna" etiqueta="¿Para quién?" alElegir={() => setAbierta(false)} />
    </>
  );
}
