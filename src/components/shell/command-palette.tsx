'use client';

import { Dialog } from '@base-ui/react/dialog';
import { KeyRound, Search, UserRound, X, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { searchItemsAction } from '@/app/panel/buscar/actions';
import { Spinner } from '@/components/publish/spinner';
import { groupItems, matchItems, type SearchItem } from '@/lib/search';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { NAV_ITEMS } from './nav-items';

/** El buscador es de computadora: en el teléfono no se abre (ni con el atajo) y se cierra si la ventana se achica. */
const DESKTOP = '(min-width: 768px)';
const isDesktop = () => window.matchMedia(DESKTOP).matches;

const noop = () => () => {};
/** En Mac el atajo es ⌘ K. En el servidor se pinta "Ctrl K" y se corrige al hidratar. */
function useShortcutLabel() {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'),
    () => 'Ctrl K',
  );
}

function iconFor(item: SearchItem): LucideIcon {
  if (item.kind === 'persona') return UserRound;
  if (item.kind === 'cuenta') return KeyRound;
  const nav = NAV_ITEMS.find((n) => n.href === item.href);
  return nav ? NAV_ICONS[nav.icon] : Search;
}

/** Hay otra ventana encima (una hoja, una confirmación): el atajo no la tapa. */
function anotherDialogOpen(own: HTMLElement | null) {
  return [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].some((el) => el !== own);
}

/**
 * Buscador "Buscar o ir a…" (P3 `.cmdk`): ventana al centro que se abre con Ctrl K / ⌘ K o con el botón
 * del menú lateral. Encuentra secciones y personas; las flechas eligen, Enter abre y Esc cierra.
 * Sigue el patrón de combobox: el foco se queda en el campo y el resultado elegido se anuncia
 * con aria-activedescendant. Lo que puede encontrar lo pide al servidor una vez cada vez que se abre.
 */
