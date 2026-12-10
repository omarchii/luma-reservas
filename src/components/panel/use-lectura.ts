'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActionResult } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';
import { estadoDeLectura, type EstadoLectura, type Leida } from '@/lib/panel/lectura';

/**
 * Pide algo al servidor cada vez que cambia `clave` (null: no pide nada). «Intentar de nuevo» es otra clave (con el
 * intento). El estado solo se escribe cuando llega la respuesta (no dentro del efecto), y una respuesta vieja no pisa.
 */
export function useLectura<T>(clave: string | null, leer: () => Promise<ActionResult<T>>): EstadoLectura<T> | null {
  const [leida, setLeida] = useState<Leida<T> | null>(null);
  const actual = useRef(leer);
  useLayoutEffect(() => {
    actual.current = leer;
  });
  useEffect(() => {
    if (clave === null) return;
    let vivo = true;
    actual.current().then(
      (r) => {
        if (vivo) setLeida({ clave, r });
      },
      () => {
        if (vivo) setLeida({ clave, r: { ok: false, message: GENERIC_ERROR } });
      },
    );
    return () => {
      vivo = false;
    };
  }, [clave]);
  return estadoDeLectura(clave, leida);
}
