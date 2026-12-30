'use client';

import { CirclePause, RefreshCw } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { GrupoPermisos, type MarcaPermiso } from '@/components/panel/puestos/grupo-permisos';
import { Button } from '@/components/ui/button';
import { prefersReducedMotion } from '@/lib/breakpoints';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { cn } from '@/lib/utils';
import { textoCambios, textoPermisos, type CuentaVista } from './cuenta';
import { ErrorEnLinea } from './piezas';
import type { Permisos } from './usar-permisos';

/** En tu propia cuenta, con el interruptor en gris (decisión del usuario, 2026-12-09; el dibujo trae solo el candado). */
export const NO_TE_LO_QUITAS_A_TI = 'No te lo puedes quitar a ti';

/**
 * Lo de arriba de los permisos: de qué puesto vienen y cuántos cambios (con «Regresar a lo de su puesto»), y si está
 * desactivada, que no entra. Con error, el error en su lugar (D-54). En computadora va con su título en `SusPermisos`; en la
 * hoja de celular y tableta la pone `CuentaPersona` junto a la pista, fija arriba mientras rueda la lista (`b3-pe2`, p5-v2.js:246).
 * null si no hay nada que decir (Soporte mirándose).
 */
export function CabezaPermisos({ cuenta, permisos, titulo }: { cuenta: CuentaVista; permisos: Permisos; titulo?: ReactNode }) {
  const { distintos, regresando, error, regresar } = permisos;
  const { puesto } = cuenta;
  const apagada = cuenta.estado === 'desactivada';

  let renglon: ReactNode = null;
  if (error) renglon = <ErrorEnLinea key={error}>{error}</ErrorEnLinea>;
  else if (apagada)
    renglon = puesto && (
      <p className="text-sm leading-[1.4] text-muted-ink max-lg:text-center lg:flex lg:min-h-8 lg:items-center">
        {`Empezó con lo de ${puesto.nombre}${distintos.size > 0 ? ` · ${textoCambios(distintos.size)}` : ''}`}
      </p>
    );
  else if (puesto && !cuenta.esSoporte)
    renglon = (
      // `b3-pe2` y `b3-rg` (p3-linea.css:13-15): en celular, al centro y la liga debajo si no cabe.
      <p className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-sm leading-[1.4] text-muted-ink max-lg:justify-center">
        <span>{distintos.size > 0 ? `Lo de ${puesto.nombre} · ${textoCambios(distintos.size)}` : `Lo de ${puesto.nombre}`}</span>
        {distintos.size > 0 && (
          // La liga en la letra secundaria, como la frase de al lado: 14 y 500, gris, con su ícono de 18 a 6 (`c-tx b3-rg`
          // dentro de `b3-pe2`, linea.css:199, 1592 y 1611; `svg.i.ch`, :168).
          <Button variant="link" className="gap-1.5 text-muted-ink" onClick={() => void regresar()} loading={regresando}>
            {!regresando && <RefreshCw aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />}
            Regresar a lo de su puesto
          </Button>
        )}
      </p>
    );
  if (!titulo && !renglon && !apagada) return null;

  return (
    // `b5w-pt` (p5-v2.css:133, 320). El renglón mide 44 haya o no liga: al regresar a lo de su puesto, lo de abajo no brinca.
    <div className={cn('flex flex-wrap items-center justify-between gap-x-5 gap-y-1 max-lg:justify-center lg:min-h-11', apagada && 'max-lg:gap-y-4')}>
      {titulo}
      {renglon}
      {/* Desactivada, en su propio renglón, debajo (`b3-solo`, p5-v2.css:137). */}
      {apagada && (
        <p className="flex basis-full items-center gap-2 text-sm leading-[1.4] text-muted-ink">
          <CirclePause aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
          No puede entrar. Sus permisos se quedan guardados por si vuelve.
        </p>
      )}
    </div>
  );
}

/**
 * En la hoja, al abrir un grupo se cierra el de arriba y el que se tocó se iría de la vista: la lista se acomoda para que su
 * tarjeta quede justo debajo de lo fijo (usuario, 2026-12-30). Solo si su encabezado no quedó a la vista. Se mide cuando el
 * otro ya salió de la página y antes de que se pinte; primero regresa a donde se tocó y de ahí se desliza.
 */
