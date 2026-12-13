'use client';

import { useState } from 'react';
import { LlegoSinReserva } from '@/components/panel/alumnas/llego-sin-reserva';
import { Button } from '@/components/ui/button';
import type { ClaseEquipo } from '@/lib/equipo/dia';

export function MuestraLlego({ clase, abierta }: { clase: ClaseEquipo | null; abierta: boolean }) {
  const [open, setOpen] = useState(abierta);
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-heading text-[1.75rem]">Llegó sin reserva</h1>
      {clase ? (
        <>
          {/* Como en Clases (D1): no hay botón «Llegó sin reserva»; la abre «Reservar por una alumna» de una clase de hoy. */}
          <Button className="self-start" onClick={() => setOpen(true)}>
            Reservar por una alumna
          </Button>
          <LlegoSinReserva open={open} onOpenChange={setOpen} clase={clase} />
        </>
      ) : (
        <p>La semilla no tiene una clase con reservas en 8 días.</p>
      )}
    </section>
  );
}
