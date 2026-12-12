'use client';

import { CalendarX2, Check, ChevronRight, CircleX, Lock } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { Cuando } from '@/app/panel/clases/cuando';
import { useAhora, useReleer } from '@/app/panel/clases/use-reloj';
import { Foto } from '@/components/panel/boleto-clase';
import { buttonVariants } from '@/components/ui/button';
import { studioDate, timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { HREF_SEMANA, hrefDeClase, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { plural, sinClasesHoy, textoDeCierre } from '@/lib/equipo/inicio/textos';
import { clasesALaVista, laQueSigue } from '@/lib/panel/clases/dia';
import { limitesDeLectura } from '@/lib/panel/clases/reloj';
import { faltaLista, llegaron } from '@/lib/panel/lugares';
import { hayLugarLibre, textoLugares } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import { titulosDeClases } from './titulos';
import type { PropsVista, Vista } from './vistas';

/**
 * Las clases de hoy (spec 5.5). En celular, una tarjeta por cada una que todavía no termina (`claseCel`, libre-d.js:130;
 * `.d-cc`, libre-d.css:173-180, y más juntas, :584-586); en tableta, las mismas de dos en dos (`clCel8`, p9-inicio.js:85;
 * p9-inicio.css:116-120); en computadora, todas, en renglones dentro de la tarjeta (`clPc8`, p9-inicio.js:101; `.d-fr`,
 * libre-d.css:182-200), y con la lista a 470 o menos (1024 con el menú abierto) el renglón se aprieta (p9-inicio.css:81-85).
 * Con otras en pie, una cancelada sale tachada, como en Clases (p1-linea.css:135-139); la que se canceló al cerrar el día,
 * la mañana o la tarde no sale (`clasesALaVista`, como en Clases). Lo cerrado lo dice un renglón con candado (2B, ELECCIONES-P9):
 * con clases en pie, la mañana arriba de ellas y la tarde (o el día cerrado con una ya empezada) abajo; sin ninguna, el renglón
 * de «sin clases», con candado si lo cerraron (`cierre`, de la lectura: a la coach, el día, su turno o desde qué hora). Pinta con la hora
 * que le dan (`ahora`): el muestrario y las pruebas la fijan; en el Inicio la da el reloj (`VistaClases`).
 */
export function ClasesHoy({ datos: { clases: leidas, cierre }, quien, ahora }: PropsVista<'clases'>) {
  const esCoach = quien === 'coach';
  const datos = clasesALaVista(leidas);
  // La primera en pie que no ha empezado: solo ella dice «Sigue en 8 min» (`sigueH`, libre-d.js:137).
  const sigue = laQueSigue(datos, ahora)?.id;
  // Si se cerró el día, no hay clases aunque la lectura las traiga canceladas (la misma cuenta que la frase de la foto).
  const enPie = datos.filter((c) => c.status === 'programada');
  const hay = enPie.length > 0;
  const acabaron = hay && enPie.every((c) => c.terminada);
  // «Ver todo el día» solo mientras falte alguna (p9-inicio.js:87): ni sin clases ni cuando ya terminaron todas.
  const verDia = !esCoach && hay && !acabaron;
  // En tableta van de dos en dos y la que sobra va al centro (p9-inicio.css:119). Cuentan las que se ven: las que no han terminado.
  const aLaVista = datos.filter((c) => !c.terminada);
  const sola = aLaVista.length % 2 === 1 ? aLaVista.at(-1)?.id : undefined;
  // El renglón del candado junto a las clases: la mañana, arriba (elegido el 2026-12-12); lo demás, abajo. Se queda todo el día.
  const junto = hay && cierre ? { texto: textoDeCierre(cierre.parte, cierre.desde), arriba: cierre.parte === 'manana' } : null;
  const abajo = junto !== null && !junto.arriba;
  const liga = (href: string, texto: string, className: string) => (
    // Sin sumarle alto al renglón del título (`.d-sec .c-tx`, libre-d.css:23), y los 44 para el dedo.
    <Link href={href} className={cn(buttonVariants({ variant: 'link' }), className)}>
      {texto}
    </Link>
  );
  return (
    <Marco
      id="clases"
      {...titulosDeClases(quien)}
      liga={
        <>
          {/* En tableta baja al centro, después de las tarjetas. */}
          {verDia && liga(hrefDelDia(studioDate(ahora)), 'Ver todo el día', '-my-2 min-[600px]:hidden')}
          {/* Con 8 menos de lado, a 1024 cabe junto al título sin partirlo. */}
          {liga(HREF_SEMANA, 'Ver la semana', '-my-2.5 -ml-2 max-lg:hidden')}
        </>
      }
      className="@container/clases"
    >
      {!hay &&
        (cierre ? (
          // Lo que se llevó sus clases (regla 3): el día, el turno o, con una clase de otra en pie, desde qué hora (grupo G, la a)).
          // Ese es más largo: si no cabe en una línea (390; 1024 con el menú abierto), dos parejas, sin separar «las 9:00 AM»
          // (`.p9-lin.p9b-2r`, p9b-cerrado.css).
          <Vacio icono={<Lock />} parejas={cierre.desde !== null}>
            {cierre.desde ? textoDeCierre(cierre.parte, cierre.desde).replace(/ (\d+:\d\d) (AM|PM)/, '\u00a0$1\u00a0$2') : textoDeCierre(cierre.parte)}
          </Vacio>
        ) : (
          <Vacio icono={<CalendarX2 />}>{sinClasesHoy(esCoach)}</Vacio>
        ))}
      {junto?.arriba && <RenglonDeCierre arriba>{junto.texto}</RenglonDeCierre>}
      {acabaron && (
        <Vacio icono={<Check />} className="lg:hidden">
          Ya terminaron las clases de hoy.
        </Vacio>
      )}
      {hay && (
        // `fila`: el ancho de la lista en computadora es el de `.d-lst` del dibujo (su tarjeta menos 8 de cada lado), el que mide su `@container`.
        <ul
          className={cn(
            'flex flex-col gap-2 lg:@container/fila lg:-mx-4 lg:gap-0',
            // Al pie de la tarjeta, 8 sobre la orilla (`.d-lst`); con el renglón de abajo, lo pone él.
            !abajo && 'lg:-mb-4',
            // Ya terminadas todas, en celular y tableta solo va la frase (la rejilla de la tableta le ganaría a `hidden`).
            acabaron ? 'max-lg:hidden' : 'min-[600px]:max-lg:grid min-[600px]:max-lg:grid-cols-2 min-[600px]:max-lg:gap-3',
          )}
        >
          {datos.map((c, i) => (
            <li
              key={c.id}
              style={{ '--i': Math.min(i, 4) } as React.CSSProperties}
              // La línea entre dos renglones, a 16 de cada lado (`.d-fr+.d-fr::before`, libre-d.css:185).
              className={cn(
                'rise relative lg:not-first:before:absolute lg:not-first:before:inset-x-4 lg:not-first:before:top-0 lg:not-first:before:border-t lg:not-first:before:border-line',
                c.terminada && 'max-lg:hidden',
                c.id === sola && 'min-[600px]:max-lg:col-span-2 min-[600px]:max-lg:w-[calc(50%-6px)] min-[600px]:max-lg:justify-self-center',
              )}
            >
              <UnaClase clase={c} esCoach={esCoach} ahora={ahora} sigue={c.id === sigue} />
            </li>
          ))}
        </ul>
      )}
      {junto && !junto.arriba && <RenglonDeCierre>{junto.texto}</RenglonDeCierre>}
      {/* «Ver todo el día» en tableta: al centro, después de las tarjetas (`.p9-vd`, p9-inicio.css:120). */}
      {verDia && <p className="mt-1.5 -mb-1.5 hidden justify-center min-[600px]:max-lg:flex">{liga(hrefDelDia(studioDate(ahora)), 'Ver todo el día', '')}</p>}
    </Marco>
  );
}

/**
 * «Las clases de hoy» con la página abierta: el reloj de Clases (`useAhora`, desde la hora de la lectura) hace avanzar «Sigue
 * en N min» y «En clase», y `useReleer` vuelve a leer la página cuando termina una clase en pie (lo que dice de sus lugares y
 * de la lista sale del servidor) y a medianoche. El Inicio no sabe cuándo abre la lista de cada clase (no lee las reglas):
 * eso lo trae la lectura de la clase al terminar.
 */
export const VistaClases: Vista<'clases'> = (props) => {
  const leido = props.ahora.getTime();
  const ahora = useAhora(leido);
  const limites = useMemo(
    () => limitesDeLectura(props.datos.clases.map((c) => ({ ...c, acceso: { esSuya: false } })), { hoy: studioDate(new Date(leido)), listaAbreMinutos: 0 }),
    [props.datos.clases, leido],
  );
  useReleer({ limites, leido, ahora, yendo: false, fallo: false });
  return <ClasesHoy {...props} ahora={ahora} />;
};

/**
 * Sin clases que enseñar: su ícono y una frase (`.p9-lin`, p9-inicio.css:47-50). En celular lleva su tarjeta (`.d-tj.p9-lt`), en
 * tableta va al centro; en computadora, dentro de la lista (`.p9-lp`, p9-inicio.css:50): su ícono, a 55 del centro del título
 * (el renglón del título del dibujo mide 56 por la liga de 44), y 20 sobre la orilla.
 */
function Vacio({ icono, parejas = false, className, children }: { icono: React.ReactNode; parejas?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      data-vacio=""
      className={cn(
        'flex items-center gap-3 max-lg:rounded-card max-lg:bg-surface max-lg:px-4.5 max-lg:py-3.5 max-lg:shadow-card min-[600px]:max-lg:justify-center lg:mt-[7px] lg:-mb-1',
        className,
      )}
    >
      {/* El ícono en gris, como la frase (carbón al 75 %). */}
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-muted-ink shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]">
        {icono}
      </span>
      <p className={cn('text-[0.9375rem] text-muted-ink', parejas && 'text-balance')}>{children}</p>
    </div>
  );
}

/**
 * El renglón del candado (`.b1-pie.p9-cer`, p9-inicio.css:58-59 y p1-linea.css:43-44; p9b-cerrado.css): 14 px, renglón de 1.35,
 * gris (carbón al 75 %), candado de 18 en tierra a 8 del texto; sin caja ni relleno. El candado es adorno: lo dice el texto.
 * En celular, con 4 a los lados: `arriba` (la mañana) a 14 del título (2 más los 12 del marco) y a 12 de la primera tarjeta;
 * abajo, a 22 de la última (10 más los 12 de la columna del dibujo), también bajo «Ya terminaron las clases de hoy.». En
 * tableta, al centro. En computadora, a lo ancho de la lista: arriba, bajo el título con relleno 6/16/12 y la línea fina
 * abajo; abajo, al pie con relleno 12/16/10 y la línea arriba. Entra con las tarjetas: baja 4 px y aparece en .25 s
 * (`p9-sale`, p9-inicio.css:65; con «reducir movimiento», quieto: globals.css).
 */
function RenglonDeCierre({ arriba = false, children }: { arriba?: boolean; children: React.ReactNode }) {
  return (
    <p
      data-cierre={arriba ? 'arriba' : 'abajo'}
      className={cn(
        'flex items-center gap-2 px-1 text-[0.875rem] leading-[1.35] text-muted-ink min-[600px]:max-lg:justify-center',
        'transition-[opacity,translate] duration-250 ease-ui starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none',
        'lg:-mx-4 lg:border-line lg:px-4',
        arriba ? 'mt-0.5 mb-3 lg:my-0 lg:border-b lg:pt-1.5 lg:pb-3' : 'mt-[1.375rem] lg:mt-0 lg:-mb-4 lg:border-t lg:pt-3 lg:pb-2.5',
      )}
    >
      <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      <span>{children}</span>
    </p>
  );
}

/** Desde una hora antes, «Sigue en 8 min»; en curso, «En clase»; después, «Ya terminó» (`cuando`, libre-d.js:33). */
function cuandoEs(c: ClaseEquipo, ahora: Date, sigue: boolean): string | null {
  if (c.terminada) return 'Ya terminó';
  if (c.startsAt <= ahora) return 'En clase';
  const min = Math.max(1, Math.round((c.startsAt.getTime() - ahora.getTime()) / 60_000));
  return sigue && min <= 60 ? `Sigue en ${min} min` : null;
}

/** Ya terminó y se pasó lista: se sabe cuántas llegaron. */
const conLista = (c: ClaseEquipo) => c.terminada && !faltaLista(c);

/**
 * Sus lugares: «4 de 5» o «Llena» (lo apartado para la lista de espera no es lugar libre). Ya terminada, cuántas llegaron, como
 * en Clases; pero mientras falte pasar lista no se sabe: siguen sus lugares, y nunca «Llena», que ya no importa.
 */
function lugaresDe(c: ClaseEquipo): string {
  const deCuantos = `${c.ocupados} de ${c.lugares.length}`;
  if (!c.terminada) return hayLugarLibre(c) ? deCuantos : 'Llena';
  if (!conLista(c)) return deCuantos;
  const n = llegaron(c);
  return c.ocupados === 0 ? 'Nadie reservó' : n === 1 ? 'Llegó 1' : `Llegaron ${n}`;
}

/**
 * El renglón del dibujo (`.d-fr`), en toda la computadora: la hora, la foto, el nombre, los lugares y la flecha. Con la lista a
 * 470 o menos (`@max-[29.4375rem]/fila`, en rem para que crezca con la letra «Más grande») se van la foto y la flecha antes
 * que encimar, y la hora baja a 22 (p9-inicio.css:85). Las clases van escritas enteras: Tailwind no ve las que se arman con
 * una plantilla.
 */

function UnaClase({ clase: c, esCoach, ahora, sigue }: { clase: ClaseEquipo; esCoach: boolean; ahora: Date; sigue: boolean }) {
  const cancelada = c.status === 'cancelada';
  const cuando = cancelada ? null : cuandoEs(c, ahora, sigue);
  const lugares = cancelada ? null : lugaresDe(c);
  // «con Mary Tere», como el dibujo y la frase de la foto. A la coach, sus alumnas en lugar de su propio nombre, también ya
  // terminada (`nAl`, p9-inicio.js:112: «Llegaron 5» va a la derecha) y cancelada (bloque 9: «3 alumnas» sigue bajo la hora);
  // sin reservas, «Nadie reservó» lo dice todo, y de una cancelada sin nadie no hay a quién contar.
  const quien = !esCoach
    ? `con ${c.coach.short}`
    : cancelada
      ? c.ocupados > 0
        ? plural(c.ocupados, 'alumna', 'alumnas')
        : null
      : conLista(c) && c.ocupados === 0
        ? lugares
        : plural(c.ocupados, 'alumna', 'alumnas');
  // En el renglón ancho, abajo del nombre va cómo va o cuántos quedan; si está llena, nada: ya lo dice «Llena», a la derecha.
  const quedan = cancelada || cuando || !hayLugarLibre(c) ? null : textoLugares(c);
  const aLaDerecha = lugares === quien ? null : lugares;
  const foto = !esCoach && <Foto coach={c.coach} cancelada={cancelada} lista />;
  // «Ya terminó» va en gris, sin punto y sin peso (`.d-cu-t.no`, libre-d.css:19; elección 3 del bloque 9): el punto tierra, que
  // late, queda para lo que pasa (`.d-cu-t`, libre-d.css:17-18, :530).
  const marca = cancelada ? (
    <Cancelada />
  ) : cuando === 'Ya terminó' ? (
    <Cuando texto={cuando} punto={false} className="text-[0.875rem] whitespace-nowrap text-muted-ink" />
  ) : cuando ? (
    <Cuando texto={cuando} punto className="text-[0.875rem] text-em" />
  ) : null;
  return (
    <Link
      href={hrefDeClase(c)}
      aria-label={[timeLabel(c.time), quien, cancelada ? 'Cancelada' : lugares === quien ? null : lugares, cuando].filter(Boolean).join(', ')}
      className={cn(
        // En tableta, las dos de un renglón con el mismo alto.
        'group block rounded-card bg-surface shadow-card outline-none min-[600px]:max-lg:h-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink focus-visible:outline-solid',
        'transition-[scale,background-color] duration-200 ease-ui active:scale-[.975] motion-reduce:transition-none motion-reduce:active:scale-100',
        'lg:rounded-[1rem] lg:bg-transparent lg:shadow-none lg:hover:bg-background lg:focus-visible:-outline-offset-2',
      )}
    >
      <span
        className={cn(
          'flex min-h-20 flex-wrap items-center gap-x-3.5 gap-y-1 py-3 pr-4.5 lg:hidden min-[600px]:max-lg:h-full',
          // Sin la foto, 20 (`.d-cc.sinf`). En un celular angosto o con la letra «Más grande», la foto es lo primero que se quita; en
          // la tableta angosta (la lista de menos de 604, en rem para que crezca con la letra) también, porque dos no caben con ella
          // (p9-inicio.css:118).
          esCoach
            ? 'pl-5'
            : 'pl-3 max-lg:@max-[19rem]/clases:pl-5 max-lg:@max-[19rem]/clases:[&_[data-foto]]:hidden min-[600px]:max-lg:@max-[37.75rem]/clases:pl-5 min-[600px]:max-lg:@max-[37.75rem]/clases:[&_[data-foto]]:hidden',
        )}
      >
        {foto && <span data-foto="" className="contents">{foto}</span>}
        <span className="flex min-w-0 flex-[1_1_6rem] flex-col items-start gap-[0.4375rem]">
          <Hora time={c.time} tachada={cancelada} className="text-[1.75rem] lg:text-[1.5rem]" />
          {quien && <span className="text-[0.9375rem] leading-[1.2] [overflow-wrap:anywhere] text-muted-ink">{quien}</span>}
        </span>
        {/* Si no cabe al lado (letra «Más grande»), baja debajo, a la derecha. */}
        <span className="ml-auto flex shrink-0 flex-col items-end gap-[0.3125rem] text-right empty:hidden">
          {!esCoach && lugares && <b className="text-[0.9375rem] font-medium">{lugares}</b>}
          {marca}
        </span>
      </span>
      <span className="hidden min-h-[4.125rem] items-center gap-4.5 px-4 py-2 lg:flex @max-[29.4375rem]/fila:gap-2.5 @max-[29.4375rem]/fila:px-2.5">
        <Hora time={c.time} tachada={cancelada} className="w-32 shrink-0 text-[1.875rem] @max-[29.4375rem]/fila:w-auto @max-[29.4375rem]/fila:min-w-[5.125rem] @max-[29.4375rem]/fila:text-[1.375rem]" />
        {foto && (
          <span data-foto="" className="contents @max-[29.4375rem]/fila:hidden">
            {foto}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-px leading-[1.35]">
          {/* Cabe en un renglón con los nombres de siempre. Si no cabe (un nombre muy largo, o la letra «Más grande»), parte en dos y
              no se corta con «…» como en p9-inicio.css:84: «nada se corta» (CLAUDE.md, «Todas las pantallas son responsivas»). */}
          {quien && <b className="max-w-full text-[1.0625rem] font-medium [overflow-wrap:anywhere]">{quien}</b>}
          {marca ?? (quedan && <span className="text-[0.875rem] text-muted-ink">{quedan}</span>)}
        </span>
        {aLaDerecha && <b className="text-[0.9375rem] font-medium whitespace-nowrap">{aLaDerecha}</b>}
        <ChevronRight
          aria-hidden
          strokeWidth={1.8}
          className="size-[1.125rem] shrink-0 text-muted-ink transition-transform duration-200 ease-ui group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 @max-[29.4375rem]/fila:hidden"
        />
      </span>
    </Link>
  );
}

/**
 * La hora (`.d-h`, libre-d.css:7-8): serif, con «AM» chico en Outfit. Cancelada, toda apagada y tachada, «AM» también
 * (p9-inicio.css:23): a .55 y no al .5 del dibujo, por contraste (como `BoletoClase`).
 */
function Hora({ time, tachada, className }: { time: string; tachada: boolean; className: string }) {
  const [hm, ap] = timeLabel(time).split(' ');
  // Una raya por pieza, de 1.5 y en carbón como la del dibujo: puesta en toda la hora, en «AM» (de otro tamaño) caería debajo.
  const raya = tachada && 'line-through decoration-ink decoration-[1.5px]';
  return (
    <b className={cn('font-heading font-normal whitespace-nowrap', className, 'leading-none', tachada && 'opacity-55')}>
      <span className={cn(raya)}>{hm}</span>
      <span className={cn('ml-[0.3125rem] font-sans text-[0.75rem] font-semibold tracking-[.12em] text-muted-ink', raya)}>{ap}</span>
    </b>
  );
}

/** «Cancelada», con su ✕ (`.b1-can`, p1-linea.css:136). */
function Cancelada() {
  return (
    <span className="inline-flex items-center gap-[0.4375rem] text-[0.875rem] whitespace-nowrap text-muted-ink">
      <CircleX aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} /> Cancelada
    </span>
  );
}
