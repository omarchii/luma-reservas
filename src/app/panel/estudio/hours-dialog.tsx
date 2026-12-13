'use client';

import { Popover } from '@base-ui/react/popover';
import { Check, ChevronRight, Copy, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { Notice } from '@/components/kit/notice';
import { Sheet } from '@/components/kit/sheet';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { laOLas } from '@/lib/dates';
import { DAYS, DAYS_SHORT, DEFAULT_TURNOS, addTurno, dayNames, daysLike, minutesOf, panelTime, sameTurnos, timeOptions, type Semana, type Turno } from '@/lib/settings/hours';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  week: Semana;
  onChange: (week: Semana) => void;
  /** Algo del horario de antes que no se pudo leer. */
  note: string | null;
  saving: boolean;
  error: string | null;
  /** Sube en cada choque con otra persona; 0 = sin choque. */
  conflict: number;
  onSave: () => void;
  onForce: () => void;
  onReload: () => void;
  onClose: () => void;
  finalFocus: React.RefObject<HTMLElement | null>;
};

/** La pregunta chica: sale bajo el día que se cambió y solo se abre si la tocan. */
type Ask = { day: number; open: boolean; days: number[] };
type Copied = { day: number; days: number[]; before: Semana };

const copyWeek = (w: Semana): Semana => w.map((t) => t.map(([a, b]): Turno => [a, b]));
const dayId = (day: number) => `horario-dia-${day}`;

/**
 * El horario día por día. En computadora es una ventana al centro de 940 con las horas a la vista; en tableta, ventana de
 * 560, y en el celular sube desde abajo: en los dos cada día se abre al tocarlo.
 */
export function HoursDialog(props: Props) {
  const { open, saving, onSave, onClose, finalFocus } = props;
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o && !saving) onClose();
      }}
      title="Horario del estudio"
      finalFocus={finalFocus}
      // 940 en computadora; en tableta (600 a 1023), ventana de 560, el tope de la Sheet (ELECCIONES-P10, «Las demás de Tu
      // página»). Sin ✕: trae «Cancelar» (D-67).
      className="ventana:w-[min(35rem,calc(100vw-2.5rem))] lg:w-[min(58.75rem,calc(100vw-2.5rem))] lg:overflow-hidden"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" onClick={onSave} loading={saving}>
            Guardar horario
          </Button>
        </>
      }
    >
      {/* Se monta con la ventana: la pregunta y el día abierto empiezan de cero cada vez. */}
      <Days {...props} />
    </Sheet>
  );
}

