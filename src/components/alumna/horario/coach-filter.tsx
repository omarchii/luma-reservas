'use client';

import { Check, ChevronDown, Users } from 'lucide-react';
import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ATextLink } from '@/components/alumna/text-link';
import type { CoachView, DayView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';
import { useHorarioParam } from './params';

const cuantas = (days: DayView[], id: string) => days.reduce((n, d) => n + d.classes.filter((c) => c.coachId === id).length, 0);

/** Computadora: las caritas junto al título (`coachPc`, forma «junto»). Tocar la elegida quita el filtro. */
export function CoachCaritas({ coaches, className, ref }: { coaches: CoachView[]; className?: string; ref?: Ref<HTMLDivElement> }) {
  const [coach, setCoach] = useHorarioParam('coach');
  return (
    // `data-caritas`: se apagan con el aviso del lugar liberado junto a una clase abierta, de 1024 a 1199 (alumna.css); y
    // bajo «Gracias, Sofía. Ya puedes seguir.» y el «Listo» de la contraseña (`llegar`), sin tocarse ni alcanzarse con el teclado.
    <div ref={ref} data-caritas data-apaga-con-aviso="llegar" role="group" aria-label="Elegir coach" className={cn('hidden shrink-0 items-center pl-1.5 lg:flex', className)}>
      {coaches.map((c) => {
        const on = c.id === coach;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            aria-label={on ? `${c.short}: quitar el filtro` : c.short}
            title={c.short}
            onClick={() => setCoach(on ? null : c.id)}
            className={cn('relative -ml-1.5 rounded-full outline-none transition-transform duration-300 ease-(--a-ease) hover:z-[2] hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none', on && 'z-[1]')}
          >
            {/* La inicial en rem, como el círculo (revisión de Fable del bloque 14 B, punto 4): con la letra normal, 14 px. */}
            <CoachAvatar coach={c} size="xs" className={cn('text-[0.875rem]', on ? 'shadow-[0_0_0_2px_var(--background),0_0_0_4px_var(--ink)]' : 'shadow-[0_0_0_2px_var(--background)]')} />
          </button>
        );
      })}
    </div>
  );
}

/**
 * Celular: el botón «Coach» de la cabecera (las caritas y «Coach», como el Horario de WAqhy…) y, de él, un menú del
 * mismo color (`.co-w` y `.co-m` de mas-2c.css). Al elegir se cierra y la carita queda en la pastilla.
 */
