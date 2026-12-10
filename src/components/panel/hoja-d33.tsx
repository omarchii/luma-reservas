'use client';

import { CircleAlert } from 'lucide-react';
import { createContext, Fragment, use, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { Sheet, type SheetProps } from '@/components/kit/sheet';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';

/*
 * La hoja de D-33 (spec del panel, parte 1, secciones 3 y 6.1; `b1hoja`, p1-linea.js:32-34): el ícono en su círculo,
 * el título al centro, el boleto de la clase, números grandes, renglones chicos de un renglón y los botones al centro.
 * Va sobre la `Sheet` de la 3d: en celular sube desde abajo; en computadora es un cuadro de 500 al centro
 * (p1-linea.css:21). Cuando algo falla el error va solo (D-54): toma el lugar de los renglones de apoyo y de las ligas
 * secundarias; lo elegido y lo escrito (`children`) y los botones se quedan.
 */

export type HojaD33Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icono: ReactNode;
  titulo: string;
  bajoTitulo?: ReactNode;
  /** El renglón bajo el título solo en computadora (en celular va menos texto, spec 3). */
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
  /** `BotonesHoja`, o `null` si lo de adentro pone los suyos. */
  botones: ReactNode;
  /**
   * Alto fijo, para buscar una alumna. En celular, casi toda la pantalla (el teclado no tapa la lista; `b1-alta`,
   * p1-linea.css:20). En computadora, 680 (lo que mide el cuadro en el dibujo con su lista) o el 86 % de la ventana: el plan
   * lo dejaba sin alto mínimo (p1-linea.css:21), pero el cuadro va centrado y, al cambiar la lista con cada letra, el campo
   * brincaba. La lista se desplaza adentro.
   */
  alta?: boolean;
  /** A dónde va el foco al abrir (`Sheet`). Sin esto, al título; en una hoja de un solo campo, a ese campo. */
  initialFocus?: SheetProps['initialFocus'];
  /** El id del renglón del error, para que el campo que falló lo nombre (`describedBy`). */
  idError?: string;
  className?: string;
  /** A dónde va el foco al cerrar, si lo que abrió la hoja ya no está. Sin esto, a lo que la abrió. */
  finalFocus?: SheetProps['finalFocus'];
};

type Encabezado = { icono: ReactNode; titulo: string; bajoTitulo?: ReactNode; bajoTituloSoloPc?: boolean; alta?: boolean };
const PonerEncabezado = createContext<((e: Encabezado | null) => void) | null>(null);
const HojaAbierta = createContext(true);

/** ¿La hoja de la que esto es parte sigue abierta? false mientras baja al cerrarse (lo de adentro sigue montado un momento). */
export const useHojaAbierta = () => use(HojaAbierta);

export function HojaD33({ open, onOpenChange, icono, titulo, bajoTitulo, bajoTituloSoloPc, alta, initialFocus, className, ...cuerpo }: HojaD33Props) {
  const [otro, setOtro] = useState<Encabezado | null>(null);
  const escritorio = useDesktop(); // de la 2c; `null` antes de saberlo: como celular
  const e = otro ?? { icono, titulo, bajoTitulo, bajoTituloSoloPc, alta };
  // Solo en computadora: en celular no se pasa (sin párrafo vacío ni descripción oculta para el lector).
  const verBajo = !!e.bajoTitulo && !(e.bajoTituloSoloPc && escritorio !== true);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={cuerpo.finalFocus}
      icon={e.icono}
      title={e.titulo}
      initialFocus={initialFocus}
      description={
        verBajo ? (
          // Centrado lo pone la Sheet con ícono; 15/1.4 en letra secundaria (b1-sub, p1-linea.css:15).
          <span className="block text-[0.9375rem] leading-[1.4]">{e.bajoTitulo}</span>
        ) : undefined
      }
      className={cn('lg:w-[min(31.25rem,calc(100vw-2.5rem))]', e.alta && 'max-lg:h-[94dvh] lg:h-[min(42.5rem,86dvh)]', className)}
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
 * la hoja): quien usa `PasosReservar` (que pone el suyo) no pone otro.
 */
