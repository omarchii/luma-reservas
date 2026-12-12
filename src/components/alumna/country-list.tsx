'use client';

import { Check, ChevronLeft, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { filterCountries, FIRST_COUNT, type CountryCode, type CountryOption } from '@/lib/phone';
import { cn } from '@/lib/utils';

/** La bandera en círculo (`.band` de linea.css). Si un país no trae bandera, el círculo queda vacío. */
export function Bandera({ code }: { code: CountryCode }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG chico ya en public/reservas/banderas (scripts/banderas-alumna.ts)
    <img
      src={`/reservas/banderas/${code}.svg`}
      alt=""
      width={22}
      height={22}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
      className="size-[22px] shrink-0 rounded-full bg-(--a-sand) object-cover shadow-[0_0_0_1px_rgb(44_44_44/.16)]"
    />
  );
}

/**
 * La flecha que regresa de la lista a sus datos (la hoja de celular y la ventana de tableta; en computadora la lista
 * flota y no la lleva): el círculo carbón de 36 del dibujo, que se toca en 44 (`d-pais-768` y `e-hoj-pais-*` de la 4c).
 */
export function RegresarDePaises({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="relative grid size-9 shrink-0 place-items-center self-start rounded-full bg-ink text-background outline-none transition-colors before:absolute before:-inset-1 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
    >
      <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
    </button>
  );
}

type Props = {
  options: CountryOption[];
  selected: CountryCode;
  onPick: (code: CountryCode) => void;
  /** `flotante` (computadora): renglones de 44 y el elegido en marfil. `hoja` (celular, `lada-h`): sin tarjeta ni alto propio, crece dentro de la hoja; renglones de 52 con línea fina y el elegido en peso 500. */
  variant?: 'flotante' | 'hoja';
  className?: string;
  /** Alto máximo de la lista con scroll (solo la flotante). */
  listClassName?: string;
};

/**
 * La lista completa de países con buscador (`listaPaises` de mas-2b.js): primero «Busca tu país», luego México,
 * Estados Unidos y Canadá, una separación y el resto. Cada renglón: bandera, nombre, lada y palomita en el elegido.
 * En la ventana de tableta (4c, F) el buscador se queda pegado arriba, de orilla a orilla y con el fondo de la ventana, y
 * lleva una línea fina abajo solo cuando ya hay lista detrás. En la hoja del celular (`e-hoj-pais-*`), también pegado
 * arriba de orilla a orilla, con 12 px arriba y abajo: nada de la lista asoma por encima al bajar.
 * Teclado: flechas para moverse, Enter elige; el contorno del renglón activo solo se ve con el teclado.
 */
