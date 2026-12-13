'use client';

import { Dialog } from '@base-ui/react/dialog';
import { KeyRound, Search, UserRound, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { searchPeopleAction } from '@/app/panel/buscar/actions';
import { pedirSalir } from '@/components/kit/guardar';
import { Spinner } from '@/components/publish/spinner';
import { DESKTOP_MQ, isDesktop } from '@/lib/breakpoints';
import { buscaPersonas, destinosDeBusqueda } from '@/lib/panel/buscador-destinos';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { groupItems, matchItems, type SearchItem } from '@/lib/search';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { iconoDeRuta } from './nav-items';
import { siRedirige } from '@/lib/panel/sin-sesion';

// El buscador es de computadora (desde 1024 px, como el menú lateral): en el teléfono no se abre (ni con el atajo) y se cierra si la ventana se achica.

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
  const icono = iconoDeRuta(item.href);
  return icono ? NAV_ICONS[icono] : Search;
}

/**
 * Hay otra ventana a la vista (una hoja, una confirmación): el atajo no la tapa. Solo cuentan las visibles:
 * una ventana que se queda en la página oculta no bloquea. El aviso de errores de Next en desarrollo
 * vive dentro de su propio shadow DOM: querySelectorAll no lo ve y tampoco bloquea.
 */
function anotherDialogOpen(own: HTMLElement | null) {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"],[role="alertdialog"]')].some(
    (el) => el !== own && (typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.getClientRects().length > 0),
  );
}

/** Ctrl, ⌘, Mayús o la rueda: el navegador abre el enlace en otra pestaña o ventana, como siempre. */
const opensElsewhere = (e: React.MouseEvent) => e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;

/** El resultado que sale primero con lo escrito. */
const primero = (items: SearchItem[], escrito: string) => groupItems(matchItems(items, escrito)).flatMap((g) => g.items)[0];

const LOAD_FAILED = 'No pude cargar la búsqueda. Revisa tu conexión y toca «Volver a intentar».';

/**
 * Buscador "Buscar o ir a…" (P3 `.cmdk`): ventana al centro que se abre con Ctrl K / ⌘ K o con el botón
 * de la barra de arriba. Encuentra secciones y personas; las flechas eligen, Enter abre y Esc cierra.
 * Sigue el patrón de combobox: el foco se queda en el campo y el resultado elegido se anuncia
 * con aria-activedescendant. Las secciones salen al instante; las personas se piden al acercarse al botón
 * (o al abrir) y, mientras llegan las nuevas, se ven las de la vez anterior.
 */
