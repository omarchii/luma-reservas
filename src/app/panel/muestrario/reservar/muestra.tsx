'use client';

import { useMemo, useState, type ComponentProps } from 'react';
import { HojaReservar, PasoLlena, PasoSinClases } from '@/components/panel/hoja-reservar';
import { Button } from '@/components/ui/button';
import { addDays } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Caso } from './casos';

const nada = () => {};
/** No existe en la base: la hoja se mira, no se reserva. */
const IVONNE = { id: 'muestra', name: 'Ivonne', lastName: 'Cruz' };
const BOTONES: [Caso, string][] = [
  ['reservar', 'Reservar por una alumna'],
  ['lugar', 'Reservar: el lugar'],
  ['llena', 'Reservar: llena'],
  ['dias', 'Reservar: cinco días'],
  ['flechas', 'Reservar: ocho días'],
  ['suya', 'Reservar: ya tiene lugar'],
];

/** Reservar por una alumna: la hoja desde una clase y desde la ficha, y los pasos que sin vender ni alta no salen solos. */
export function MuestraReservar({ dia, clase, permisos, abierta: alAbrir }: { dia: string; clase: ClaseEquipo | null; permisos: string[]; abierta: Caso | null }) {
  const [abierta, setAbierta] = useState(alAbrir !== null);
  // Aparte, y solo cambia al abrir: mientras la hoja baja sigue con lo que traía.
  const [caso, setCaso] = useState<Caso>(alAbrir ?? 'reservar');
  const perms = useMemo(() => new Set(permisos as PermissionKey[]), [permisos]);
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">Reservar por una alumna</h1>
      {clase ? (
        <>
          <div className="flex flex-wrap gap-2.5">
            {BOTONES.map(([c, texto]) => (
              <Button
                key={c}
                variant="outline"
                onClick={() => {
                  setCaso(c);
                  setAbierta(true);
                }}
              >
                {texto}
              </Button>
            ))}
          </div>
          <HojaReservar open={abierta} onOpenChange={setAbierta} dia={dia} permisos={perms} {...deCaso(caso, dia, clase)} />
        </>
      ) : (
        <p>La semilla no tiene una clase con reservas en 8 días.</p>
      )}
      {/* Como dentro de la hoja: en una columna de 436 y a 16 entre una cosa y otra. */}
      <div className="flex max-w-[27.25rem] flex-col gap-10">
        <div className="flex flex-col gap-4">
          <PasoSinClases nombre="Regina" conVender alVender={nada} alOtra={nada} />
        </div>
        <div className="flex flex-col gap-4">
          <PasoSinClases nombre="Regina" conVender={false} alVender={nada} alOtra={nada} />
        </div>
        <div className="flex flex-col gap-4">
          <PasoLlena alVerClases={nada} alOtra={nada} />
        </div>
      </div>
    </>
  );
}

function deCaso(caso: Caso, dia: string, clase: ClaseEquipo): Pick<ComponentProps<typeof HojaReservar>, 'clase' | 'alumna' | 'dias'> {
  if (caso === 'reservar') return { clase };
  if (caso === 'lugar') return { clase, alumna: IVONNE };
  if (caso === 'llena') return { clase: { ...clase, lugares: clase.lugares.map((l) => (l.reserva ? l : { ...l, apartado: true })) }, alumna: IVONNE };
  // Quien sí tiene lugar en la clase de la muestra: en la lista de ese día, la suya dice «Ya tiene lugar».
  if (caso === 'suya') return { alumna: clase.lugares.find((l) => l.reserva)?.reserva?.alumna ?? IVONNE };
  return { dias: Array.from({ length: caso === 'dias' ? 5 : 8 }, (_, i) => addDays(dia, i)), alumna: IVONNE };
}