function Days({ week, onChange, note, saving, error, conflict, onForce, onReload }: Props) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [copied, setCopied] = useState<Copied | null>(null);
  const [openDay, setOpenDay] = useState<number | null>(null);
  // Las horas que tenía un día antes de cerrarlo, para devolverlas al volver a abrirlo.
  const closed = useRef<Record<number, Turno[]>>({});
  const root = useRef<HTMLDivElement>(null);
  const [focusOn, setFocusOn] = useState<{ selector: string } | null>(null);
  useEffect(() => {
    const el = focusOn && root.current?.querySelector<HTMLElement>(focusOn.selector);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }, [focusOn]);

  function change(day: number, turnos: Turno[]) {
    if (sameTurnos(week[day], turnos)) return;
    setAsk({ day, open: false, days: daysLike(week, day, week[day]) });
    setCopied(null);
    onChange(week.map((t, d) => (d === day ? turnos : t)));
  }

  function toggle(day: number, on: boolean) {
    if (!on) closed.current[day] = week[day];
    setOpenDay(on ? day : null);
    change(day, on ? (closed.current[day] ?? week.find((t) => t.length) ?? DEFAULT_TURNOS) : []);
  }

  function copy() {
    if (!ask || ask.days.length === 0) return;
    setCopied({ day: ask.day, days: ask.days, before: copyWeek(week) });
    onChange(week.map((t, d) => (ask.days.includes(d) ? copyWeek([week[ask.day]])[0] : t)));
    setAsk(null);
    setFocusOn({ selector: '[data-deshacer]' });
  }

  function undoCopy() {
    if (!copied) return;
    onChange(copied.before);
    setFocusOn({ selector: `#${dayId(copied.day)} [role=switch]` });
    setCopied(null);
  }

  function dismiss() {
    if (ask) setFocusOn({ selector: `#${dayId(ask.day)} [role=switch]` });
    setAsk(null);
  }

  return (
    <div ref={root} className="flex flex-col">
      {conflict > 0 && (
        <div className="pb-3">
          <ConflictNotice key={conflict} busy={saving} onReload={onReload} onForce={onForce} />
        </div>
      )}
      {note && (
        <div className="pb-3">
          <Notice tone="warn">{note}</Notice>
        </div>
      )}
      {DAYS.map((name, day) => {
        const turnos = week[day] ?? [];
        const isOpen = openDay === day;
        return (
          <div key={name} id={dayId(day)} role="group" aria-label={name} className="border-t border-line first:border-t-0">
            <div className="grid min-h-[68px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2 lg:min-h-[60px] lg:grid-cols-[104px_auto_minmax(0,1fr)] lg:gap-x-4 lg:py-1.5">
              <p className="hidden font-medium lg:block">{name}</p>
              {/* Celular: el renglón dice sus horas y se abre al tocarlo. */}
              <button
                type="button"
                className="flex min-h-13 min-w-0 items-center justify-between gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-(--em) lg:hidden"
                aria-expanded={turnos.length ? isOpen : undefined}
                disabled={turnos.length === 0}
                onClick={() => setOpenDay(isOpen ? null : day)}
              >
                <span className="min-w-0">
                  <span className="block font-medium">{name}</span>
                  {!isOpen && (
                    <span className="block text-base leading-snug text-muted-foreground tabular-nums">
                      {turnos.length
                        ? turnos.map(([a, b]) => (
                            <span key={a} className="block">
                              {panelTime(a)} a {panelTime(b)}
                            </span>
                          ))
                        : 'Cerrado'}
                    </span>
                  )}
                </span>
                {turnos.length > 0 && <ChevronRight aria-hidden className={cn('size-5 shrink-0 text-muted-foreground transition-transform duration-(--t-fast) motion-reduce:transition-none', isOpen && 'rotate-90')} />}
              </button>
              <Switch className="lg:col-start-2" aria-label={`${name}, abierto`} checked={turnos.length > 0} disabled={saving} onCheckedChange={(on) => toggle(day, on)} />
              <div className={cn('col-span-2 lg:col-span-1 lg:col-start-3 lg:block', !isOpen && 'hidden')}>
                {turnos.length ? (
                  <Turnos day={day} turnos={turnos} disabled={saving} onChange={(t) => change(day, t)} />
                ) : (
                  <p className="hidden text-muted-foreground lg:block">Cerrado</p>
                )}
              </div>
            </div>
            <div role="status" className="lg:pl-[192px]">
              {ask?.day === day && !ask.open && (
                <div className="mb-2 inline-flex items-center rounded-full bg-accent text-accent-foreground motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full pr-1 pl-4 font-medium underline decoration-dotted decoration-1 underline-offset-4 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-(--em)"
                    onClick={() => {
                      setAsk({ ...ask, open: true });
                      setFocusOn({ selector: '[data-dia]:not(:disabled)' });
                    }}
                  >
                    <Copy aria-hidden className="size-4" /> ¿Igual en otros días?
                  </button>
                  <button type="button" aria-label="Quitar la pregunta" className="grid size-11 place-items-center rounded-full outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-(--em)" onClick={dismiss}>
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
              )}
              {copied?.day === day && (
                <div className="mb-2 inline-flex max-w-full flex-wrap items-center gap-x-2 rounded-[22px] bg-ok-soft pr-2 pl-4 text-ok motion-safe:animate-in motion-safe:fade-in-0">
                  <span className="flex items-baseline gap-2 py-2">
                    <Check aria-hidden className="size-4 shrink-0 translate-y-0.5" />
                    <span>Quedó igual en {dayNames(copied.days)}</span>
                  </span>
                  <button type="button" data-deshacer="" className="min-h-11 rounded-full px-2 font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-(--em)" onClick={undoCopy}>
                    Deshacer
                  </button>
                </div>
              )}
            </div>
            {ask?.day === day && ask.open && (
              <div role="group" aria-label={`Copiar las horas del ${name}`} className="relative mb-2 flex flex-wrap items-center gap-3 rounded-[18px] bg-accent p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 lg:ml-[192px]">
                <p className="w-full pr-11">
                  Las mismas horas del <b className="font-semibold">{name}</b> en:
                </p>
                <button type="button" aria-label="Quitar la pregunta" className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--em)" onClick={dismiss}>
                  <X aria-hidden className="size-4" />
                </button>
                <div className="flex min-w-0 flex-[1_1_300px] gap-1">
                  {DAYS_SHORT.map((short, d) => {
                    const on = ask.days.includes(d);
                    return (
                      <button
                        key={short}
                        type="button"
                        data-dia={d}
                        aria-label={DAYS[d]}
                        aria-pressed={on}
                        disabled={d === day}
                        onClick={() => setAsk({ ...ask, days: on ? ask.days.filter((x) => x !== d) : [...ask.days, d].sort((a, b) => a - b) })}
                        className={cn(
                          'min-h-12 max-w-15 min-w-0 flex-1 rounded-t-[24px] rounded-b-[10px] text-[15px] font-medium outline-none transition-colors duration-(--t-fast) focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-accent disabled:opacity-40 motion-reduce:transition-none',
                          on ? 'bg-[var(--em)] text-background' : 'bg-surface text-ink not-disabled:hover:shadow-[inset_0_0_0_1.5px_var(--em)]',
                        )}
                      >
                        {short}
                      </button>
                    );
                  })}
                </div>
                <Button type="button" className="w-full sm:w-auto" disabled={ask.days.length === 0} onClick={copy}>
                  <Copy aria-hidden /> Copiar
                </Button>
              </div>
            )}
          </div>
        );
      })}
      {/* El error en tierra (duda 14, 4.5): la pieza del kit, que se mece una vez; nunca `text-err` junto a campos tierra. */}
      <div role="alert">
        {error && (
          <Notice tone="err" className="pt-3">
            {error}
          </Notice>
        )}
      </div>
    </div>
  );
}

