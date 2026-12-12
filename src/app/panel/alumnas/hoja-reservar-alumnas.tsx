'use client';

import { useRouter } from 'next/navigation';
import { HojaReservar } from '@/components/panel/hoja-reservar';
import { diasParaReservar } from '@/lib/panel/alumnas/ficha';
import { type PropsDeHoja, useContextoDeAlumnas } from './contexto';

/**
 * «Reservarle» desde la ficha (spec 14: «abre reservar con ella ya elegida»): la hoja de A8, tal cual, con la alumna, los días
 * que ve ella (`diasParaReservar`: de hoy a hoy + `abreDias` y los que el equipo abrió antes; con más de cinco, A8 pone
 * flechas: spec 3, la pista no parte en dos) y los permisos. `hoy` es el de la ficha (`Ficha.hoy`, del servidor). Al
 * reservar, la ficha se vuelve a leer para que la clase salga en «Sus clases» y en su círculo.
 */
export function HojaReservarAlumnas({ open, onOpenChange }: PropsDeHoja<'reservar'>) {
  const { ficha, permisos } = useContextoDeAlumnas();
  const router = useRouter();
  if (!ficha) return null;
  const { id, name, lastName } = ficha.alumna;
  return (
    <HojaReservar
      open={open}
      onOpenChange={onOpenChange}
      dia={ficha.hoy}
      dias={diasParaReservar(ficha)}
      alumna={{ id, name, lastName }}
      permisos={permisos}
      alTerminar={() => router.refresh()}
    />
  );
}
