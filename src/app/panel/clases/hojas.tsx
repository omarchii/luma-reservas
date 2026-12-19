'use client';

import { useMemo, useState } from 'react';
import { abrirHoja, cerrarHoja, type EstadoDeHojas } from '@/lib/panel/hojas';
import { Contexto, Hojas, type ContextoDeClases, type HojaDeClases } from './contexto';
import { HojaAbrirYa } from './hoja-abrir-ya';
import { HojaAgregar } from './hoja-agregar';
import { HojaAlumna } from './hoja-alumna';
import { HojaCancelarClase } from './hoja-cancelar-clase';
import { HojaCerrarDia } from './hoja-cerrar-dia';
import { HojaClaseSola } from './hoja-clase-sola';
import { HojaDeshecho } from './hoja-deshecho';
import { HojaMover } from './hoja-mover';
import { HojaReservarClases } from './hoja-reservar-clases';

export { useContextoDeClases, useHojasDeClases, type HojaDeClases } from './contexto';

/**
 * Las hojas de Clases: una abierta a la vez (`src/lib/panel/hojas.ts`). Al cerrar se queda pintada (con `open` en falso) hasta que se abre otra, para
 * que su salida se vea; cada tarea llena solo el archivo de la suya. `vez` cuenta las aperturas y es la `key` de cada hoja:
 * al abrir otra vez nace de nuevo (sin lo escrito ni la lectura de la vez anterior, porque `useLectura` guarda la última
 * en su estado); al cerrar no cambia, y la hoja baja con lo que tenía (revisión B2, B7-3). Cada hoja cierra solo su `vez`:
 * si se cerró mientras guardaba y ya se abrió otra, su cierre tardío no cierra la nueva.
 */
export function HojasDeClasesProvider({ contexto, children }: { contexto: ContextoDeClases; children: React.ReactNode }) {
  const [estado, setEstado] = useState<EstadoDeHojas<HojaDeClases>>({ hoja: null, abierta: false, vez: 0 });
  const valor = useMemo(
    () => ({
      abrir: (h: HojaDeClases) => setEstado((e) => abrirHoja(e, h)),
      cerrar: () => setEstado((e) => cerrarHoja(e, e.vez)),
    }),
    [],
  );
  const { hoja, abierta, vez } = estado;
  // `vez` es la de este pintado: la hoja que sigue guardando conserva el suyo, aunque ya se haya abierto otra.
  const cambio = (open: boolean) => {
    if (!open) setEstado((e) => cerrarHoja(e, vez));
  };
  return (
    <Contexto.Provider value={contexto}>
      <Hojas.Provider value={valor}>
        {children}
        {hoja?.tipo === 'agregar' && <HojaAgregar key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'alumna' && <HojaAlumna key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'reservar' && <HojaReservarClases key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'cancelar-clase' && <HojaCancelarClase key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {(hoja?.tipo === 'mover' || hoja?.tipo === 'coach') && <HojaMover key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {(hoja?.tipo === 'cerrar-dia' || hoja?.tipo === 'reabrir') && <HojaCerrarDia key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'abrir-ya' && <HojaAbrirYa key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {(hoja?.tipo === 'abrir-clase' || hoja?.tipo === 'cerrar-clase') && <HojaClaseSola key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'deshecho' && <HojaDeshecho key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
      </Hojas.Provider>
    </Contexto.Provider>
  );
}
