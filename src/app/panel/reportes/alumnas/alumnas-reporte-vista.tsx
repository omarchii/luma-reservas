'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { NadiePorAqui } from '@/components/panel/nadie-por-aqui';
import { CabezaReporte } from '@/components/panel/reportes/cabeza';
import { FilaAlumna } from '@/components/panel/reportes/fila-alumna';
import { ListaCorta } from '@/components/panel/reportes/lista-corta';
import { TarjetaReporte, TituloDeTarjeta } from '@/components/panel/reportes/tarjeta';
import { hrefDeFiltro } from '@/lib/equipo/inicio/enlaces';
import { fechaLarga } from '@/lib/fechas-es';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';
import { NOMBRE_FILTRO, fraseDeFiltro } from '@/lib/panel/alumnas/lista';
import { renglonNoHaVuelto, renglonSinVenir, renglonVence } from '@/lib/panel/reportes/textos';
import type { RenglonAlumna, ReporteAlumnas } from '@/lib/reportes/alumnas';
import { moverEn } from '@/lib/teclas';
import { cn } from '@/lib/utils';

/*
 * Alumnas, en Reportes (dibujo de Reportes, punto 7, y su vuelta chica, 5): tres números que se tocan y abajo la lista del
 * elegido. Es de hoy, sin periodo. Cada grupo es un filtro de Alumnas: su nombre y quién entra se dicen igual que allá.
 */

const GRUPOS = [
  { clave: 'sin_venir', de: 'sinVenir', renglon: renglonSinVenir },
  { clave: 'no_han_vuelto', de: 'noHanVuelto', renglon: renglonNoHaVuelto },
  { clave: 'vencen_pronto', de: 'vencenPronto', renglon: renglonVence },
] as const satisfies readonly { clave: string; de: Exclude<keyof ReporteAlumnas, 'dias'>; renglon: (a: RenglonAlumna, hoy: string) => string }[];
export type GrupoDeReporte = (typeof GRUPOS)[number]['clave'];

/** Cuántas salen antes de «Ver las 12». */
const TOPE = 8;

/** A qué número lleva una tecla (null: a ninguno). Con otra tecla es del navegador (Alt o ⌘ y la flecha, Atrás); ↑ y ↓ mueven la página. */
export function aQueGrupo(e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>, i: number): number | null {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.key === 'ArrowUp' || e.key === 'ArrowDown') return null;
  return moverEn(e.key, i, GRUPOS.length - 1);
}

/** `children`: «Bajar a Excel». */
export function CabezaDeAlumnas({ hoy, children }: { hoy: string; children?: ReactNode }) {
  return (
    <CabezaReporte titulo="Alumnas" renglon={`Hoy, ${fechaLarga(hoy)}`}>
      {children}
    </CabezaReporte>
  );
}

/**
 * El grupo elegido se anota en la dirección (`?grupo=`), sin pedir nada al servidor: al regresar de una ficha se ve el mismo.
 * Manda el estado y no la dirección, que Next da un poco después: dos toques seguidos se perdían. `inicial`: solo el muestrario.
 */
