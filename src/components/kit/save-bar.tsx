'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { blocksNavigation, isSaveShortcut } from '@/components/shell/link-guard';
import { useSaveBarSlot } from '@/components/shell/save-bar-context';
import { DESKTOP_MQ } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

export const SAVE_BAR_TEXT = 'Tienes cambios sin guardar';
export const SAVE_BAR_LEAVE = 'Guarda o descarta antes de salir';

const BTN =
  'inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full px-5 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 aria-disabled:cursor-default aria-disabled:opacity-60 motion-safe:transition-[background-color,color,scale] motion-safe:duration-(--t-press) motion-safe:active:scale-[.975]';

/**
 * Barra de guardar: "Tienes cambios sin guardar", Descartar y Guardar cambios. Tarjeta blanca que flota abajo, con la
 * ropa del aviso «Listo» (p1-linea.css:23): carbón solo en el botón (la línea no quiere carbón en superficies grandes).
 * En computadora va al centro del contenido (el menú mide --menu-w, lo pone el armazón); en el celular, en el lugar de
 * la barra de secciones (que se desvanece, ver PhoneBottom), en dos renglones. La pantalla la registra con useSaveBar;
 * el armazón la pone una sola vez. El paso 5 la cambia por BotonGuardar y PreguntaAlSalir (kit/guardar.tsx) y la borra.
 * Mientras se ve deja su alto en el :root para que nada quede debajo: --bottom-h en el celular (contenido y tarjeta
 * de Publicar) y --savebar-h en computadora (ya nadie lo lee: los avisos van arriba; lo quita el paso 5).
 * Guardando, sus botones quedan con aria-disabled (no disabled): así el foco no se pierde.
 */
export function SaveBar() {
  const { state, nudge } = useSaveBarSlot();
  const ref = useRef<HTMLDivElement>(null);
  const shown = !!state?.dirty;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!shown || !el) return;
    const root = document.documentElement;
    const wide = window.matchMedia(DESKTOP_MQ);
    const apply = () => {
      if (!wide.matches) {
        root.style.setProperty('--bottom-h', `calc(${el.offsetHeight}px + var(--dock-b))`);
        root.style.removeProperty('--savebar-h');
      } else {
        // 26 px de su margen de abajo.
        root.style.setProperty('--savebar-h', `${el.offsetHeight + 26}px`);
        root.style.removeProperty('--bottom-h');
      }
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    wide.addEventListener('change', apply);
    return () => {
      ro.disconnect();
      wide.removeEventListener('change', apply);
      root.style.removeProperty('--bottom-h');
      root.style.removeProperty('--savebar-h');
    };
  }, [shown]);

  if (!state) return null;
  const error = state.error;
  const labels = state.labels;
  const text = state.saving ? (labels?.saving ?? 'Guardando tus cambios…') : (error ?? (nudge > 0 ? SAVE_BAR_LEAVE : (labels?.text ?? SAVE_BAR_TEXT)));

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Cambios sin guardar"
      aria-hidden={shown ? undefined : true}
      inert={!shown}
      className={cn(
        'fixed z-30 flex flex-col gap-2 overflow-hidden rounded-[1.25rem] bg-surface p-2.5 pl-4.5 text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)] motion-safe:transition-[opacity,translate] motion-safe:duration-(--t-base)',
        // Celular: donde está la barra de secciones. Computadora: al centro del contenido, a la derecha del menú, que mide
        // --menu-w (14.5rem abierto, 6rem cerrado; lo pone el armazón en div[data-shell]): de la orilla del menú a la
        // derecha, con ancho fijo y márgenes automáticos. Sin vw: 100vw cuenta la barra de desplazamiento de Windows y la
        // dejaba ~8 px a la derecha; left, right y el 100 % de un fixed se miden sin ella.
        'inset-x-3 bottom-(--dock-b)',
        'lg:right-0 lg:bottom-[26px] lg:left-[var(--menu-w,14.5rem)] lg:mx-auto lg:w-[min(42rem,calc(100%-var(--menu-w,14.5rem)-60px))] lg:flex-row lg:items-center lg:pl-5.5',
        error && 'text-em',
        shown ? 'opacity-100' : 'pointer-events-none opacity-0 lg:translate-y-[120px]',
      )}
    >
      {/* El parpadeo va en una capa aparte: .flash anima el fondo y no debe borrar el de la barra. */}
      {nudge > 0 && <span key={nudge} aria-hidden className="flash pointer-events-none absolute inset-0" />}
      <p aria-live="polite" className="relative flex min-h-7 min-w-0 flex-1 items-center gap-2 leading-tight font-medium">
        <span aria-hidden className={cn('size-[9px] shrink-0 rounded-full', error ? 'bg-em' : 'bg-[rgb(var(--glow))]')} />
        {/* La key vuelve a montar el texto en cada salida detenida: el lector lo anuncia otra vez. */}
        <span key={nudge} className="min-w-0">
          {text}
        </span>
      </p>
      <div className="relative flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            if (!state.saving) state.onDiscard();
          }}
          aria-disabled={state.saving || undefined}
          className={cn(BTN, 'px-4 hover:text-em focus-visible:outline-(--em)')}
        >
          Descartar
        </button>
        <button
          type="button"
          // SAVE_BUTTON_ATTR: aquí va el foco si un guardado falla sin campo marcado.
          data-savebar-save=""
          onClick={() => {
            if (!state.saving) state.onSave();
          }}
          aria-disabled={state.saving || undefined}
          className={cn(BTN, 'flex-1 bg-ink text-background hover:bg-em focus-visible:outline-(--em) lg:flex-none')}
        >
          {state.saving && <Spinner className="size-5 border-2" />}
          {state.saving ? (labels?.saving ?? 'Guardando…') : (labels?.save ?? 'Guardar cambios')}
        </button>
      </div>
    </div>
  );
}

/**
 * Mientras hay cambios sin guardar: los enlaces del panel no cambian de pantalla (la barra parpadea y dice
 * "Guarda o descarta antes de salir") y Ctrl S / ⌘ S guarda en vez de descargar la página (no con un
 * diálogo abierto ni mientras se compone un acento). Los enlaces a la misma ruta con otra `?búsqueda` también
 * cuentan como salir (ver link-guard.ts).
 * La ✕, el gesto de regresar (useRegresar) y el buscador también: hacen `bump` y no salen.
 * Límite: el botón Atrás del navegador y el resto de la navegación desde código (router.push) no se detienen;
 * cerrar o recargar la pestaña sí avisa (beforeunload, en useSaveBar).
 */
export function SaveBarGuard() {
  const { state, bump } = useSaveBarSlot();
  const dirty = !!state?.dirty;
  const save = useRef(state?.onSave);
  const saving = useRef(state?.saving);
  useLayoutEffect(() => {
    save.current = state?.onSave;
    saving.current = state?.saving;
  });

  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if (!blocksNavigation(e, { href: link.href, target: link.getAttribute('target'), download: link.hasAttribute('download') }, window.location.href)) return;
      e.preventDefault();
      e.stopPropagation();
      bump();
    };
    const onKey = (e: KeyboardEvent) => {
      // Con un diálogo abierto encima, el atajo no guarda la pantalla de abajo (ni se le quita al navegador).
      const dialogOpen = !!document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]');
      if (!isSaveShortcut(e, dialogOpen)) return;
      e.preventDefault();
      if (!saving.current) save.current?.();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [dirty, bump]);
  return null;
}
