'use client';

import { CalendarPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AlumnaNueva } from '@/components/panel/alumnas/alumna-nueva';
import { VenderYReservar } from '@/components/panel/alumnas/vender-y-reservar';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { PasosReservar } from '@/components/panel/hoja-reservar';
import { Button } from '@/components/ui/button';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import type { PermissionKey } from '@/lib/permissions/catalog';

const ENTRADAS = { ...ENTRADAS_ALUMNAS, VenderYReservar, AlumnaNueva };

export function MuestraVenderYReservar({ dia, clase, permisos, abierta }: { dia: string; clase: ClaseEquipo | null; permisos: string[]; abierta: boolean }) {
  const perms = useMemo(() => new Set(permisos as PermissionKey[]), [permisos]);
  const [open, setOpen] = useState(abierta);
  const [vez, setVez] = useState(0);
  const router = useRouter();
  const abrir = () => {
    setVez((v) => v + 1);
    setOpen(true);
  };
  if (!clase) return <p>La semilla no tiene una clase con reservas en 8 días.</p>;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-heading text-[1.75rem]">Vender y reservar</h1>
      <Button className="self-start" onClick={abrir}>
        Reservar con las entradas de Alumnas
      </Button>
      {/* Como `HojaReservar` (A8), que no recibe `entradas`. */}
      <HojaD33 open={open} onOpenChange={setOpen} icono={<CalendarPlus />} titulo="Reservar por una alumna" sinSalida botones={null}>
        <PasosReservar key={vez} dia={dia} clase={clase} permisos={perms} cerrar={() => setOpen(false)} entradas={ENTRADAS} verElDia={(d) => router.push(hrefClases({ dia: d }))} />
      </HojaD33>
    </section>
  );
}
