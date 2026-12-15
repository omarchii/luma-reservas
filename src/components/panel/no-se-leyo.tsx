'use client';

import { CircleAlert } from 'lucide-react';
import { BotonesHoja, CuerpoHojaD33 } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { sinDetalle } from '@/lib/panel/clases/textos';
import { cn } from '@/lib/utils';

/**
 * Lo que se pidió no se pudo leer: el error solo (c-err b1-c, p1-linea.js:16; libre-c.css:118-119, el mismo de la hoja) y
 * la liga «Intentar de nuevo». Si caben, en un renglón; si no, la liga baja al centro. La liga va fuera del aviso, para que
 * el lector diga solo el error. Con `cargando`, la liga se queda (y con ella el foco) mientras se vuelve a pedir; `intento`
 * cambia cada vez que vuelve a fallar: el error se mece y el lector lo repite aunque diga lo mismo. `claseAviso`: para
 * acomodar el error donde es más angosto.
 * Con `salir` y `alSalir`, es todo el cuerpo de la hoja (`CuerpoHojaD33`, spec 3): el error solo, «Intentar de nuevo» y
 * salir. «Intentar de nuevo» solo si falló el servidor o la red (`sinDetalle`); si el servidor dijo qué pasa («Este día ya
 * pasó.», «Ese día aún no tiene clases…»), reintentar daría lo mismo: solo el botón de salir.
 * Con `conEquis`, también es todo el cuerpo, pero la hoja lleva la ✕ y se sale con ella: sin botón de salir (D-69; crítica 1,
 * 2026-12-15); si reintentar daría lo mismo, el error solo.
 */
export function NoSeLeyo({
  mensaje,
  alReintentar,
  cargando = false,
  intento = 0,
  claseAviso,
  salir,
  alSalir,
  conEquis = false,
}: {
  mensaje: string;
  alReintentar: () => void;
  cargando?: boolean;
  intento?: number;
  claseAviso?: string;
  salir?: string;
  alSalir?: () => void;
  conEquis?: boolean;
}) {
  if (conEquis) {
    return <CuerpoHojaD33 error={mensaje} botones={sinDetalle(mensaje) ? <BotonesHoja principal={<Button onClick={alReintentar}>Intentar de nuevo</Button>} /> : null} />;
  }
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
      <p key={intento} role="alert" className={cn('mece flex items-start justify-center gap-2 text-center text-[0.875rem] leading-[1.35] font-medium text-em', claseAviso)}>
        <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
        <span>{mensaje}</span>
      </p>
      <Button variant="link" loading={cargando} onClick={alReintentar}>
        Intentar de nuevo
      </Button>
    </div>
  );
}
