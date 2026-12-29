'use client';

import { useEffect, useRef, useState, type ComponentProps, type Ref } from 'react';
import { Calendar } from 'lucide-react';
import { Input } from '@/components/ui/input';

/**
 * El campo de fecha cuando el navegador no abre su calendario (grupo F, `f-campo`, aprobado el 2026-12-12): toma el lugar de
 * la fecha grande, dentro de su caja, con la ropa de los demás campos (`Input`). `.num .fecha` (linea.css:98-99): a lo ancho,
 * 48 de alto, 4 arriba y 2 abajo, 0 12, letra de 16, y el calendario de 16 en tierra a la derecha. La flecha del navegador
 * queda encima del ícono, transparente: si el navegador sí la abre, se abre ahí.
 */
const CAMPO_FECHA =
  'mt-1 mb-0.5 h-12 px-3 pr-9 text-base [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:top-1/2 [&::-webkit-calendar-picker-indicator]:-translate-y-1/2 [&::-webkit-calendar-picker-indicator]:size-4 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0';

/**
 * La fecha grande que abre el calendario del sistema (D-T11 = A, 2026-12-09), para la hoja «Ajustar» y «Otras fechas» de
 * Reportes. Si el navegador no tiene `showPicker` o lo niega, el campo se enseña y toma el foco (`sinCalendario`).
 */
export function useCalendario() {
  const campo = useRef<HTMLInputElement>(null);
  const [sinCalendario, setSinCalendario] = useState(false);
  useEffect(() => {
    if (sinCalendario) campo.current?.focus();
  }, [sinCalendario]);
  const abrir = () => {
    if (!campo.current) return;
    try {
      campo.current.showPicker();
    } catch {
      setSinCalendario(true);
    }
  };
  return { campo, sinCalendario, abrir };
}

/**
 * El campo, escondido (el calendario del sistema se abre donde está: va junto a su botón, dentro de un padre `relative`) o,
 * con `aLaVista`, en lugar de la fecha grande.
 */
export function CampoFecha({ ref, aLaVista, disabled, ...campo }: Omit<ComponentProps<'input'>, 'type' | 'className'> & { ref: Ref<HTMLInputElement>; aLaVista: boolean }) {
  if (!aLaVista) return <input ref={ref} type="date" className="sr-only" tabIndex={-1} {...campo} />;
  return (
    <>
      <Input ref={ref} type="date" className={CAMPO_FECHA} {...campo} disabled={disabled} />
      <Calendar aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 stroke-[1.8] text-em" />
    </>
  );
}
