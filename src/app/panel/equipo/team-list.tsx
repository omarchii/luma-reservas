'use client';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, ChevronRight, GripVertical, Info, Move, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { toast } from 'sonner';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Pill } from '@/components/kit/pill';
import { showUndo } from '@/components/kit/undo-toast';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHead } from '@/components/kit/page-head';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { reorderTeamAction } from './actions';
import { AddMemberSheet } from './add-member-sheet';

type Item = { id: string; name: string; role: string; certification: string; visible: boolean; photoUrl: string | null };
type TeamRequest = { id: string; name: string; title: string; when: string; photoUrl: string | null };
type Dir = -1 | 1;

const upId = (id: string) => `subir-${id}`;
const downId = (id: string) => `bajar-${id}`;
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const LIST_LABEL = 'Orden en tu página';

/**
 * Pantalla Equipo: la lista en el orden de la página (con asa, flechas y deshacer), la solicitud abierta
 * y la tira "Así salen en tu página", que se reacomoda en vivo. En el celular la lista va limpia y el
 * orden se cambia en un modo aparte ("Cambiar el orden" / "Listo").
 */
export function TeamScreen({ initial, canEdit, requests, note }: { initial: Item[]; canEdit: boolean; requests: TeamRequest[] | null; note?: ReactNode }) {
  const order = useTeamOrder(initial);
  const [ordering, setOrdering] = useState(false);
  const [adding, setAdding] = useState(false);
  const n = initial.length;
  const canOrder = canEdit && n > 1;
  const lead =
    n === 0 ? 'Las coaches y fundadoras que salen en tu página.' : n === 1 ? '1 persona en tu página.' : `${n} personas, en el orden en que salen en tu página.`;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:gap-8">
      <PageHead
        eyebrow="Tu página"
        title="Tu"
        highlight="equipo"
        description={lead}
        actions={
          canEdit ? (
            <>
              {canOrder && (
                <Button type="button" variant={ordering ? 'default' : 'secondary'} className={cn('lg:hidden', !ordering && 'border-transparent bg-tint')} onClick={() => setOrdering((o) => !o)}>
                  <Move className="size-4" aria-hidden />
                  {ordering ? 'Listo' : 'Cambiar el orden'}
                </Button>
              )}
              {/* Celular: pantalla completa. Computadora: una hoja sin salir de la lista. */}
              {!ordering && (
                <Link href="/panel/equipo/nueva" className={cn(buttonVariants(), 'lg:hidden')}>
                  <Plus className="size-4" aria-hidden /> Agregar al equipo
                </Link>
              )}
              <Button type="button" className="max-lg:hidden" onClick={() => setAdding(true)}>
                <Plus className="size-4" aria-hidden /> Agregar al equipo
              </Button>
            </>
          ) : null
        }
      />
      {note}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          {requests && requests.length > 0 && <PhoneRequests requests={requests} />}
          {n === 0 ? (
            <Card className="px-6">
              <p className="text-muted-foreground">
                {canEdit ? 'Todavía no hay nadie en el equipo. Usa «Agregar al equipo» para empezar.' : 'Todavía no hay nadie en el equipo.'}
              </p>
            </Card>
          ) : canEdit ? (
            <SortableList order={order} ordering={ordering} />
          ) : (
            <ReadOnlyList items={order.items} />
          )}
          {canOrder && (
            <p className="flex items-start gap-2 text-base text-muted-foreground max-lg:hidden">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              Arrastra del asa o usa las flechas. Con el teclado, enfoca el asa, presiona espacio y muévela con ↑ o ↓. Se guarda al momento.
            </p>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6" aria-label="Solicitudes y vista previa">
          {requests && <DesktopRequests requests={requests} />}
          {n > 0 && <Film items={order.items} filmRef={order.filmRef} />}
        </aside>
      </div>

      {canEdit && <AddMemberSheet open={adding} onOpenChange={setAdding} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// Orden: lo que se ve, lo que se guarda y el deshacer.

type Order = ReturnType<typeof useTeamOrder>;

function useTeamOrder(initial: Item[]) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState('');
  const listFlip = useFlip<HTMLUListElement>(items);
  const filmFlip = useFlip<HTMLDivElement>(items);

  // Lo que manda el servidor (al guardar o al recargar) reemplaza la lista, salvo mientras se guarda.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    if (!saving) setItems(initial);
  }

  const latest = useRef(items); // el orden en pantalla, para leerlo cuando le toque guardar
  const saved = useRef(initial.map((i) => i.id)); // el último orden que el servidor tiene
  const chain = useRef<Promise<unknown>>(Promise.resolve()); // los guardados, uno detrás de otro
  const jobs = useRef(0);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => {
    saved.current = initial.map((i) => i.id);
  }, [initial]);

  function show(next: Item[], flipList: boolean) {
    if (flipList) listFlip.capture();
    filmFlip.capture();
    latest.current = next;
    setItems(next);
  }

  function fail(message: string, quiet: boolean) {
    if (!quiet) toast.error(message);
    setAnnounce(message);
    // Vuelve al último orden guardado y trae del servidor la lista de ahora (por si alguien más la cambió).
    const byId = new Map(latest.current.map((i) => [i.id, i]));
    show(
      saved.current.map((id) => byId.get(id)).filter((i): i is Item => !!i),
      true,
    );
    router.refresh();
  }

  /**
   * Guarda el orden en pantalla. Si se mueve a alguien mientras otro guardado va en camino, este espera
   * su turno y manda el orden de ese momento: nunca van dos a la vez ni llega uno viejo después.
   * `quiet`: el error lo muestra quien llama (el aviso de deshacer).
   */
  function save(quiet = false): Promise<ActionResult<void>> {
    jobs.current += 1;
    setSaving(true);
    const run = chain.current
      .then(async (): Promise<ActionResult<void>> => {
        const ids = latest.current.map((i) => i.id);
        if (sameIds(ids, saved.current)) return { ok: true, data: undefined };
        try {
          const r = await reorderTeamAction(ids);
          if (!r.ok) {
            fail(r.message, quiet);
            return r;
          }
          saved.current = ids;
          return r;
        } catch {
          fail(NETWORK_ERROR, quiet);
          return { ok: false, message: NETWORK_ERROR };
        }
      })
      .finally(() => {
        jobs.current -= 1;
        if (jobs.current === 0) setSaving(false);
      });
    chain.current = run;
    return run;
  }

  /** Deja el orden como estaba antes de un movimiento (aunque después haya habido otros). */
  function restore(ids: string[]): Promise<ActionResult<void>> {
    const byId = new Map(latest.current.map((i) => [i.id, i]));
    const back = ids.map((id) => byId.get(id)).filter((i): i is Item => !!i);
    if (back.length !== latest.current.length) {
      router.refresh();
      return Promise.resolve({ ok: false, message: 'La lista cambió mientras tanto. Acomódala otra vez con las flechas.' });
    }
    show(back, true);
    setAnnounce('Regresaste el orden a como estaba.');
    return save(true);
  }

  function move(next: Item[], moved: Item, flipList: boolean) {
    const before = latest.current.map((i) => i.id);
    show(next, flipList);
    void save();
    const place = next.findIndex((i) => i.id === moved.id) + 1;
    showUndo(`Moviste a ${moved.name} al lugar ${place}.`, () => restore(before));
    // El renglón que se movió destella un momento.
    requestAnimationFrame(() => {
      const row = listFlip.ref.current?.querySelector<HTMLElement>(`[data-k="${moved.id}"]`);
      if (!row) return;
      row.classList.remove('flash');
      void row.offsetWidth;
      row.classList.add('flash');
    });
  }

  return { items, announce, setAnnounce, move, listRef: listFlip.ref, filmRef: filmFlip.ref };
}

/**
 * FLIP a mano: `capture()` anota dónde está cada hijo con data-k justo antes de cambiar el orden; al
 * pintarse el orden nuevo, cada uno sale de su lugar anterior y se desliza al nuevo. Con "Reducir
 * movimiento" solo cambia de lugar.
 */
function useFlip<T extends HTMLElement>(trigger: unknown) {
  const ref = useRef<T>(null);
  const first = useRef<Map<string, { x: number; y: number }> | null>(null);
  const capture = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    first.current = new Map(rows(el).map((n) => [n.dataset.k!, { x: n.offsetLeft, y: n.offsetTop }]));
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    const before = first.current;
    first.current = null;
    if (!el || !before || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--e-spring').trim() || 'ease-out';
    for (const n of rows(el)) {
      const a = before.get(n.dataset.k!);
      if (!a) continue;
      const dx = a.x - n.offsetLeft;
      const dy = a.y - n.offsetTop;
      if (dx || dy) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 520, easing });
    }
  }, [trigger]);
  return { ref, capture };
}

