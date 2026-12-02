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
  /** Escape: cierra la lista y regresa el foco a la lada (quien la contiene lo hace). */
  onEscape?: () => void;
  /** Con el foco en el buscador al montarse. */
  autoFocus?: boolean;
  className?: string;
  /** Alto máximo de la lista con scroll (la hoja del celular usa el espacio que tenga). */
  listClassName?: string;
};

/**
 * La lista completa de países con buscador (`listaPaises` de mas-2b.js): primero «Busca tu país», luego México,
 * Estados Unidos y Canadá, una línea fina y el resto. Cada renglón: bandera, nombre, lada y palomita en el elegido.
 * Teclado: flechas para moverse, Enter elige, Escape sale. Es la misma pieza flotante en computadora y dentro de la hoja en celular.
 */
export function CountryList({ options, selected, onPick, onEscape, autoFocus, className, listClassName }: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const base = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => filterCountries(options, query), [options, query]);
  const searching = shown !== options;
  const current = Math.min(active, Math.max(shown.length - 1, 0));
  const optionId = (code: string) => `${base}-${code}`;

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  // El renglón activo siempre a la vista.
  useEffect(() => {
    const code = shown[current]?.code;
    if (code) list.current?.querySelector(`[id="${optionId(code)}"]`)?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optionId depende solo de `base`
  }, [current, shown]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(current + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (e.key === 'Home' && e.ctrlKey) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[current]) onPick(shown[current].code);
    } else if (e.key === 'Escape' && onEscape) {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
    }
  }

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <label className="flex h-11 items-center gap-2 rounded-full border border-(--a-field) bg-background px-3.5 text-(--a-txt2) has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)]">
        <Search aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
        <input
          ref={input}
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
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 appearance-none bg-transparent text-base text-ink outline-none placeholder:text-(--a-txt2) [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <div ref={list} id={`${base}-lista`} role="listbox" aria-label="Países" className={cn('flex min-h-0 flex-col overflow-y-auto overscroll-contain', listClassName)}>
        {shown.length === 0 ? <p className="px-3 py-3 text-[15px] text-(--a-txt2)">No encontramos ese país.</p> : null}
        {shown.map((o, i) => (
          <div key={o.code} className="contents">
            {!searching && i === FIRST_COUNT ? <div role="presentation" className="mx-2 my-1 h-px shrink-0 bg-ink/10" /> : null}
            <div
              id={optionId(o.code)}
              role="option"
              aria-selected={o.code === selected}
              onClick={() => onPick(o.code)}
              onPointerMove={() => setActive(i)}
              className={cn(
                'flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-[12px] pr-3 pl-2 text-[15px] text-ink select-none',
                o.code === selected && 'bg-background',
                i === current && 'shadow-[inset_0_0_0_1px_var(--ink)]',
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
