'use client';

import { CircleAlert } from 'lucide-react';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BotonesHoja, useHojaAbierta } from '@/components/panel/hoja-d33';
import { useLectura } from '@/components/panel/use-lectura';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';

/* Lo común de las hojas que se abren desde «Te esperan»: contestar una pausa y «no se ha enterado». */

/**
 * Lo último con que se abrió la hoja: así, mientras baja, sigue diciendo lo mismo. `vez` cambia cada vez que se abre: es la
 * `key` de lo de adentro, que empieza de nuevo y vuelve a leer.
 */
export function useUltima<T>(valor: T | null): { valor: T; vez: number } | null {
  const [abierta, setAbierta] = useState(false);
  const [ultima, setUltima] = useState<{ valor: T; vez: number } | null>(null);
  if ((valor !== null) !== abierta) {
    setAbierta(valor !== null);
    if (valor !== null) setUltima({ valor, vez: (ultima?.vez ?? 0) + 1 });
  }
  return ultima;
}

/** ¿La hoja sigue a la vista? Si la cerraron con algo en vuelo, lo que conteste el servidor se dice en un aviso. */
export function useALaVista() {
  const abierta = useHojaAbierta();
  const aLaVista = useRef(true);
  useEffect(() => {
    aLaVista.current = abierta;
    return () => {
      aLaVista.current = false;
    };
  }, [abierta]);
  return aLaVista;
}

/**
 * Espera lo que contesta el servidor: null si no hubo respuesta (sin internet). Con la sesión vencida la acción también
 * rechaza, pero Next ya va solo a Entrar: no contesta nunca, para no decir que falló el internet ni dejar un aviso con el
 * nombre de la alumna sobre esa pantalla.
 */
export async function esperar<T>(respuesta: Promise<T>): Promise<T | null> {
  try {
    return await respuesta;
  } catch (err) {
    return isRedirectError(err) ? new Promise<never>(() => {}) : null;
  }
}

/**
 * Lee al abrir. Si falla, `fallo` trae el mensaje y se queda mientras se vuelve a pedir (y con él la liga, que tiene el
 * foco); al leerse por fin, la liga se va y el foco pasa a `zona`.
 */
export function useLeerAlAbrir<T>(leer: () => Promise<ActionResult<T>>, zona: React.RefObject<HTMLElement | null>) {
  const [intento, setIntento] = useState(0);
  const [fallo, setFallo] = useState<{ mensaje: string; intento: number } | null>(null);
  const l = useLectura(String(intento), async () => (await esperar(leer())) ?? { ok: false, message: NETWORK_ERROR });
  if (l?.tipo === 'error' && fallo?.intento !== intento) setFallo({ mensaje: l.mensaje, intento });
  const listo = l?.tipo === 'lista';
  const trasFallar = listo && fallo !== null;
  // En el mismo cambio que quita la liga (`useLayoutEffect`): si no, la hoja se lleva el foco ella (Base UI, `restoreFocus`).
  useLayoutEffect(() => {
    if (trasFallar && document.activeElement === document.body) zona.current?.focus({ preventScroll: true });
  }, [trasFallar, zona]);
  return { listo, datos: l?.tipo === 'lista' ? l.datos : null, fallo: listo ? null : fallo, cargando: l?.tipo === 'cargando', reintentar: () => setIntento((n) => n + 1) };
}

type Lectura = Pick<ReturnType<typeof useLeerAlAbrir>, 'fallo' | 'cargando' | 'reintentar'>;

/**
 * Mientras se lee, la forma de lo que viene: huesos al centro, 16 entre ellos, esquinas de 20 (`.p9-hs`, p9-inicio.css:21-22).
 * Si falló, el error solo (D-54; bloque 9, js:226 y 258), al centro, como el de la hoja; «Intentar de nuevo» es el botón
 * principal (`BotonesSinLeer`). `key`: cada vez que vuelve a fallar se mece y el lector lo repite aunque diga lo mismo.
 */
export function LeyendoHoja({ lectura: l, children }: { lectura: Lectura; children: React.ReactNode }) {
  if (l.fallo)
    return (
      <p key={l.fallo.intento} role="alert" className="mece flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
        <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
        <span>{l.fallo.mensaje}</span>
      </p>
    );
  return (
    <div role="status" className="flex flex-col items-center gap-4">
      <span className="sr-only">Cargando…</span>
      {children}
    </div>
  );
}

/** Los botones de una hoja que no se pudo leer: «Intentar de nuevo» (se queda, con el foco, mientras vuelve a pedir) y «Cerrar». */
export function BotonesSinLeer({ lectura: l, alCerrar }: { lectura: Lectura; alCerrar: () => void }) {
  return (
    <BotonesHoja
      principal={
        <Button loading={l.cargando} onClick={l.reintentar}>
          Intentar de nuevo
        </Button>
      }
      secundario={
        <Button variant="outline" onClick={alCerrar}>
          Cerrar
        </Button>
      }
    />
  );
}

const CELULAR_MQ = '(width < 600px)';
const oirCelular = (cambio: () => void) => {
  const mq = window.matchMedia(CELULAR_MQ);
  mq.addEventListener('change', cambio);
  return () => mq.removeEventListener('change', cambio);
};

/**
 * ¿Ancho de celular (menos de 600, como `max-[600px]:`)? En celular la hoja lleva un renglón de apoyo como máximo (D-64); en
 * tableta y computadora, los de antes. Lo de adentro de una hoja solo se pinta al abrirla, ya en el navegador; antes, true.
 */
export function useCelular(): boolean {
  return useSyncExternalStore(oirCelular, () => window.matchMedia(CELULAR_MQ).matches, () => true);
}