export function CountryList({ options, selected, onPick, variant = 'flotante', className, listClassName }: Props) {
  const hoja = variant === 'hoja';
  const [query, setQuery] = useState('');
  // Arranca en el país elegido: las flechas siguen desde ahí.
  const [active, setActive] = useState(() => Math.max(options.findIndex((o) => o.code === selected), 0));
  const [focused, setFocused] = useState(false);
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  // Pegado: el buscador ya no está en su lugar, que es el principio de la lista.
  const [stuck, setStuck] = useState(false);
  const shown = useMemo(() => filterCountries(options, query), [options, query]);
  const searching = shown !== options;
  const current = Math.min(active, Math.max(shown.length - 1, 0));
  const optionId = (code: string) => `${base}-${code}`;

  // El renglón activo siempre a la vista.
  useEffect(() => {
    const code = shown[current]?.code;
    if (code) list.current?.querySelector(`[id="${optionId(code)}"]`)?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optionId depende solo de `base`
  }, [current, shown]);

  useEffect(() => {
    const scroller = hoja ? root.current?.closest('[role="dialog"]') : null;
    if (!scroller) return;
    const measure = () => setStuck(bar.current!.getBoundingClientRect().top - root.current!.getBoundingClientRect().top > 0.5);
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    return () => scroller.removeEventListener('scroll', measure);
  }, [hoja]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(current + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[current]) onPick(shown[current].code);
    }
  }

  return (
    // En tableta, del campo a la flecha hay 12 y a la lista 8: los pone el buscador (la separación de la hoja es de 16). En
    // celular, el campo a 25 de la flecha y la lista a 20 (`e-hoj-pais-390`): 16 de la hoja y 12 del buscador, menos 3.
    <div ref={root} className={cn('flex min-w-0 flex-col gap-2', hoja && 'max-[600px]:-mt-[3px] max-[600px]:min-h-0 min-[600px]:max-lg:-mt-4 min-[600px]:max-lg:gap-0', className)}>
      {/* En tableta la ventana trae 32 px arriba: se sube 28, y con sus 12 el campo queda a 16 de la orilla. Detrás, el fondo
          de orilla a orilla (36 a los lados y 12 bajo el campo) con su línea, solo cuando ya está pegado. */}
      <div
        ref={bar}
        data-pegado={stuck ? '' : undefined}
        className={cn(
          hoja &&
            'sticky top-0 z-10 bg-background pb-2 max-[600px]:-top-3 max-[600px]:-mx-5 max-[600px]:px-5 max-[600px]:py-3 min-[600px]:max-lg:-top-7 min-[600px]:max-lg:bg-transparent min-[600px]:max-lg:pt-3 min-[600px]:max-lg:data-pegado:before:absolute min-[600px]:max-lg:data-pegado:before:-inset-x-9 min-[600px]:max-lg:data-pegado:before:-top-1 min-[600px]:max-lg:data-pegado:before:-bottom-[5px] min-[600px]:max-lg:data-pegado:before:-z-10 min-[600px]:max-lg:data-pegado:before:border-b min-[600px]:max-lg:data-pegado:before:border-ink/10 min-[600px]:max-lg:data-pegado:before:bg-background',
        )}
      >
      <label
        className={cn(
          'flex items-center gap-2 rounded-full border border-(--a-field) text-(--a-txt2) has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)]',
          hoja ? 'h-[54px] bg-(--a-card) px-5' : 'h-11 bg-background px-3.5',
        )}
      >
        <Search aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
        <input
          type="search"
          role="combobox"
          aria-label="Busca tu país"
          aria-expanded
          aria-controls={`${base}-lista`}
          aria-activedescendant={shown[current] ? optionId(shown[current].code) : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Busca tu país"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 appearance-none bg-transparent text-base text-ink outline-none placeholder:text-(--a-txt2) [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      </div>
      <p role="status" className={cn('text-[15px] text-(--a-txt2)', shown.length === 0 ? 'px-3 py-3' : 'sr-only')}>
        {shown.length === 0 ? 'No encontramos ese país.' : ''}
      </p>
      <div
        ref={list}
        id={`${base}-lista`}
        role="listbox"
        aria-label="Países"
        className={cn(
          'flex min-h-0 flex-col',
          !hoja && 'overflow-y-auto overscroll-contain',
          // En la hoja del celular rueda solo la lista: el buscador, la flecha, el título y la manija se quedan quietos. Se
          // esconde 12 px bajo el campo (los 12 de abajo del buscador) y llega a las orillas y al fondo de la hoja.
          hoja &&
            'max-[600px]:-mx-5 max-[600px]:-mt-2 max-[600px]:-mb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:overflow-y-auto max-[600px]:overscroll-contain max-[600px]:px-5 max-[600px]:pt-2 max-[600px]:pb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:[scrollbar-width:none]',
          listClassName,
        )}
      >
        {shown.map((o, i) => (
          <div key={o.code} className="contents">
            {!searching && i === FIRST_COUNT ? <div role="presentation" className={cn('shrink-0', hoja ? 'h-2' : 'mx-2 my-1 h-px bg-ink/10')} /> : null}
            <div
              id={optionId(o.code)}
              role="option"
              aria-selected={o.code === selected}
              onClick={() => onPick(o.code)}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse') setActive(i);
              }}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-2.5 text-ink select-none',
                hoja ? 'scroll-mt-[86px] min-h-[52px] max-[600px]:scroll-mt-2 min-[600px]:max-lg:scroll-mt-[83px] border-b border-ink/10 px-1 text-[17px]' : 'min-h-11 rounded-[12px] pr-3 pl-2 text-[15px]',
                o.code === selected && (hoja ? 'font-medium' : 'bg-background'),
                focused && i === current && 'shadow-[inset_0_0_0_1px_var(--ink)]',
                focused && i === current && hoja && 'rounded-[12px]',
              )}
            >
              <Bandera code={o.code} />
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              <span className="text-(--a-txt2) tabular-nums">+{o.calling}</span>
              <Check aria-hidden className={cn('size-4', o.code === selected ? 'opacity-100' : 'opacity-0')} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
