'use client';

import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { Flota, useAvisoLibre, useOfertaALaVista } from '@/components/alumna/espera/oferta-aviso';
import { fueAvisada, recordarAvisada } from '@/components/alumna/espera/punto';
import { LUGAR_APARTADO } from '@/lib/alumna/compra-textos';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { RelojApartado } from './reloj-apartado';
import { useApartadoAcabo } from './use-apartado';
import { useRecargarAlVolver } from './use-recargar-al-volver';

/*
 * Su lugar apartado en el horario (N5 de la compra, T8; `gnahor` de la pieza a): el aviso chico que flota al llegar, una vez
 * por compra, y el aviso de cuando el tiempo se acaba. La clase de la lista lo dice en `day-list.tsx`.
 */

/** Lo que espera para salir: un poco más que el aviso del lugar liberado (`FLOTA_ESPERA_MS`, 400), que va primero en el mismo sitio. */
const ESPERA_MS = 600;

/** «Tu lugar está apartado», el reloj y «Pagar» (a su compra, con carga completa: `<a>`). La misma pieza que la oferta. */
export function ApartadoFlota({ pagando, ahora }: { pagando: MiLugarEnPago | null; ahora: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const clave = pagando ? `compra:${pagando.saleId}` : null;
  const libre = useAvisoLibre(clave !== null);
  const [vez, setVez] = useState<string | null>(null);
  const oferta = useOfertaALaVista(vez !== null);
  // Cambió de compra, ya no está apartado o salió el del lugar liberado (nunca los dos encimados): este aviso se quita.
  if (vez && (vez !== clave || oferta)) setVez(null);
  useEffect(() => {
    if (!libre || !clave || fueAvisada(clave)) return;
    const timer = setTimeout(() => {
      if (!caja.current?.checkVisibility()) return;
      recordarAvisada(clave);
      setVez(clave);
    }, ESPERA_MS);
    return () => clearTimeout(timer);
  }, [libre, clave]);
  const t = LUGAR_APARTADO.aviso;
  return (
    <div ref={caja} role="status" className="pointer-events-none absolute inset-0">
      {pagando && vez === clave ? (
        <Flota
          key={vez}
          enClase={false}
          alPunto={false}
          onFin={() => setVez(null)}
          aviso={{
            titulo: t.titulo,
            // Va junto a «Tu lugar está apartado» y no repite la palabra: «Te quedan 6:12» (R37); en computadora, solo el
            // tiempo (R31).
            cuando: (
              <>
                <RelojApartado hasta={pagando.hasta} ahora={ahora} forma="te-quedan" className="whitespace-normal lg:hidden" />
                <RelojApartado hasta={pagando.hasta} ahora={ahora} forma="numero" className="max-lg:hidden" />
              </>
            ),
            accion: t.boton,
            voz: t.botonAria,
            href: `/compra/${encodeURIComponent(pagando.saleId)}`,
            cargaCompleta: true,
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * «Se acabó el tiempo. Tu lugar quedó libre.» (`avisoA`: el aviso que flota tras una acción, con el reloj en lugar de la
 * palomita), una vez y solo si lo dice el servidor. Siempre puesto con el cobro encendido: así sigue ahí cuando la página
 * se relee ya sin su lugar. Por lo mismo es quien carga de nuevo el horario si ella vuelve con «Atrás» desde su compra.
 * Va marcado (`data-aviso-acabo`): en computadora, mientras está, se apagan «Hoy» y las caritas del renglón del título, que
 * quedarían a medio tapar (`n-a-hor-1280-acabo`; alumna.css). Los demás «Listo» del horario no las apagan.
 */
export function ApartadoAcabo({ pagando, ahora }: { pagando: MiLugarEnPago | null; ahora: string }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  useRecargarAlVolver();
  useApartadoAcabo(pagando, ahora, () => setAviso((a) => ({ texto: LUGAR_APARTADO.acabo.join(' '), icono: Clock, n: (a?.n ?? 0) + 1 })));
  return (
    <div data-aviso-acabo="" className="contents">
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} />
    </div>
  );
}