export function CoachButton({ coaches, days, className }: { coaches: CoachView[]; days: DayView[]; className?: string }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const [open, setOpen] = useState(false);
  const pastilla = useRef<HTMLButtonElement>(null);
  const primero = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const elegida = coaches.find((c) => c.id === coach) ?? null;
  useEffect(() => {
    if (!open) return;
    primero.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      pastilla.current?.focus();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open]);
  const elegir = (id: string | null) => {
    setCoach(id);
    setOpen(false);
    pastilla.current?.focus();
  };
  return (
    // El `className` de quien lo usa (`lg:hidden`) va aquí, en el `span`, no en el botón. Se apaga solo bajo «Gracias, Sofía.
    // Ya puedes seguir.» y, en celular, el «Listo» de la contraseña (`llegar`, alumna.css), sin tocarse ni alcanzarse con el teclado.
    <span data-apaga-con-aviso="llegar" className={cn('relative inline-flex', className)}>
      <button
        ref={pastilla}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={elegida ? `Coach: ${elegida.short}. Cambiar` : 'Elegir coach'}
        // La pastilla mide 36 px como `.dato`; el `after` deja 44 px de alto para el dedo.
        className={cn('relative inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-2 pr-4 pl-2 text-sm leading-5 font-medium whitespace-nowrap outline-none after:absolute after:inset-x-0 after:-inset-y-1 focus-visible:ring-2 focus-visible:ring-ink', open && 'z-[31]')}
      >
        {/* Sin cuenta, a 360 «LÜMA · Coach · Entrar» pide 335 px y hay 320 (C8 entrar-15): bajo 340 px de cabecera
            (con 5 de holgura por la letra de cada teléfono) cede lo secundario, la segunda y la tercera carita (32 px). */}
        <span aria-hidden className="flex">
          {(elegida ? [elegida] : coaches.slice(0, 3)).map((c, i) => (
            <CoachAvatar key={c.id} coach={c} size="xs" className={cn('-my-0.5 size-6 text-[11px] shadow-[0_0_0_2px_var(--a-card)]', i > 0 && '-ml-2 @max-[340px]:hidden')} />
          ))}
        </span>
        {elegida ? elegida.short : 'Coach'}
        <ChevronDown aria-hidden className={cn('size-4 transition-transform duration-300 motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.8} />
      </button>
      {open ? (
        <>
          {/* Un velo sin color: tocar fuera cierra. */}
          <div aria-hidden className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <ul
            id={menuId}
            role="menu"
            aria-label="Ver las clases de"
            className="a-co-m absolute top-[calc(100%+8px)] right-0 z-[31] flex w-[252px] flex-col gap-0.5 rounded-[24px] bg-(--a-card) p-2 shadow-[0_16px_48px_rgb(44_44_44/0.2)]"
            onKeyDown={(e) => {
              // Tab sale del menú y lo cierra (sin preventDefault: el foco sigue su camino).
              if (e.key === 'Tab') {
                setOpen(false);
                return;
              }
              if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
              e.preventDefault();
              const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
              const i = items.indexOf(document.activeElement as HTMLButtonElement);
              const ir = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? (i + 1) % items.length : i < 0 ? items.length - 1 : (i - 1 + items.length) % items.length;
              items[ir]?.focus();
            }}
          >
            {[null, ...coaches].map((c, i) => {
              const on = (c?.id ?? null) === coach;
              const n = c ? cuantas(days, c.id) : 0;
              return (
                <li key={c?.id ?? 'todas'} role="none">
                  <button
                    ref={i === 0 ? primero : undefined}
                    type="button"
                    role="menuitemradio"
                    tabIndex={-1}
                    aria-checked={on}
                    onClick={() => elegir(c?.id ?? null)}
                    className={cn('flex min-h-12 w-full items-center gap-3 rounded-[16px] py-1.5 pr-3.5 pl-2 text-left outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ink', on && 'bg-background')}
                  >
                    {c ? (
                      <CoachAvatar coach={c} size="xs" className="size-9" />
                    ) : (
                      <span aria-hidden className={cn('grid size-9 place-items-center rounded-full', on ? 'bg-(--a-card)' : 'bg-background')}>
                        <Users className="size-[18px]" strokeWidth={1.6} />
                      </span>
                    )}
                    <b className="mr-auto font-medium">{c ? c.short : 'Todas'}</b>
                    {c ? <span className="text-sm text-(--a-txt2)">{`${n} ${n === 1 ? 'clase' : 'clases'}`}</span> : on ? <Check aria-hidden className="size-[18px]" strokeWidth={2} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </span>
  );
}

/** «Solo las clases de Mary Tere. Ver todas.» (`.pc-viendo`). */
export function CoachViendo({ coaches }: { coaches: CoachView[] }) {
  const [coach, setCoach] = useHorarioParam('coach');
  const elegida = coaches.find((c) => c.id === coach);
  // La región queda siempre montada y solo cambia su contenido: así el lector de pantalla anuncia el cambio.
  return (
    <p role="status" className={elegida ? '-my-2 hidden flex-wrap items-center gap-2 text-sm text-(--a-txt2) lg:flex' : 'sr-only'}>
      {elegida ? (
        <>
          <Users aria-hidden className="size-4 text-ink" strokeWidth={1.6} />
          <span>
            Solo las clases de <b className="font-medium text-ink">{elegida.short}</b>.
          </span>
          <ATextLink onClick={() => setCoach(null)} className="ml-1 text-sm">
            Ver todas
          </ATextLink>
        </>
      ) : null}
    </p>
  );
}
