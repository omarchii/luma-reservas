'use client';

import { TriangleAlert } from 'lucide-react';
import { createContext, Fragment, use, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Sheet, type SheetProps } from '@/components/kit/sheet';
import { medirBotones, vigilarHoja } from '@/lib/panel/botones-fijos';
import { pxDelTeclado } from '@/lib/teclado';
import { cn } from '@/lib/utils';
import { useVentana } from '@/lib/use-ventana';

/*
 * La hoja de D-33 (spec del panel, parte 1, secciones 3 y 6.1; `b1hoja`, p1-linea.js:32-34): el ícono en su círculo,
 * el título al centro, el boleto de la clase, números grandes, renglones chicos de un renglón y los botones al centro.
 * Va sobre la `Sheet` de la 3d: en celular sube desde abajo; desde 600 (tableta y computadora, D-66) es un cuadro de 500 al centro
 * (p1-linea.css:21). Cuando algo falla el error va solo (D-54): toma el lugar de los renglones de apoyo y de las ligas
 * secundarias; lo elegido y lo escrito (`children`) y los botones se quedan.
 */

export type HojaD33Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icono: ReactNode;
  titulo: string;
  bajoTitulo?: ReactNode;
  /** El renglón bajo el título solo desde 600, en ventana (en celular va menos texto, spec 3; D-66). */
  bajoTituloSoloPc?: boolean;
  boleto?: ReactNode;
  children?: ReactNode;
  /** Renglones chicos (`Pie`), cada uno de un renglón. Con error no se pintan. */
  apoyo?: ReactNode[];
  /** Ligas secundarias bajo el apoyo. Con error no se pintan. */
  secundarias?: ReactNode;
  /**
   * Lo que falló, en una frase. Quien la usa hace `setError(null)` al empezar cada intento: si no, dos fallos seguidos con
   * el mismo texto no se vuelven a mecer ni a anunciar. La hoja no congela sus props: mientras baja al cerrarse sigue
   * pintando lo que recibe, así que quien la usa conserva su contenido (también este error) y lo cambia al volver a abrir.
   */
  error?: string | null;
  /**
   * El error, si parte en dos renglones, se reparte parejo (`.err{text-wrap:balance}`, dibujo de los casos de dinero 11 a 16,
   * 2026-12-12). Solo los errores de esos casos lo piden (el tope de un año y el paquete que cambió, en Ajustar).
   */
  errorParejo?: boolean;
  /** Un campo que va junto a los botones, debajo del apoyo o del error (el mensaje a las alumnas): no se queda fijo con ellos. */
  sobreBotones?: ReactNode;
  /** `BotonesHoja`, o `null` si lo de adentro pone los suyos. Si la hoja no cabe entera, se quedan fijos abajo. */
  botones: ReactNode;
  /**
   * Alto fijo, para buscar una alumna. En celular, 85 % del alto, el tope de toda hoja (D-64 y D-66: sin excepción por el
   * teclado; el teclado no tapa la lista). Desde 600 (ventana), 680 (lo que mide el cuadro en el dibujo con su lista) o el 86 % de la ventana: el plan
   * lo dejaba sin alto mínimo (p1-linea.css:21), pero el cuadro va centrado y, al cambiar la lista con cada letra, el campo
   * brincaba. La lista se desplaza adentro.
   */
  alta?: boolean;
  /** A dónde va el foco al abrir (`Sheet`). Sin esto, al título; en una hoja de un solo campo, a ese campo. */
  initialFocus?: SheetProps['initialFocus'];
  /** A dónde va el foco al cerrar (`Sheet`). Sin esto, a lo que abrió la hoja. */
  finalFocus?: SheetProps['finalFocus'];
  /** El id del renglón del error, para que el campo que falló lo nombre (`describedBy`). */
  idError?: string;
  /**
   * La hoja no trae botón para salir sin decidir: lleva la ✕ (`Sheet`, D-66). Solo «Cuáles ver», la pausa mientras decide,
   * buscar alumna, «Más» y el cajón de Publicar. Mientras guarda, en false: no hay ✕ ni salida.
   */
  sinSalida?: boolean;
  /** El título al centro sin ícono (`Sheet`, `centrado`). */
  centrado?: boolean;
  className?: string;
};

