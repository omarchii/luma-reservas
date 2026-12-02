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
  /** Escape con el foco en el buscador (en celular, quien la contiene lo atiende para toda la vista). */
  onEscape?: () => void;
  /** `flotante` (computadora): renglones de 44 y el elegido en marfil. `hoja` (celular, `lada-h`): sin tarjeta ni alto propio, crece dentro de la hoja; renglones de 52 con línea fina y el elegido en peso 500. */
  variant?: 'flotante' | 'hoja';
  className?: string;
  /** Alto máximo de la lista con scroll (solo la flotante). */
  listClassName?: string;
};

/**
 * La lista completa de países con buscador (`listaPaises` de mas-2b.js): primero «Busca tu país», luego México,
 * Estados Unidos y Canadá, una separación y el resto. Cada renglón: bandera, nombre, lada y palomita en el elegido.
 * Teclado: flechas para moverse, Enter elige, Escape sale; el contorno del renglón activo solo se ve con el teclado.
 */
export function CountryList({ options, selected, onPick, onEscape, variant = 'flotante', className, listClassName }: Props) {
  const hoja = variant === 'hoja';
  const [query, setQuery] = useState('');
  // Arranca en el país elegido: las flechas siguen desde ahí.
  const [active, setActive] = useState(() => Math.max(options.findIndex((o) => o.code === selected), 0));
  const [focused, setFocused] = useState(false);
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
      setActive(Math.min(current + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(current - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[current]) onPick(shown[current].code);
    } else if (e.key === 'Escape' && onEscape) {
      e.preventDefault();
      onEscape();
    }
  }

  return (
    <div className={cn('flex min-w-0 flex-col', hoja ? 'gap-2' : 'gap-2', className)}>
      <label
        className={cn(
          'flex items-center gap-2 rounded-full border border-(--a-field) text-(--a-txt2) has-[input:focus-visible]:border-ink has-[input:focus-visible]:shadow-[0_0_0_2px_var(--ink)]',
          hoja ? 'sticky top-0 z-10 h-[54px] bg-(--a-card) px-5' : 'h-11 bg-background px-3.5',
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
      {shown.length === 0 ? (
        <p role="status" className="px-3 py-3 text-[15px] text-(--a-txt2)">
          No encontramos ese país.
        </p>
      ) : null}
      <div ref={list} id={`${base}-lista`} role="listbox" aria-label="Países" className={cn('flex min-h-0 flex-col', !hoja && 'overflow-y-auto overscroll-contain', listClassName)}>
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
                hoja ? 'min-h-[52px] border-b border-ink/10 px-1 text-[17px]' : 'min-h-11 rounded-[12px] pr-3 pl-2 text-[15px]',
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
