'use client';

import { Check, Search } from 'lucide-react';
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

type Props = {
  options: CountryOption[];
  selected: CountryCode;
  onPick: (code: CountryCode) => void;
  className?: string;
  /** Alto máximo de la lista con scroll. */
  listClassName?: string;
};

/**
 * La lista completa de países con buscador (`listaPaises` de mas-2b.js), la que flota bajo el campo del celular en todos los
 * anchos (4c, grupo 4): primero «Busca tu país», luego México, Estados Unidos y Canadá, una separación y el resto. Cada
 * renglón (44 px): bandera, nombre, lada y palomita en el elegido, que va en marfil. Rueda solo la lista.
 * Teclado: flechas para moverse, Enter elige; el contorno del renglón activo solo se ve con el teclado.
 */
export function CountryList({ options, selected, onPick, className, listClassName }: Props) {
  const [query, setQuery] = useState('');
  // Arranca en el país elegido: las flechas siguen desde ahí.
  const [active, setActive] = useState(() => Math.max(options.findIndex((o) => o.code === selected), 0));
  const [focused, setFocused] = useState(false);
  // El contorno del renglón activo sale hasta que se mueve con el teclado (flechas o escribiendo): al abrir, el elegido
  // lleva solo su fondo y la palomita (`h-pais-1280`), sin una caja encima de otra bajo el buscador enfocado.
  const [teclado, setTeclado] = useState(false);
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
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

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setTeclado(true);
      setActive(Math.min(current + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setTeclado(true);
      setActive(Math.max(current - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[current]) onPick(shown[current].code);
    }
  }

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <label className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-(--a-field) bg-background px-3.5 text-(--a-txt2) has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)]">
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
            setTeclado(true);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setTeclado(false);
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 appearance-none bg-transparent text-base text-ink outline-none placeholder:text-(--a-txt2) [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <p role="status" className={cn('text-[15px] text-(--a-txt2)', shown.length === 0 ? 'px-3 py-3' : 'sr-only')}>
        {shown.length === 0 ? 'No encontramos ese país.' : ''}
      </p>
      <div
        ref={list}
        id={`${base}-lista`}
        role="listbox"
        aria-label="Países"
        className={cn('flex min-h-0 flex-col overflow-y-auto overscroll-contain', listClassName)}
      >
        {shown.map((o, i) => (
          <div key={o.code} className="contents">
            {!searching && i === FIRST_COUNT ? <div role="presentation" className="mx-2 my-1 h-px shrink-0 bg-ink/10" /> : null}
            <div
              id={optionId(o.code)}
              role="option"
              aria-selected={o.code === selected}
              onClick={() => onPick(o.code)}
              onPointerMove={(e) => {
                if (e.pointerType === 'mouse') setActive(i);
              }}
              className={cn(
                'flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-[12px] pr-3 pl-2 text-[15px] text-ink select-none',
                o.code === selected && 'bg-background',
                focused && teclado && i === current && 'shadow-[inset_0_0_0_1px_var(--ink)]',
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
