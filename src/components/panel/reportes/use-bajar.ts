'use client';

import { useEffect, useRef, useState } from 'react';
import { pedirExcelAparte } from '@/lib/panel/reportes/bajar-aparte';
import type { NoSeBajo } from '@/lib/panel/reportes/bajar-excel';
import { irAEntrarSinSesion } from '@/lib/panel/sin-sesion';
import type { CuerpoDeBajar } from '@/lib/reportes/bajar';

/** Más de lo que el servidor le da a un archivo (3 min): si la red se quedó colgada, se dice que no se pudo. */
const TOPE_MS = 4 * 60_000;
/** El navegador lee el archivo después del toque: la dirección no se suelta en el acto. */
const SUELTA_MS = 60_000;

function guardarArchivo(nombre: string, contenido: Blob) {
  const url = URL.createObjectURL(contenido);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre, hidden: true });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), SUELTA_MS);
}

/**
 * Baja un archivo a la vez. `bajar` contesta null si no hay nada que decir: ya había uno en camino o la persona se salió. Con
 * la sesión vencida se queda preparando hasta que sale Entrar, como todo el panel (`sin-sesion.ts`).
 */
export function useBajar() {
  const [preparando, setPreparando] = useState(false);
  const enCurso = useRef<AbortController | null>(null);
  useEffect(() => {
    const soltar = () => enCurso.current?.abort();
    window.addEventListener('pagehide', soltar);
    return () => {
      window.removeEventListener('pagehide', soltar);
      soltar();
    };
  }, []);

  async function bajar(cuerpo: CuerpoDeBajar): Promise<{ tipo: 'listo' } | NoSeBajo | null> {
    if (enCurso.current) return null;
    const control = (enCurso.current = new AbortController());
    setPreparando(true);
    let tardo = false;
    const tope = setTimeout(() => {
      tardo = true;
      control.abort();
    }, TOPE_MS);
    const r = await pedirExcelAparte(cuerpo, control.signal);
    clearTimeout(tope);
    const seFue = control.signal.aborted && !tardo;
    if (r.tipo === 'sesion' && !seFue) return irAEntrarSinSesion();
    enCurso.current = null;
    setPreparando(false);
    if (seFue || r.tipo === 'sesion') return null;
    if (r.tipo === 'listo') guardarArchivo(r.nombre, r.contenido);
    return r;
  }
  return { preparando, bajar };
}
