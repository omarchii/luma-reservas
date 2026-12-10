'use client';

import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Lo que se pidió no se pudo leer: el error solo (c-err b1-c, p1-linea.js:16; libre-c.css:118-119, el mismo de la hoja) y
 * la liga «Intentar de nuevo». Si caben, en un renglón; si no, la liga baja al centro. La liga va fuera del aviso, para que
 * el lector diga solo el error.
 */
export function NoSeLeyo({ mensaje, alReintentar }: { mensaje: string; alReintentar: () => void }) {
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
