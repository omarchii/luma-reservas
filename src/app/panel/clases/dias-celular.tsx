'use client';

import { Calendar } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { buttonVariants } from '@/components/ui/button';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { weekdayOf } from '@/lib/booking/time';
import { DIAS_CORTOS, diasDeLaTira, estadoDelDia, mesDe, nombreEnLaTira } from '@/lib/panel/clases/dia';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { aDondeVa, aQueDia, comoLlega, dondeArranca } from '@/lib/panel/clases/tira';
import { diaDeLaClase } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { useContextoDeClases } from './contexto';
import { TOQUE, alTocar } from './vista-dia';

export type DiasCelularProps = { dia: string };

/** Seis días y pico a la vista (`b6-tira button`, p6-linea.css:13). */
const ANCHO = '(100% - 1.875rem) / 6.4';

/** Dónde se pone la tira para verla recorrer hasta el elegido `el` (`dondeArranca`; crítica 1, 2026-12-15). */
function arranque(t: HTMLElement, el: HTMLElement, relleno: number, deAdelante: boolean) {
  const hijos = [...t.querySelectorAll<HTMLElement>('[data-dia]')];
  const desde = hijos[dondeArranca(hijos.length, hijos.indexOf(el), deAdelante)];
  return Math.max(0, desde.offsetLeft - relleno);
}

/**
 * Los días en celular (bloque 6, `dias6`; spec 6.2): el mes con «Volver a hoy», la fecha y la tira que se recorre de lado, de
 * 30 días atrás a lo último armado. Lo que ya pasó va apagado; lo que las alumnas aún no ven, en línea fina. El día que se
 * toca queda elegido al momento (`yendoA`), mientras llegan sus clases.
 *
 * La tira lleva `data-desliza`: recorrerla no regresa de pantalla (`useRegresarDeslizando`). Trae el elegido a la vista con el
 * anterior asomado. Al abrir Clases y al tocar «Volver a hoy» se ve recorrerla hasta él, una semana (crítica 1, 2026-12-15:
 * `dondeArranca`); al cambiar de día se desliza solo si no se veía; al cerrar una clase (también si se llegó directo a ella),
 * al girar el aparato o con «Reducir movimiento», de golpe. Antes de revivir (`data-llegando`) ya se pinta donde arranca: con
 * «Reducir movimiento», en su lugar (`comoLlega`); si no, una semana antes (`dondeArranca`). Así al cargar no brinca.
 *
 * Con el teclado es una sola parada: las flechas de lado, Inicio y Fin pasan de un día a otro y Enter lo abre.
 */