export function CommandPalette() {
  const router = useRouter();
  const shortcut = useShortcutLabel();
  const id = useId();
  const listId = `${id}-lista`;
  const optionId = (i: number) => `${id}-op-${i}`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<SearchItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  // Cada apertura pide la lista de nuevo; una respuesta de una apertura anterior se ignora.
  const request = useRef(0);
  // Enter antes de que llegue la lista: se abre el primer resultado en cuanto llegue.
  const pendingEnter = useRef(false);
  const queryRef = useRef('');

  const go = useCallback(
    (item: SearchItem | undefined) => {
      if (!item) return;
      setOpen(false);
      router.push(item.href);
    },
    [router],
  );

  const openPalette = useCallback(() => {
    if (!isDesktop()) return;
    const n = ++request.current;
    pendingEnter.current = false;
    queryRef.current = '';
    setQuery('');
    setActive(0);
    setItems(null);
    setError(null);
    setOpen(true);
    searchItemsAction().then(
      (r) => {
        if (n !== request.current) return;
        if (!r.ok) {
          setError(r.message);
          return;
        }
        setItems(r.data);
        if (pendingEnter.current) {
          pendingEnter.current = false;
          go(groupItems(matchItems(r.data, queryRef.current)).flatMap((g) => g.items)[0]);
        }
      },
      () => {
        if (n === request.current) setError('No pude cargar la búsqueda. Revisa tu conexión y vuelve a abrirla.');
      },
    );
  }, [go]);

  const close = useCallback(() => {
    request.current++;
    pendingEnter.current = false;
    setOpen(false);
  }, []);

  // Ctrl K / ⌘ K en cualquier parte del panel (solo en computadora y si no hay otra ventana abierta).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return;
      if (!isDesktop()) return;
      if (open) {
        e.preventDefault();
        input.current?.focus();
        return;
      }
      if (anotherDialogOpen(popup.current)) return;
      e.preventDefault();
      openPalette();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, openPalette]);

  // Si la ventana pasa a tamaño teléfono con el buscador abierto, se cierra.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia(DESKTOP);
    const onChange = () => {
      if (!mq.matches) close();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [open, close]);

  const groups = items ? groupItems(matchItems(items, query)) : [];
  const flat = groups.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(flat.length - 1, 0));
  const loading = open && items === null && !error;

  // El resultado elegido siempre a la vista.
  useEffect(() => {
    if (open && flat.length) document.getElementById(optionId(current))?.scrollIntoView({ block: 'nearest' });
  });

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(flat.length - 1, current + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(0, current - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items === null) pendingEnter.current = !error;
      else go(flat[current]);
    }
  };

  const status = loading
    ? 'Cargando…'
    : error
      ? ''
      : flat.length === 0
        ? 'No encontré eso. Prueba con “equipo”, “horario” o “publicar”.'
        : flat.length === 1
          ? '1 resultado'
          : `${flat.length} resultados`;

  return (
    <>
      <button
        type="button"
        onClick={openPalette}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex min-h-11 w-full items-center gap-2.5 rounded-full border border-border bg-surface pr-2.5 pl-3.5 text-muted-ink hover:border-ink hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors motion-safe:duration-[var(--t-fast)]"
      >
        <Search className="size-4.5 shrink-0" aria-hidden />
        <span>Buscar o ir a…</span>
        <kbd aria-hidden className="ml-auto rounded-[7px] bg-tint px-2 py-1 font-sans text-sm leading-none font-medium">
          {shortcut}
        </kbd>
      </button>

      <Dialog.Root open={open} onOpenChange={(next) => (next ? openPalette() : close())}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[70] bg-[rgba(44,44,44,.28)] transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
          <Dialog.Popup
            ref={popup}
            aria-label="Buscar o ir a"
            initialFocus={input}
            className="fixed top-[12vh] left-1/2 z-[71] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[var(--r-l)] bg-surface text-ink shadow-lift ring-1 ring-border outline-none transition-[translate,scale,opacity] duration-(--t-base) ease-out-soft data-starting-style:-translate-y-3 data-starting-style:scale-[.97] data-starting-style:opacity-0 data-ending-style:-translate-y-3 data-ending-style:scale-[.97] data-ending-style:opacity-0 motion-reduce:transition-none"
          >
            <div className="flex items-center gap-3 border-b border-border pr-2 pl-4.5">
              <Search className="size-5 shrink-0 text-muted-ink" aria-hidden />
              <input
                ref={input}
                type="text"
                role="combobox"
                aria-label="Buscar"
                aria-expanded={flat.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={flat.length ? optionId(current) : undefined}
                autoComplete="off"
                spellCheck={false}
                placeholder="¿A dónde vamos?"
                value={query}
                onChange={(e) => {
                  queryRef.current = e.target.value;
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                className="h-15 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-ink"
              />
              <Dialog.Close aria-label="Cerrar" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>

            <div id={listId} role="listbox" aria-label="Resultados" aria-busy={loading || undefined} className="max-h-[46vh] overflow-y-auto overscroll-contain p-2 empty:hidden">
              {groups.map((g) => (
                <div key={g.kind} role="group" aria-labelledby={`${id}-${g.kind}`}>
                  <p id={`${id}-${g.kind}`} role="presentation" className="px-3 pt-2.5 pb-1 text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-ink uppercase">
                    {g.label}
                  </p>
                  {g.items.map((item) => {
                    const i = flat.indexOf(item);
                    const Icon = iconFor(item);
                    const selected = i === current;
                    return (
                      <div
                        key={item.href}
                        id={optionId(i)}
                        role="option"
                        aria-selected={selected}
                        // El foco se queda en el campo: el clic no se lo quita.
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseMove={() => {
                          if (!selected) setActive(i);
                        }}
                        onClick={() => go(item)}
                        className={cn('flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] px-3', selected && 'bg-tint')}
                      >
                        <Icon className="size-5 shrink-0" aria-hidden />
                        <span className="min-w-0 truncate">{item.label}</span>
                        {item.hint ? <span className="ml-auto min-w-0 shrink truncate pl-3 text-base text-muted-ink">{item.hint}</span> : null}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            {loading ? (
              <p className="flex items-center gap-3 px-5 py-4.5 text-muted-ink">
                <Spinner className="size-5 border-2" />
                Cargando…
              </p>
            ) : error ? (
              <p role="alert" className="px-5 py-4.5 text-err-ink">
                {error}
              </p>
            ) : flat.length === 0 ? (
              <p className="px-5 py-4.5 text-muted-ink">{status}</p>
            ) : null}
            {/* Para el lector de pantalla: cuántos resultados hay al escribir. */}
            <p aria-live="polite" className="sr-only">
              {status}
            </p>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
