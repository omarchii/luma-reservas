'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { estadoDeLectura, type EstadoLectura, type Leida } from '@/lib/panel/lectura';
import { siRedirige } from '@/lib/panel/sin-sesion';

/**
 * Pide algo al servidor cada vez que cambia `clave` (null: no pide nada). «Intentar de nuevo» es otra clave (con el
 * intento). El estado solo se escribe cuando llega la respuesta (no dentro del efecto), y una respuesta vieja no pisa.
 * Al cambiar de clave se olvida lo leído: si se regresa a una de antes, vuelve a cargar en lugar de enseñar lo viejo.
 */
export function useLectura<T>(clave: string | null, leer: () => Promise<ActionResult<T>>): EstadoLectura<T> | null {
  const [leida, setLeida] = useState<Leida<T> | null>(null);
  const [previa, setPrevia] = useState(clave);
  if (clave !== previa) {
    setPrevia(clave);
    setLeida(null);
  }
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
      async (e: unknown) => {
        // La sesión se venció: se quedan los huesos o «Cargando…» hasta que sale Entrar (bloque 12).
        await siRedirige(e);
        // La acción ya traduce sus propios errores (`toActionError`): si rechaza, no hubo conexión. Como en todo el panel.
        if (vivo) setLeida({ clave, r: { ok: false, message: NETWORK_ERROR } });
      },
    );
    return () => {
      vivo = false;
    };
  }, [clave]);
  return estadoDeLectura(clave, leida);
}
