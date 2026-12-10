'use client';

import { ArrowRightLeft, CircleX } from 'lucide-react';
import { useState } from 'react';
import { Forma } from '@/components/panel/forma';
import { Circulos, DetalleAlumnaClase, HojaAlumnaClase, accionesDeAlumna } from '@/components/panel/hoja-alumna-clase';
import { HojaD33 } from '@/components/panel/hoja-d33';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { alumnaDeLaClaseAction } from './actions';
import { CancelarReserva } from './cancelar-reserva';
import { useContextoDeClases, useHojasDeClases, type PropsDeHoja } from './contexto';

/**
 * La alumna desde la clase en celular (bloque 1, p5): su hoja (A7) y, dentro, el paso de cancelar su reserva. En
 * computadora la lista la abre en su lugar (`AlumnaEnLaLista`) y de ahí se abre esta con `paso`: solo el cuadro de cancelar
 * (o de «Cambiarla»). Va aquí y no en el renglón para que conserve lo suyo hasta cerrarse: al cancelar, la reserva ya no
 * está en la clase y su renglón desaparece con todo adentro.
 */
export function HojaAlumna({ hoja, open, onOpenChange }: PropsDeHoja<'alumna'>) {
  const { permisos } = useContextoDeClases();
  const { clase, reserva, paso } = hoja;
  if (!paso) {
    return (
      <HojaAlumnaClase
        open={open}
        onOpenChange={onOpenChange}
        clase={clase}
        reserva={reserva}
        permisos={permisos}
        cancelar={(ctx) => <CancelarReserva clase={clase} reserva={reserva} {...ctx} />}
      />
    );
  }
  const { Cambiarla } = ENTRADAS_ALUMNAS;
  const cerrar = () => onOpenChange(false);
  const cancela = paso.cual === 'cancelar';
  const lo = { clase, reserva, alumna: paso.datos, volver: cerrar, cerrar };
  return (
    // Cada paso pone su propio encabezado (`CambiaEncabezado`); este es el de antes de que entre.
    <HojaD33
      open={open}
      onOpenChange={onOpenChange}
      icono={cancela ? <CircleX /> : <ArrowRightLeft />}
      titulo={cancela ? `¿Cancelar la reserva de ${reserva.alumna.name}?` : `${reserva.alumna.name} ${reserva.alumna.lastName}`.trim()}
      botones={null}
    >
      {cancela ? <CancelarReserva {...lo} /> : Cambiarla ? <Cambiarla {...lo} /> : null}
    </HojaD33>
  );
}

/**
 * En computadora (bloque 1, p6): lo de la alumna abierta en la lista de la clase (`.d-al.ab .b1-fi`, p1-linea.css:143 y
 * 162-165): su paquete, su salud, su teléfono y los círculos, en letra 14. `data-detalle` avisa al renglón que ya llegó.
 */
export function AlumnaEnLaLista({ clase, reserva }: { clase: ClaseEquipo; reserva: ReservaEquipo }) {
  const { permisos, ahora } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const [intento, setIntento] = useState(0);
  // Marcada como que llegó, no se cancela: si cambia con el cuadro abierto, se vuelve a preguntar (solo a quien cancela).
  const llego = permisos.has('reservas.alumnas') && reserva.attendance === 'llego';
  const lectura = useLectura(`${clase.id}|${reserva.id}|${llego}|${intento}`, () => alumnaDeLaClaseAction({ classId: clase.id, bookingId: reserva.id }));
  if (!lectura || lectura.tipo === 'cargando') return <Forma renglones={2} alto={48} />;
  if (lectura.tipo === 'error') return <NoSeLeyo mensaje={lectura.mensaje} alReintentar={() => setIntento((n) => n + 1)} />;
  const datos = lectura.datos;
  const entradas = ENTRADAS_ALUMNAS;
  // El cuadro puede quedarse abierto hasta la hora de la clase: ya empezada, ni se cancela ni se cambia.
  const porEmpezar = ahora < clase.startsAt;
  const acciones = accionesDeAlumna({
    datos,
    attendance: reserva.attendance,
    hayCancelar: porEmpezar,
    puedeCambiar: porEmpezar && clase.acceso.reservar && permisos.has('reservas.alumnas'),
    entradas,
  });
  return (
    <div data-detalle="" className="flex flex-col gap-4">
      <DetalleAlumnaClase datos={datos} pila={reserva.alumna.name} className="text-[0.875rem]" />
      <Circulos
        acciones={acciones}
        alumnaId={datos.alumna.id}
        entradas={entradas}
        alTocar={(a) => {
          if (a !== 'ficha') abrir({ tipo: 'alumna', clase, reserva, paso: { cual: a, datos } });
        }}
      />
    </div>
  );
}
