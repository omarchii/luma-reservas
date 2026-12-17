'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from 'react';
import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';
import { useTeclado } from '@/components/alumna/use-teclado';
import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';
import { VELO } from '@/components/alumna/velo';
import { useSheetDrag } from '@/components/kit/use-sheet-drag';
import { cn } from '@/lib/utils';

/**
 * El ancho de la ventana en computadora, como el diseño (en tableta, todas miden 520): 520 (Entrar, código: `e-win-1280`; y
 * cambiar un dato de Mis datos), 460 (la `.hoja` de siempre de mas-2d: «¿Quitamos la pausa?»), 540 (Tu salud) y 560 (Tus datos y
 * Conócete). La ventana «Se liberó tu lugar» (`.ur-win.ur-cen` de mas-comp2.css) es de 440 con 20 × 16 px de aire y 12
 * entre piezas; sus finales (`.ur-fin`), de 440 con el aire de la `.hoja` de siempre.
 */
const SIZE = {
  /** Entrar y «Escribe tu código» (`e-win-1280`, como la 3e): 520 con el aire de siempre de la ventana (32, 36 y 28). Antes, 400. */
  sm: 'lg:w-[520px] lg:px-9 lg:pt-8 lg:pb-7',
  oferta: 'lg:w-[440px] lg:gap-3 lg:px-4 lg:py-5',
  ofertaFin: 'lg:w-[440px] lg:px-9 lg:pt-8 lg:pb-7',
  ventana: 'lg:w-[460px] lg:px-9 lg:pt-8 lg:pb-7',
  /** Tu salud sobre Mis datos (`.hoja.f2-sv` del 2f): 540 con el aire de siempre de la ventana (`.ln.pc .hoja`: 32, 36 y 28). */
  ml: 'lg:w-[540px] lg:px-9 lg:pt-8 lg:pb-7',
  lg: 'lg:w-[560px] lg:px-9 lg:pt-8 lg:pb-7',
  /** Cambiar un dato en Mis datos (`.hoja.f2-ed`: nombre, celular, cumpleaños; y «Tu correo nuevo»): 520 desde la 4c (antes 440), con el aire de siempre. */
  dato: 'lg:w-[520px] lg:px-9 lg:pt-8 lg:pb-7',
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

/**
 * El título de una hoja con cabeza propia (sin `ASheetHeader`): su `ref` es a dónde va el foco al abrir. Lo usa «Leer el texto
 * completo» de /textos (bloque 14, C6), cuya cabeza se queda quieta y el texto rueda debajo.
 */
export function useASheetHeading(): RefObject<HTMLHeadingElement | null> {
  return useSheet().heading;
}

export type ASheetProps = {
  open: boolean;
  /**
   * Al pedir cerrarla (la ✕, Esc, tocar fuera o arrastrarla hacia abajo). Sin esto no se cierra. Si contesta `false`, la
   * hoja sigue abierta (pasó a otro paso o está guardando): la que se arrastró regresa a su lugar en vez de quedarse
   * abajo. Si se va a cerrar, también navegando, no contesta nada y la hoja termina de bajar.
   */
  onClose?: () => void | false;
  /**
   * Sin `onClose`: solo Esc la quita (sin ✕, sin tocar fuera, sin arrastrar). Los finales de «Se liberó tu lugar», que
   * se ven sin ✕ como el dibujo pero no dejan al teclado sin salida.
   */
  onEsc?: () => void;
  size?: ASheetSize;
  /** A dónde va el foco al cerrarse (`finalFocus` de Base UI). Sin esto, lo de siempre: a lo que la abrió. */
  finalFocus?: ComponentProps<typeof Dialog.Popup>['finalFocus'];
  /** <ASheetHeader>, el contenido y, si lleva, <ASheetFooter>. */
  children: ReactNode;
  /** Para la hoja misma, al final (gana a lo de siempre): «Leer el texto completo» de /textos rueda por dentro (bloque 14, C6). */
  className?: string;
  /**
   * La hoja sube sobre el teclado del celular (acceso de la alumna, 2026-12-15, «Ajustes de la aprobación»; `gi-kb` de la 4c):
   * con el teclado arriba y menos de 600 px de ancho, se pega a él (`bottom`), su orilla de arriba no pasa de la de siempre
   * (el tope de 85 %) y lleva `data-teclado`, con 12 px de aire abajo. Lo que se va con el teclado lo dice cada pieza
   * (`in-data-[teclado]:hidden`). Sin esto, la hoja no cambia en nada.
   */
  teclado?: boolean;
};

/**
 * La hoja que sube en el celular (`.hoja` de linea.css) y la ventana al centro desde 600 px: en tableta, toda hoja mide
 * 520 con el aire de siempre de la ventana (32, 36 y 28), sin manija (D-61); en computadora, lo que diga `size`.
 * Si no cabe, en celular (al llegar a su tope de 85 %) la manija y la cabeza (`ASheetHeader`: etiqueta, título, texto y
 * ✕) se quedan quietas arriba y solo rueda lo de abajo; al rodar, una línea fina separa lo fijo (como Tus movimientos,
 * `h-mov` de la 4c). En tableta y computadora la ventana se desplaza entera. Puede cambiar de contenido sin cerrarse:
 * cada paso pone su encabezado.
 */
export function ASheet({ open, onClose, onEsc, size = 'sm', finalFocus, children, className, teclado = false }: ASheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const closable = !!onClose;
  // Ya rodó algo hacia arriba: la cabeza fija lleva su línea de abajo.
  const [rodada, setRodada] = useState(false);
  // Los px del teclado, solo en celular (desde 600 es ventana al centro y el teclado no la mueve). `kb` es 0 en el servidor y
  // en el primer cuadro: `window` solo se lee con el teclado arriba.
  const kb = useTeclado(open && teclado);
  const sobreTeclado = kb > 0 && window.innerWidth < 600;
  const drag = useSheetDrag({
    enabled: closable,
    onDismiss: () => {
      if (!onClose || onClose() === false) drag.reset();
    },
  });

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (next) return;
        // Un Esc que ya usó algo de adentro (la lista de países en su lugar lo marca con `preventDefault`) no cierra la hoja.
        if (details.reason === 'escape-key' && details.event.defaultPrevented) {
          details.cancel();
          return;
        }
        if (onClose) onClose();
        else if (details.reason === 'escape-key') onEsc?.();
      }}
      onOpenChangeComplete={(o) => {
        if (!o) {
          drag.reset();
          setRodada(false);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={VELO} />
        <Dialog.Popup
          initialFocus={heading}
          finalFocus={finalFocus}
          data-dragging={drag.dragging ? '' : undefined}
          data-rodada={rodada ? '' : undefined}
          data-teclado={sobreTeclado ? '' : undefined}
          data-a-ventana=""
          onScroll={(e) => setRodada(e.currentTarget.scrollTop > 0)}
          // Sobre el teclado (`mas-3e-i.css`: `bottom: var(--ge-kb); max-height: calc(100% - var(--ge-kb) - var(--ge-raya))`): la
          // raya del dibujo es lo que queda arriba del tope de 85 % (83 de 800 a 390, 67 de 696 a 360), así que la orilla de
          // arriba se queda en el tope de siempre: 717 − 336 = 381 a 390 × 844 y 629 − 291 = 338 a 360 × 740.
          style={sobreTeclado ? { ...drag.style, bottom: kb, maxHeight: `calc(round(down, 85dvh + 0.01px, 1px) - ${kb}px)` } : drag.style}
          className={cn(
            'group/hoja',
            // Celular: la hoja pegada abajo, que nunca pasa de 85 % del alto (717 de 844, D-64): arriba se sigue viendo de dónde
            // salió. Con 20 px a los lados, como todo el celular (E19). El tope va en px enteros (717, no 717.4, y 629 a 360 × 740,
            // como el dibujo): con la orilla de arriba a media raya, al llegar al tope abajo asomaba una raya de la página. El
            // 0.01 px es para el redondeo: 85 % de 560 da 475.99… y bajaba a 475.
            'max-h-[round(down,85dvh_+_0.01px,1px)]',
            // El espacio entre piezas (16, el de siempre): la cabeza fija de `ASheetHeader` tapa justo eso arriba y abajo. La hoja
            // que lleva otro lo cambia aquí (`[--a-hueco:12px]`, Entrar y la contraseña), no con `gap-*`: así la cabeza lo sigue.
            '[--a-hueco:16px]',
            'fixed inset-x-0 bottom-0 z-50 flex flex-col gap-(--a-hueco) overflow-y-auto overscroll-contain rounded-t-[24px] bg-background px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] text-(length:--a-l-txt) leading-normal text-ink shadow-(--a-up) outline-none [scrollbar-width:none]',
            // Con la hoja rodada, lo que toma el foco sube hasta la orilla de arriba y quedaba debajo de la cabeza fija (el
            // navegador no la cuenta): lo de fuera de la cabeza para donde ella termina (`--a-cabeza`, lo mide `ASheetHeader`).
            'max-[600px]:[&_:not([data-cabeza]_*)]:scroll-mt-(--a-cabeza)',
            'transition-[translate,opacity] duration-500 ease-(--a-ease) data-dragging:transition-none motion-reduce:transition-none',
            'data-ending-style:translate-y-[105%] data-starting-style:translate-y-[105%]',
            // Tableta y computadora: la ventana al centro, que sube 24 px al abrir. En monitor grande lleva su zoom
            // (`data-a-ventana`, ×1.15 como la letra, crítica 1, PC3): su tope se divide entre él para seguir en 90 %.
            'min-[600px]:inset-0 min-[600px]:m-auto min-[600px]:h-fit min-[600px]:max-h-[calc(90dvh/var(--gv,1))] min-[600px]:rounded-[24px] min-[600px]:shadow-(--a-win)',
            'min-[600px]:data-ending-style:translate-y-6 min-[600px]:data-ending-style:opacity-0 min-[600px]:data-starting-style:translate-y-6 min-[600px]:data-starting-style:opacity-0',
            'min-[600px]:max-lg:w-[520px] min-[600px]:max-lg:px-9 min-[600px]:max-lg:pt-8 min-[600px]:max-lg:pb-7',
            // Sobre el teclado, 12 px abajo (la raya de inicio queda bajo el teclado).
            'data-teclado:pb-3',
            SIZE[size],
            className,
          )}
        >
          {/* La manija, para arrastrar hacia abajo (solo celular; la ventana no se arrastra). La ✕ hace lo mismo para quien no arrastra.
              Se queda pegada arriba si la hoja rueda (`sticky`, contando los 12 px de aire de arriba de la hoja): su fondo
              tapa desde la orilla hasta 4 px bajo la raya (20 de alto), y la raya queda donde siempre (de 12 a 16 de la orilla).
              No pasa de 20: ahí empieza la ✕ de las hojas con todo al centro (la lista de espera); con 22, la franja, que va
              encima, le tapaba sus 2 px de arriba. De 16 a 20 queda sobre la cabeza, que es del mismo color. */}
          <div
            aria-hidden
            className={cn(
              'sticky -top-3 z-20 -mx-5 -mt-3 -mb-1 flex h-5 shrink-0 touch-none items-center justify-center bg-background pt-2 min-[600px]:hidden',
              closable && 'cursor-grab',
            )}
            {...drag.handle}
          >
            <span className="h-1 w-10 rounded-full bg-ink/20" />
          </div>
          <Context.Provider value={{ closable, heading }}>{children}</Context.Provider>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * «Paso x de N» si lo lleva, el título en Young Serif (24 px en celular y 28 en computadora, como `.hoja-c h2` del diseño),
 * el texto de abajo y la ✕ en un círculo carbón si se puede cerrar: 44 px en celular y 40 en computadora (`.circ`).
 */
export function ASheetHeader({
  step,
  title,
  lead,
  compact = false,
  center = false,
  cerrarAlRas = false,
  centerLg = false,
  icon,
  closeLabel = 'Cerrar',
  sinCerrar = false,
  leadAncho = false,
  leadClassName,
  className,
}: {
  step?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** El paso va dentro de la columna del título, junto a él (las hojas del horario: Elegir lugar, «¿Te recordamos tu clase?»). */
  compact?: boolean;
  /**
   * Todo al centro, con la ✕ arriba a la derecha (la clase que ya no se puede reservar, la lista de espera): a 20 px del
   * borde de la hoja y con el tache de 16, como `.hoja.np-h .hoja-c>.circ` de mas-2c.css.
   */
  center?: boolean;
  /**
   * Con `center`: la ✕ al ras de arriba del renglón (sin los 12 px de aire) y con su tache de 18, como
   * `.hoja.d2-ca .hoja-c>.circ{top:0}` de mas-2d.css (la pregunta de borrar la salud).
   */
  cerrarAlRas?: boolean;
  /**
   * Solo en computadora: el título al centro y la ✕ chica (36 px) en la esquina de la ventana (`.ur-cen .ur-x` de
   * mas-comp2.css, la ventana «Se liberó tu lugar»). En celular queda como sin `center`.
   */
  centerLg?: boolean;
  /** Lo que va arriba del título, al centro (su ícono en círculo). */
  icon?: ReactNode;
  /** El nombre de la ✕ para el lector de pantalla («Cerrar y decidir después» en «Se liberó tu lugar»). */
  closeLabel?: string;
  /**
   * Sin la ✕ aunque la hoja se pueda cerrar: ya trae su negación («Dejarla como está», «No, dejarlos»), que es la salida que
   * se ve; solo si algo se pierde o le llega a una alumna (D-67, afinada por D-69; crítica 1, 2026-12-15). Se sigue bajando
   * deslizando, con Esc o tocando fuera.
   */
  sinCerrar?: boolean;
  /**
   * Solo en celular: el texto de abajo va en su propio renglón, a todo el ancho de la hoja y en uno solo (lo que no cabe se
   * corta con puntos), y el título se centra con la ✕ (`.ge-hoj-cod` de la 4c, «Escribe tu código»).
   */
  leadAncho?: boolean;
  /** Para el texto de abajo (por ejemplo, esconderlo en celular cuando un error toma su lugar). */
  leadClassName?: string;
  /** Para el renglón de la cabeza: la pregunta de borrar (`.hoja.d2-ca .hoja-c`) va sin aire arriba y con 40 px a los lados. */
  className?: string;
}) {
  const { closable: cerrable, heading } = useSheet();
  const closable = cerrable && !sinCerrar;
  const titulo = (ancho: boolean) => (
    <Dialog.Title
      ref={heading}
      tabIndex={-1}
      className={cn('font-heading text-(length:--a-l-h2) leading-[1.1] tracking-normal text-ink outline-none lg:text-[28px]', ancho && 'max-[600px]:min-w-0 max-[600px]:flex-1 max-[600px]:self-center')}
    >
      {title}
    </Dialog.Title>
  );
  // Al cambiar de paso sin cerrar la hoja, el lector de pantalla y el teclado empiezan en el título nuevo (y otra vez en el
  // cuadro siguiente: reservar falló y la clase se volvió a leer). Si ya hay un campo con el foco, no se lo quita.
  useTituloConFoco(heading, { respetarCampo: true });
  // Dónde termina la cabeza fija, contado desde la orilla de arriba de la hoja (su aire, el `top` y su alto): la hoja lo usa
  // para que lo que toma el foco no quede debajo de ella (`--a-cabeza`). Solo en celular, donde va fija.
  const cabeza = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cabeza.current;
    const hoja = el?.closest<HTMLElement>('[role="dialog"]');
    if (!el || !hoja) return;
    const medir = () => {
      const s = getComputedStyle(el);
      if (s.position !== 'sticky') return hoja.style.removeProperty('--a-cabeza');
      hoja.style.setProperty('--a-cabeza', `${parseFloat(getComputedStyle(hoja).paddingTop) + parseFloat(s.top) + el.offsetHeight}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    // El navegador no siempre sube lo enfocado (un campo de texto ya dentro de lo que rueda, aunque esté bajo la cabeza, se
    // queda donde está): si quedó debajo de ella, baja lo justo, hasta donde termina (`scrollIntoView` sí cuenta el margen).
    const alEnfocar = (e: FocusEvent) => {
      const t = e.target;
      if (!(t instanceof HTMLElement) || el.contains(t) || getComputedStyle(el).position !== 'sticky') return;
      if (t.getBoundingClientRect().top < el.getBoundingClientRect().bottom) t.scrollIntoView({ block: 'nearest' });
    };
    hoja.addEventListener('focusin', alEnfocar);
    return () => {
      ro.disconnect();
      hoja.removeEventListener('focusin', alEnfocar);
      hoja.style.removeProperty('--a-cabeza');
    };
  }, []);
  return (
    // La cabeza, en celular: se queda pegada bajo la manija si la hoja rueda (`ASheet`). Tapa el espacio entre piezas de
    // arriba y el de abajo (`--a-hueco`: 16, o 12 en Entrar y la contraseña), sin moverlas: lo que rueda se esconde a ese
    // espacio del texto, y con la hoja rodada lleva la línea fina abajo. Así, sin rodar, empieza a 16 de la orilla de la hoja
    // (donde acaba la manija), que es donde la deja `top-1` (4 bajo los 12 de aire): no baja ni tapa lo primero. Con el
    // espacio de 12 y el tapado fijo de 16 empezaba en 12 y `sticky` la bajaba 4 (tapaba 4 px de lo primero y todo lo de la
    // cabeza quedaba 4 px abajo del dibujo). En tableta y computadora no cuenta (`contents`): sus piezas van sueltas.
    <div ref={cabeza} data-cabeza className="flex flex-col gap-4 max-[600px]:sticky max-[600px]:top-1 max-[600px]:z-10 max-[600px]:-mx-5 max-[600px]:-my-(--a-hueco) max-[600px]:bg-background max-[600px]:px-5 max-[600px]:py-(--a-hueco) max-[600px]:group-data-[rodada]/hoja:shadow-[0_1px_0_var(--a-hair)] min-[600px]:contents">
      {/* Sin `compact`, el paso va arriba de todo (las hojas de Entrar). Con `compact` va dentro de la columna del título, como
          `.hoja-c` del diseño: así la ✕ queda a la altura de ese renglón y no a la del título. */}
      {compact ? null : step}
      {/* Con `center`, 12 px arriba para la ✕ de la esquina; sin ✕ (los finales de «Se liberó tu lugar») o con la ✕ al ras, no. */}
      <div
        className={cn(
          'flex items-start justify-between gap-4',
          center && 'relative justify-center',
          center && closable && !cerrarAlRas && 'pt-3',
          centerLg && 'lg:justify-center',
          leadAncho && 'max-[600px]:flex-wrap max-[600px]:gap-y-2',
          className,
        )}
      >
        <div className={cn('flex min-w-0 flex-col gap-2', center && 'items-center gap-4 text-center', centerLg && 'lg:items-center lg:text-center', leadAncho && 'max-[600px]:contents')}>
          {icon}
          <div className={cn('flex flex-col gap-2', center && 'items-center gap-1.5', centerLg && 'lg:items-center', leadAncho && 'max-[600px]:contents')}>
            {compact && step && leadAncho ? (
              // Con el paso dentro y el apoyo a todo el ancho («Tu correo nuevo», `i-cor-*` de la 4c): el paso y el título van
              // juntos junto a la ✕ y el apoyo baja a su renglón, 8 px abajo.
              <div className="flex min-w-0 flex-col gap-2 max-[600px]:flex-1">
                {step}
                {titulo(false)}
              </div>
            ) : (
              <>
                {compact ? step : null}
                {titulo(leadAncho)}
              </>
            )}
            {lead ? (
              <Dialog.Description
                className={cn(
                  'text-(length:--a-l-txt) leading-normal text-(--a-txt2)',
                  center && '[text-wrap:balance]',
                  leadAncho && 'max-[600px]:order-3 max-[600px]:basis-full max-[600px]:truncate',
                  leadClassName,
                )}
              >
                {lead}
              </Dialog.Description>
            ) : null}
          </div>
        </div>
        {closable ? (
          <Dialog.Close
            aria-label={closeLabel}
            // Para quien tenga que darle el foco (la hoja de la contraseña con el pase vencido), sin depender de su texto.
            data-cerrar=""
            className={cn(
              CERRAR_CIRCULO,
              'size-11 shrink-0 lg:size-10',
              // 12 px más arriba que el renglón (que lleva esos 12 de aire): a 20 px del borde de la hoja. Al ras: arriba del renglón.
              center && 'absolute right-0',
              center && (cerrarAlRas ? 'top-0' : '-top-3'),
              centerLg && 'lg:absolute lg:top-3.5 lg:right-3.5 lg:size-9',
            )}
          >
            <X aria-hidden className={cn(center && !cerrarAlRas ? 'size-4' : 'size-[18px]', centerLg && 'lg:size-4')} />
          </Dialog.Close>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Para el pie que va fijo abajo en celular (las hojas de la lista de espera que llegan a su tope, grupo 5 de la sexta
 * página de la 4c): los botones se ven siempre completos y lo que rueda pasa por debajo, escondido a 16 px de ellos (tapa
 * el espacio entre piezas de arriba, el aire de abajo y los lados de la hoja, sin moverlos). Sin aire propio arriba: va a 16 de lo
 * de en medio. Lo pegajoso se mide desde dentro del aire de la hoja: por eso baja ese mismo aire (`.hoja>.pie` del dibujo,
 * `bottom: -24px`), como la manija sube sus 12. En tableta y computadora no cuenta: la ventana se desplaza entera.
 */
export const PIE_FIJO =
  'max-[600px]:sticky max-[600px]:-bottom-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:z-10 max-[600px]:-mx-5 max-[600px]:px-5 max-[600px]:-mt-4 max-[600px]:pt-4 max-[600px]:-mb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:pb-[calc(env(safe-area-inset-bottom)+24px)] max-[600px]:bg-background';

/** El pie (`.pie` de linea.css): centrado, con 8 px entre piezas y 12 px de más arriba (su `padding: 12px 0 24px`). */
export function ASheetFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col items-center gap-2 pt-3 text-center', className)}>{children}</div>;
}
