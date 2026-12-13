'use client';

import { useMemo } from 'react';
import { HojasDeAlumnasProvider, useHojasDeAlumnas } from '@/app/panel/alumnas/hojas';
import { Button } from '@/components/ui/button';
import type { Ficha } from '@/lib/equipo/ficha';
import type { DireccionAlumnas } from '@/lib/panel/alumnas/direccion';
import type { PermissionKey } from '@/lib/permissions/catalog';

function Abrir() {
  const { abrir } = useHojasDeAlumnas();
  return <Button onClick={() => abrir({ tipo: 'vender' })}>Vender paquete</Button>;
}

/** Solo pruebas: la hoja de vender de la tarea 4 sobre una ficha de verdad (sin la vista de la ficha, que es de la 7). */
export function MuestraVender({ direccion, permisos, ficha, error }: { direccion: DireccionAlumnas; permisos: PermissionKey[]; ficha: Ficha | null; error: string | null }) {
  const conjunto = useMemo(() => new Set(permisos), [permisos]);
  const nada = () => {};
  return (
    <HojasDeAlumnasProvider contexto={{ permisos: conjunto, direccion, ficha, ir: nada, abrirFicha: nada, cerrarFicha: nada, yendo: false, abriendo: false }}>
      <section className="flex max-w-[31.25rem] flex-col gap-4">
        <h1 className="font-heading text-[1.75rem]">Vender un paquete</h1>
        {ficha ? <p>{ficha.alumna.name}</p> : <p role="alert">{error ?? 'Falta ?alumna='}</p>}
        {ficha ? <Abrir /> : null}
      </section>
    </HojasDeAlumnasProvider>
  );
}
