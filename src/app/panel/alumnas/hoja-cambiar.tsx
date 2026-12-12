'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useState } from 'react';
import { PasosCambiarla } from '@/components/panel/alumnas/pasos-cambiarla';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { useContextoDeAlumnas, type PropsDeHoja } from './contexto';

/**
 * «Cambiarla de clase» desde «Sus clases» de la ficha (`cambiar-*`; spec 7). La clase y la alumna se fijan al abrir (cada
 * apertura nace en blanco, `vez`): al guardar, la ficha se vuelve a leer y esa reserva ya no está, pero la hoja todavía
 * tiene algo que decir (`ya-cambiada` de A8) o el «Deshacer» que armar. Los títulos de cada paso los pone `PasosReservar`
 * (`CambiaEncabezado`, A8); el de aquí es el del primer cuadro, con el ícono `cambia` del dibujo (p2-linea.js:351).
 * «No, dejarla donde está» cierra la hoja y la ficha queda como estaba (`volver` = `cerrar`).
 *
 * Sin la clase, o si la ficha dice que ya no se puede cambiar, no se pinta nada: la ficha solo ofrece «Cambiarla» con
 * `puedeCambiar` y la hoja se abre con un toque, así que no pasa; la hoja de «ya no se puede cambiar» espera su dibujo. Si se
 * hizo tarde mientras estaba abierta, el servidor lo dice en el paso del lugar (A8).
 */
export function HojaCambiar({ hoja, open, onOpenChange }: PropsDeHoja<'cambiar'>) {
  const { ficha, permisos } = useContextoDeAlumnas();
  const [clase] = useState(() => ficha?.clases.proximas.find((c) => c.bookingId === hoja.bookingId) ?? null);
  const [alumna] = useState(() => (ficha ? { id: ficha.alumna.id, name: ficha.alumna.name, lastName: ficha.alumna.lastName } : null));
  if (!alumna || !clase || !clase.puedeCambiar) return null;
  const cerrar = () => onOpenChange(false);
  return (
    <HojaD33 open={open} onOpenChange={onOpenChange} icono={<ArrowRightLeft />} titulo={`Cambiar a ${alumna.name} de clase`} botones={null}>
      <PasosCambiarla
        alumna={alumna}
        bookingId={clase.bookingId}
        deClase={{ classId: clase.classId, localDate: clase.localDate, time: clase.time, reformerId: clase.reformerId }}
        permisos={permisos}
        volver={cerrar}
        cerrar={cerrar}
      />
    </HojaD33>
  );
}
