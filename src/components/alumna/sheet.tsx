'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { sheetDragOffset, shouldCloseOnDrag } from '@/components/kit/sheet-drag';
import { cn } from '@/lib/utils';

/**
 * El ancho de la ventana en computadora, como el diseño: 400 (Entrar, código), 440 (Tus datos), 460 (la `.hoja` de
 * siempre de mas-2d: «¿Quitamos la pausa?»), 540 (Tu salud) y 560 (Conócete). La ventana «Se liberó tu lugar»
 * (`.ur-win.ur-cen` de mas-comp2.css) es de 440 con 20 × 16 px de aire y 12 entre piezas; sus finales (`.ur-fin`), de
 * 440 con el aire de la `.hoja` de siempre.
 */
const SIZE = {
  sm: 'lg:w-[400px] lg:px-[26px] lg:pt-6 lg:pb-5',
  md: 'lg:w-[440px] lg:px-[26px] lg:pt-6 lg:pb-5',
  oferta: 'lg:w-[440px] lg:gap-3 lg:px-4 lg:py-5',
  ofertaFin: 'lg:w-[440px] lg:px-9 lg:pt-8 lg:pb-7',
  ventana: 'lg:w-[460px] lg:px-9 lg:pt-8 lg:pb-7',
  /** Tu salud sobre Mis datos (`.hoja.f2-sv` del 2f): 540 con el aire de siempre de la ventana (`.ln.pc .hoja`: 32, 36 y 28). */
  ml: 'lg:w-[540px] lg:px-9 lg:pt-8 lg:pb-7',
  lg: 'lg:w-[560px] lg:px-9 lg:pt-8 lg:pb-7',
  /** Las hojas de Mis datos (`.hoja.f2-ed` del 2f): 440 de ancho con el aire de siempre de la ventana (32, 36 y 28). */
  cuenta: 'lg:w-[440px] lg:px-9 lg:pt-8 lg:pb-7',
  /** Una pregunta antes de algo que no se deshace (`.hoja.qp-h` de mas-2c.css, «¿Borrar tus datos de salud?»): 460, con el aire de siempre. */
  pregunta: 'lg:w-[460px] lg:px-9 lg:pt-8 lg:pb-7',
} as const;

export type ASheetSize = keyof typeof SIZE;

type SheetContext = { closable: boolean; heading: RefObject<HTMLHeadingElement | null> };
const Context = createContext<SheetContext | null>(null);

function useSheet(): SheetContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('Esta pieza va dentro de <ASheet>');
  return ctx;
}

export type ASheetProps = {
  open: boolean;
  /** Al pedir cerrarla (la ✕, Esc, tocar fuera o arrastrarla hacia abajo). Sin esto no se cierra. */
  onClose?: () => void;
  /**
   * Sin `onClose`: solo Esc la quita (sin ✕, sin tocar fuera, sin arrastrar). Los finales de «Se liberó tu lugar», que
   * se ven sin ✕ como el dibujo pero no dejan al teclado sin salida.
   */
  onEsc?: () => void;
  size?: ASheetSize;
  /** Solo en celular: si el contenido no cabe, la hoja sube hasta arriba de la pantalla (Conócete). En computadora no cambia. */
  tall?: boolean;
  /** A dónde va el foco al cerrarse (`finalFocus` de Base UI). Sin esto, lo de siempre: a lo que la abrió. */
  finalFocus?: ComponentProps<typeof Dialog.Popup>['finalFocus'];
  /** <ASheetHeader>, el contenido y, si lleva, <ASheetFooter>. */
  children: ReactNode;
};

/**
 * La hoja que sube en el celular (`.hoja` de linea.css) y la ventana al centro en computadora (`.ln.pc .hoja`).
 * Todo su contenido se desplaza junto si no cabe. Puede cambiar de contenido sin cerrarse: cada paso pone su encabezado.
 */
