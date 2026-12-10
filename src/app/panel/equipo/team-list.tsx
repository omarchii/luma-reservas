'use client';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Check, ChevronRight, GripVertical, Move, Plus } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { ConLado } from '@/components/kit/con-lado';
import { Entra } from '@/components/kit/entra';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Pill } from '@/components/kit/pill';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { AddMemberSheet } from './add-member-sheet';
import { DesktopRequests, Film, PhoneRequests, type TeamRequest } from './team-aside';
import { useTeamOrder, type TeamItem as Item, SLIDE, type TeamOrder as Order } from './use-team-order';

type Dir = -1 | 1;

const upId = (id: string) => `subir-${id}`;
const downId = (id: string) => `bajar-${id}`;
const LIST_LABEL = 'Orden en tu página';
/** Los dos botones de celular (b5v-dos, p5-v2.css:38-39): 48 de alto y en un renglón; bajo 21rem de rejilla van sin íconos, y el texto se parte si aún no cabe. */
const PHONE_BTN = 'h-auto min-h-12 min-w-0 gap-1.5 px-2 py-1.5 text-center text-[0.9375rem] leading-tight whitespace-nowrap @max-[21rem]:whitespace-normal @max-[21rem]:[&_svg]:hidden';

/**
 * Pantalla Equipo: la lista en el orden de la página (con asa, flechas y deshacer), la solicitud abierta
 * y la tira "Así salen en tu página", que se reacomoda en vivo. En el celular la lista va limpia y el
 * orden se cambia en un modo aparte ("Cambiar el orden" / "Listo").
 */
