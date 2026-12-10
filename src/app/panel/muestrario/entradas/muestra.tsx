'use client';

import { ArrowRightLeft, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BotonesHoja, CambiaEncabezado, CuerpoHojaD33, HojaD33 } from '@/components/panel/hoja-d33';
import { HojaAlumnaClase } from '@/components/panel/hoja-alumna-clase';
import { Button } from '@/components/ui/button';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS, type CambiarlaProps, type EntradasDeAlumnas, type LlegoSinReservaProps } from '@/lib/panel/entradas-alumnas';
import type { PermissionKey } from '@/lib/permissions/catalog';

/** Las entradas que Alumnas pondrá, de mentira: para probar cómo se montan en las hojas. El registro de verdad no se toca. */
const DE_PRUEBA: EntradasDeAlumnas = { ...ENTRADAS_ALUMNAS, Cambiarla: CambiarlaDePrueba, LlegoSinReserva: LlegoDePrueba };

function CambiarlaDePrueba({ volver }: CambiarlaProps) {
  return (
    <>
      <CambiaEncabezado icono={<ArrowRightLeft />} titulo="Cambiarla (prueba)" />
      <CuerpoHojaD33 botones={<BotonesHoja principal={<Button onClick={volver}>Regresar</Button>} />}>
        <p>Paso de prueba</p>
      </CuerpoHojaD33>
    </>
  );
}

function LlegoDePrueba({ open, onOpenChange }: LlegoSinReservaProps) {
  return <HojaD33 open={open} onOpenChange={onOpenChange} icono={<UserPlus />} titulo="Llegó sin reserva (prueba)" botones={<BotonesHoja principal={<Button onClick={() => onOpenChange(false)}>Listo</Button>} />} />;
}

/** Las entradas de Alumnas, de prueba: una de contenido (dentro de la hoja abierta) y una de hoja propia. */
export function MuestraEntradas({ clase, permisos }: { clase: ClaseEquipo | null; permisos: string[] }) {
  const [alumna, setAlumna] = useState(false);
  const [llego, setLlego] = useState(false);
  const conjunto = useMemo(() => new Set(permisos as PermissionKey[]), [permisos]);
  const reserva = clase?.lugares.find((l) => l.reserva && l.reserva.attendance !== 'llego')?.reserva;
  const { LlegoSinReserva } = DE_PRUEBA;
  return (
    <>
      <h1 className="font-heading text-[1.75rem]">Las entradas de Alumnas, de prueba</h1>
      {clase && reserva && LlegoSinReserva ? (
        <>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" onClick={() => setAlumna(true)}>
              La alumna, con entradas de prueba
            </Button>
            <Button variant="outline" onClick={() => setLlego(true)}>
              Llegó sin reserva (prueba)
            </Button>
          </div>
          <HojaAlumnaClase open={alumna} onOpenChange={setAlumna} clase={clase} reserva={reserva} permisos={conjunto} entradas={DE_PRUEBA} />
          <LlegoSinReserva open={llego} onOpenChange={setLlego} clase={clase} />
        </>
      ) : (
        <p>La semilla no tiene una clase con reservas en 8 días.</p>
      )}
    </>
  );
}
