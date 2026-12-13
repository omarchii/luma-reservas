'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PasosCambiarla } from '@/components/panel/alumnas/pasos-cambiarla';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';

/**
 * «Cambiarla de clase» desde «Sus clases» de la ficha (`cambiar-*`; spec 7). La clase y la alumna se fijan al abrir (cada
 * apertura nace en blanco, `vez`): al guardar, la ficha se vuelve a leer y esa reserva ya no está, pero la hoja todavía
 * tiene algo que decir (`ya-cambiada` de A8) o el «Deshacer» que armar. Los títulos de cada paso los pone `PasosReservar`
 * (`CambiaEncabezado`, A8); el de aquí es el del primer cuadro, con el ícono `cambia` del dibujo (p2-linea.js:351), que
 * `PasosCambiarla` le pasa a A8 para el primer paso (el del lugar va sin ícono).
 * «No, dejarla donde está» cierra la hoja y la ficha queda como estaba (`volver` = `cerrar`). Los días salen de `Ficha.hoy`.
 */
export function HojaCambiar({ hoja, open, onOpenChange }: PropsDeHoja<'cambiar'>) {
  const { ficha, permisos } = useContextoDeAlumnas();
  const router = useRouter();
  const [clase] = useState(() => ficha?.clases.proximas.find((c) => c.bookingId === hoja.bookingId) ?? null);
  const [alumna] = useState(() => (ficha ? { id: ficha.alumna.id, name: ficha.alumna.name, lastName: ficha.alumna.lastName } : null));
  const [hoy] = useState(() => ficha?.hoy);
  const sinCara = !alumna || !clase || !clase.puedeCambiar;
  // `onOpenChange` llega nuevo en cada render y la hoja sigue montada (cerrada) después: se lee de un ref y el efecto corre
  // una sola vez, para no volver a leer la ficha sin fin (como la 10).
  const alCambiar = useRef(onOpenChange);
  useEffect(() => {
    alCambiar.current = onOpenChange;
  });
  const yaSeCerro = useRef(false);
  // La ficha solo ofrece «Cambiarla» con `puedeCambiar` (tarea 7); si llega sin la clase o sin poder (la ficha cambió entre
  // leerla y tocar), la hoja de «ya no se puede cambiar» no está dibujada: no se abre y la ficha se vuelve a leer, sin la
  // entrada. Si se hizo tarde con la hoja abierta, el servidor lo dice en el paso del lugar (A8).
  useEffect(() => {
    if (!sinCara || yaSeCerro.current) return;
    yaSeCerro.current = true;
    router.refresh();
    alCambiar.current(false);
  }, [sinCara, router]);
  if (!alumna || !clase || !clase.puedeCambiar) return null;
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<ArrowRightLeft />} titulo={`Cambiar a ${alumna.name} de clase`} sinCerrar botones={null}>
      <PasosCambiarla
        alumna={alumna}
        bookingId={clase.bookingId}
        deClase={{ classId: clase.classId, localDate: clase.localDate, time: clase.time, reformerId: clase.reformerId, reformerNumber: clase.reformerNumber }}
        permisos={permisos}
        hoy={hoy}
        volver={cerrar}
        cerrar={cerrar}
      />
    </HojaD33>
  );
}