const rows = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-k]'));

// ---------------------------------------------------------------------------------------------------
// Lista que se puede reordenar.

function SortableList({ order, ordering }: { order: Order; ordering: boolean }) {
  const { items, announce, setAnnounce, move, listRef } = order;
  const dndId = useId(); // ids iguales en servidor y navegador (evita error de hidratación)
  // Después de mover con flechas, el foco sigue a la persona movida (se aplica ya pintada la lista nueva).
  const [focusAfter, setFocusAfter] = useState<{ id: string; dir: Dir } | null>(null);

  useEffect(() => {
    if (!focusAfter) return;
    const { id, dir } = focusAfter;
    const same = document.getElementById(dir === -1 ? upId(id) : downId(id)) as HTMLButtonElement | null;
    // En la orilla esa flecha queda apagada: el foco pasa a la otra.
    const target = same && !same.disabled ? same : (document.getElementById(dir === -1 ? downId(id) : upId(id)) as HTMLButtonElement | null);
    target?.focus();
  }, [focusAfter]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const nameOf = (id: UniqueIdentifier) => items.find((i) => i.id === id)?.name ?? '';
  const placeOf = (id: UniqueIdentifier) => items.findIndex((i) => i.id === id) + 1;

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const moved = items[placeOf(active.id) - 1];
    // La lista ya se animó al arrastrar: solo la tira se desliza.
    move(arrayMove(items, placeOf(active.id) - 1, placeOf(over.id) - 1), moved, false);
  }

  function step(index: number, dir: Dir) {
    const to = index + dir;
    if (to < 0 || to >= items.length) return;
    const moved = items[index];
    move(arrayMove(items, index, to), moved, true);
    setAnnounce(`${moved.name} ahora está en el lugar ${to + 1} de ${items.length}.`);
    setFocusAfter({ id: moved.id, dir });
  }

  return (
    <section aria-label={LIST_LABEL} className="rounded-lg bg-surface px-2 py-2 shadow-[0_0_0_1px_var(--line)] lg:px-3">
      <p role="status" className="sr-only">
        {announce}
      </p>
      {ordering && <p className="px-3 pt-2 pb-3 text-base text-muted-foreground lg:hidden">Usa las flechas o arrastra del asa. Se guarda al momento.</p>}
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        // Los anuncios leen `items` tal como estaba antes de soltar (la lista se reordena en onDragEnd):
        // por eso placeOf(over.id) es el lugar nuevo de la persona que se mueve.
        accessibility={{
          screenReaderInstructions: { draggable: 'Para mover a una persona, pulsa espacio, usa las flechas y pulsa espacio otra vez para dejarla. Escape cancela.' },
          announcements: {
            onDragStart: ({ active }) => `Tomaste a ${nameOf(active.id)}, en el lugar ${placeOf(active.id)} de ${items.length}.`,
            onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} va al lugar ${placeOf(over.id)}.` : `${nameOf(active.id)} está fuera de la lista.`),
            onDragEnd: ({ active, over }) => (over ? `Dejaste a ${nameOf(active.id)} en el lugar ${placeOf(over.id)} de ${items.length}.` : `Soltaste a ${nameOf(active.id)}.`),
            onDragCancel: ({ active }) => `Cancelaste. ${nameOf(active.id)} volvió a su lugar.`,
          },
        }}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul ref={listRef} className="relative flex flex-col">
            {items.map((item, index) => (
              <SortableRow key={item.id} item={item} index={index} total={items.length} ordering={ordering} onStep={step} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

const rowClass = 'relative rounded-[14px] border-t border-border bg-surface first:border-t-transparent';

function SortableRow({ item, index, total, ordering, onStep }: { item: Item; index: number; total: number; ordering: boolean; onStep: (i: number, d: Dir) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    attributes: { roleDescription: 'persona que se puede mover' },
  });
  // Celular: asa y flechas solo en el modo "Cambiar el orden"; ahí la ficha no se abre por accidente.
  const tools = ordering ? 'flex' : 'hidden lg:flex';
  return (
    <li
      ref={setNodeRef}
      data-k={item.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(rowClass, isDragging && 'z-10 border-t-transparent shadow-[var(--shadow-lg),0_0_0_1.5px_var(--ink)]')}
    >
      <div className="flex min-h-[84px] items-center gap-1.5 pr-1 lg:pr-2 lg:pl-0.5">
        <button
          type="button"
          className={cn(
            tools,
            'size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-tint focus-visible:ring-2 focus-visible:ring-(--em) active:cursor-grabbing lg:size-11',
          )}
          {...attributes}
          {...listeners}
          aria-label={`Mover a ${item.name}`}
        >
          <GripVertical className="size-5" aria-hidden />
        </button>
        <span className="hidden w-6 shrink-0 text-center font-medium text-muted-foreground tabular-nums lg:block" aria-hidden>
          {index + 1}
        </span>
        <Who item={item} href={ordering ? undefined : `/panel/equipo/${item.id}`} className={cn(!ordering && 'max-lg:pl-2')} />
        {!item.visible && <Pill className="shrink-0">Oculta</Pill>}
        <span className={cn(tools, 'shrink-0')}>
          <Button id={upId(item.id)} type="button" variant="ghost" size="icon" className="text-ink" aria-label={`Subir a ${item.name}`} disabled={index === 0} onClick={() => onStep(index, -1)}>
            <ArrowUp className="size-5" aria-hidden />
          </Button>
          <Button id={downId(item.id)} type="button" variant="ghost" size="icon" className="text-ink" aria-label={`Bajar a ${item.name}`} disabled={index === total - 1} onClick={() => onStep(index, 1)}>
            <ArrowDown className="size-5" aria-hidden />
          </Button>
        </span>
        {!ordering && <GoLink item={item} />}
      </div>
    </li>
  );
}

/** Retrato, nombre y rol. Con `href` es el enlace a su ficha. */
function Who({ item, href, className }: { item: Item; href?: string; className?: string }) {
  const sub = [item.role, item.certification].filter((s) => s.trim()).join(' · ');
  const body = (
    <>
      {/* El retrato no se lee: sin foto diría "Sin foto" antes del nombre. */}
      <span aria-hidden>
        <ArchPortrait src={item.photoUrl} alt="" size="sm" />
      </span>
      <span className="min-w-0">
        {/* La coma va pegada al texto: el lector lee "Ana, Instructora" sin espacio antes de la coma. */}
        <span className="block leading-[1.3] font-medium break-words">
          {item.name}
          {sub && <span className="sr-only">,</span>}
        </span>
        {sub && <span className="block truncate leading-[1.35] text-muted-foreground">{sub}</span>}
      </span>
    </>
  );
  const cls = cn('flex min-w-0 flex-1 items-center gap-3.5 rounded-xl py-2.5', className);
  return href ? (
    <Link href={href} className={cn(cls, 'hover:[&_.font-medium]:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink')}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

function GoLink({ item }: { item: Item }) {
  return (
    <Link
      href={`/panel/equipo/${item.id}`}
      aria-label={`Abrir la ficha de ${item.name}`}
      className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-tint focus-visible:outline-2 focus-visible:outline-ink"
    >
      <ChevronRight className="size-5" aria-hidden />
    </Link>
  );
}

/** Para quien solo aprueba solicitudes: ve el equipo y su orden, sin poder cambiarlo. */
function ReadOnlyList({ items }: { items: Item[] }) {
  return (
    <section aria-label={LIST_LABEL} className="rounded-lg bg-surface px-2 py-2 shadow-[0_0_0_1px_var(--line)] lg:px-3">
      <ol className="flex flex-col">
        {items.map((item, index) => (
          <li key={item.id} className={rowClass}>
            <div className="flex min-h-[84px] items-center gap-1.5 pr-2 pl-2 lg:pl-0.5">
              <span className="hidden w-6 shrink-0 text-center font-medium text-muted-foreground tabular-nums lg:block" aria-hidden>
                {index + 1}
              </span>
              <Who item={item} />
              {!item.visible && <Pill className="shrink-0">Oculta</Pill>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------
// A la derecha: solicitudes y la tira de la página.

function DesktopRequests({ requests }: { requests: TeamRequest[] }) {
  return (
    <Card variant="raised" className="px-6 max-lg:hidden">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="rq-t" className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
          Por revisar
        </h2>
        {requests.length > 0 && <Badge variant="accent">{requests.length}</Badge>}
      </div>
      {requests.length === 0 ? (
        <p className="text-muted-foreground">No hay solicitudes. Cuando una coach pida cambiar su perfil, aparecerá aquí.</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <span aria-hidden>
                  <ArchPortrait src={r.photoUrl} alt="" className="w-[84px] rounded-[999px_999px_var(--r-m)_var(--r-m)]" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-xl leading-tight">{r.title}</h3>
                  <p className="mt-1 text-base text-muted-foreground">{r.when}</p>
                </div>
              </div>
              <Link href={`/panel/equipo/solicitudes/${r.id}`} aria-label={`Revisar: ${r.title}`} className={cn(buttonVariants(), 'w-full')}>
                Revisar
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function PhoneRequests({ requests }: { requests: TeamRequest[] }) {
  return (
    <ul className="flex flex-col gap-3 lg:hidden" aria-label="Por revisar">
      {requests.map((r) => (
        <li key={r.id}>
          <Link
            href={`/panel/equipo/solicitudes/${r.id}`}
            className="flex items-center gap-3.5 rounded-lg bg-surface p-4 shadow-[var(--shadow),0_0_0_1px_var(--line)] active:scale-[.99]"
          >
            <span aria-hidden className="size-12 shrink-0 overflow-hidden rounded-full bg-tint">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.photoUrl && <img src={r.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">Por revisar</span>
              <span className="font-medium">{r.title}</span>
              <span className="text-base text-muted-foreground">{r.when}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** La tira de la página (solo quienes salen), en el orden de la lista; se desliza al reordenar. */
function Film({ items, filmRef }: { items: Item[]; filmRef: RefObject<HTMLDivElement | null> }) {
  const shown = items.filter((i) => i.visible);
  return (
    <section aria-labelledby="fl-t">
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <h2 id="fl-t" className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
          Así salen en tu página
        </h2>
        <Pill tone="ok">
          <span className="size-2 rounded-full bg-current" aria-hidden />
          En vivo
        </Pill>
      </div>
      {shown.length === 0 ? (
        <p className="text-base text-muted-foreground">Nadie sale en tu página por ahora.</p>
      ) : (
        <>
          <div ref={filmRef} className="relative flex snap-x snap-proximity gap-2.5 overflow-x-auto px-1 pt-1 pb-3 [scrollbar-width:thin]" role="list">
            {shown.map((i) => (
              <figure key={i.id} data-k={i.id} role="listitem" className="relative aspect-[3/4] w-[92px] flex-none snap-start overflow-hidden rounded-[16px] bg-rose">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.photoUrl ? <img src={i.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" /> : <span className="block size-full bg-tint" />}
                <figcaption className="absolute inset-x-0 bottom-0 truncate bg-[linear-gradient(to_top,rgba(0,0,0,.78),transparent)] px-2 pt-[18px] pb-[7px] font-heading text-sm leading-[1.1] text-white">
                  {i.name}
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-2.5 text-base text-muted-foreground">Tus alumnas las ven de izquierda a derecha.</p>
        </>
      )}
    </section>
  );
}
