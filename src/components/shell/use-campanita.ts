'use client';

import { useEffect, useRef } from 'react';
import { almacenDeSesion, esPrimeraVez, pasoCampanita, type EstadoCampanita, type Mecida } from '@/lib/panel/campanita';

/** El evento con el que el armazón le dice a las campanas que se mezan. `detail`: 'entra' o 'llega'. */
export const EVENTO_CAMPANA = 'luma:campana';

/**
 * Decide una sola vez por cambio de la cuenta si la campanita se mece (D-48) y avisa a las campanas. Hay dos montadas
 * (computadora y celular, una escondida): si cada una decidiera sola, la primera dejaría la marca y la otra no se
 * movería. Las campanas escuchan desde su efecto, que corre antes que este (los hijos primero), así que el aviso de
 * «entra» no se pierde. `quien` es el nombre de la persona de «Ver como» (o `null`); lo demás está en `pasoCampanita`.
 */
export function useCampanita(cuenta: number, quien: string | null) {
  const estado = useRef<EstadoCampanita>({ antes: null, quien });
  useEffect(() => {
    const paso = pasoCampanita(estado.current, { cuenta, quien, primeraVez: () => esPrimeraVez(almacenDeSesion()) });
    estado.current = paso.estado;
    if (paso.tipo) window.dispatchEvent(new CustomEvent<Exclude<Mecida, null>>(EVENTO_CAMPANA, { detail: paso.tipo }));
  }, [cuenta, quien]);
}
