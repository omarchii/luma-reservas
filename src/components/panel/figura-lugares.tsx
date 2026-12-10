'use client';

import { useId, type CSSProperties } from 'react';
import { TEXTO_LUGAR, elegible, resumenLugares, type EstadoLugar, type Lugar } from '@/lib/panel/lugares';
import { cn } from '@/lib/utils';

type Props = {
  lugares: Lugar[];
  /** `auto`: reformers en celular y círculos en computadora (G.fig del bloque 1). Solo en la chica. */
  forma?: 'auto' | 'circulos' | 'reformers';
  /** Solo en la grande: con esto, los lugares se eligen. */
  alElegir?: (l: Lugar) => void;
  /** La leyenda «Llegó · Faltó» arriba (semana pasada, sem6). */
  leyenda?: boolean;
  /**
   * La clase ya pasó: círculos de 13 (p6-linea.css:63) aunque nadie haya reservado. Sin ella, son de 13 cuando ya está toda
   * marcada; con la lista a medias siguen de 11, para que no brinquen con la primera marca.
   */
  pasada?: boolean;
  tamano?: 'chica' | 'grande';
  /** El nombre del grupo para el lector («Clase de las 10:00 AM», «Los cinco lugares»). */
  etiqueta: string;
  /** En la grande: el nombre de quien va a quedar en el elegido («Ivonne»). */
  paraQuien?: string;
};

