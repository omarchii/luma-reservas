import { CalendarX2, Check, ChevronRight, CircleX } from 'lucide-react';
import Link from 'next/link';
import { Foto } from '@/components/panel/boleto-clase';
import { buttonVariants } from '@/components/ui/button';
import { studioDate, timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { HREF_SEMANA, hrefDeClase, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { faltaLista, plural, sinClasesHoy } from '@/lib/equipo/inicio/textos';
import { llegaron } from '@/lib/panel/lugares';
import { hayLugarLibre, textoLugares } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { Marco } from './marco';
import { titulosDeClases } from './titulos';
import type { Vista } from './vistas';

/**
 * Las clases de hoy (spec 5.5). En celular, una tarjeta por cada una que todavía no termina (`claseCel`, libre-d.js:130;
 * `.d-cc`, libre-d.css:173-180, y más juntas, :584-586); en computadora, todas, en renglones dentro de la tarjeta
 * (`hoyLista` y `clasePc`, libre-d.js:154, 199; `.d-fr`, libre-d.css:182-200). Es una sola lista: el ancho de su lugar elige la
 * forma, y a 1024 con el menú abierto, donde el renglón del dibujo no cabe, toma la de la tarjeta.
 * Con otras en pie, una cancelada sale tachada, como en Clases (p1-linea.css:135-139).
 */
export const VistaClases: Vista<'clases'> = ({ datos, quien, ahora }) => {
  const esCoach = quien === 'coach';
  // La primera en pie que no ha empezado: solo ella dice «Sigue en 8 min» (`sigueH`, libre-d.js:137).
  const sigue = datos.find((c) => c.status === 'programada' && c.startsAt > ahora)?.id;
  // Si se cerró el día, no hay clases aunque la lectura las traiga canceladas (la misma cuenta que la frase de la foto).
  const enPie = datos.filter((c) => c.status === 'programada');
  const hay = enPie.length > 0;
  const acabaron = hay && enPie.every((c) => c.terminada);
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
          {/* Con `datos` y no con `hay`: si se canceló todo, en Clases se ve qué pasó. */}
          {!esCoach && datos.length > 0 && liga(hrefDelDia(studioDate(ahora)), 'Ver todo el día', '-my-2 lg:hidden')}
          {/* Con 8 menos de lado, a 1024 cabe junto al título sin partirlo. */}
          {liga(HREF_SEMANA, 'Ver la semana', '-my-2.5 -ml-2 max-lg:hidden')}
        </>
      }
      className="@container/clases"
    >
      {!hay && <Vacio icono={<CalendarX2 />}>{sinClasesHoy(esCoach)}</Vacio>}
      {acabaron && (
        <Vacio icono={<Check />} className="lg:hidden">
          Ya terminaron las clases de hoy.
        </Vacio>
      )}
      {hay && (
        <ul className={cn('flex flex-col gap-2 lg:-mx-4 lg:-mb-4 lg:gap-0', acabaron && 'max-lg:hidden')}>
          {datos.map((c, i) => (
            <li
              key={c.id}
              style={{ '--i': Math.min(i, 4) } as React.CSSProperties}
              // La línea entre dos renglones, a 16 de cada lado (`.d-fr+.d-fr::before`, libre-d.css:185).
              className={cn('rise relative lg:not-first:before:absolute lg:not-first:before:inset-x-4 lg:not-first:before:top-0 lg:not-first:before:border-t lg:not-first:before:border-line', c.terminada && 'max-lg:hidden')}
            >
              <UnaClase clase={c} esCoach={esCoach} ahora={ahora} sigue={c.id === sigue} />
            </li>
          ))}
        </ul>
      )}
    </Marco>
  );
};