/** `sinSalida`: el paso que lo pone decide la ✕ (D-67); sin decirlo, la de la hoja. */
type Encabezado = { icono: ReactNode; titulo: string; bajoTitulo?: ReactNode; bajoTituloSoloPc?: boolean; alta?: boolean; centrado?: boolean; sinSalida?: boolean };
const PonerEncabezado = createContext<((e: Encabezado | null) => void) | null>(null);
const HojaAbierta = createContext(true);

/** ¿La hoja de la que esto es parte sigue abierta? false mientras baja al cerrarse (lo de adentro sigue montado un momento). */
export const useHojaAbierta = () => use(HojaAbierta);

export function HojaD33({ open, onOpenChange, icono, titulo, bajoTitulo, bajoTituloSoloPc, alta, initialFocus, finalFocus, sinSalida, centrado, className, ...cuerpo }: HojaD33Props) {
  const [otro, setOtro] = useState<Encabezado | null>(null);
  const ventana = useVentana(); // `null` antes de saberlo: como celular
  const e = otro ?? { icono, titulo, bajoTitulo, bajoTituloSoloPc, alta, centrado };
  // Solo en ventana (desde 600, D-66): en celular no se pasa (sin párrafo vacío ni descripción oculta para el lector).
  const verBajo = !!e.bajoTitulo && !(e.bajoTituloSoloPc && ventana !== true);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      icon={e.icono}
      centrado={e.centrado}
      title={e.titulo}
      initialFocus={initialFocus}
      finalFocus={finalFocus}
      sinSalida={otro?.sinSalida ?? sinSalida}
      description={
        verBajo ? (
          // Centrado lo pone la Sheet con ícono; 15/1.4 en letra secundaria (b1-sub, p1-linea.css:15).
          <span className="block text-[0.9375rem] leading-[1.4]">{e.bajoTitulo}</span>
        ) : undefined
      }
      className={cn('ventana:w-[min(31.25rem,calc(100vw-2.5rem))]', e.alta && 'h-[85dvh] ventana:h-[min(42.5rem,86dvh)]', className)}
    >
      <HojaAbierta value={open}>
        <PonerEncabezado value={setOtro}>
          <CuerpoHojaD33 {...cuerpo} />
        </PonerEncabezado>
      </HojaAbierta>
    </Sheet>
  );
}

/**
 * Lo que vive dentro de una `HojaD33` y es otro paso (cancelar su reserva, vender y reservar) cambia el ícono, el
 * título y el alto de la hoja sin cerrarla. Se actualiza cuando cambia el título o el renglón (el ícono, con ellos).
 * **Un solo `CambiaEncabezado` montado a la vez** (es un solo lugar: dos se pisan y, al desmontarse uno, vuelve el de
 * la hoja): quien usa `PasosReservar` (que pone el suyo) no pone otro. `sinSalida`: el paso decide la ✕ (D-67); sin decirlo,
 * la de la hoja. `sinSalida={false}`: el paso trae su «No…» y va sin la ✕ aunque la hoja la lleve (D-69). Un paso con
 * «Regresar» lleva la ✕ además (D-69, punto 4; crítica 1, 2026-12-15: «Vender y reservar»), menos mientras guarda.
 */
