'use client';

import { useState } from 'react';
import { ComoPaga, LigasDelPago, apoyoDelPago } from '@/components/panel/alumnas/como-paga';
import { BotonesHoja, CuerpoHojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAGO_VACIO, cuentaDelPago, elegirCortesia, elegirReparto, escribirMonto, tocarForma, type EstadoPago, type Forma } from '@/lib/panel/alumnas/pago';

const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
// Con dos o más, antes «Diferentes formas de pago» (crítica 1, 2026-12-15): sin el reparto, tocar otra la cambia.
const toca = (...fs: Forma[]) => fs.reduce((e: EstadoPago, f) => tocarForma(e, f), elegirReparto(PAGO_VACIO, fs.length > 1));
const cuadra = escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1000');
const NO_SE_GUARDO = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

// Los de `PRE6` (p6-linea.js:194), con sus mismos montos; más mientras guarda y dos con error.
const CASOS: Record<string, { titulo: string; estado: EstadoPago; error?: string; guardando?: boolean }> = {
  elige: { titulo: 'Sin elegir', estado: PAGO_VACIO },
  una: { titulo: 'Una forma', estado: toca('efectivo') },
  dos: { titulo: 'Dos formas', estado: toca('efectivo', 'tarjeta') },
  cuadra: { titulo: 'Cuadra', estado: cuadra },
  falta: { titulo: 'Faltan', estado: escribirMonto(cuadra, 'tarjeta', '1000') },
  sobra: { titulo: 'Sobran', estado: escribirMonto(escribirMonto(toca('efectivo', 'tarjeta'), 'efectivo', '1500'), 'tarjeta', '1000') },
  tres: { titulo: 'Tres formas', estado: escribirMonto(escribirMonto(toca('efectivo', 'tarjeta', 'transferencia'), 'efectivo', '500'), 'tarjeta', '1000') },
  cort: { titulo: 'Cortesía', estado: elegirCortesia(PAGO_VACIO, true) },
  guardando: { titulo: 'Mientras guarda', estado: cuadra, guardando: true },
  error: { titulo: 'Una forma, con error', estado: toca('efectivo'), error: NO_SE_GUARDO },
  'error-dos': { titulo: 'Dos formas, con error', estado: cuadra, error: NO_SE_GUARDO },
};

function Caso({ cual }: { cual: string }) {
  const { titulo, estado: inicial, error = null, guardando = false } = CASOS[cual];
  const [estado, setEstado] = useState(inicial);
  const cuenta = cuentaDelPago(estado, DOCE.priceCents);
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <h2 className="text-[1.0625rem] font-medium">{titulo}</h2>
      <CuerpoHojaD33
        apoyo={apoyoDelPago(cuenta)}
        error={error}
        botones={
          <BotonesHoja
            principal={
              <Button disabled={!cuenta.boton.listo} loading={guardando}>
                {guardando ? 'Un momento…' : cuenta.boton.texto}
              </Button>
            }
            secundario={<Button variant="outline">Regresar</Button>}
          />
        }
      >
        <ComoPaga paquete={DOCE} abajo="Vence el viernes 8 de enero" estado={estado} alCambiar={setEstado} apagado={guardando} />
        {/* Las ligas debajo de las formas y antes del apoyo, como el dibujo; el error las quita. */}
        {!error ? <LigasDelPago estado={estado} alCambiar={setEstado} cortesia apagado={guardando} /> : null}
      </CuerpoHojaD33>
    </section>
  );
}

/**
 * Solo pruebas: «¿Cómo paga?» en los estados del dibujo. Con `?estado=`, uno solo (para su captura); si no existe, todos.
 * En computadora mide lo de adentro de la hoja de 500 (500 − 2 × 32): ahí es donde se ve.
 */
export function MuestraComoPaga({ solo }: { solo: string | null }) {
  return (
    <div className="flex flex-col gap-10 lg:max-w-[27.25rem]">
      <h1 className="font-heading text-[1.75rem]">¿Cómo paga?</h1>
      {(solo !== null && Object.hasOwn(CASOS, solo) ? [solo] : Object.keys(CASOS)).map((c) => (
        <Caso key={c} cual={c} />
      ))}
    </div>
  );
}
