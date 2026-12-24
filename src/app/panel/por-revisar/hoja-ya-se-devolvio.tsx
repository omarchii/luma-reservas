'use client';

import { Info, NotebookPen } from 'lucide-react';
import { useRef, useState } from 'react';
import { BotonesHoja, HojaD33, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import type { DevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import type { CosaDeLaVista } from '@/lib/panel/por-revisar/vista';
import { siRedirige } from '@/lib/panel/sin-sesion';
import { anotarDevueltoAccion } from './actions';
import { DatosDeCosa } from './datos-de-cosa';
import { anotarDevuelto, APOYO_DEVUELTO, ENTENDIDO, NO_TODAVIA, PREGUNTA_DEVUELTO, PREGUNTANDO, SI_ANOTARLO } from './logica-devuelto';

/** Cómo abre: siempre la pregunta; el muestrario y las pruebas la abren en otro paso. */
export type InicialDevuelto = { guardando?: boolean; error?: string | null; choque?: boolean };

type Estado = { guardando: boolean; error: string | null; choque: boolean };
const estadoDe = (i?: InicialDevuelto): Estado => ({ guardando: !!i?.guardando, error: i?.error ?? null, choque: !!i?.choque });

type Props = {
  abierta: boolean;
  /** La cosa de la que se abrió; se queda mientras la hoja baja al cerrarse. */
  cosa: CosaDeLaVista | null;
  /** Cada vez que se abre, empieza otra vez. */
  vez: number;
  inicial?: InicialDevuelto;
  /** Solo el muestrario: una acción armada, sin servidor. */
  accion?: (input: { id: string }) => Promise<ActionResult<DevueltoFuera>>;
  alCerrar: () => void;
  /** Salen de la lista las tarjetas de ese pago, o solo la que se tocó (`anotarDevuelto`). */
  alQuitar: (cuales: 'pago' | 'esta') => void;
};

/**
 * «¿Ya se devolvió en Conekta?» (`p16dhoja`, p16d.js; DIBUJO-v §3 a §5). Es una pregunta: al anotar, la alumna lo lee en su
 * app, así que lleva su «No, todavía no» y va sin ✕ (D-69). El monto no se pide: lo dice Conekta. Mientras pregunta, ni ✕ ni
 * salida. Con error, el error toma el lugar del renglón de apoyo (`HojaD33`) y «Sí, anotarlo» vuelve a preguntar. Si otra
 * persona ya la revisó, su frase y un solo botón que lo da por visto.
 */
export function HojaYaSeDevolvio({ abierta, cosa, vez, inicial, accion = anotarDevueltoAccion, alCerrar, alQuitar }: Props) {
  const [s, setS] = useState(() => estadoDe(inicial));
  const [deVez, setDeVez] = useState(vez);
  if (vez !== deVez) {
    setDeVez(vez);
    setS(estadoDe(inicial));
  }
  // Dos toques seguidos antes de que se pinte «Preguntando…» mandan una sola pregunta.
  const ocupada = useRef(false);

  const anotar = async () => {
    if (!cosa || s.guardando || s.choque || ocupada.current) return;
    ocupada.current = true;
    setS({ guardando: true, error: null, choque: false });
    const t = await anotarDevuelto({ accion, id: cosa.id, siRedirige, avisarListo, alQuitar, alCerrar });
    ocupada.current = false;
    // Anotado, sigue «Preguntando…» mientras baja; al abrirse otra vez, empieza de nuevo (`vez`).
    if (t.tipo === 'error') setS({ guardando: false, error: t.error, choque: t.choque });
  };

  return (
    <HojaD33
      open={abierta}
      onOpenChange={(o) => !o && !s.guardando && alCerrar()}
      sinSalida={false}
      icono={<NotebookPen />}
      titulo={PREGUNTA_DEVUELTO}
      apoyo={[
        <Pie key="apoyo" icono={<Info />}>
          {APOYO_DEVUELTO}
        </Pie>,
      ]}
      error={s.error}
      botones={
        <BotonesHoja
          principal={
            s.guardando ? (
              <Button loading>{PREGUNTANDO}</Button>
            ) : s.choque ? (
              <Button onClick={alCerrar}>{ENTENDIDO}</Button>
            ) : (
              <Button onClick={anotar}>{SI_ANOTARLO}</Button>
            )
          }
          secundario={
            s.guardando || s.choque ? null : (
              <Button variant="secondary" onClick={alCerrar}>
                {NO_TODAVIA}
              </Button>
            )
          }
        />
      }
    >
      {/* El renglón de la tarjeta que se tocó, entre dos líneas finas (`.p16d-qn`, p16d.css:24). */}
      {cosa ? <DatosDeCosa c={cosa} className="w-full border-y border-line py-3.5 text-left" /> : null}
    </HojaD33>
  );
}