export function CambiaEncabezado({ icono, titulo, bajoTitulo, bajoTituloSoloPc, alta, centrado, sinSalida }: { icono: ReactNode; titulo: string; bajoTitulo?: string; bajoTituloSoloPc?: boolean; alta?: boolean; centrado?: boolean; sinSalida?: boolean }) {
  const poner = use(PonerEncabezado);
  const iconoActual = useRef(icono);
  useLayoutEffect(() => {
    iconoActual.current = icono;
  });
  useLayoutEffect(() => {
    if (!poner) return;
    poner({ icono: iconoActual.current, titulo, bajoTitulo, bajoTituloSoloPc, alta, centrado, sinSalida });
    return () => poner(null);
  }, [poner, titulo, bajoTitulo, bajoTituloSoloPc, alta, centrado, sinSalida]);
  return null;
}

/**
 * Cuánto miden los botones si hay que dejarlos fijos, o 0 si la hoja cabe entera (o fijos taparían mucho: `medirBotones`). Se
 * mide el lado que se desplaza de la `Sheet`; fuera de una hoja, o con un campo entre los botones, nunca se fijan.
 */
function useBotonesFijos() {
  const cuerpo = useRef<HTMLDivElement>(null);
  const zonaBotones = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState(0);
  const medir = useCallback(() => {
    const zona = cuerpo.current?.closest<HTMLElement>('[data-desplaza]');
    if (!zona) return;
    const b = zonaBotones.current;
    const relleno = (el: HTMLElement) => parseFloat(getComputedStyle(el).paddingBottom);
    const rellenoBotones = b ? relleno(b) : 0;
    setAlto(
      medirBotones({
        contenido: zona.scrollHeight,
        visible: zona.clientHeight,
        teclado: pxDelTeclado(),
        botones: b && !b.querySelector('input, textarea, select') ? b.offsetHeight - rellenoBotones : 0,
        rellenoBotones,
        rellenoHoja: relleno(zona),
        // `pb-7`, con la letra que haya elegido.
        abajo: 1.75 * parseFloat(getComputedStyle(document.documentElement).fontSize),
      }),
    );
  }, []);
  // En cada cambio y antes de pintar: al pasar de un paso a otro, los botones no parpadean.
  useLayoutEffect(medir);
  useLayoutEffect(() => {
    const zona = cuerpo.current?.closest('[data-desplaza]');
    return cuerpo.current && zona ? vigilarHoja([zona, cuerpo.current], medir) : undefined;
  }, [medir]);
  return { cuerpo, zonaBotones, alto };
}

/*
 * Fijos: a lo ancho de la hoja (los márgenes son su relleno), con su fondo y 28 abajo, lo que la hoja deja, más la orilla del
 * iPhone (como el pie de la `Sheet`). Lo que se
 * desplaza se desvanece en los 16 de arriba.
 */
const FIJOS =
  'sticky bottom-0 z-10 -mx-6 bg-background px-6 pb-[calc(1.75rem+env(safe-area-inset-bottom))] before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:bg-linear-to-t before:from-background before:to-transparent ventana:-mx-8 ventana:rounded-b-[1.5rem] ventana:px-8';
/** Con los botones fijos, lo que recibe el foco con Tab se sube hasta quedar encima de ellos. */
/** En celular, mientras un campo de la hoja dice que el teclado está arriba (`data-teclado`, buscar alumna), el boleto se guarda. */
const GUARDA_EL_BOLETO = 'max-ventana:has-[[data-teclado]]:[&>[data-boleto]]:hidden';
const LIBRA_LOS_BOTONES = '[&>:not([data-botones])]:scroll-mb-(--alto-botones) [&>:not([data-botones])_*]:scroll-mb-(--alto-botones)';