export function DiasCelular({ dia }: DiasCelularProps) {
  const { ventana, ir, yendoA } = useContextoDeClases();
  const viendo = yendoA ?? dia;
  const dias = diasDeLaTira(ventana, viendo);
  const { desde, alFinal } = comoLlega(dias.length, dias.indexOf(viendo));
  const arranca = dondeArranca(dias.length, dias.indexOf(viendo));

  const tira = useRef<HTMLDivElement>(null);
  /**
   * Lo último que se acomodó: con otro primer día o con otro ancho, lo movido ya no vale y se acomoda de golpe (con «Volver a
   * hoy», se recorre).
   */
  const puesta = useRef<{ primero: string; ancho: number } | null>(null);
  const primero = dias[0];
  /**
   * `como`: `abrir`, la primera vez que se monta (al abrir Clases); `aHoy`, al tocar «Volver a hoy». En los dos se ve recorrer
   * la tira hasta el elegido (crítica 1, 2026-12-15), con el deslizado del navegador, salvo con «Reducir movimiento».
   */
  const acomodar = useCallback((primero: string, como?: 'abrir' | 'aHoy') => {
    const t = tira.current;
    const el = t?.querySelector<HTMLElement>('[aria-current="date"]');
    // Sin ancho no se ve (con una clase abierta, en computadora): espera a que se vea (`ResizeObserver`, abajo).
    if (!t || !el || t.clientWidth === 0) return;
    const relleno = parseFloat(getComputedStyle(t).paddingLeft);
    const antes = puesta.current;
    puesta.current = { primero, ancho: t.clientWidth };
    const deslizar = !prefersReducedMotion();
    if (t.hasAttribute('data-llegando')) {
      // Lo que el dedo alcanzó a moverla antes de revivir se conserva.
      const movida = t.scrollLeft;
      t.removeAttribute('data-llegando');
      const aqui = Math.max(0, el.offsetLeft - relleno);
      if (como !== 'abrir' || !deslizar) {
        t.scrollLeft = aqui + movida;
        return;
      }
      // Al abrir Clases (crítica 1, 2026-12-15) el HTML ya la pinta una semana antes (`dondeArranca`): se deja ahí, sin salto,
      // y se desliza hasta el elegido. Si el dedo ya la movió, no se le arrebata: se queda donde la dejó.
      t.scrollLeft = arranque(t, el, relleno, false) + movida;
      if (movida === 0) t.scrollTo({ left: aqui, behavior: 'smooth' });
      return;
    }
    const otra = antes?.primero !== primero || antes.ancho !== t.clientWidth;
    if (como === 'aHoy' && otra && antes?.ancho === t.clientWidth && deslizar) {
      // «Volver a hoy» desde un día con otra tira (crítica 1, 2026-12-15): lo de antes ya no vale, así que se pone una semana
      // antes de hoy (o después, si se venía de más adelante) y desde ahí se recorre. Corre antes de pintar: no se ve el salto.
      t.scrollLeft = arranque(t, el, relleno, antes.primero > primero);
      t.scrollTo({ left: Math.max(0, el.offsetLeft - relleno), behavior: 'smooth' });
      return;
    }
    // Con otro ancho, lo que se mide es de antes de que el navegador la vuelva a ajustar a un día: siempre se lleva al elegido.
    const x = otra ? Math.max(0, el.offsetLeft - relleno) : aDondeVa({ izquierda: el.offsetLeft, ancho: el.offsetWidth, movida: t.scrollLeft, cabe: t.clientWidth, relleno });
    if (x === null) return;
    const deGolpe = otra || prefersReducedMotion();
    t.scrollTo({ left: x, behavior: deGolpe ? 'instant' : 'smooth' });
  }, []);
  /** La primera vez que se monta, al abrir Clases: se ve recorrer la tira (crítica 1, 2026-12-15). */
  const abriendo = useRef(true);
  /** «Volver a hoy» se va al tocarla: el foco pasa a hoy en cuanto queda elegido, y la tira se ve recorrer hasta él. */
  const aHoy = useRef(false);
  useLayoutEffect(() => {
    acomodar(primero, abriendo.current ? 'abrir' : aHoy.current ? 'aHoy' : undefined);
    abriendo.current = false;
    if (!aHoy.current) return;
    aHoy.current = false;
    tira.current?.querySelector<HTMLElement>('[aria-current="date"]')?.focus({ preventScroll: true });
  }, [acomodar, primero, viendo]);
  useEffect(() => {
    const t = tira.current;
    if (!t) return;
    // Al girar el aparato y al volver a verse (al cerrar una clase, también si se llegó directo a ella). Corre antes de pintar.
    const ro = new ResizeObserver(() => {
      if (t.clientWidth === 0) puesta.current = null;
      else if (t.clientWidth !== puesta.current?.ancho) acomodar(primero);
    });
    ro.observe(t);
    return () => ro.disconnect();
  }, [acomodar, primero]);

  const conFlechas = (e: KeyboardEvent<HTMLAnchorElement>, i: number) => {
    // Con otra tecla es del navegador: Alt y la flecha, Atrás.
    const a = e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ? null : aQueDia(e.key, i, dias.length - 1);
    if (a === null) return;
    e.preventDefault();
    tira.current?.querySelector<HTMLElement>(`[data-dia="${dias[a]}"]`)?.focus();
  };

  return (
    <div data-vista="dias" data-dia={dia} className="flex flex-col gap-4">
      <div>
        {/* El mes y «Volver a hoy» (`b6-mes` y `b6-hoy`, p6-linea.css:20-21 y 27): no le suma alto al renglón. En el mismo
            renglón, a la derecha (crítica 1, 2026-12-15); si no cabe, baja de renglón, también a la derecha. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <p className={EYEBROW_CLASS}>{mesDe(viendo)}</p>
          {viendo !== ventana.hoy && (
            <Link
              href={hrefClases({ dia: ventana.hoy })}
              scroll={false}
              prefetch={false}
              onClickCapture={(e) =>
                alTocar(() => {
                  aHoy.current = true;
                  ir({ dia: ventana.hoy });
                })(e)
              }
              className={cn(buttonVariants({ variant: 'link' }), '-my-[0.8125rem] ml-auto gap-1.5')}
            >
              <Calendar aria-hidden className="size-[1.125rem] text-em" strokeWidth={1.8} /> Volver a hoy
            </Link>
          )}
        </div>
        {/* `d-sal2 h1`, libre-d.css:32-33. */}
        <h1 className="mt-1 font-heading text-[1.6875rem] leading-[1.1] tracking-[-.025em]">{diaDeLaClase(viendo, ventana.hoy)}</h1>
      </div>
      <nav aria-label="Días">
        {/* `b6-tira`, p6-linea.css:11-13: sale hasta las orillas de la pantalla, sin barra y sin rebote. */}
        <div
          ref={tira}
          data-desliza
          data-llegando=""
          style={{ '--dia': `calc(${ANCHO})` } as CSSProperties}
          className={cn(
            'group/tira relative -mx-6 -my-2 flex snap-x snap-proximity scroll-px-6 gap-1.5 overflow-x-auto overscroll-x-contain px-6 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            alFinal && 'motion-reduce:data-llegando:justify-end',
          )}
        >
          {dias.map((f, i) => {
            const estado = estadoDelDia(f, ventana);
            const elegido = f === viendo;
            return (
              <Link
                key={f}
                href={hrefClases({ dia: f })}
                scroll={false}
                // Son muchos y cada toque ya enseña su cargando: traerlos antes solo pediría de más.
                prefetch={false}
                data-dia={f}
                onClickCapture={alTocar(() => !elegido && ir({ dia: f }))}
                onKeyDown={(e) => conFlechas(e, i)}
                tabIndex={elegido ? 0 : -1}
                aria-current={elegido ? 'date' : undefined}
                aria-label={nombreEnLaTira(f, ventana)}
                className={cn(
                  TOQUE,
                  'flex h-16 shrink-0 basis-(--dia) snap-start flex-col items-center justify-center gap-[3px] rounded-full',
                  elegido
                    ? 'bg-ink text-background'
                    : estado === 'pasado'
                      ? // El dibujo pone el número al .5, que no se alcanza a leer (2.9:1): .68 llega a 4.5:1.
                        '[&>b]:opacity-[.68]'
                      : estado === 'sinAbrir'
                        ? 'shadow-[inset_0_0_0_1px_rgb(44_44_44/.3)] [&>b]:opacity-75'
                        : 'bg-card shadow-card',
                  // Antes de revivir. Con «Reducir movimiento», en su lugar; si no, una semana antes, para verla recorrer al abrir
                  // (crítica 1, 2026-12-15). El anterior, asomado: se sale por la izquierda lo que mide, con su espacio.
                  i < desde && 'motion-reduce:group-data-llegando/tira:hidden',
                  !alFinal && i === desde && !elegido && 'motion-reduce:group-data-llegando/tira:-ml-[calc(var(--dia)+0.375rem)]',
                  i < arranca - 1 && 'motion-safe:group-data-llegando/tira:hidden',
                  i === arranca - 1 && 'motion-safe:group-data-llegando/tira:-ml-[calc(var(--dia)+0.375rem)]',
                )}
              >
                <span className={cn('text-[0.75rem] leading-none font-semibold tracking-[.06em]', !elegido && 'text-muted-ink')}>
                  {f === ventana.hoy ? 'HOY' : DIAS_CORTOS[weekdayOf(f)]}
                </span>
                <b className="font-heading text-[1.25rem] leading-none font-normal">{Number(f.slice(8))}</b>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
