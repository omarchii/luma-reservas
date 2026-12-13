'use client';

import { useRouter } from 'next/navigation';
import { HojaReservar } from '@/components/panel/hoja-reservar';
import { diasParaReservar } from '@/lib/panel/alumnas/ficha';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { type PropsDeHoja, useContextoDeAlumnas } from './contexto';

/**
 * «Reservarle» desde la ficha (spec 14: «abre reservar con ella ya elegida»): la hoja de A8, tal cual, con la alumna, los días
 * que ve ella (`diasParaReservar`: de hoy a hoy + `abreDias` y los que el equipo abrió antes; con más de cinco, A8 pone
 * flechas: spec 3, la pista no parte en dos) y los permisos. `hoy` es el de la ficha (`Ficha.hoy`, del servidor). Al
 * reservar, la ficha se vuelve a leer para que la clase salga en «Sus clases» y en su círculo. `deLaFicha`: lo que ya tiene
 * reservado va en su renglón y el paso del lugar se llama «¿En qué lugar?» (J).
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
      // Lo que ya tiene reservado, en su renglón (dibujo de lo apartado, J, 2026-12-12): sus próximas, de «Sus clases».
      deLaFicha={{ reservadas: ficha.clases.proximas.filter((c) => c.status === 'reservada') }}
      permisos={permisos}
      alTerminar={() => router.refresh()}
      // «Ver las clases de este día» (vender y reservar con la clase llena; lo apartado de Alumnas, parte 2): ese día en Clases.
      verElDia={(d) => router.push(hrefClases({ dia: d }))}
    />
  );
}