export function CambiaEncabezado({ icono, titulo, bajoTitulo, bajoTituloSoloPc, alta }: { icono: ReactNode; titulo: string; bajoTitulo?: string; bajoTituloSoloPc?: boolean; alta?: boolean }) {
  const poner = use(PonerEncabezado);
  const iconoActual = useRef(icono);
  useLayoutEffect(() => {
    iconoActual.current = icono;
  });
  useLayoutEffect(() => {
    if (!poner) return;
    poner({ icono: iconoActual.current, titulo, bajoTitulo, bajoTituloSoloPc, alta });
    return () => poner(null);
  }, [poner, titulo, bajoTitulo, bajoTituloSoloPc, alta]);
  return null;
}

/** El cuerpo de la hoja, sin la hoja: el orden de D-33 y el error que va solo. `className` cambia el espacio entre piezas (B12: 14 en celular). */
export function CuerpoHojaD33({ boleto, children, apoyo, secundarias, error, idError, botones, className }: Pick<HojaD33Props, 'boleto' | 'children' | 'apoyo' | 'secundarias' | 'error' | 'idError' | 'botones' | 'className'>) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {boleto}
      {children}
      {error ? (
        // `key`: con cada error nuevo se vuelve a mecer (b5x-mece, p5-v2.css:231 y 252).
        <p key={error} id={idError} role="alert" className="mece flex items-start justify-center gap-2 self-center text-center text-[0.875rem] leading-[1.35] font-medium text-em">
          <CircleAlert className="size-5 shrink-0" strokeWidth={1.8} aria-hidden />
          <span>{error}</span>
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
      {botones}
    </div>
  );
}

/** Un renglón chico al centro: ícono en tierra y una frase de un renglón (b1-pie, p1-linea.css:43-45). */
export function Pie({ icono, children }: { icono: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 text-center text-[0.875rem] leading-[1.35] text-muted-ink [&>svg]:size-[1.125rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8] [&>svg]:text-em">
      {icono}
      <span>{children}</span>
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
        enFila && 'max-lg:[&>p]:flex-row max-lg:[&>p]:gap-2.5 max-lg:[&>p]:px-3.5 max-lg:[&>p]:py-2.5 max-lg:[&>p]:text-left max-lg:[&>p>svg]:hidden',
      )}
    >
      {children}
    </div>
  );
}

/**
 * Los botones de la hoja (d-seg-b, libre-d.css:610-614): en celular uno sobre otro, al centro, de 230; en computadora
 * en un renglón al centro, el principal a la derecha. `enFila`: en celular también en un renglón, el secundario chico a
 * la izquierda (b6-fila, p6-linea.css:31-34; nota del usuario en «Agregar una clase», ELECCIONES-P6). Si con la letra
 * grande los dos no caben en el renglón, el segundo baja: ninguno se corta.
 */
export function BotonesHoja({ principal, secundario, enFila = false }: { principal: ReactNode; secundario?: ReactNode; enFila?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 *:min-w-[14.375rem] lg:flex-row-reverse lg:flex-wrap lg:justify-center lg:gap-3 lg:*:min-w-0',
        enFila &&
          'max-lg:flex-row-reverse max-lg:flex-wrap max-lg:justify-center max-lg:self-stretch max-lg:*:min-w-0 max-lg:[&>:first-child]:min-w-fit max-lg:[&>:first-child]:flex-1 max-lg:[&>:nth-child(2)]:h-11 max-lg:[&>:nth-child(2)]:px-[1.125rem] max-lg:[&>:nth-child(2)]:text-[0.875rem]',
      )}
    >
      {principal}
      {secundario}
    </div>
  );
}

/** Un tropiezo dentro de la hoja (c-tro, libre-c.css:44-48, con el relleno de p1-linea.css:19). */
export function Tropiezo({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-1 text-center [&>svg]:size-[2.125rem] [&>svg]:stroke-[1.5] [&>svg]:text-em">
      {icono}
      <h3 className="font-heading text-[1.3125rem] leading-[1.2] font-normal">{titulo}</h3>
      {texto ? <p className="max-w-[20rem] text-[0.9375rem] text-muted-ink">{texto}</p> : null}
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
