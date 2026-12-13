'use client';

import { useState } from 'react';
import { ElegirPaquete } from '@/components/panel/alumnas/elegir-paquete';
import { AvisoSinPaquetes, PasoPaquete } from '@/components/panel/alumnas/pasos-venta';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';

// Los de la semilla (src/lib/booking/seed-data.ts:27-32).
const pk = (key: string, name: string, priceCents: number, classes: number | null, validityDays = 30, extra: Partial<PaqueteParaVender> = {}): PaqueteParaVender => ({
  key,
  name,
  priceCents,
  classes,
  validityDays,
  isTrial: false,
  recommended: false,
  yaLaTomo: false,
  conOtraCuenta: null,
  ...extra,
});
const MUESTRA = pk('muestra', 'Clase muestra', 15000, 1, 30, { isTrial: true });
const OTROS = [
  pk('suelta', 'Clase suelta', 20000, 1),
  pk('8', '8 clases', 145000, 8),
  pk('12', '12 clases', 210000, 12, 30, { recommended: true }),
  pk('16', '16 clases', 265000, 16, 45),
  pk('ilimitado', 'Ilimitado', 340000, null),
];

function Caso({ titulo, paquetes }: { titulo: string; paquetes: PaqueteParaVender[] }) {
  const [elegido, setElegido] = useState<string | null>('12');
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <h2 className="text-[1.0625rem] font-medium">{titulo}</h2>
      <ElegirPaquete paquetes={paquetes} elegido={elegido} alElegir={setElegido} etiqueta={`Qué paquete: ${titulo}`} />
    </section>
  );
}

/** Solo pruebas: elegir el paquete. En computadora mide lo de adentro de la hoja de 500 (500 − 2 × 32): ahí es donde se ve. */
export function MuestraPaquete() {
  return (
    <div className="flex flex-col gap-8 lg:max-w-[27.25rem]">
      <h1 className="font-heading text-[1.75rem]">Elegir el paquete</h1>
      <Caso titulo="Todos a la venta" paquetes={[MUESTRA, ...OTROS]} />
      <Caso titulo="Ya tomó la muestra" paquetes={[{ ...MUESTRA, yaLaTomo: true }, ...OTROS]} />
      <Caso titulo="La tomó otra cuenta con su celular" paquetes={[{ ...MUESTRA, yaLaTomo: true, conOtraCuenta: 'Ana López' }, ...OTROS]} />
      <Caso titulo="Un nombre largo" paquetes={[pk('largo', 'Paquete de verano con 10 clases', 180000, 10, 60), ...OTROS]} />
      {/* El vacío de las cuatro hojas que venden (`SinPaquetes`, tarea 4; D-A5): el paso entero, como sale en la hoja. */}
      <section aria-label="Sin paquetes a la venta" className="flex flex-col gap-3">
        <h2 className="text-[1.0625rem] font-medium">Sin paquetes a la venta</h2>
        <PasoPaquete paquetes={[]} elegido={null} alElegir={() => {}} apoyo={null} error={null} alSeguir={() => {}} alCerrar={() => {}} />
      </section>
      {/* Lo de adentro de «No hay paquetes a la venta» al vender desde la ficha (grupo G, 2026-12-12), con la liga: en la hoja
          sale solo con `paquetes.editar` y cuando la pantalla de Paquetes ya existe (`ligaAPaquetes`). */}
      <section aria-label="Sin paquetes, con la liga" className="flex flex-col gap-3">
        <h2 className="text-[1.0625rem] font-medium">Sin paquetes, con la liga</h2>
        <AvisoSinPaquetes liga="/panel/ajustes/paquetes" />
      </section>
    </div>
  );
}
