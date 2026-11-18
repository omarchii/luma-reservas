'use client';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { reorderTeamAction } from './actions';

type Item = { id: string; name: string; role: string; visible: boolean; photoUrl: string | null };
type Dir = -1 | 1;

const upId = (id: string) => `subir-${id}`;
const downId = (id: string) => `bajar-${id}`;

export function TeamList({ initial, canEdit }: { initial: Item[]; canEdit: boolean }) {
  if (initial.length === 0) {
    return (
      <section aria-labelledby="orden" className="flex flex-col gap-3">
        <h2 id="orden" className="font-heading text-2xl">
          Orden en tu página
        </h2>
        <p className="text-muted-foreground">
          {canEdit ? 'Todavía no hay nadie en el equipo. Usa «Agregar al equipo» para empezar.' : 'Todavía no hay nadie en el equipo.'}
        </p>
      </section>
    );
  }
  if (!canEdit) return <ReadOnlyList items={initial} />;
  return <SortableList initial={initial} />;
}

function SortableList({ initial }: { initial: Item[] }) {
  const router = useRouter();
  const dndId = useId(); // ids iguales en servidor y navegador (evita error de hidratación)
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState('');
  // Después de mover con flechas, el foco sigue a la persona movida (se aplica ya pintada la lista nueva).
  const [focusAfter, setFocusAfter] = useState<{ id: string; dir: Dir } | null>(null);

  // Lo que manda el servidor (al guardar o al recargar) reemplaza la lista, salvo mientras se guarda.
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    if (!saving) setItems(initial);
  }

  const latest = useRef(items); // el orden en pantalla, para leerlo después de esperar al servidor
  const saved = useRef(initial.map((i) => i.id)); // el último orden que el servidor tiene
  const inFlight = useRef(false);
  const queued = useRef(false);
  useEffect(() => {
    latest.current = items;
  }, [items]);
  useEffect(() => {
    saved.current = initial.map((i) => i.id);
  }, [initial]);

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

  function fail(message: string) {
    toast.error(message);
    setAnnounce(message);
    // Vuelve al último orden guardado y trae del servidor la lista de ahora (por si alguien más la cambió).
    const byId = new Map(latest.current.map((i) => [i.id, i]));
    const back = saved.current.map((id) => byId.get(id)).filter((i): i is Item => !!i);
    latest.current = back;
    setItems(back);
    router.refresh();
  }

  /** Guarda el orden en pantalla. Si la persona mueve a alguien mientras se guarda, se guarda otra vez al terminar. */
  async function flush() {
    if (inFlight.current) {
      queued.current = true;
      return;
    }
    inFlight.current = true;
    setSaving(true);
    try {
      do {
        queued.current = false;
        const ids = latest.current.map((i) => i.id);
        const r = await reorderTeamAction(ids);
        if (!r.ok) {
          fail(r.message);
          return;
        }
        saved.current = ids;
      } while (queued.current);
      toast.success('Orden guardado');
    } catch {
      fail(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      queued.current = false;
      setSaving(false);
    }
  }

  function apply(next: Item[]) {
    latest.current = next;
    setItems(next);
    void flush();
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    apply(arrayMove(items, placeOf(active.id) - 1, placeOf(over.id) - 1));
  }

  function step(index: number, dir: Dir) {
    const to = index + dir;
    if (to < 0 || to >= items.length) return;
    const moved = items[index];
    apply(arrayMove(items, index, to));
    setAnnounce(`${moved.name} ahora está en el lugar ${to + 1} de ${items.length}.`);
    setFocusAfter({ id: moved.id, dir });
  }

  return (
    <section aria-labelledby="orden" className="flex flex-col gap-3">
      <h2 id="orden" className="font-heading text-2xl">
        Orden en tu página
      </h2>
      <p className="text-muted-foreground">
        Arrastra a cada persona desde el ícono de la izquierda, o usa las flechas para subirla o bajarla. Se guarda al momento.
      </p>
      <p role="status" className="sr-only">
        {announce}
      </p>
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
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {items.map((item, index) => (
              <SortableRow key={item.id} item={item} index={index} total={items.length} onStep={step} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function SortableRow({ item, index, total, onStep }: { item: Item; index: number; total: number; onStep: (i: number, d: Dir) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    attributes: { roleDescription: 'persona que se puede mover' },
  });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? 'relative z-10 bg-muted shadow-lg' : 'bg-card'}>
      <div className="flex min-h-20 items-center gap-1.5 px-1.5 py-2 sm:gap-3 sm:px-4">
        <button
          type="button"
          className="flex size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          {...attributes}
          {...listeners}
          aria-label={`Mover a ${item.name}`}
        >
          <GripVertical className="size-5" aria-hidden />
        </button>
        <Photo url={item.photoUrl} />
        <Link href={`/panel/equipo/${item.id}`} className="min-w-0 flex-1 rounded-lg py-2 hover:underline">
          <Details item={item} />
        </Link>
        <div className="flex shrink-0">
          <Button id={upId(item.id)} type="button" variant="ghost" size="icon" aria-label={`Subir a ${item.name}`} disabled={index === 0} onClick={() => onStep(index, -1)}>
            <ArrowUp className="size-5" aria-hidden />
          </Button>
          <Button id={downId(item.id)} type="button" variant="ghost" size="icon" aria-label={`Bajar a ${item.name}`} disabled={index === total - 1} onClick={() => onStep(index, 1)}>
            <ArrowDown className="size-5" aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

/** Para quien solo aprueba solicitudes: ve el equipo y su orden, sin poder cambiarlo. */
function ReadOnlyList({ items }: { items: Item[] }) {
  return (
    <section aria-labelledby="orden" className="flex flex-col gap-3">
      <h2 id="orden" className="font-heading text-2xl">
        Orden en tu página
      </h2>
      <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {items.map((item) => (
          <li key={item.id} className="flex min-h-20 items-center gap-3 px-3 py-2 sm:px-5">
            <Photo url={item.photoUrl} />
            <div className="min-w-0 flex-1 py-2">
              <Details item={item} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Photo({ url }: { url: string | null }) {
  return (
    <span className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-secondary sm:h-16 sm:w-12" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
    </span>
  );
}

function Details({ item }: { item: Item }) {
  return (
    <>
      {/* Las comas van pegadas al texto: el lector lee "Ana, Coach, oculta de la página" sin espacios antes de la coma. */}
      <span className="block font-medium break-words">
        {item.name}
        <span className="sr-only">,</span>
      </span>
      <span className="block text-base break-words text-muted-foreground">
        {item.role}
        {!item.visible && <span className="sr-only">,</span>}
      </span>
      {!item.visible && (
        <Badge variant="outline" className="mt-1 h-auto px-2.5 py-0.5 text-sm">
          Oculta de la página
        </Badge>
      )}
    </>
  );
}