/** Sin clases que enseñar: su ícono y una frase (propuestas de la spec, 5.5). En celular lleva su tarjeta. */
function Vacio({ icono, className, children }: { icono: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div data-vacio="" className={cn('flex items-center gap-3 max-lg:rounded-card max-lg:bg-surface max-lg:p-4 max-lg:shadow-card', className)}>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]">
        {icono}
      </span>
      <p className="text-[0.9375rem] text-muted-ink">{children}</p>
    </div>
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

/** El renglón del dibujo (`.d-fr`), solo si cabe entero: la hora, la foto, el nombre, los lugares y la flecha. */
const ANCHA = 'hidden lg:@min-[28rem]/clases:flex';

function UnaClase({ clase: c, esCoach, ahora, sigue }: { clase: ClaseEquipo; esCoach: boolean; ahora: Date; sigue: boolean }) {
  const cancelada = c.status === 'cancelada';
  const cuando = cancelada ? null : cuandoEs(c, ahora, sigue);
  const lugares = cancelada ? null : lugaresDe(c);
  // «con Mary Tere», como el dibujo y la frase de la foto. A la coach, sus alumnas en lugar de su propio nombre; de una
  // cancelada no queda nadie que contar.
  const quien = !esCoach ? `con ${c.coach.short}` : cancelada ? null : conLista(c) ? lugares : plural(c.ocupados, 'alumna', 'alumnas');
  // En el renglón ancho, abajo del nombre va cómo va o cuántos quedan; si está llena, nada: ya lo dice «Llena», a la derecha.
  const quedan = cancelada || cuando || !hayLugarLibre(c) ? null : textoLugares(c);
  const aLaDerecha = lugares === quien ? null : lugares;
  const foto = !esCoach && <Foto coach={c.coach} cancelada={cancelada} lista />;
  const marca = cancelada ? <Cancelada /> : cuando ? <Cuando texto={cuando} /> : null;
  return (
    <Link
      href={hrefDeClase(c)}
      aria-label={[timeLabel(c.time), quien, cancelada ? 'Cancelada' : lugares === quien ? null : lugares, cuando].filter(Boolean).join(', ')}
      className={cn(
        'group block rounded-card bg-surface shadow-card outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink focus-visible:outline-solid',
        'transition-[scale,background-color] duration-200 ease-ui active:scale-[.975] motion-reduce:transition-none motion-reduce:active:scale-100',
        'lg:rounded-[1rem] lg:bg-transparent lg:shadow-none lg:hover:bg-background lg:focus-visible:-outline-offset-2',
      )}
    >
      <span
        className={cn(
          'flex min-h-20 flex-wrap items-center gap-x-3.5 gap-y-1 py-3 pr-4.5 lg:min-h-[4.125rem] lg:px-4 lg:py-2 lg:@min-[28rem]/clases:hidden',
          // Sin la foto, 20 (`.d-cc.sinf`). En un celular angosto o con la letra «Más grande», la foto es lo primero que se quita.
          esCoach ? 'pl-5' : 'pl-3 max-lg:@max-[19rem]/clases:pl-5 max-lg:@max-[19rem]/clases:[&_[data-foto]]:hidden',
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
      <span className={cn(ANCHA, 'min-h-[4.125rem] items-center gap-4.5 px-4 py-2')}>
        <Hora time={c.time} tachada={cancelada} className="w-32 shrink-0 text-[1.875rem]" />
        {foto}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-px leading-[1.35]">
          {quien && <b className="text-[1.0625rem] font-medium [overflow-wrap:anywhere]">{quien}</b>}
          {marca ?? (quedan && <span className="text-[0.875rem] text-muted-ink">{quedan}</span>)}
        </span>
        {aLaDerecha && <b className="text-[0.9375rem] font-medium whitespace-nowrap">{aLaDerecha}</b>}
        <ChevronRight
          aria-hidden
          strokeWidth={1.8}
          className="size-[1.125rem] shrink-0 text-muted-ink transition-transform duration-200 ease-ui group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
        />
      </span>
    </Link>
  );
}

/** La hora (`.d-h`, libre-d.css:7-8): serif, con «AM» chico en Outfit. Tachada a .55 y no al .5 del dibujo, por contraste (como `BoletoClase`). */
function Hora({ time, tachada, className }: { time: string; tachada: boolean; className: string }) {
  const [hm, ap] = timeLabel(time).split(' ');
  return (
    <b className={cn('font-heading font-normal whitespace-nowrap', className, 'leading-none')}>
      {/* La raya, solo en los números: en «AM», de otro tamaño, caería debajo. */}
      <span className={cn(tachada && 'text-ink/55 line-through decoration-ink/55 decoration-[1.5px]')}>{hm}</span>
      <span className="ml-[0.3125rem] font-sans text-[0.75rem] font-semibold tracking-[.12em] text-muted-ink">{ap}</span>
    </b>
  );
}

/** Cómo va, con su punto tierra (`.d-cu-t`, libre-d.css:17-18), que late mientras sigue o está en curso (:530). */
function Cuando({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-[0.4375rem] text-[0.875rem] font-medium whitespace-nowrap text-em">
      <i
        aria-hidden
        className={cn(
          'relative size-2 shrink-0 rounded-full bg-em',
          texto !== 'Ya terminó' && "motion-safe:after:absolute motion-safe:after:inset-0 motion-safe:after:animate-ping motion-safe:after:rounded-full motion-safe:after:bg-em motion-safe:after:[animation-duration:2.2s] motion-safe:after:content-['']",
        )}
      />
      {texto}
    </span>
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