export function ASheet({ open, onClose, onEsc, size = 'sm', tall = false, finalFocus, children }: ASheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Dónde se tocó la manija (null si no se está arrastrando). En una ref: soltar y perder la captura llegan seguidos.
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<{ y: number; dragging: boolean; dismissed: boolean } | null>(null);
  const closable = !!onClose;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!closable || !e.isPrimary || e.button !== 0) return;
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ y: 0, dragging: true, dismissed: false });
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    setDrag({ y: sheetDragOffset(e.clientY - start.current), dragging: true, dismissed: false });
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || start.current == null) return;
    const delta = e.clientY - start.current;
    start.current = null;
    if (e.type === 'pointerup' && shouldCloseOnDrag(delta)) {
      setDrag({ y: sheetDragOffset(delta), dragging: false, dismissed: true });
      onClose?.();
    } else {
      setDrag(null);
    }
  };
  const dragStyle = drag?.dismissed ? { translate: '0 105%' } : drag?.y ? { translate: `0 ${drag.y}px` } : undefined;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next) return;
        if (onClose) onClose();
        else if (details.reason === 'escape-key') onEsc?.();
      }}
      onOpenChangeComplete={(o) => {
        if (!o) {
          start.current = null;
          setDrag(null);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={heading}
          finalFocus={finalFocus}
          data-dragging={drag?.dragging ? '' : undefined}
          style={dragStyle}
          className={cn(
            // Celular: la hoja pegada abajo; con `tall` puede subir hasta arriba, sin pasar la zona segura.
            tall ? 'max-h-[calc(100dvh-env(safe-area-inset-top))]' : 'max-h-[94dvh]',
            'fixed inset-x-0 bottom-0 z-50 flex flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[24px] bg-background px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] text-[17px] leading-normal text-ink shadow-(--a-up) outline-none [scrollbar-width:none]',
            'transition-[translate,opacity] duration-500 ease-(--a-ease) data-dragging:transition-none motion-reduce:transition-none',
            'data-ending-style:translate-y-[105%] data-starting-style:translate-y-[105%]',
            // Computadora: la ventana al centro, que sube un poco al abrir.
            'lg:inset-0 lg:m-auto lg:h-fit lg:max-h-[90dvh] lg:rounded-[24px] lg:shadow-(--a-win)',
            'lg:data-ending-style:translate-y-6 lg:data-ending-style:opacity-0 lg:data-starting-style:translate-y-6 lg:data-starting-style:opacity-0',
            SIZE[size],
          )}
        >
          {/* La manija, para arrastrar hacia abajo (solo celular). La ✕ hace lo mismo para quien no arrastra. */}
          <div
            aria-hidden
            className={cn('-my-1.5 flex h-4 shrink-0 touch-none items-center justify-center lg:hidden', closable && 'cursor-grab')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onLostPointerCapture={onPointerEnd}
          >
            <span className="h-1 w-10 rounded-full bg-ink/20" />
          </div>
          <Context.Provider value={{ closable, heading }}>{children}</Context.Provider>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** «Paso x de N» si lo lleva, el título en Young Serif de 28 px, el texto de abajo y la ✕ en un círculo carbón si se puede cerrar. */
export function ASheetHeader({
  step,
  title,
  lead,
  compact = false,
  center = false,
  centerLg = false,
  icon,
  closeLabel = 'Cerrar',
  className,
}: {
  step?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** 24 px en celular, como las hojas del horario (Elegir lugar, «¿Te recordamos tu clase?»). */
  compact?: boolean;
  /** Todo al centro, con la ✕ arriba a la derecha (la clase que ya no se puede reservar). */
  center?: boolean;
  /**
   * Solo en computadora: el título al centro y la ✕ chica (36 px) en la esquina de la ventana (`.ur-cen .ur-x` de
   * mas-comp2.css, la ventana «Se liberó tu lugar»). En celular queda como sin `center`.
   */
  centerLg?: boolean;
  /** Lo que va arriba del título, al centro (su ícono en círculo). */
  icon?: ReactNode;
  /** El nombre de la ✕ para el lector de pantalla («Cerrar y decidir después» en «Se liberó tu lugar»). */
  closeLabel?: string;
  /** Para el renglón de la cabeza: la pregunta de borrar (`.hoja.d2-ca .hoja-c`) va sin aire arriba y con 40 px a los lados. */
  className?: string;
}) {
  const { closable, heading } = useSheet();
  // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo.
  // Si ya hay un campo con el foco dentro de la hoja (el código, por ejemplo), no se lo quita.
  useEffect(() => {
    const enfocar = () => {
      const active = document.activeElement;
      const inField = active instanceof HTMLElement && active.closest('[role="dialog"]') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
      if (!inField) heading.current?.focus();
    };
    enfocar();
    // Si el paso cambió porque desapareció el botón que tenía el foco (reservar falló y la clase se volvió a leer), la hoja
    // se devuelve el foco a sí misma: se reafirma en el cuadro siguiente, como «Ver el horario» en `LugarCuerpo`.
    const frame = requestAnimationFrame(enfocar);
    return () => cancelAnimationFrame(frame);
  }, [heading]);
  return (
    <>
      {/* Sin `compact`, el paso va arriba de todo (las hojas de Entrar). Con `compact` va dentro de la columna del título, como
          `.hoja-c` del diseño: así la ✕ queda a la altura de ese renglón y no a la del título. */}
      {compact ? null : step}
      {/* Con `center`, 12 px arriba para la ✕ de la esquina; sin ✕ (los finales de «Se liberó tu lugar»), no. */}
      <div className={cn('flex items-start justify-between gap-4', center && 'relative justify-center', center && closable && 'pt-3', centerLg && 'lg:justify-center', className)}>
        <div className={cn('flex min-w-0 flex-col gap-2', center && 'items-center gap-4 text-center', centerLg && 'lg:items-center lg:text-center')}>
          {icon}
          <div className={cn('flex flex-col gap-2', center && 'items-center gap-1.5', centerLg && 'lg:items-center')}>
            {compact ? step : null}
            <Dialog.Title ref={heading} tabIndex={-1} className={cn('font-heading leading-[1.1] tracking-normal text-ink outline-none', compact ? 'text-[24px] lg:text-[28px]' : 'text-[28px]')}>
              {title}
            </Dialog.Title>
            {lead ? <Dialog.Description className={cn('text-[17px] leading-normal text-(--a-txt2)', center && '[text-wrap:balance]')}>{lead}</Dialog.Description> : null}
          </div>
        </div>
        {closable ? (
          <Dialog.Close
            aria-label={closeLabel}
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
              center && 'absolute top-0 right-0',
              centerLg && 'lg:absolute lg:top-3.5 lg:right-3.5 lg:size-9',
            )}
          >
            <X aria-hidden className={cn('size-[18px]', centerLg && 'lg:size-4')} />
          </Dialog.Close>
        ) : null}
      </div>
    </>
  );
}

/** El pie (`.pie` de linea.css): centrado, con 8 px entre piezas y 12 px de más arriba (su `padding: 12px 0 24px`). */
export function ASheetFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col items-center gap-2 pt-3 text-center', className)}>{children}</div>;
}