export function AlumnasReporteVista({ reporte, hoy, inicial = 'sin_venir' }: { reporte: ReporteAlumnas; hoy: string; inicial?: GrupoDeReporte }) {
  const q = useSearchParams();
  const [i, setI] = useState(() => Math.max(0, GRUPOS.findIndex((g) => g.clave === (q.get('grupo') ?? inicial))));
  const { clave, de, renglon } = GRUPOS[i];
  const lista = reporte[de];
  const nombre = NOMBRE_FILTRO[clave];
  const frase = fraseDeFiltro(clave, reporte.dias);

  function elegir(j: number) {
    if (j === i) return;
    setI(j);
    const sp = new URLSearchParams(q);
    sp.set('grupo', GRUPOS[j].clave);
    window.history.replaceState(null, '', `?${sp}`);
  }
  function mover(e: KeyboardEvent) {
    const j = aQueGrupo(e, i);
    if (j === null) return;
    e.preventDefault();
    elegir(j);
    document.getElementById(`grupo-${GRUPOS[j].clave}`)?.focus();
  }

  return (
    <div className="reporte-entra flex flex-col gap-6">
      <div role="tablist" aria-label="Grupos de alumnas" onKeyDown={mover} className={GRUPOS_CAJA}>
        {GRUPOS.map((g, j) => (
          <button
            key={g.clave}
            type="button"
            role="tab"
            id={`grupo-${g.clave}`}
            aria-selected={g.clave === clave}
            aria-controls="grupo-lista"
            tabIndex={g.clave === clave ? 0 : -1}
            onClick={() => elegir(j)}
            className={GRUPO}
          >
            <b className="font-heading text-[2.25rem] leading-[1.1] font-normal ventana:text-[2.75rem]">{reporte[g.de].length}</b>
            <span className="text-[0.875rem] text-muted-ink transition-colors duration-200 group-aria-selected/grupo:font-semibold group-aria-selected/grupo:text-ink ventana:text-[0.9375rem] lg:group-hover/grupo:not-group-aria-selected/grupo:text-em">
              {NOMBRE_FILTRO[g.clave]}
            </span>
          </button>
        ))}
      </div>
      <TarjetaReporte role="tabpanel" id="grupo-lista" aria-label={nombre} tabIndex={lista.length > 0 ? undefined : 0} className="[&_h2]:text-wrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
        {lista.length > 0 ? (
          <>
            <div className="-my-2 flex flex-wrap items-center justify-between gap-x-4">
              <Titulo nombre={nombre} frase={frase} />
              <Link href={hrefDeFiltro(clave)} className="inline-flex min-h-11 items-center gap-2 rounded-md text-[0.875rem] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hover:text-em">
                Ver en Alumnas
                <ChevronRight aria-hidden strokeWidth={1.8} className="size-[1.125rem] text-muted-ink" />
              </Link>
            </div>
            <ListaCorta key={clave} tope={TOPE} nadie="">
              {lista.map((a) => (
                <FilaAlumna key={a.studentId} nombre={a.nombre} detalle={renglon(a, hoy)} href={hrefDeAlumna(a.studentId)} telefono={a.telefono} />
              ))}
            </ListaCorta>
          </>
        ) : (
          <>
            <Titulo nombre={nombre} frase={frase} />
            <NadiePorAqui nivel="h3" />
          </>
        )}
      </TarjetaReporte>
    </div>
  );
}

/** «Sin venir · 30 días o más sin clase»: la frase del filtro, en minúscula porque sigue al nombre. */
const Titulo = ({ nombre, frase }: { nombre: string; frase: string }) => <TituloDeTarjeta apoyo={frase.charAt(0).toLowerCase() + frase.slice(1)}>{nombre}</TituloDeTarjeta>;

/** La tarjeta de los tres números (`.b-tj.z-gr`) y cada uno (`.z-g`, rep-r.css): la línea entre uno y otro, y la rayita del elegido. */
const GRUPOS_CAJA = 'flex rounded-card bg-surface p-2 shadow-card';
const GRUPO = cn(
  'group/grupo relative flex min-w-0 flex-1 flex-col items-start gap-1.5 rounded-[1.125rem] px-2.5 pt-3 pb-5 text-left leading-[1.2] outline-none transition-colors duration-200 active:bg-background ventana:px-5 ventana:pt-4 ventana:pb-[1.375rem]',
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink',
  "not-first:before:absolute not-first:before:inset-y-[1.125rem] not-first:before:left-0 not-first:before:w-px not-first:before:bg-line not-first:before:content-['']",
  "after:absolute after:bottom-3 after:left-2.5 after:h-[3px] after:w-7 after:origin-left after:scale-x-0 after:rounded-[2px] after:bg-ink after:transition-[scale] after:duration-250 after:ease-ui after:content-[''] aria-selected:after:scale-x-100 motion-reduce:after:transition-none ventana:after:left-5",
);
