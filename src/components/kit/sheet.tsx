'use client';

import { EYEBROW_CLASS } from './page-head';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useSheetDrag } from './use-sheet-drag';

type FocusTarget = NonNullable<Dialog.Popup.Props['finalFocus']>;

/**
 * La ventana al centro, desde 600 (D-66; hojas-2026-12-11\tableta.css y hojas.css:69-71). La comparten `Sheet` y
 * `ConfirmDialog`: 460 de ancho, nunca a menos de 20 de la orilla, 86 % de alto, radio 24 y su sombra.
 * - Tableta (600 a 1023): nunca más de 560, aunque en computadora sea más ancha; entra con opacidad y subiendo 24 px en
 *   250 ms, y sale bajando 12 px en 200 ms (plantilla.html:188-196). Solo `translate` y `opacity`.
 * - Computadora (1024 o más): como antes, solo opacidad, 250 ms.
 * Con "Reducir movimiento", nada se mueve (el `motion-reduce:transition-none` de cada pieza).
 */
export const VENTANA = cn(
  'ventana:inset-auto ventana:top-1/2 ventana:left-1/2 ventana:max-h-[86dvh] ventana:w-[min(28.75rem,calc(100vw-2.5rem))] ventana:-translate-x-1/2 ventana:-translate-y-1/2 ventana:rounded-[1.5rem] ventana:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)]',
  'ventana:max-lg:max-w-[min(35rem,calc(100vw-2.5rem))] ventana:max-lg:duration-[250ms] ventana:max-lg:ease-[cubic-bezier(.2,.7,.2,1)]',
  'ventana:max-lg:data-starting-style:translate-y-[calc(-50%+1.5rem)] ventana:max-lg:data-ending-style:translate-y-[calc(-50%+0.75rem)] ventana:max-lg:data-ending-style:duration-200 ventana:max-lg:data-ending-style:ease-in',
  'lg:transition-opacity lg:duration-[250ms] lg:data-starting-style:-translate-y-1/2 lg:data-ending-style:-translate-y-1/2',
);

export type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Antetítulo chico arriba del título (kit .eyebrow), p. ej. la sección de donde sale la hoja. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Botones de abajo: se quedan fijos mientras el contenido se desplaza. */
  footer?: ReactNode;
  className?: string;
  /** A dónde va el foco al abrir. Por omisión, al título; si abre un formulario corto, a su primer campo. */
  initialFocus?: React.RefObject<HTMLElement | null>;
  /** A dónde va el foco al cerrar. Por omisión, a lo que abrió la hoja. */
  finalFocus?: FocusTarget;
  onClickCapture?: (e: React.MouseEvent<HTMLDivElement>) => void;
  /** El ícono en su círculo arriba del título, D-33; con ícono el título va al centro (b1em, p1-linea.css:13-17). */
  icon?: ReactNode;
  /**
   * El título (y su renglón) al centro aunque no haya ícono, como con él (y, con ✕, 36 a cada lado). Para las hojas que el
   * dibujo pone sin ícono y al centro (filtros de Alumnas, «¿Cómo paga …?»). Sin ella, sin ícono va a la izquierda.
   */
  centrado?: boolean;
  /**
   * La hoja no trae ningún botón para salir sin decidir: lleva la ✕ (DESIGN_RULES §6, «La ✕ solo donde no hay otra
   * salida»; D-66). Salida es cualquier botón que cierra sin cambiar nada, diga lo que diga («Cerrar», «Cancelar»,
   * «No, dejarlo así», «Entendido»…): con uno así, sin ✕. Mientras guarda no hay ✕: quien la usa lo pasa en false. Con
   * ✕ o sin ella, se cierra con Esc, tocando afuera y, en celular, bajándola.
   */
  sinSalida?: boolean;
};

/**
 * Lo que se abre encima (D-29 (5), D-64, D-66). Hasta 599 px, una hoja que sube desde abajo (libre-d.css:240-249), de
 * 85 % del alto como máximo, que se baja arrastrando la manija. Desde 600, una ventana de 460 al centro
 * (libre-d.css:612; hojas-2026-12-11\tableta.css): en tableta (600 a 1023) entra subiendo 24 px y sale bajando 12, y nunca
 * mide más de 560; en computadora solo aparece. Sube una vez al abrirse, no con cada toque de adentro
 * (p5-v2.css:246-247). Con "Reducir movimiento" solo aparece.
 * Con `icon`, la forma de D-33: el ícono en su círculo blanco arriba y el título (y su línea) al centro.
 */