function Turnos({ day, turnos, disabled, onChange }: { day: number; turnos: Turno[]; disabled: boolean; onChange: (t: Turno[]) => void }) {
  const more = addTurno(turnos);
  const set = (i: number, side: 0 | 1, time: string) => onChange(turnos.map((t, j): Turno => (j !== i ? t : side === 0 ? [time, t[1]] : [t[0], time])));
  return (
    <div className="flex flex-wrap items-center gap-2 pb-1 lg:pb-0">
      {turnos.map((t, i) => (
        <span key={i} className="inline-flex min-h-12 items-center rounded-full px-1 shadow-[inset_0_0_0_1px_var(--line)]">
          <TimePick label={`${DAYS[day]}, abre`} value={t[0]} options={timeOptions(turnos, i, 0)} disabled={disabled} onPick={(v) => set(i, 0, v)} />
          <span aria-hidden>a</span>
          <TimePick label={`${DAYS[day]}, cierra`} value={t[1]} options={timeOptions(turnos, i, 1)} disabled={disabled} onPick={(v) => set(i, 1, v)} />
          {turnos.length > 1 && (
            <button
              type="button"
              aria-label={`Quitar de ${panelTime(t[0])} a ${panelTime(t[1])}`}
              disabled={disabled}
              onClick={() => onChange(turnos.filter((_, j) => j !== i))}
              className="grid size-10 place-items-center rounded-full text-muted-foreground outline-none hover:bg-err-soft hover:text-err focus-visible:ring-2 focus-visible:ring-(--em)"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </span>
      ))}
      {more && (
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(more)}>
          <Plus aria-hidden /> Turno
        </Button>
      )}
    </div>
  );
}

/** Una hora: abre una cuadrícula de medias horas (junto a la hora en computadora, desde abajo en el celular). */
function TimePick({ label, value, options, disabled, onPick }: { label: string; value: string; options: string[]; disabled: boolean; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = useRef<HTMLButtonElement>(null);
  const blocks = [
    { title: 'Mañana', times: options.filter((t) => minutesOf(t) < 720) },
    { title: 'Tarde y noche', times: options.filter((t) => minutesOf(t) >= 720) },
  ].filter((b) => b.times.length > 0);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        disabled={disabled}
        aria-label={`${label} a ${laOLas(value)} ${panelTime(value)}`}
        className="min-h-10 rounded-full px-2.5 font-medium whitespace-nowrap tabular-nums outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-(--em) aria-expanded:bg-accent aria-expanded:text-accent-foreground"
      >
        {panelTime(value)}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Backdrop className="fixed inset-0 z-[59] bg-[rgba(24,18,12,.28)] transition-opacity duration-(--t-fast) data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
        {/* Celular: hoja de abajo. Tableta (600 a 1023): ventana al centro como las demás (`VENTANA` de kit/sheet.tsx: 460,
            radio 24, relleno 32/32/28, entra subiendo 24 px en 250 ms y sale bajando 12 en 200), decidido por el usuario el
            2026-12-11. Computadora: junto a la hora que se toca. */}
        <Popover.Positioner sideOffset={8} collisionPadding={12} className="z-[60] max-lg:fixed! max-lg:w-full! max-lg:transform-none! max-ventana:inset-x-0! max-ventana:top-auto! max-ventana:bottom-0! ventana:max-lg:pointer-events-none ventana:max-lg:inset-0! ventana:max-lg:flex ventana:max-lg:h-full! ventana:max-lg:items-center ventana:max-lg:justify-center">
          <Popover.Popup
            initialFocus={current}
            className="max-h-[min(360px,var(--available-height))] overflow-y-auto overscroll-contain rounded-[20px] bg-surface p-4 shadow-lift outline-none transition-[opacity,translate] duration-(--t-fast) data-ending-style:opacity-0 data-starting-style:translate-y-1 data-starting-style:opacity-0 motion-reduce:transition-none max-ventana:max-h-[70dvh] max-ventana:rounded-b-none max-ventana:px-5 max-ventana:pb-[calc(20px+env(safe-area-inset-bottom))] ventana:max-lg:pointer-events-auto ventana:max-lg:max-h-[86dvh] ventana:max-lg:w-[min(28.75rem,calc(100vw-2.5rem))] ventana:max-lg:rounded-[1.5rem] ventana:max-lg:bg-background ventana:max-lg:px-8 ventana:max-lg:pt-8 ventana:max-lg:pb-7 ventana:max-lg:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)] ventana:max-lg:duration-[250ms] ventana:max-lg:ease-[cubic-bezier(.2,.7,.2,1)] ventana:max-lg:data-starting-style:translate-y-6 ventana:max-lg:data-ending-style:translate-y-3 ventana:max-lg:data-ending-style:duration-200 ventana:max-lg:data-ending-style:ease-in lg:w-[320px] lg:shadow-[0_0_0_1px_var(--line),0_24px_48px_-20px_rgba(70,48,24,.34)]"
          >
            <Popover.Title className="mb-2 font-heading text-[20px] lg:sr-only">{label}</Popover.Title>
            {blocks.map((b) => (
              <div key={b.title} role="group" aria-label={b.title} className="mb-3 last:mb-0">
                <p aria-hidden className="mb-2 text-sm font-medium tracking-[.14em] text-muted-foreground uppercase">
                  {b.title}
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {b.times.map((t) => (
                    <button
                      key={t}
                      ref={t === value ? current : undefined}
                      type="button"
                      aria-label={panelTime(t)}
                      aria-pressed={t === value}
                      onClick={() => {
                        setOpen(false);
                        onPick(t);
                      }}
                      className={cn(
                        'min-h-11 rounded-[12px] font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
                        t === value ? 'bg-[var(--em)] text-background' : 'bg-hueso hover:bg-accent hover:text-accent-foreground',
                      )}
                    >
                      {panelTime(t).replace(/\s.*$/, '')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
