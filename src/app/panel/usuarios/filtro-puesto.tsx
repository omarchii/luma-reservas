'use client';

import { ChevronRight, CircleDashed, LifeBuoy, ListFilter, Users } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Sheet } from '@/components/kit/sheet';
import { ICONO_DE_PUESTO, IconoPuesto } from '@/components/panel/puestos/icono-puesto';
import { isDesktop } from '@/lib/breakpoints';
import { CURVA_UI } from '@/lib/curva';
import { useDesktop } from '@/lib/use-desktop';
import { FILTRO_SOPORTE } from '@/lib/puestos/direccion';
import { esPuestoDeSiempre } from '@/lib/puestos/nombres';
import { cn } from '@/lib/utils';
import { TODAS, type OpcionFiltro } from './personas';

/** El círculo de cada opción (`d-ci`); la elegida, en carbón con el ícono en marfil (p4-linea.css:61). */
function CirculoOpcion({ opcion, on }: { opcion: OpcionFiltro; on: boolean }) {
  const elegida = on && 'bg-ink text-background shadow-none';
  if (opcion.puesto) return <IconoPuesto clave={opcion.puesto.clave} nombre={opcion.puesto.nombre} className={cn(elegida)} />;
  // Sin dibujo para «Sin puesto» y «Soporte» (duda nueva): un círculo punteado y un salvavidas.
  const Icono = opcion.valor === TODAS ? Users : opcion.valor === FILTRO_SOPORTE ? LifeBuoy : CircleDashed;
  return (
    <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background text-ink shadow-[inset_0_0_0_1px_var(--line)]', elegida)}>
      <Icono className="size-5" strokeWidth={1.8} />
    </span>
  );
}

/** Flechas arriba y abajo, Inicio y Fin recorren las opciones (§24: el teclado). */
function moverConFlechas(e: React.KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  const ir = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? (i + 1) % items.length : i <= 0 ? items.length - 1 : i - 1;
  items[ir]?.focus();
}

/**
 * Las opciones (`d-pes b4-ops`, libre-d.css:93-101 y p4-linea.css:57-64): círculo de 40, nombre 16/500 y frase 14 en letra
 * secundaria, y cuántas personas (15, a la derecha, en carbón la elegida); línea fina entre una y otra; en el menú, 58 de
 * alto; en la hoja, 64. En el menú son `menuitemradio`; en la hoja, botones con `aria-pressed`. Al apretar se hunden a .99.
 * En la hoja de celular (hasta 599) va el nombre y el número, sin frase (ELECCIONES-P10, «Cuáles ver»; `pro`, permisos.cjs:89);
 * en la ventana de tableta, con sus frases.
 */
function OpcionesFiltro({ opciones, elegido, alElegir, como }: { opciones: OpcionFiltro[]; elegido: OpcionFiltro; alElegir: (valor: string) => void; como: 'menu' | 'hoja' }) {
  const menu = como === 'menu';
  return (
    <div role={menu ? 'menu' : 'group'} aria-label="Cuáles ver" onKeyDown={moverConFlechas} className="flex flex-col">
      {opciones.map((o, i) => {
        const on = o.valor === elegido.valor;
        return (
          <button
            key={o.valor}
            type="button"
            role={menu ? 'menuitemradio' : undefined}
            aria-checked={menu ? on : undefined}
            aria-pressed={menu ? undefined : on}
            // La elegida recibe el Tab: cuando el menú se recorre, el teclado tiene por dónde entrar.
            tabIndex={menu && !on ? -1 : undefined}
            onClick={() => alElegir(o.valor)}
            className={cn(
              // 8 más de cada lado que la línea: así el aro del foco no toca el círculo ni el número.
              'group/op relative -mx-2 flex items-center gap-3.5 rounded-xl px-2 text-left outline-none transition-transform duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.99] motion-reduce:transition-none motion-reduce:active:scale-100',
              menu ? 'min-h-[3.625rem] py-2' : 'min-h-16 py-2.5',
              // La línea va aparte: como borde seguiría las esquinas redondas del renglón (las del foco).
              i > 0 && 'before:absolute before:inset-x-2 before:top-0 before:h-px before:bg-line',
            )}
        >
            <CirculoOpcion opcion={o} on={on} />
            <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
              <b className="text-base leading-[1.35] font-medium lg:group-hover/op:text-em">{o.etiqueta}</b>
              <em className={cn('text-sm leading-[1.35] text-muted-ink not-italic', !menu && 'max-ventana:hidden')}>{o.frase}</em>
            </span>
            <i className={cn('min-w-6 flex-none text-right text-[0.9375rem] not-italic', on ? 'font-medium text-ink' : 'text-muted-ink')}>
              {o.cuantas}
              <span className="sr-only"> {o.cuantas === 1 ? 'persona' : 'personas'}</span>
            </i>
          </button>
        );
      })}
    </div>
  );
}

/**
 * El botón de filtro por puesto, el de Alumnas (D-43; `b4-ab-b`, p4-linea.css:49-55): pastilla blanca de 48 con sombra de
 * tarjeta, 15/500, el ícono de 18 (el del puesto elegido si es de los tres, §24; si no, el de filtrar), el nombre, cuántas
 * (13, letra secundaria) y la flecha hacia abajo; con un puesto elegido, en carbón con letra marfil; en computadora, arena
 * al pasar el ratón. En computadora abre ahí mismo un menú de 370 (`b4-men`, :56); en celular, una hoja «Cuáles ver». Con
 * muchos puestos, los dos se recorren por dentro sin pasar del alto de la pantalla (§24; la hoja ya lo hace sola). Tocar fuera o
 * Escape cierra, y el foco regresa al botón.
 *
 * Sin lugar, por lo que mide de verdad: primero se va el ícono y, si el nombre tampoco cabe así, «Agregar persona» baja a su
 * renglón (el de arriba es `flex-wrap`, users-view.tsx). Para eso la caja pide 28 menos de lo que mide el botón (el ícono de 18
 * y sus 10): empieza 28 a la izquierda (`-ml-7`) y el botón se corre esos 28. Con la pista en el mismo renglón no baja nada.
 */