function useSeVeAlAbrir(lista: RefObject<HTMLElement | null>): (grupo: string | null) => void {
  const tocado = useRef<{ tarjeta: Element; top: number } | null>(null);
  useLayoutEffect(() => {
    const l = lista.current;
    if (!l) return;
    const mo = new MutationObserver(() => {
      const t = tocado.current;
      if (!t || l.querySelectorAll('[data-grupo] > div').length > 1) return; // el que se cierra todavía está
      tocado.current = null;
      const caja = l.closest('[data-desplaza]');
      const arriba = caja?.querySelector('[data-fija="arriba"]')?.getBoundingClientRect().bottom;
      const abajo = caja?.querySelector('[data-fija="abajo"]')?.getBoundingClientRect().top;
      const encabezado = t.tarjeta.querySelector('button')?.getBoundingClientRect();
      if (!caja || arriba === undefined || abajo === undefined || !encabezado) return;
      if (encabezado.top >= arriba && encabezado.bottom <= abajo) return;
      const top = t.tarjeta.getBoundingClientRect().top;
      if (prefersReducedMotion()) return caja.scrollBy({ top: top - arriba, behavior: 'instant' });
      caja.scrollBy({ top: top - t.top, behavior: 'instant' });
      caja.scrollBy({ top: t.tarjeta.getBoundingClientRect().top - arriba, behavior: 'smooth' });
    });
    mo.observe(l, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [lista]);
  return (grupo) => {
    const tarjeta = grupo && lista.current?.querySelector(`[data-grupo="${grupo}"]`);
    tocado.current = tarjeta ? { tarjeta, top: tarjeta.getBoundingClientRect().top } : null;
  };
}

/**
 * «Lo que puede hacer»: los ocho grupos. En computadora, todos a la vista en columnas que se llenan solas (`b5y-c3`,
 * p5-v2.css:318-319: tres, o dos a 1024 con el menú abierto), con `CabezaPermisos` arriba; en la hoja de celular y tableta, en
 * desplegables, uno abierto a la vez (`S.ui.gp`, p5-v2.js:234), y `CabezaPermisos` la pone quien la usa. En celular (hasta
 * 599), cada permiso solo con su nombre: sin la frase de debajo (ELECCIONES-P10; `.b3-r-t em`, def\permisos.cjs:131); en
 * tableta, con ella. Desactivada o Soporte mirándose: solo se leen.
 */
export function SusPermisos({ cuenta, esTuya, como, permisos }: { cuenta: CuentaVista; esTuya: boolean; como: 'tarjeta' | 'desplegable'; permisos: Permisos }) {
  const { prendidos, distintos, ocupados, alMostrarse, alCambiar } = permisos;
  useEffect(() => alMostrarse(), [alMostrarse]);
  const [abierto, setAbierto] = useState<string | null>(PERMISSION_GROUPS[0].id);
  const lista = useRef<HTMLDivElement>(null);
  const seVeAlAbrir = useSeVeAlAbrir(lista);
  function alAbrir(grupo: string | null) {
    seVeAlAbrir(grupo);
    setAbierto(grupo);
  }
  const { puesto } = cuenta;
  const soloLee = cuenta.estado === 'desactivada' || cuenta.esSoporte || !puesto;

  function marcaDe(k: PermissionKey): MarcaPermiso | null {
    if (esTuya && k === 'cuentas.gestionar' && prendidos.has(k)) return { candado: NO_TE_LO_QUITAS_A_TI };
    return puesto && distintos.has(k) ? { distintoDe: puesto.nombre } : null;
  }

  const grupos = PERMISSION_GROUPS.map((g) => (
    <GrupoPermisos
      key={g.id}
      grupo={g}
      prendidos={prendidos}
      alCambiar={soloLee ? undefined : (k, on) => void alCambiar(k, on)}
      marcaDe={marcaDe}
      ocupado={ocupados}
      como={como}
      nivel={3}
      {...(como === 'tarjeta' ? { className: 'mb-5 break-inside-avoid' } : { abierto: abierto === g.id, alAbrir: (si: boolean) => alAbrir(si ? g.id : null) })}
    />
  ));

  const titulo = (
    // En la hoja lo dice la pista («Permisos · N»): queda para el lector de pantalla.
    <h2 id="sus-permisos-titulo" className={cn(EYEBROW_CLASS, como === 'desplegable' && 'sr-only')}>
      {`Lo que puede hacer · ${textoPermisos(prendidos.size)}`}
    </h2>
  );

  if (como === 'desplegable')
    return (
      <section aria-labelledby="sus-permisos-titulo" className="flex flex-col gap-4">
        {titulo}
        {/* La frase de cada permiso (su `em`, en `GrupoPermisos`) sale en celular. */}
        <div ref={lista} className="flex flex-col gap-2.5 max-ventana:[&_[data-permiso]_em]:hidden">{grupos}</div>
      </section>
    );

  return (
    <section aria-labelledby="sus-permisos-titulo" className="flex flex-col gap-6.5">
      <CabezaPermisos cuenta={cuenta} permisos={permisos} titulo={titulo} />
      <div className="-mb-5 columns-[3_16.875rem] gap-x-5">{grupos}</div>
    </section>
  );
}
