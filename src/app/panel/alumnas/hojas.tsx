'use client';

import { useMemo, useState } from 'react';
import { abrirHoja, cerrarHoja, type EstadoDeHojas } from '@/lib/panel/hojas'; // B2 de Hoy y Clases
import { Contexto, Hojas, type ContextoDeAlumnas, type HojaDeAlumnas } from './contexto';
import { HojaAjustar } from './hoja-ajustar';
import { HojaAlta } from './hoja-alta';
import { HojaCambiar } from './hoja-cambiar';
import { HojaDatos } from './hoja-datos';
import { HojaDevolver } from './hoja-devolver';
import { HojaNota } from './hoja-nota';
import { HojaReservarAlumnas } from './hoja-reservar-alumnas';
import { HojaVender } from './hoja-vender';

export { useContextoDeAlumnas, useHojasDeAlumnas, type HojaDeAlumnas } from './contexto';

/**
 * Las hojas de Alumnas: una abierta a la vez. Al cerrar se queda pintada (con `open` en falso) hasta que se abre otra, para
 * que su salida se vea. `vez` cuenta las aperturas y es la `key` de cada hoja: cada apertura **nace en blanco** (marco,
 * «Las hojas nacen en blanco»); su `ventaId` o `altaId` es nuevo **salvo una venta pendiente**: si la de antes se quedó sin
 * respuesta (red caída), la hoja vuelve a abrir con el mismo id (`pendienteDe`, `guardarPendiente` y `soltarPendiente` de
 * `src/lib/panel/alumnas/pendientes.ts`, tarea 4), y es el mismo en sus reintentos. Al cerrar `vez` no cambia, y la hoja
 * baja con lo que tenía. Cada tarea llena solo el archivo de la suya.
 */
export function HojasDeAlumnasProvider({ contexto, children }: { contexto: ContextoDeAlumnas; children: React.ReactNode }) {
  const [estado, setEstado] = useState<EstadoDeHojas<HojaDeAlumnas>>({ hoja: null, abierta: false, vez: 0 });
  const valor = useMemo(
    () => ({
      abrir: (h: HojaDeAlumnas) => setEstado((e) => abrirHoja(e, h)),
      cerrar: () => setEstado((e) => cerrarHoja(e, e.vez)),
    }),
    [],
  );
  const { hoja, abierta, vez } = estado;
  // Como en Clases (B2): una hoja que se cerró mientras guardaba no cierra la que se abrió después.
  const cambio = (open: boolean) => {
    if (!open) setEstado((e) => cerrarHoja(e, vez));
  };
  return (
    <Contexto.Provider value={contexto}>
      <Hojas.Provider value={valor}>
        {children}
        {hoja?.tipo === 'alta' && <HojaAlta key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'vender' && <HojaVender key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'reservar' && <HojaReservarAlumnas key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'devolver' && <HojaDevolver key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'ajustar' && <HojaAjustar key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'cambiar' && <HojaCambiar key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'datos' && <HojaDatos key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
        {hoja?.tipo === 'nota' && <HojaNota key={vez} hoja={hoja} open={abierta} onOpenChange={cambio} />}
      </Hojas.Provider>
    </Contexto.Provider>
  );
}