/** El cuerpo de la hoja, sin la hoja: el orden de D-33 y el error que va solo. `className` cambia el espacio entre piezas (B12: 14 en celular). */
export function CuerpoHojaD33({
  boleto,
  children,
  apoyo,
  secundarias,
  error,
  errorParejo = false,
  idError,
  sobreBotones,
  botones,
  className,
}: Pick<HojaD33Props, 'boleto' | 'children' | 'apoyo' | 'secundarias' | 'error' | 'errorParejo' | 'idError' | 'sobreBotones' | 'botones' | 'className'>) {
  const { cuerpo, zonaBotones, alto } = useBotonesFijos();
  // Con los botones fijos, el error puede quedar más abajo de lo que se ve: se sube hasta verse. Si ya se ve, nada se mueve.
  useEffect(() => {
    if (error && alto) cuerpo.current?.querySelector(':scope > [role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }, [error, alto, cuerpo]);
  return (
    <div ref={cuerpo} style={alto ? ({ '--alto-botones': `${alto + 16}px` } as CSSProperties) : undefined} className={cn('flex flex-col gap-4', GUARDA_EL_BOLETO, alto > 0 && LIBRA_LOS_BOTONES, className)}>
      {boleto}
      {children}
      {error ? (
        // `key`: con cada error nuevo se vuelve a mecer (b5x-mece, p5-v2.css:231 y 252).
        // Como el dibujo de la crítica 1 (c1a-pro; el usuario lo pidió para toda hoja, 2026-12-16): el triángulo de 20 fuera
        // del texto, arriba, y 8 de espacio (`c-err`, libre-c.css:118-119); el conjunto al centro (`.b1-c`, p1-linea; c1-a.css:54)
        // y el texto a la izquierda en su caja, sin una palabra sola (c1-a.css:55). En celular el texto parte a 272
        // (c1-a.css:92); en ventana, sin tope.
        <p key={error} id={idError} role="alert" className="mece flex items-start justify-center gap-2 self-center text-[0.875rem] leading-[1.35] font-medium text-em">
          <TriangleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
          <span className={cn('text-left max-ventana:max-w-[17rem]', errorParejo ? 'text-balance' : 'text-pretty')}>{error}</span>
        </p>
      ) : (
        <>
          {apoyo && apoyo.length > 0 ? (
            <div className="flex flex-col gap-2">
              {apoyo.map((p, i) => (
                <Fragment key={i}>{p}</Fragment>
              ))}
            </div>
          ) : null}
          {secundarias}
        </>
      )}
      {sobreBotones}
      {botones ? (
        // El mismo espacio entre piezas que el cuerpo, por si trae más de una.
        <div ref={zonaBotones} data-botones={alto ? 'fijos' : ''} className={cn('flex flex-col gap-[inherit]', alto > 0 && FIJOS)}>
          {botones}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Un renglón chico al centro: ícono de 18 en tierra, 8 de espacio y la frase (b1-pie, linea.css:1071-1072 del bloque 10;
 * el ícono `i ch`, linea.css:168). Si la frase parte en dos renglones, el texto va a la izquierda, pegado a su ícono, y el
 * ícono queda a la mitad de los dos renglones (`.b1-pie span{text-align:left}`, linea.css:1964; `align-items:center`,
 * linea.css:1071). Dentro de una hoja, los renglones se emparejan para no dejar una palabra sola (hojas.css:73). `parejo`:
 * también fuera de una hoja (`.pie span{text-wrap:balance}`, dibujo de los casos de dinero 11 a 16, 2026-12-12); solo los
 * renglones de esos casos lo piden.
 */
export function Pie({ icono, children, parejo = false }: { icono: ReactNode; children: ReactNode; parejo?: boolean }) {
  return (
    <p className="flex items-center justify-center gap-2 text-center text-[0.875rem] leading-[1.35] text-muted-ink [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8] [&>svg]:text-em">
      {icono}
      <span className={cn('text-left in-[[data-desplaza]]:text-balance', parejo && 'text-balance')}>{children}</span>
    </p>
  );
}

/** El número grande (b1-num, p1-linea.css:38-41). */
export function NumeroGrande({ valor, etiqueta, icono }: { valor: number | string; etiqueta: string; icono?: ReactNode }) {
  return (
    <p className="flex flex-col items-center gap-1 rounded-[1.25rem] bg-surface px-2.5 py-3.5 text-center shadow-card [&>svg]:size-[1.375rem] [&>svg]:stroke-[1.8] [&>svg]:text-em">
      {icono}
      <b className="font-heading text-[1.75rem] leading-[1.1] font-normal whitespace-nowrap">{valor}</b>
      <span className="text-[0.8125rem] leading-[1.3] text-muted-ink">{etiqueta}</span>
    </p>
  );
}

/**
 * Los números grandes en columnas iguales (b1-nums, p1-linea.css:37). `enFila`: en celular, cada número en renglón,
 * número y texto lado a lado, `10 14`, 10 entre ellos y sin ícono (`.b1-nf .b1-num`, p1-linea.css:202-203; la hoja de
 * ajustar de Alumnas y cerrar un día, B12; cambio aceptado 26). En computadora, igual que sin él.
 */
export function NumerosGrandes({ children, enFila = false }: { children: ReactNode; enFila?: boolean }) {
  return (
    <div
      className={cn(
        'grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-2',
        enFila && 'max-ventana:[&>p]:flex-row max-ventana:[&>p]:gap-2.5 max-ventana:[&>p]:px-3.5 max-ventana:[&>p]:py-2.5 max-ventana:[&>p]:text-left max-ventana:[&>p>svg]:hidden',
      )}
    >
      {children}
    </div>
  );
}

/**
 * Los botones de la hoja (d-seg-b, libre-d.css:610-614): en celular uno sobre otro, al centro, de 230; desde 600
 * en un renglón al centro, el principal a la derecha. `enFila`: en celular también en un renglón, el secundario chico a
 * la izquierda (b6-fila, p6-linea.css:31-34; nota del usuario en «Agregar una clase», ELECCIONES-P6). Si con la letra
 * grande los dos no caben en el renglón, el segundo baja: ninguno se corta.
 */
export function BotonesHoja({ principal, secundario, enFila = false }: { principal: ReactNode; secundario?: ReactNode; enFila?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 *:min-w-[14.375rem] ventana:flex-row-reverse ventana:flex-wrap ventana:justify-center ventana:gap-3 ventana:*:min-w-0',
        enFila &&
          'max-ventana:flex-row-reverse max-ventana:flex-wrap max-ventana:justify-center max-ventana:self-stretch max-ventana:*:min-w-0 max-ventana:[&>:first-child]:min-w-fit max-ventana:[&>:first-child]:flex-1 max-ventana:[&>:nth-child(2)]:h-11 max-ventana:[&>:nth-child(2)]:px-[1.125rem] max-ventana:[&>:nth-child(2)]:text-[0.875rem]',
      )}
    >
      {principal}
      {secundario}
    </div>
  );
}

/**
 * Un tropiezo dentro de la hoja (c-tro, libre-c.css:44-48, con el relleno de p1-linea.css:19). `parejo`: el renglón se reparte
 * parejo, título y renglón (m-tro h3 y p, alumnas-apartados-3/linea.css:411-412; solo el caso 11 del dinero).
 */
export function Tropiezo({ icono, titulo, texto, parejo = false }: { icono: ReactNode; titulo: string; texto?: string; parejo?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 py-1 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em">
      {icono}
      <h3 className={cn('font-heading text-[1.3125rem] leading-[1.2] font-normal', parejo && 'text-balance')}>{titulo}</h3>
      {texto ? <p className={cn('max-w-[20rem] text-[0.9375rem] text-muted-ink', parejo && 'text-balance')}>{texto}</p> : null}
    </div>
  );
}

/**
 * La foto de una alumna en lugar del ícono (b1-avg, p1-linea.css:142: 64 en vez del círculo de 56). La `Sheet` la pone
 * en su círculo de 56; con `-m-1` cabe en él y lo tapa entero.
 */
export function FotoHoja({ nombre, src }: { nombre: string; src?: string | null }) {
  return <Avatar name={nombre} src={src} className="-m-1 size-16 text-2xl" />;
}