export function CommandPalette({ permissions }: { permissions: ReadonlySet<PermissionKey> }) {
  const router = useRouter();
  const shortcut = useShortcutLabel();
  const id = useId();
  const listId = `${id}-lista`;
  const optionId = (i: number) => `${id}-op-${i}`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const sections = useMemo(() => destinosDeBusqueda(permissions), [permissions]);
  const wantsPeople = buscaPersonas(permissions);
  const [people, setPeople] = useState<SearchItem[] | null>(null);
  const items = useMemo(() => [...sections, ...(people ?? [])], [sections, people]);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Cada carga lleva su número; una respuesta de una carga anterior (o de una apertura anterior) se ignora.
  const request = useRef(0);
  // Enter antes de que llegue la lista: lo escrito en ese momento. Se abre su primer resultado cuando llegue.
  const pendingEnter = useRef<string | null>(null);
  // Las personas en cuanto llegan, aunque la lista todavía no se pinte: un Enter en ese momento abre, no se queda esperando.
  const llegaron = useRef<SearchItem[] | null>(null);
  // Se cerró para preguntar «¿Salir sin guardar?»: el buscador no devuelve el foco (se lo quitaría a la hoja); la hoja lo
  // devuelve al botón de la barra al cerrarse.
  const preguntando = useRef(false);

  const go = useCallback(
    (item: SearchItem | undefined) => {
      if (!item) return;
      pendingEnter.current = null; // ya eligió: la lista que llegue tarde no abre otra cosa
      // Con cambios sin guardar, la misma hoja «¿Salir sin guardar?» que la ✕ y los enlaces; sin cambios, salta directo.
      preguntando.current = pedirSalir(() => router.push(item.href), trigger.current);
      setOpen(false);
      if (!preguntando.current) router.push(item.href);
    },
    [router],
  );

  /** Pide las personas. Al acercarse al botón, al abrir y con «Volver a intentar». Una sola consulta a la vez. */
  const loading = useRef(false);
  const load = useCallback(() => {
    if (!wantsPeople || loading.current) return;
    loading.current = true;
    const n = ++request.current;
    setError(null);
    searchPeopleAction()
      .then(
        (r) => {
          if (n !== request.current) return;
          if (!r.ok) {
            pendingEnter.current = null;
            setError(`${r.message} Toca «Volver a intentar».`);
            return;
          }
          llegaron.current = r.data;
          setPeople(r.data);
          const typed = pendingEnter.current;
          if (typed !== null) {
            pendingEnter.current = null;
            go(primero(r.data, typed));
          }
        },
        async (e: unknown) => {
          // La sesión se venció: se queda cargando hasta que sale Entrar (bloque 12).
          await siRedirige(e);
          if (n !== request.current) return;
          pendingEnter.current = null;
          setError(LOAD_FAILED);
        },
      )
      .finally(() => {
        loading.current = false;
      });
  }, [go, wantsPeople]);

  const openPalette = useCallback(() => {
    if (!isDesktop()) return;
    pendingEnter.current = null;
    preguntando.current = false;
    setQuery('');
    setActive(0);
    setOpen(true);
    load();
  }, [load]);

  const close = useCallback(() => {
    pendingEnter.current = null;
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
    const mq = window.matchMedia(DESKTOP_MQ);
    const onChange = () => {
      if (!mq.matches) close();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [open, close]);

  const groups = groupItems(matchItems(items, query));
  const flat = groups.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(flat.length - 1, 0));
  // Solo se espera cuando lo escrito no es una sección y todavía no llegan las personas.
  const waiting = open && wantsPeople && people === null && !error && flat.length === 0;
  // Si las personas no cargaron, se dice solo cuando hacen falta: las secciones siguen sirviendo.
  const failed = people === null && flat.length === 0 ? error : null;

  // El resultado elegido siempre a la vista.
  const hasResults = flat.length > 0;
  useEffect(() => {
    if (open && hasResults) document.getElementById(`${id}-op-${current}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, hasResults, current, id]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(flat.length - 1, current + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(0, current - 1));
    } else if (e.key === 'Enter') {
      // Enter que confirma una palabra del teclado del idioma (IME) no abre nada.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!waiting) go(flat[current]);
      else if (llegaron.current) go(primero(llegaron.current, query));
      else pendingEnter.current = query;
    }
  };

  const status = waiting
    ? 'Cargando…'
    : failed
      ? ''
      : flat.length === 0
        ? 'No encontré eso. Prueba con “equipo”, “horario” o “publicar”.'
        : flat.length === 1
          ? '1 resultado'
          : `${flat.length} resultados`;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={openPalette}
        onPointerEnter={load}
        onFocus={load}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        // .b5-bus (p5-linea.css:4; p5-v2.css:80-84): 46 de alto, mide lo que su texto, contorno fino sin sombra que se
        // marca al pasar el ratón, letra 15; «Buscar o ir a…» en todo ancho de computadora.
        className="group flex h-[2.875rem] shrink-0 items-center gap-2.5 rounded-full bg-surface pr-2.5 pl-4 text-[0.9375rem] text-muted-ink shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--line-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[box-shadow,scale] motion-safe:duration-(--t-fast) motion-safe:ease-ui motion-safe:active:scale-[.98]"
      >
        {/* La lupa de 18 en letra secundaria (ic('lupa','ch'), p5-v2.js:43; libre-linea.css:30) y el texto en carbón (p5-v2.css:81). */}
        <Search className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} aria-hidden />
        <span className="whitespace-nowrap text-ink">Buscar o ir a…</span>
        {/* El atajo a 16 del texto (p5-v2.css:82), en hueso, radio 8 y 6 9 de aire (p5-v2.css:84; respuesta 5); sube 1 px al pasar el ratón (p5-v2.css:286-287). */}
        <kbd
          aria-hidden
          className="ml-4 rounded-[0.5rem] bg-hueso px-[9px] py-1.5 font-sans text-xs leading-none font-medium text-ink motion-safe:transition-transform motion-safe:duration-(--t-fast) motion-safe:ease-ui motion-safe:group-hover:-translate-y-px"
        >
          {shortcut}
        </kbd>
      </button>

      <Dialog.Root open={open} onOpenChange={(next) => (next ? openPalette() : close())}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-[70] bg-scrim transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
          <Dialog.Popup
            ref={popup}
            aria-label="Buscar o ir a"
            initialFocus={input}
            // Al cerrar, el foco vuelve al botón de la barra de arriba (también si se abrió con el atajo); no si se cerró
            // para preguntar «¿Salir sin guardar?»: el foco es de la hoja, y ella lo devuelve al botón.
            finalFocus={() => (preguntando.current ? false : (trigger.current ?? true))}
            className="fixed top-[12vh] left-1/2 z-[71] w-[min(600px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[var(--r-l)] bg-background text-ink shadow-lift ring-1 ring-border outline-none transition-[translate,scale,opacity] duration-(--t-base) ease-out-soft data-starting-style:-translate-y-3 data-starting-style:scale-[.97] data-starting-style:opacity-0 data-ending-style:-translate-y-3 data-ending-style:scale-[.97] data-ending-style:opacity-0 motion-reduce:transition-none"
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
                  pendingEnter.current = null; // cambió lo escrito: aquel Enter ya no vale
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                className="h-15 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted-ink"
              />
              <Dialog.Close aria-label="Cerrar" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-card hover:bg-hueso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>

            <div id={listId} role="listbox" aria-label="Resultados" aria-busy={waiting || undefined} // La ventana empieza en 12vh y deja unos 40 px abajo (.b5-bq, p5-linea.css:189): caben todos los destinos.
              className="max-h-[calc(88dvh-6.5rem)] overflow-y-auto overscroll-contain px-2 pb-2.5 empty:hidden">
              {groups.map((g) => (
                <div key={g.kind} role="group" aria-labelledby={`${id}-${g.kind}`}>
                  <p id={`${id}-${g.kind}`} role="presentation" className="px-3 pt-4 pb-2 text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">
                    {g.label}
                  </p>
                  {g.items.map((item) => {
                    const i = flat.indexOf(item);
                    const Icon = iconFor(item);
                    const selected = i === current;
                    return (
                      // Enlace de verdad para que Ctrl/⌘ + clic o la rueda lo abran en otra pestaña.
                      // Fuera del orden del Tab: con el teclado se elige desde el campo.
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={false}
                        tabIndex={-1}
                        id={optionId(i)}
                        role="option"
                        aria-selected={selected}
                        // El foco se queda en el campo: el clic no se lo quita.
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseMove={() => {
                          if (!selected) setActive(i);
                        }}
                        onClick={(e) => {
                          if (opensElsewhere(e)) return;
                          e.preventDefault();
                          go(item);
                        }}
                        className={cn('flex min-h-12 items-center gap-3 rounded-[0.875rem] px-3 text-[0.9375rem] text-ink no-underline', selected && 'bg-hueso')}
                      >
                        <Icon className="size-5 shrink-0" aria-hidden />
                        <span className="min-w-0 truncate font-medium">{item.label}</span>
                        {item.hint ? <span className="ml-auto min-w-0 shrink truncate pl-3 text-muted-ink">{item.hint}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>

            {waiting ? (
              <p className="flex items-center gap-3 px-5 py-4.5 text-muted-ink">
                <Spinner className="size-5 border-2" />
                Cargando…
              </p>
            ) : failed ? (
              <div className="flex flex-wrap items-center gap-3 px-5 py-4.5">
                <p role="alert" className="min-w-0 flex-1 text-err-ink">
                  {failed}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    // El botón desaparece al cargar: el foco vuelve al campo.
                    input.current?.focus();
                    load();
                  }}
                  className="min-h-11 shrink-0 rounded-full border border-ink px-5 font-medium text-ink hover:bg-hueso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Volver a intentar
                </button>
              </div>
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