export function TeamScreen({ initial, canEdit, requests, note }: { initial: Item[]; canEdit: boolean; requests: TeamRequest[] | null; note?: ReactNode }) {
  const order = useTeamOrder(initial);
  const [orderingOn, setOrdering] = useState(false);
  const [adding, setAdding] = useState(false);
  // El modo "Cambiar el orden" es del celular: en computadora (girar la tableta, agrandar la ventana) no cuenta,
  // para que no quede escondido y activo sin «Listo», y se apaga para que no regrese solo al volver al celular.
  const desktop = useDesktop();
  const ordering = orderingOn && desktop !== true;
  const [prevDesktop, setPrevDesktop] = useState(desktop);
  if (desktop !== prevDesktop) {
    setPrevDesktop(desktop);
    if (desktop) setOrdering(false);
  }
  const n = initial.length;
  const canOrder = canEdit && n > 1;
  const lead =
    n === 0 ? 'Las coaches y fundadoras que salen en tu página.' : n === 1 ? '1 persona en tu página.' : `${n} personas, en el orden en que salen en tu página.`;

  // Lo de la izquierda: el título con sus botones, la nota, «Por revisar» chico (en angosto), la lista y su ayuda.
  const main = (
    <>
      <PageHead
        eyebrow="Ajustes"
        eyebrowPhoneOnly
        title="Tu equipo"
        // En celular sin renglón bajo el título (D-54): se quita primero.
        description={lead}
        descriptionDesktopOnly
        actions={
          canEdit ? (
            <>
              {/* Computadora: una hoja sin salir de la lista; el orden se cambia arrastrando de los puntitos. */}
              <Button type="button" className="max-lg:hidden" onClick={() => setAdding(true)}>
                <Plus className="size-4" aria-hidden /> Agregar al equipo
              </Button>
              {/* Celular: los dos en un renglón, esté o no ordenando (p5-v2.js:155-156, p5-v2.css:38-39). Sin lugar (360, o
                  letra grande) se quitan primero los íconos y después el texto se parte (DESIGN_RULES §6). */}
              <div className="@container grid w-full grid-cols-2 gap-2 lg:hidden">
                {canOrder && (
                  <Button type="button" variant="secondary" className={PHONE_BTN} onClick={() => setOrdering((o) => !o)}>
                    {ordering ? <Check className="size-4" aria-hidden /> : <Move className="size-4" aria-hidden />}
                    {ordering ? 'Listo' : 'Cambiar el orden'}
                  </Button>
                )}
                <Link href="/panel/equipo/nueva" className={cn(buttonVariants(), PHONE_BTN, !canOrder && 'col-span-2')}>
                  <Plus className="size-4" aria-hidden /> Agregar al equipo
                </Link>
              </div>
            </>
          ) : null
        }
      />
      {/* «Hay N cambios por publicar» en su tarjeta blanca (d-tj b3-tj, p3-linea.css:41-42); sin nota, nada. */}
      <Card className="gap-0 px-5 py-2 empty:hidden lg:px-6 lg:py-2.5">{note}</Card>
      {requests && requests.length > 0 && (
        <Entra className="@min-[56rem]:hidden">
          <PhoneRequests requests={requests} />
        </Entra>
      )}
      <Entra i={1}>
        {n === 0 ? (
          <Card className="p-5 lg:p-6">
            <p className="text-muted-ink">
              {canEdit ? 'Todavía no hay nadie en el equipo. Usa «Agregar al equipo» para empezar.' : 'Todavía no hay nadie en el equipo.'}
            </p>
          </Card>
        ) : canEdit ? (
          <SortableList order={order} ordering={ordering} />
        ) : (
          <ReadOnlyList items={order.items} />
        )}
      </Entra>
      {canOrder && (
        <Notice tone="info" className="max-lg:hidden">
          Arrastra de los puntitos para cambiar el orden. Con el teclado, enfócalos, presiona espacio y mueve con ↑&nbsp;o&nbsp;↓. Se guarda al momento.
        </Notice>
      )}
      {ordering && (
        <Notice tone="info" className="lg:hidden">
          Se guarda al momento. Sale en tu página cuando publiques.
        </Notice>
      )}
    </>
  );
  // La columna solo si hay algo que poner: las solicitudes (quien las aprueba) o la tira.
  const hayLado = requests !== null || n > 0;

  return (
    <MotionConfig reducedMotion="user">
      {hayLado ? (
        <ConLado
          enAngosto={n > 0 ? 'abajo' : 'no'}
          ladoLabel={requests ? (n > 0 ? 'Solicitudes y vista previa' : 'Solicitudes') : 'Vista previa'}
          lado={
            <>
              {requests && (
                <Entra className="hidden @min-[56rem]:block">
                  <DesktopRequests requests={requests} />
                </Entra>
              )}
              {n > 0 && (
                <Entra i={1}>
                  <Film items={order.items} moves={order.moves} />
                </Entra>
              )}
            </>
          }
        >
          {main}
        </ConLado>
      ) : (
        // Sin solicitudes que ver ni nadie en la tira: sin columna (un <aside> vacío con nombre no dice nada).
        <div className="flex flex-col gap-4">{main}</div>
      )}

      {canEdit && <AddMemberSheet open={adding} onOpenChange={setAdding} />}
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
    <section aria-label={LIST_LABEL} className={LIST_CARD}>
      <p role="status" className="sr-only">
        {announce}
      </p>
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

/** La tarjeta de la lista (p5-linea.css:321): blanca, radio 24, 6 10 de relleno. Contenedor `lista`: al ordenar, angosta, se quita el retrato. */
const LIST_CARD = '@container/lista rounded-card bg-surface px-2.5 py-1.5 shadow-card';
/**
 * Cada renglón (p5-linea.css:322-323): 8 4 de relleno y línea fina entre ellos. El primero lleva la línea transparente
 * (no `border-t-0`): así todos miden lo mismo y el arrastre no salta un píxel. Sin radio (la línea saldría curva en las
 * puntas): solo lo lleva el que se arrastra. `group/fila`: la flecha avanza al pasar el ratón.
 */
const rowClass = 'group/fila relative border-t border-line bg-surface first:border-t-transparent';
/** El número (p5-linea.css:326): 22 de ancho, 15, gris. */
const NUM = 'w-[1.375rem] shrink-0 text-center text-[0.9375rem] font-normal text-muted-ink tabular-nums';

function SortableRow({ item, index, total, ordering, dragging, moves, onStep }: { item: Item; index: number; total: number; ordering: boolean; dragging: boolean; moves: number; onStep: (i: number, d: Dir) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    attributes: { roleDescription: 'persona que se puede mover' },
  });
  // Computadora: se arrastra de los puntitos (sin flechas, ELECCIONES-P5.md:60). Celular: sin asa; en «Cambiar el orden»
  // van el número y las flechas, y ahí la ficha no se abre por accidente.
  return (
    <motion.li
      ref={setNodeRef}
      data-k={item.id}
      layout={dragging ? false : 'position'}
      layoutDependency={moves}
      transition={SLIDE}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(rowClass, isDragging && 'z-10 rounded-[0.875rem] border-t-transparent shadow-[var(--shadow-lg),0_0_0_1.5px_var(--ink)]')}
    >
      <div className="flex items-center gap-1.5 px-1 py-2">
        <button
          type="button"
          className={cn(
            'hidden lg:flex',
            'size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-ink outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-(--em) active:cursor-grabbing lg:w-[1.875rem]',
          )}
          {...attributes}
          {...listeners}
          aria-label={`Mover a ${item.name}`}
        >
          <GripVertical className="size-5" aria-hidden />
        </button>
        <span className={cn(NUM, ordering ? 'block' : 'hidden lg:block')} aria-hidden>
          {index + 1}
        </span>
        <Who item={item} href={ordering ? undefined : `/panel/equipo/${item.id}`} ordenando={ordering} />
        {!item.visible && <Pill className="shrink-0">Oculta</Pill>}
        <span className={cn(ordering ? 'flex lg:hidden' : 'hidden', 'shrink-0 gap-1.5')}>
          <Button id={upId(item.id)} type="button" variant="icono" size="icon" className="disabled:opacity-30" aria-label={`Subir a ${item.name}`} disabled={index === 0} onClick={() => onStep(index, -1)}>
            <ArrowUp className="size-5" aria-hidden />
          </Button>
          <Button id={downId(item.id)} type="button" variant="icono" size="icon" className="disabled:opacity-30" aria-label={`Bajar a ${item.name}`} disabled={index === total - 1} onClick={() => onStep(index, 1)}>
            <ArrowDown className="size-5" aria-hidden />
          </Button>
        </span>
        {!ordering && <GoLink item={item} />}
      </div>
    </motion.li>
  );
}