export function FiguraLugares({ lugares, forma = 'auto', alElegir, leyenda = false, pasada = false, tamano = 'chica', etiqueta, paraQuien }: Props) {
  if (tamano === 'grande') return <Grande lugares={lugares} alElegir={alElegir} etiqueta={etiqueta} paraQuien={paraQuien} />;
  const hay = (...estados: EstadoLugar[]) => lugares.some((l) => estados.includes(l.estado));
  const de13 = pasada || (hay('llego', 'falto') && !hay('ocupado'));
  return (
    <span className="inline-flex flex-col gap-2">
      {leyenda ? <LeyendaLugares /> : null}
      <span role="img" aria-label={`${etiqueta}: ${resumenLugares(lugares)}`} className="inline-flex items-center">
        {forma !== 'circulos' ? (
          <span data-forma="reformers" className={cn('inline-flex gap-1', forma === 'auto' && 'lg:hidden')}>
            {lugares.map((l) => (
              <Reformer key={l.numero} estado={l.estado} />
            ))}
          </span>
        ) : null}
        {forma !== 'reformers' ? (
          <span data-forma="circulos" className={cn('inline-flex items-center gap-1', forma === 'auto' && 'hidden lg:inline-flex')}>
            {lugares.map((l) => (
              <Circulo key={l.numero} estado={l.estado} de13={de13} />
            ))}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/* La cruz del que faltó: dos barras de 1.5 × 7 a ±45° (p6-linea.css:60-61, 69-70). En rem, para que crezca con su círculo. */
const CRUZ =
  "before:absolute before:top-1/2 before:left-1/2 before:-mt-[0.21875rem] before:-ml-[0.046875rem] before:h-[0.4375rem] before:w-[0.09375rem] before:rotate-45 before:rounded-[1px] before:bg-em before:content-[''] after:absolute after:top-1/2 after:left-1/2 after:-mt-[0.21875rem] after:-ml-[0.046875rem] after:h-[0.4375rem] after:w-[0.09375rem] after:-rotate-45 after:rounded-[1px] after:bg-em after:content-['']";

/** Un círculo (pun, p1-linea.css:213-214; libre y tomado, libre-d.css:264-265; el que faltó, p6-linea.css:59-61, de 13 en la clase pasada, :62-63). */
function Circulo({ estado, de13 }: { estado: EstadoLugar; de13: boolean }) {
  return (
    <i
      aria-hidden
      data-estado={estado}
      className={cn(
        'relative block shrink-0 rounded-full',
        de13 ? 'size-[0.8125rem]' : 'size-[0.6875rem]',
        estado === 'libre' ? 'shadow-[inset_0_0_0_1.2px_var(--line-2)]' : estado === 'falto' ? `shadow-[inset_0_0_0_1.5px_var(--em)] ${CRUZ}` : 'bg-ink',
      )}
    />
  );
}

/** Un reformer visto desde arriba (ref, p1-linea.css:211-212): contorno si está libre, lleno si está tomado. */
function Reformer({ estado }: { estado: EstadoLugar }) {
  const lleno = estado !== 'libre' && estado !== 'falto';
  return (
    <svg aria-hidden data-estado={estado} viewBox="0 0 9 22" className={cn('h-[1.375rem] w-[0.5625rem] shrink-0', lleno ? 'text-ink' : estado === 'falto' ? 'text-em' : 'text-ink/34')}>
      {lleno ? (
        <path fill="currentColor" fillRule="evenodd" d="M3 0h3a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3zM4.5 3.6a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 0 0 0-3.4zM3 17h3a.6.6 0 0 1 0 1.2H3A.6.6 0 0 1 3 17z" />
      ) : (
        <>
          <rect x=".7" y=".7" width="7.6" height="20.6" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3 17.6h3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          {estado === 'falto' ? <path d="M2.6 8.6l3.8 3.8M6.4 8.6l-3.8 3.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /> : null}
        </>
      )}
    </svg>
  );
}

/** La leyenda de la clase pasada (b6-ley, p6-linea.css:64-70). */
export function LeyendaLugares() {
  return (
    <span className="flex flex-wrap items-center gap-x-[1.125rem] gap-y-1.5 text-[0.8125rem] text-muted-ink">
      <span className="inline-flex items-center gap-[0.4375rem] whitespace-nowrap">
        <i aria-hidden className="relative block size-[0.8125rem] shrink-0 rounded-full bg-ink" />
        Llegó
      </span>
      <span className="inline-flex items-center gap-[0.4375rem] whitespace-nowrap">
        <i aria-hidden className={`relative block size-[0.8125rem] shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_var(--em)] ${CRUZ}`} />
        Faltó
      </span>
      <span className="inline-flex items-center gap-[0.4375rem] whitespace-nowrap">
        <i aria-hidden className="relative block size-[0.8125rem] shrink-0 rounded-full shadow-[inset_0_0_0_1.2px_var(--line-2)]" />
        Lugar sin reservar
      </span>
    </span>
  );
}

const inicial = (s: string) => s.trim().charAt(0).toUpperCase();

function aria(l: Lugar, paraQuien?: string) {
  if (l.estado === 'elegido' && paraQuien) return `${l.etiqueta}, para ${paraQuien}`;
  // Con la lista empezada, también se dice si ya llegó o faltó: «Lugar 1, de Camila, llegó».
  if (l.alumna) return `${l.etiqueta}, de ${l.alumna}${l.estado === 'ocupado' ? '' : `, ${TEXTO_LUGAR[l.estado]}`}`;
  return `${l.etiqueta}, ${TEXTO_LUGAR[l.estado]}`;
}

/*
 * Los lugares para elegir uno (b1-lug, p1-linea.css:89-96). Hasta cinco van en un renglón de columnas iguales, como el
 * dibujo (`flex:1;min-width:0`), y la palabra que no cabe en su columna termina en «…». Con más de cinco, o si el
 * contenedor mide menos de 18rem (celular con la letra «Más grande»), bajan de renglón los que no caben, debajo de los de
 * arriba: cada columna mide al menos 44 (el toque) y lo que la palabra más larga (`--letras`; en Outfit, un nombre largo
 * mide unos 0.8ch por letra). El círculo cede hasta 44.
 */
const RENGLON =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(2.75rem,calc(var(--letras)*0.8ch))),1fr))] gap-x-1 gap-y-3 text-center text-[0.8125rem] leading-[1.4] text-muted-ink';
const MARCO = '@container/lugares w-full min-w-0';
const EN_UNO = '@min-[18rem]/lugares:grid-cols-[repeat(var(--lugares),minmax(0,1fr))]';
const RECORTA = '@min-[18rem]/lugares:overflow-hidden @min-[18rem]/lugares:text-ellipsis @min-[18rem]/lugares:[overflow-wrap:normal]';
const LUGAR = 'relative flex min-w-0 flex-col items-center gap-1.5';

function Grande({ lugares, alElegir, etiqueta, paraQuien }: Pick<Props, 'lugares' | 'alElegir' | 'etiqueta' | 'paraQuien'>) {
  const nombre = useId();
  // Sin `pointer-events`: al hundirse, el círculo se pinta encima del radio y el toque ya no terminaría en él.
  const circulo = (l: Lugar) =>
    cn(
      'pointer-events-none grid aspect-square w-full max-w-[3.25rem] min-w-11 place-items-center rounded-full text-[1.0625rem] font-semibold motion-safe:transition-[scale,background-color,color] motion-safe:duration-250 motion-safe:ease-ui motion-safe:peer-enabled:peer-active:scale-[.94]',
      l.estado === 'libre' && 'border-[1.5px] border-dashed border-line-2',
      (l.estado === 'ocupado' || l.estado === 'apartado' || l.estado === 'llego') && 'bg-arena text-ink',
      l.estado === 'elegido' && 'bg-ink text-background motion-safe:animate-[luma-pop_.22s_var(--e-ui)]',
      l.estado === 'falto' && 'text-em shadow-[inset_0_0_0_1.5px_var(--em)]',
      'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--em)',
    );
  const letra = (l: Lugar) => (l.estado === 'elegido' ? (paraQuien ? inicial(paraQuien) : l.numero) : l.alumna ? inicial(l.alumna) : l.numero);
  const abajo = (l: Lugar) => (l.estado === 'elegido' ? (paraQuien ?? 'Elegido') : l.estado === 'libre' ? 'Libre' : l.estado === 'apartado' ? 'Apartado' : (l.alumna ?? 'Ocupado'));
  const enUno = lugares.length <= 5;
  const renglon = cn(RENGLON, enUno && EN_UNO);
  const bajo = (l: Lugar) => cn('max-w-full', enUno && RECORTA, l.estado === 'elegido' && 'font-medium text-ink');
  // Al pasar el ratón, el nombre completo (el lector lo oye siempre, en `aria`).
  const completo = (l: Lugar) => (l.estado === 'elegido' ? paraQuien : (l.alumna ?? undefined));
  // El de quien va a quedar cuenta siempre, para que las columnas no cambien al elegir.
  const palabras = [...lugares.map(abajo), paraQuien ?? ''].flatMap((s) => s.split(/\s+/));
  const ancho = { '--letras': Math.max(...palabras.map((p) => p.length)), '--lugares': lugares.length } as CSSProperties;
  if (!alElegir) {
    return (
      <div className={MARCO}>
        <div role="group" aria-label={etiqueta} className={renglon} style={ancho}>
          {lugares.map((l) => (
            <span key={l.numero} role="img" aria-label={aria(l, paraQuien)} className={LUGAR}>
              <span aria-hidden className={circulo(l)}>{letra(l)}</span>
              <span aria-hidden title={completo(l)} className={bajo(l)}>{abajo(l)}</span>
            </span>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className={MARCO}>
      <fieldset className={cn('relative m-0 min-w-0 border-0 p-0', renglon)} style={ancho}>
        <legend className="sr-only">{etiqueta}</legend>
        {lugares.map((l) => (
          <label key={l.numero} title={completo(l)} className={LUGAR}>
            <input
              type="radio"
              name={nombre}
              value={l.numero}
              checked={l.estado === 'elegido'}
              disabled={!elegible(l)}
              onChange={() => alElegir(l)}
              aria-label={aria(l, paraQuien)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
            />
            <span aria-hidden className={circulo(l)}>{letra(l)}</span>
            <span aria-hidden className={bajo(l)}>{abajo(l)}</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}
