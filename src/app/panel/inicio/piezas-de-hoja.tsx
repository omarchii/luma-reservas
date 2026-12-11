'use client';

import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useHojaAbierta } from '@/components/panel/hoja-d33';
import { NoSeLeyo } from '@/components/panel/no-se-leyo';
import { useLectura } from '@/components/panel/use-lectura';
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

/** Mientras se lee, la forma de lo que viene; si falló, el error solo con «Intentar de nuevo» (D-54). */
export function LeyendoHoja({ lectura: l, children }: { lectura: Pick<ReturnType<typeof useLeerAlAbrir>, 'fallo' | 'cargando' | 'reintentar'>; children: React.ReactNode }) {
  if (l.fallo) return <NoSeLeyo mensaje={l.fallo.mensaje} intento={l.fallo.intento} cargando={l.cargando} alReintentar={l.reintentar} />;
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando…</span>
      {children}
    </div>
  );
}