/**
 * Retrato, nombre y rol. Con `href` es el enlace a su ficha. Al ordenar, las flechas dejan menos lugar: 10 de aire
 * (p5-v2.css:40) y el rol baja a dos renglones; si ni así cabe (letra grande, 360), se quita el retrato y no el nombre.
 */
function Who({ item, href, ordenando }: { item: Item; href?: string; ordenando?: boolean }) {
  const sub = [item.role, item.certification].filter((s) => s.trim()).join(' · ');
  const body = (
    <>
      {/* El retrato no se lee: sin foto diría "Sin foto" antes del nombre. */}
      <span aria-hidden className={cn(ordenando && '@max-[17rem]/lista:hidden')}>
        <ArchPortrait src={item.photoUrl} alt="" size="sm" nombre={item.name} />
      </span>
      <span className="min-w-0">
        {/* La coma va pegada al texto: el lector lee "Ana, Instructora" sin espacio antes de la coma. */}
        <span className="block text-base leading-[1.3] font-medium break-words">
          {item.name}
          {sub && <span className="sr-only">,</span>}
        </span>
        {sub && <span className={cn('text-[0.875rem] leading-[1.35] text-muted-ink', ordenando ? 'line-clamp-2' : 'block truncate')}>{sub}</span>}
      </span>
    </>
  );
  // p5-linea.css:327: 14 entre el retrato y el nombre, 64 de alto.
  const cls = cn('flex min-h-16 min-w-0 flex-1 items-center gap-3.5 rounded-xl', ordenando && 'gap-2.5');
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
      // Computadora: el botón redondo blanco (c-ib, p5-v2.js:146). Celular: solo la flecha, como en el dibujo, pegada a la
      // orilla del renglón (el toque sigue midiendo 44 y sobresale sobre el relleno de la tarjeta).
      className={cn(
        buttonVariants({ variant: 'icono', size: 'icon' }),
        'text-muted-ink max-lg:-mr-2.5 max-lg:bg-transparent max-lg:shadow-none lg:text-ink',
      )}
    >
      {/* Al pasar el ratón por el nombre o la flecha, la flecha avanza 4 px y se pone carbón (p5-v2.css:285). */}
      <ChevronRight className="size-5 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-ui group-has-[a:hover]/fila:translate-x-1 group-has-[a:hover]/fila:text-ink" aria-hidden />
    </Link>
  );
}

/** Para quien solo aprueba solicitudes: ve el equipo y su orden, sin poder cambiarlo. */
function ReadOnlyList({ items }: { items: Item[] }) {
  return (
    <section aria-label={LIST_LABEL} className={LIST_CARD}>
      <ol className="flex flex-col">
        {items.map((item, index) => (
          <li key={item.id} className={rowClass}>
            <div className="flex items-center gap-1.5 px-1 py-2">
              <span className={cn(NUM, 'hidden lg:block')} aria-hidden>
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
