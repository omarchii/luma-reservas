'use client';

import { ArrowRightLeft, Calendar, ChevronDown, Clock, Layers2, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { FilaMov, GrupoMov, IconoMov } from '@/lib/alumna/movimientos';
import { cn } from '@/lib/utils';

const ICONO: Record<IconoMov, LucideIcon> = { paquete: Layers2, reserva: Calendar, regreso: ArrowRightLeft, tarde: Clock, pausa: Copo, ajuste: SlidersHorizontal, cambio: ArrowRightLeft };
const MAX = 5;

/**
 * «Sáb 21 nov, 8:00 AM · regresó a tu paquete»: el « · » no abre renglón y lo que le sigue baja entero (nada de «dic» solo
 * abajo); con la letra grande, si ni así cabe, se parte por palabras.
 */
function Detalle({ texto }: { texto: string }) {
  const corte = texto.lastIndexOf(' · ');
  if (corte < 0) return texto;
  return (
    <>
      {`${texto.slice(0, corte)}\u00a0· `}
      <span className="inline-block">{texto.slice(corte + 3)}</span>
    </>
  );
}

function Fila({ f, foco }: { f: FilaMov; foco?: React.Ref<HTMLLIElement> }) {
  const Icon = ICONO[f.icono];
  return (
    <li ref={foco} tabIndex={foco ? -1 : undefined} className="outline-none flex items-center gap-3 py-3 not-first:border-t not-first:border-(--a-hair)">
      {/* `.cf-i` (mas-comp.css): una caja de 24 con el ícono a 20. */}
      <span aria-hidden className="grid w-6 shrink-0 place-items-center">
        <Icon className="size-5" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-medium text-balance">{f.titulo}</b>
        {f.detalle ? <span className="text-sm [overflow-wrap:anywhere] text-(--a-txt2)"><Detalle texto={f.detalle} /></span> : null}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
        {f.delta !== null ? (
          <b className={cn('font-heading text-xl leading-none font-normal tabular-nums', f.regreso && 'text-em')}>
            <span className="sr-only">{f.delta > 0 ? 'suma' : 'resta'} </span>
            {f.delta > 0 ? `+${f.delta}` : `−${-f.delta}`}
          </b>
        ) : null}
        <span className="text-sm text-(--a-txt2)">{f.cuando}</span>
      </span>
    </li>
  );
}

function Lista({ filas }: { filas: FilaMov[] }) {
  const [todas, setTodas] = useState(false);
  const primeraNueva = useRef<HTMLLIElement>(null);
  const vistas = todas ? filas : filas.slice(0, MAX);
  // Al tocar «Ver los N movimientos» el botón desaparece: el foco pasa al primer renglón nuevo.
  useEffect(() => {
    if (todas) primeraNueva.current?.focus();
  }, [todas]);
  return (
    <div className="flex flex-col gap-2.5">
      <ul className="flex flex-col rounded-[24px] bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)">
        {vistas.map((f, i) => (
          <Fila key={f.id} f={f} foco={todas && i === MAX ? primeraNueva : undefined} />
        ))}
      </ul>
      {filas.length > MAX && !todas ? (
        <ATextLink onClick={() => setTodas(true)} className="self-start pt-1 text-sm">
          {`Ver los ${filas.length} movimientos`}
        </ATextLink>
      ) : null}
    </div>
  );
}

function Grupo({ g }: { g: GrupoMov }) {
  const [abierto, setAbierto] = useState(false);
  const lista = useId();
  if (g.anterior) {
    return (
      <section className="flex flex-col gap-2.5">
        <button type="button" aria-expanded={abierto} aria-controls={lista} onClick={() => setAbierto(!abierto)} className="flex w-full items-center justify-between gap-3 rounded-[24px] bg-(--a-card) px-4 py-3 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink">
          <span className="flex flex-col gap-0.5">
            <span className={ET}>Paquete anterior</span>
            <span className="text-sm text-(--a-txt2)">{g.anterior}</span>
          </span>
          <span aria-hidden className="grid size-9 place-items-center rounded-full bg-background">
            <ChevronDown className={cn('size-[18px] transition-transform duration-300 motion-reduce:transition-none', abierto && 'rotate-180')} strokeWidth={1.8} />
          </span>
        </button>
        <div id={lista} hidden={!abierto}>
          {abierto ? <Lista filas={g.filas} /> : null}
        </div>
      </section>
    );
  }
  return (
    <section aria-label={g.titulo} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className={ET}>{g.titulo}</p>
        {g.derecha ? <span className="text-sm text-(--a-txt2)">{g.derecha}</span> : null}
      </div>
      <Lista filas={g.filas} />
    </section>
  );
}

/**
 * La lista que rueda por dentro (celular): si de verdad rueda, se puede enfocar para moverla con el teclado (el lector de
 * pantalla la nombra); si cabe entera, no es una parada más del tabulador.
 */
function useRueda() {
  // Con estado y no con `useRef`: la hoja se monta en un portal, a veces después que este efecto.
  const [el, ponLista] = useState<HTMLDivElement | null>(null);
  const [rueda, setRueda] = useState(false);
  useEffect(() => {
    if (!el) return;
    const mide = () => setRueda(el.scrollHeight > el.clientHeight + 1);
    const ro = new ResizeObserver(mide);
    const mira = () => {
      ro.observe(el);
      for (const hijo of el.children) ro.observe(hijo);
    };
    // Al abrir «Ver los N movimientos» o el paquete anterior la lista crece sin que cambie su caja.
    const mo = new MutationObserver(() => {
      mira();
      mide();
    });
    mira();
    mo.observe(el, { childList: true, subtree: true });
    mide();
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [el]);
  return [rueda, ponLista] as const;
}

/**
 * «Ver movimientos» (F4): hoja que sube en celular, ventana de 560 px en computadora (`ASheet` ya hace las dos).
 * Se cierra de regreso a Paquetes. El 3 cambia «Recibiste» por «Compraste» y agrega el precio (lo escribe `movimientos.ts`).
 */
export function VerMovimientos({ resumen, grupos, volver = '/paquetes' }: { resumen: string; grupos: GrupoMov[]; /** A dónde regresa al cerrar: Paquetes, con su `?de=` si llegó desde Mis clases (B9). */ volver?: string }) {
  const router = useRouter();
  // La hoja se monta por la dirección, sin botón propio: al cerrar, el foco regresa al enlace que la abrió.
  useEffect(() => {
    const quien = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => quien?.focus();
  }, []);
  const cerrar = () => router.replace(volver, { scroll: false });
  const [rueda, ponLista] = useRueda();
  return (
    <ASheet open onClose={cerrar} size="lg">
      {/* En celular la hoja no pasa de 85 % (`.ge-hoj-mov` de la 4c): la cabeza (la manija, la etiqueta, el título, la ✕ y el
          resumen) se queda donde está y solo rueda la lista, que se esconde 12 px bajo el resumen y llega a las orillas de la
          hoja. Si rodara la hoja entera, la manija se iría con la lista y ya no se podría bajar deslizando. */}
      <ASheetHeader compact step={<p className={ET}>Tu paquete</p>} title="Tus movimientos." lead={resumen} className="max-[600px]:pb-3" />
      <div
        ref={ponLista}
        data-rueda
        tabIndex={rueda ? 0 : undefined}
        role={rueda ? 'region' : undefined}
        aria-label={rueda ? 'Lista de movimientos' : undefined}
        className="flex flex-col gap-4 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ink max-[600px]:-mx-5 max-[600px]:-mt-4 max-[600px]:-mb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:min-h-0 max-[600px]:overflow-y-auto max-[600px]:overscroll-contain max-[600px]:px-5 max-[600px]:pt-4 max-[600px]:pb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:[scrollbar-width:none]"
      >
        {grupos.map((g) => (
          <Grupo key={g.id} g={g} />
        ))}
      </div>
    </ASheet>
  );
}
