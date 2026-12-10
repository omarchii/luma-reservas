'use client';

import { CircleAlert } from 'lucide-react';
import { BotonesHoja, CuerpoHojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { sinDetalle } from '@/lib/panel/clases/textos';

/**
 * Lo que se pidió no se pudo leer: el error solo (c-err b1-c, p1-linea.js:16; libre-c.css:118-119, el mismo de la hoja) y
 * la liga «Intentar de nuevo». Si caben, en un renglón; si no, la liga baja al centro. La liga va fuera del aviso, para que
 * el lector diga solo el error.
 * Con `salir` y `alSalir`, es todo el cuerpo de la hoja (`CuerpoHojaD33`, spec 3): el error solo, «Intentar de nuevo» y
 * salir. «Intentar de nuevo» solo si falló el servidor o la red (`sinDetalle`); si el servidor dijo qué pasa («Este día ya
 * pasó.», «Ese día aún no tiene clases…»), reintentar daría lo mismo: solo el botón de salir.
 */
export function NoSeLeyo({ mensaje, alReintentar, salir, alSalir }: { mensaje: string; alReintentar: () => void; salir?: string; alSalir?: () => void }) {
  if (salir && alSalir) {
    return (
      <CuerpoHojaD33
        error={mensaje}
        botones={
          sinDetalle(mensaje) ? (
            <BotonesHoja
              principal={<Button onClick={alReintentar}>Intentar de nuevo</Button>}
              secundario={
                <Button variant="outline" onClick={alSalir}>
                  {salir}
                </Button>
              }
            />
          ) : (
            <BotonesHoja principal={<Button onClick={alSalir}>{salir}</Button>} />
          )
        }
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3">
      <p role="alert" className="mece flex items-start justify-center gap-2 text-center text-[0.875rem] leading-[1.35] font-medium text-em">
        <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
        <span>{mensaje}</span>
      </p>
      <Button variant="link" onClick={alReintentar}>
        Intentar de nuevo
      </Button>
    </div>
  );
}