export function FiltroPuesto({ opciones, elegido, alElegir }: { opciones: OpcionFiltro[]; elegido: OpcionFiltro; alElegir: (valor: string) => void }) {
  const [menu, setMenu] = useState(false);
  const [hoja, setHoja] = useState(false);
  /** Dónde empieza el menú en la pantalla: de ahí al borde de abajo es lo más alto que puede medir. */
  const [desde, setDesde] = useState(0);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const quieta = useReducedMotion();
  const compu = useDesktop();
  const on = elegido.valor !== TODAS;
  const Glifo = elegido.puesto && esPuestoDeSiempre(elegido.puesto.clave) ? ICONO_DE_PUESTO[elegido.puesto.clave] : ListFilter;

  useEffect(() => {
    if (!menu) return;
    lista.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    // Tocar fuera lo cierra. Sin un velo `fixed`: quien lo contiene entra con una animación de `transform` (`.rise`) y ahí adentro
    // un `fixed` puede medir lo que esa caja y no la pantalla.
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenu(false);
      boton.current?.focus();
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);

  function elegir(valor: string) {
    // La hoja regresa el foco sola (finalFocus).
    if (menu) boton.current?.focus();
    setMenu(false);
    setHoja(false);
    alElegir(valor);
  }

  function abrir() {
    if (!isDesktop()) return setHoja(true);
    setDesde(Math.round((boton.current?.getBoundingClientRect().bottom ?? 0) + 8));
    setMenu(!menu);
  }

  return (
    <div className="-ml-7 min-w-0 grow-[999] @min-[40rem]/arriba:ml-0 @min-[40rem]/arriba:grow">
      <div ref={caja} className="relative left-7 flex w-fit max-w-[calc(100%-1.75rem)] @min-[40rem]/arriba:left-0 @min-[40rem]/arriba:max-w-full">
        <button
          ref={boton}
          type="button"
          aria-haspopup={compu === null ? undefined : compu ? 'menu' : 'dialog'}
          aria-expanded={menu || hoja}
          aria-controls={menu ? menuId : undefined}
          onClick={abrir}
          className={cn(
            'flex min-h-12 min-w-0 items-center gap-2.5 rounded-full pr-3.5 pl-4 text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-[scale,background-color,color] duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100',
            on ? 'bg-ink text-background' : 'bg-surface text-ink shadow-card lg:hover:bg-arena',
          )}
        >
          <span className="sr-only">Cuáles ver: </span>
          {/* Un renglón de alto y al revés: si los dos no caben, el que salta al segundo (que no se ve) es el ícono. */}
          <span className="flex h-[1.5em] min-w-0 flex-row-reverse flex-wrap items-center justify-end gap-x-2.5 overflow-hidden leading-[1.5]">
            <span className="max-w-full truncate">{elegido.etiqueta}</span>
            <Glifo aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
          </span>
          <i className={cn('shrink-0 text-[0.8125rem] font-normal not-italic', on ? 'opacity-75' : 'text-muted-ink')}>
            {elegido.cuantas}
            <span className="sr-only"> {elegido.cuantas === 1 ? 'persona' : 'personas'}</span>
          </i>
          <ChevronRight aria-hidden className={cn('size-4 shrink-0 rotate-90', on ? 'opacity-75' : 'text-muted-ink')} />
        </button>
        {menu && (
          <motion.div
            ref={lista}
            id={menuId}
            initial={quieta ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: CURVA_UI }}
            onKeyDown={(e) => {
              // Tab sale del menú y lo cierra (el foco sigue su camino).
              if (e.key === 'Tab') setMenu(false);
            }}
            // Con muchos puestos no pasa del borde de abajo (a 16) y se recorre; en una pantalla muy baja, al menos 240.
            style={{ maxHeight: `max(15rem, calc(100dvh - ${desde + 16}px))` }}
            className="absolute top-[calc(100%+0.5rem)] left-0 z-10 w-[23.125rem] max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-[1.25rem] bg-surface px-[1.125rem] py-1 shadow-[0_18px_50px_-18px_rgba(44,44,44,.32),0_0_0_1px_var(--line)]"
          >
            <OpcionesFiltro como="menu" opciones={opciones} elegido={elegido} alElegir={elegir} />
          </motion.div>
        )}
        {/* Sin «N personas entran al panel» bajo el título (D-54: «Todas» ya lo dice; duda nueva). Hasta 599, hoja de abajo: con
            muchos puestos llega al 85 % de la Sheet y rueda solo la lista (el título y la ✕ se quedan). De 600 a 1023, ventana de
            460 (la de la Sheet). Lleva la ✕: no trae botones, se sale eligiendo (D-67). */}
        <Sheet open={hoja} onOpenChange={setHoja} title="Cuáles ver" sinSalida icon={<ListFilter className="size-6" aria-hidden />} finalFocus={boton}>
          <OpcionesFiltro como="hoja" opciones={opciones} elegido={elegido} alElegir={elegir} />
        </Sheet>
      </div>
    </div>
  );
}
