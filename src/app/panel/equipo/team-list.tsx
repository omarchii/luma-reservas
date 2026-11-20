'use client';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, ChevronRight, GripVertical, Info, Move, Plus } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DESKTOP_MQ } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { AddMemberSheet } from './add-member-sheet';
import { DesktopRequests, Film, PhoneRequests, type TeamRequest } from './team-aside';
import { useTeamOrder, type TeamItem as Item, SLIDE, type TeamOrder as Order } from './use-team-order';

type Dir = -1 | 1;

const upId = (id: string) => `subir-${id}`;
const downId = (id: string) => `bajar-${id}`;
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
  // El modo "Cambiar el orden" es del celular: al pasar a computadora (girar la tableta, agrandar la
  // ventana) se sale de él, para que no quede escondido y activo.
  useEffect(() => {
    const wide = window.matchMedia(DESKTOP_MQ);
    const onChange = () => {
      if (wide.matches) setOrdering(false);
    };
    wide.addEventListener('change', onChange);
    return () => wide.removeEventListener('change', onChange);
  }, []);
  const n = initial.length;
  const canOrder = canEdit && n > 1;
  const lead =
    n === 0 ? 'Las coaches y fundadoras que salen en tu página.' : n === 1 ? '1 persona en tu página.' : `${n} personas, en el orden en que salen en tu página.`;

  return (
    <MotionConfig reducedMotion="user">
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

          <aside className="flex min-w-0 flex-col gap-6" aria-label={requests?.length ? 'Solicitudes y vista previa' : undefined}>
            {requests && <DesktopRequests requests={requests} />}
            {n > 0 && <Film items={order.items} moves={order.moves} />}
          </aside>
        </div>

        {canEdit && <AddMemberSheet open={adding} onOpenChange={setAdding} />}
      </div>
    </MotionConfig>
  );
}

// ---------------------------------------------------------------------------------------------------
// Lista que se puede reordenar.

function SortableList({ order, ordering }: { order: Order; ordering: boolean }) {
  const { items, announce, move, listRef, moves } = order;
  const dndId = useId(); // ids iguales en servidor y navegador (evita error de hidratación)
  // Mientras se arrastra (y un momento después, lo que tarda dnd-kit en asentar la fila) las filas no se
  // animan con Motion: dnd-kit ya las mueve y se animarían dos veces.
  const [dragging, setDragging] = useState(false);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const startDrag = () => {
    clearTimeout(settle.current);
    setDragging(true);
  };
  const endDrag = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => setDragging(false), 300);
  };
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
    endDrag();
    if (!over || active.id === over.id) return;
    const moved = items[placeOf(active.id) - 1];
    // La lista ya se animó al arrastrar: solo la tira se desliza.
    move(arrayMove(items, placeOf(active.id) - 1, placeOf(over.id) - 1), moved);
  }

  function step(index: number, dir: Dir) {
    const to = index + dir;
    if (to < 0 || to >= items.length) return;
    const moved = items[index];
    clearTimeout(settle.current);
    setDragging(false);
    // El aviso de deshacer ("Moviste a … al lugar …") ya lo anuncia: no se repite aquí.
    move(arrayMove(items, index, to), moved);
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
        onDragStart={startDrag}
        onDragEnd={onDragEnd}
        onDragCancel={endDrag}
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
              <SortableRow key={item.id} item={item} index={index} total={items.length} ordering={ordering} dragging={dragging} moves={moves} onStep={step} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

const rowClass = 'relative rounded-[14px] border-t border-border bg-surface first:border-t-transparent';

function SortableRow({ item, index, total, ordering, dragging, moves, onStep }: { item: Item; index: number; total: number; ordering: boolean; dragging: boolean; moves: number; onStep: (i: number, d: Dir) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    attributes: { roleDescription: 'persona que se puede mover' },
  });
  // Celular: asa y flechas solo en el modo "Cambiar el orden"; ahí la ficha no se abre por accidente.
  const tools = ordering ? 'flex' : 'hidden lg:flex';
  return (
    <motion.li
      ref={setNodeRef}
      data-k={item.id}
      layout={dragging ? false : 'position'}
      layoutDependency={moves}
      transition={SLIDE}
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
    </motion.li>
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