export function Sheet({ open, onOpenChange, title, eyebrow, description, children, footer, className, initialFocus, finalFocus, onClickCapture, icon, centrado = false, sinSalida = false }: SheetProps) {
  const alCentro = !!icon || centrado;
  const heading = useRef<HTMLHeadingElement>(null);
  const drag = useSheetDrag({ onDismiss: () => onOpenChange(false) });
  // Si se abre o se cierra por otro lado, el arrastre de antes ya no cuenta.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) drag.clear();
  } else if (open && drag.dismissed) {
    // Se soltó abajo y quien la usa no la cerró (está guardando, o primero pregunta): regresa a su lugar. Si se cierra,
    // `open` ya viene en false en este mismo dibujo y termina de bajar desde donde quedó.
    drag.clear();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)} onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={initialFocus ?? heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
          data-dragging={drag.dragging ? '' : undefined}
          style={drag.style}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-[1.5rem] bg-background text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-dragging:transition-none motion-reduce:transition-none',
            'data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0',
            VENTANA,
            className,
          )}
        >
          {/* Manija para arrastrar hacia abajo (solo celular), en todas las hojas, lleven ✕ o no. */}
          <div aria-hidden className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center ventana:hidden" {...drag.handle}>
            <span className="h-1 w-10 rounded-full bg-(--line-2) opacity-50" />
          </div>
          {/*
            Arriba, lo del dibujo (hojas-2026-12-11): el ícono (o el título, si no hay) empieza a 32 de la orilla y del título a lo
            que se desplaza hay 16 (el gap de `.b1-h`, linea.css:1041).
            - Celular: 12 de relleno, la manija de 4 y 16 (`.d-hoja`, linea.css:652-653): los 28 de la manija y 4.
            - Ventana, tableta y computadora: 32 de relleno y sin manija (tableta.css:2, hojas.css:71; linea.css:1024).
            Del título a lo de abajo, 12 aquí y los 4 de arriba de lo que se desplaza (ahí cabe el contorno del foco de un campo).
          */}
          <div className="flex shrink-0 items-start gap-3 px-6 pb-3 ventana:px-8 ventana:pt-8">
            {/* Con la ✕, el título se aparta de ella: 36 a cada lado si va al centro, a la derecha si no (hojas.css:68). */}
            <div className={cn('min-w-0 flex-1 pt-1 ventana:pt-0', alCentro && 'flex flex-col items-center text-center', sinSalida && (alCentro ? 'px-9' : 'pr-9'))}>
              {/* Círculo de 56 con ícono de 26 en tierra (trazo 1.6); 12 hasta el título (16 de la hoja menos 4). */}
              {icon ? (
                <span aria-hidden data-icono="" className="mb-3 grid size-14 place-items-center rounded-full bg-surface text-em shadow-card [&_svg]:size-[1.625rem] [&_svg]:stroke-[1.6]">
                  {icon}
                </span>
              ) : null}
              {eyebrow ? <p className={cn('mb-1.5', EYEBROW_CLASS)}>{eyebrow}</p> : null}
              <Dialog.Title ref={heading} tabIndex={-1} className={cn('font-heading text-[1.5rem] leading-[1.15] outline-none', alCentro && 'text-balance')}>{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-base text-muted-ink">{description}</Dialog.Description> : null}
            </div>
          </div>
          {/* La ✕, solo en la hoja sin otra salida, en su esquina: 44 × 44 a 12 de la orilla en celular, a 16 en tableta; 40 × 40 a
              16 en computadora (linea.css:3092-3094, hojas.css:67). Después del título en el código: el lector y el Tab llegan
              primero al título y su línea. Con cn: la base se hunde a .975 y el de ícono a .94. */}
          {sinSalida ? (
            <Dialog.Close aria-label="Cerrar" className={cn(buttonVariants({ variant: 'icono', size: 'icon' }), 'absolute top-3 right-3 z-[2] ventana:top-4 ventana:right-4 lg:size-10')}>
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          ) : null}
          {/* Con los botones fijos (`CuerpoHojaD33`), el espacio de abajo lo ponen ellos: así quedan pegados a la orilla. */}
          <div data-desplaza="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-7 has-[[data-botones=fijos]]:pb-0 ventana:px-8">{children}</div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 border-t border-border bg-background px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] *:flex-1 ventana:justify-end ventana:rounded-b-[1.5rem] ventana:px-8 ventana:pt-4 ventana:pb-7 ventana:*:flex-none">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
