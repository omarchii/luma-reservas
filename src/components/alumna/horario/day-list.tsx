'use client';

import { Check, ChevronRight, Clock, Ticket, Users } from 'lucide-react';
import Link from 'next/link';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { aButton } from '@/components/alumna/button';
import { RelojApartado } from '@/components/alumna/compra/reloj-apartado';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { ATextLink } from '@/components/alumna/text-link';
import { apartadoDe } from '@/lib/alumna/apartado';
import { LUGAR_APARTADO } from '@/lib/alumna/compra-textos';
import { vozLlena } from '@/lib/alumna/espera-textos';
import type { ClassView, CoachView, DayView } from '@/lib/alumna/horario';
import { isDesktop } from '@/lib/breakpoints';
import { timeLabel } from '@/lib/booking/time';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { cn } from '@/lib/utils';


/** Ya pasaron todas las clases de un turno (`todoPaso` de mas-2c.js). */
export function turnoPasado(classes: Pick<ClassView, 'state'>[]): boolean {
  return classes.length > 0 && classes.every((c) => c.state === 'paso');
}

function YaPasaron({ turno, className }: { turno: 'manana' | 'tarde'; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 px-1 text-sm text-(--a-txt2)', className)}>
      <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
      <span>{`Las clases de la ${turno === 'manana' ? 'mañana' : 'tarde'} ya pasaron.`}</span>
    </p>
  );
}

/**
 * C8 (espera-12, DESIGN_RULES §6): en la tarjeta de celular de menos de 316 px por dentro (la de 390 mide 316; la de 360,
 * 286) «Tu lugar te espera» y «Estás en la lista» se encimaban con la hora. Ahí cede primero su ícono (`@max-[315px]`) y,
 * si aún no cabe (con «10:00 AM»), el texto baja a dos renglones parejos («Tu lugar / te espera»); la hora no se toca.
 */
const CEDE_ICONO = 'size-3.5 shrink-0 @max-[315px]:hidden';
const CEDE_TEXTO = 'max-lg:whitespace-normal max-lg:text-right max-lg:text-balance';

function Estado({ c, apagada, lista }: { c: ClassView; apagada: boolean; lista: boolean }) {
  const base = 'inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap';
  // La clase apagada baja el color de cada texto (G22, `mas-2c.css:90, 94`): su estado, carbón al 70 % en los dos anchos.
  const gris = apagada ? 'text-ink/70' : 'text-(--a-txt2)';
  // 2e-espera: sus marcas solo van en una clase llena (lectura 9). Íconos de 14 px con trazo 2 (`.est .ic` del dibujo).
  if (lista && c.state === 'llena' && c.lista === 'ofrecida') {
    // G3: en tierra y sin reloj; el reloj va en el renglón de arriba del horario (tarea 11).
    return (
      <span className={cn(base, 'font-medium text-em', CEDE_TEXTO)}>
        <Ticket aria-hidden className={CEDE_ICONO} strokeWidth={2} />
        Tu lugar te espera
      </span>
    );
  }
  if (lista && c.state === 'llena' && c.lista === 'esperando') {
    // G2: en carbón (el color queda para lo que pide actuar).
    return (
      <span className={cn(base, 'font-medium text-ink', CEDE_TEXTO)}>
        <Users aria-hidden className={CEDE_ICONO} strokeWidth={2} />
        Estás en la lista
      </span>
    );
  }
  if (lista && c.state === 'llena') {
    // G1: «Llena» y debajo «Lista de espera ›» (en computadora, el botón de la derecha lo dice). 8 px entre las dos (`.cl-e`).
    return (
      <span className="flex flex-col items-end gap-2 lg:items-start lg:gap-0">
        <span className={cn(base, gris)}>{c.label}</span>
        <span className={cn(base, 'gap-0.5 font-medium text-ink lg:hidden')}>
          Lista de espera
          <ChevronRight aria-hidden className="size-3.5" strokeWidth={2} />
        </span>
      </span>
    );
  }
  const acento = c.state === 'ultimo' || c.state === 'mia';
  // El estado común también baja a dos renglones si no cabe: con «10:00» a 360, «Reservas cerradas» (C8, revisión de la tanda 10).
  return (
    <span className={cn(base, gris, acento && 'font-medium text-em', CEDE_TEXTO)}>
      {c.state === 'mia' ? <Check aria-hidden className="size-3.5" strokeWidth={2} /> : null}
      {c.state === 'ultimo' ? <i aria-hidden className="size-2 rounded-full bg-em" /> : null}
      {c.label}
    </span>
  );
}

/**
 * Su lugar apartado mientras paga (N5 de la compra; `apartadaA` y `.gn-a-cl` de la pieza a): «Tu lugar apartado» en carbón y
 * su reloj, sin repetir «apartado» (R31). En celular «Te quedan 6:12», uno sobre otro a la derecha; si el reloj no cabe en un
 * renglón, cede su ícono y baja (como los demás estados, C8). En computadora solo «6:12», en el mismo renglón tras un «·»
 * (`a-mas.css:9-10`: fila con 6 px). El renglón de la clase mide unos 34 rem a 1024 y 1280 (546 y 554 px): desde 33 rem
 * (528) le quedan 210 px junto a «Verlo» y la frase mide unos 180. Con menos (la letra al 150 %) el tiempo baja debajo, sin
 * encimarse ni cortarse.
 */
function EstadoApartado({ lugar, ahora }: { lugar: MiLugarEnPago; ahora: string }) {
  return (
    <span className="flex flex-col items-end gap-2 lg:items-start lg:gap-0.5 lg:@min-[33rem]:flex-row lg:@min-[33rem]:items-center lg:@min-[33rem]:gap-1.5">
      <span className={cn('inline-flex items-center text-sm leading-5 font-medium whitespace-nowrap text-ink', CEDE_TEXTO)}>{LUGAR_APARTADO.enClase}</span>
      <span aria-hidden className="hidden text-sm text-(--a-txt2) lg:@min-[33rem]:inline">
        ·
      </span>
      <RelojApartado hasta={lugar.hasta} ahora={ahora} forma="te-quedan" className={cn('leading-5 lg:hidden @max-[315px]:[&>svg]:hidden', CEDE_TEXTO)} />
      <RelojApartado hasta={lugar.hasta} ahora={ahora} forma="numero" className="leading-5 max-lg:hidden" />
    </span>
  );
}

/**
 * Computadora, con la letra al 150 % (a 1024 y 1280): si el renglón no cabe, se quita la foto de la coach y la hora y el
 * botón dejan de guardar su ancho (miden lo que su texto), para que quepan la hora, la coach con su estado y el botón sin
 * cortarse ni encimarse (4c, sexta página, grupo 8, `.gi-fil-foto` de mas-3e-i.css y `.gg-150 .pc-f` de mas-3e-g.css). Lo
 * decide el ancho del renglón en rem (`@container`), no el de la ventana: con la letra normal, en computadora siempre cabe.
 * La foto de «Tu próxima clase» de la columna derecha se va con la de las filas (`data-filas-sin-foto`, `DayList`).
 */
const SIN_FOTO = 'lg:@max-[26rem]:hidden';
const SIN_ANCHO = 'lg:@max-[26rem]:min-w-0';
/**
 * Con la tira larga (D1; bloque 14, parte B, «Corregido el 2026-12-13», punto 1; `.p14b-ang` de p14-b.css), la regla es la
 * del dibujo B y sustituye a la de arriba: con la lista de menos de 29 rem (la letra al 150 %, a 1024 y 1280) la fila va
 * sin la foto (el nombre ya lo dice), la hora en 104 (la más larga mide 101), 12 entre piezas y la tarjeta sin su orilla de
 * los lados del dibujo (8: la de la app, 20, baja a 16, donde queda el texto en el dibujo). Sin tira (6 botones o menos)
 * sigue la de la 4c. Lo mide la lista entera (`@container/lista`).
 */
const ANG_FOTO = 'lg:@max-[29rem]/lista:hidden';
const ANG_HORA = 'lg:@max-[29rem]/lista:w-[6.5rem] lg:@max-[29rem]/lista:min-w-[6.5rem]';
const ANG_FILA = 'lg:@max-[29rem]/lista:gap-3';
const ANG_TARJETA = 'lg:@max-[29rem]/lista:px-4';

/** Lo que entra al quedar libre su lugar apartado: se aclara en 150 ms, sin moverse; con menos movimiento, sin animar. */
const ENTRA = 'transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none';

/**
 * Una clase. Celular: su tarjeta (`.cl`) con la foto, la hora, «con Mary Tere» y su estado a la derecha.
 * Computadora: un renglón (`.pc-f`) con la hora, la foto, la coach con su estado y «Reservar» (`verbo`: «Elegir» al
 * cambiar de clase, decidido por el usuario el 2026-12-05; la elegida dice «Elegida»). Es el mismo
 * marcado: en computadora el bloque de la hora se deshace (`lg:contents`) y sus piezas quedan en fila.
 */
function ClaseRow({ c, coach, href, selected, dimmed, verbo, lista, angosta, ahora }: { c: ClassView; coach: CoachView; href: string; selected: boolean; dimmed: boolean; verbo: string; lista: boolean; angosta: boolean; ahora?: string }) {
  // N5 de la compra: su lugar apartado, solo si lo dice el servidor. La clase se toca entera, también si la llenó el suyo.
  const apartado = ahora && !dimmed ? apartadoDe(c) : null;
  // Al quedar libre, lo de siempre entra en 150 ms (el dibujo, §5); en una clase que nunca lo tuvo, nada cambia.
  const [tuvo, setTuvo] = useState(false);
  if (apartado && !tuvo) setTuvo(true);
  const entra = tuvo && !apartado;
  // G1: con cuenta, la clase llena se toca y abre su lista (la de su lista también). Las de otra coach no (`dimmed`).
  const conLista = lista && c.state === 'llena' && !dimmed && !apartado;
  const reservable = ((c.state === 'libre' || c.state === 'ultimo') && !dimmed) || conLista || !!apartado;
  // La llena sin anotar sigue apagada (la foto, la hora, la coach y su estado; G22); la de su lista no (`.cl.e2-mia` y `.pc-f.e2-mia` del dibujo).
  const apagada = (c.state === 'llena' && !apartado && !(conLista && c.lista)) || c.state === 'paso' || c.state === 'cerrada';
  const estado = apartado ? <EstadoApartado lugar={apartado} ahora={ahora!} /> : <Estado c={c} apagada={apagada} lista={lista} />;
  const body = (
    <>
      {/* G22 (`mas-2c.css:87-94`): ya no se apaga el bloque con opacidad. La foto, al 50 % en los dos anchos; la hora, al 60 %;
          «AM/PM», «con <coach>» y el estado, al 70 %. Así pasan el contraste sobre la tarjeta blanca. */}
      <CoachAvatar coach={coach} size="m" className={cn('lg:hidden', apagada && 'opacity-50')} />
      {/* Sin `min-w-0`: el bloque no baja del ancho de la hora (es el estado el que cede, C8 espera-12). «con <coach>» no
          cuenta para ese mínimo (`w-0 min-w-full`): ocupa lo que haya y se corta con «…». */}
      <span className="flex flex-1 flex-col gap-0.5 lg:contents">
        {/* En computadora, la hora en rem (revisión de Fable del bloque 14 B, puntos 2 y 3): crece con la letra al 150 % como el
            dibujo (`zoom: 1.5`); con la letra normal mide lo mismo (30 px). La foto, igual: de 30 × 40, sin aplastarse.
            «con <coach>» se queda en px: en rem, a 1024 y 1280 se cortaba junto al «Reservar» de la 4c (168 × 66 al 150 %; en el
            dibujo, 92 × 37 con la letra normal). Apartado para el usuario. */}
        <Hora time={c.time} apagada={apagada} className={cn('lg:min-w-32 lg:text-[1.875rem]', angosta ? ANG_HORA : SIN_ANCHO)} />
        <span className={cn('w-0 min-w-full truncate text-sm lg:hidden', apagada ? 'text-ink/70' : 'text-(--a-txt2)')}>con {coach.short}</span>
      </span>
      <CoachAvatar data-foto-fila coach={coach} size="s" className={cn('hidden lg:grid lg:w-[1.875rem] lg:text-[0.8125rem]', angosta ? ANG_FOTO : SIN_FOTO, apagada && 'opacity-50')} />
      <span className="hidden min-w-0 flex-1 flex-col gap-1.5 lg:flex">
        <b className={cn('truncate font-medium', apagada && 'text-ink/70')}>con {coach.short}</b>
        {entra ? <span className={ENTRA}>{estado}</span> : estado}
      </span>
      <span key={entra ? 'entra' : 'esta'} className={cn('min-w-0 lg:hidden', entra && ENTRA)}>
        {estado}
      </span>
      {conLista ? (
        c.lista === 'ofrecida' ? (
          <span aria-hidden className={cn(aButton({ variant: 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex', !angosta && SIN_ANCHO)}>
            Verlo
          </span>
        ) : (
          // «Ver» y «Lista de espera»: letra subrayada, sin contorno (`.e2-lb`).
          <span aria-hidden className="hidden min-h-11 items-center px-3 text-sm font-medium underline decoration-1 underline-offset-4 lg:inline-flex">
            {c.lista === 'esperando' ? 'Ver' : 'Lista de espera'}
          </span>
        )
      ) : reservable ? (
        <span aria-hidden className={cn(aButton({ variant: selected ? 'primary' : 'outline', size: 'sm' }), 'hidden min-w-28 px-4 lg:inline-flex', !angosta && SIN_ANCHO)}>
          {selected ? 'Elegida' : apartado ? LUGAR_APARTADO.verlo : verbo}
        </span>
      ) : null}
    </>
  );
  const cls = cn(
    // `.tj` trae un borde transparente de 1 px: la tarjeta mide 86 de alto y el renglón de computadora 73 (74 con su línea).
    // `@container`: el estado mide la tarjeta para ceder su ícono (C8 espera-12).
    '@container flex items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) px-4 py-2.5 shadow-(--a-card-shadow)',
    angosta && ANG_FILA,
    'lg:min-h-[73px] lg:gap-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:px-0 lg:shadow-none lg:not-first:min-h-[74px] lg:not-first:border-t lg:not-first:border-(--a-hair)',
    dimmed && 'max-lg:hidden lg:opacity-[.26]',
    selected && 'lg:-mx-3 lg:rounded-[16px] lg:border-transparent lg:px-3 lg:shadow-[inset_0_0_0_1.5px_var(--ink)] lg:[&+*]:border-transparent',
  );
  if (!reservable) return <div className={cls}>{body}</div>;
  const quien = `${timeLabel(c.time)} con ${coach.short}`;
  const voz = conLista ? vozLlena(c.lista) : `${c.label}. ${verbo}`;
  return (
    <Link
      href={href}
      aria-label={apartado ? LUGAR_APARTADO.claseAria(quien) : `${quien}, ${voz}`}
      className={cn(cls, 'outline-none transition-transform duration-300 ease-(--a-ease) hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ink lg:hover:translate-y-0 motion-reduce:transition-none')}
    >
      {body}
    </Link>
  );
}

type Props = {
  day: DayView;
  coaches: CoachView[];
  coach: string | null;
  href: (classId: string) => string;
  selectedId?: string;
  /** «Reservar», o «Elegir» al cambiar de clase (2026-12-05). */
  verbo?: string;
  /** Quita el filtro de coach. */
  onVerTodas: () => void;
  /** La clase llena se toca y abre su lista de espera, con las marcas de su lista (2e-espera). */
  lista: boolean;
  /** Con la tira larga: la fila angosta del dibujo B del bloque 14 (`ANG_*`) en lugar de la de la 4c. */
  angosta?: boolean;
  /** La hora del servidor (ISO), para el reloj de su lugar apartado (N5 de la compra). Sin ella no se enseña ninguno. */
  ahora?: string;
};

/**
 * ¿Las filas van sin la foto de la coach (`SIN_FOTO`)? Se mira si la de la primera fila quedó escondida: la decide la
 * consulta de contenedor y al esconderse o salir cambia de tamaño (`ResizeObserver`), también si solo cambió la letra. Con
 * eso la columna derecha quita la de «Tu próxima clase» (alumna.css).
 */
function useFilasSinFoto(ref: RefObject<HTMLDivElement | null>, dia: string): boolean {
  const [si, setSi] = useState(false);
  useLayoutEffect(() => {
    const foto = ref.current?.querySelector('[data-foto-fila]');
    if (!foto) return setSi(false);
    const medir = () => setSi(isDesktop() && getComputedStyle(foto).display === 'none');
    medir();
    const mira = new ResizeObserver(medir);
    mira.observe(foto);
    mira.observe(ref.current!);
    return () => mira.disconnect();
  }, [ref, dia]);
  return si;
}

/**
 * Las clases de un día, por turno (`.turno` y `.pc-l`). Con filtro de coach: en celular solo las suyas (lectura 30),
 * con «Ver todas» a la altura del primer turno; en computadora las demás se atenúan. Un turno que ya pasó completo es un
 * renglón (tarea 23); en celular se cuenta con las que se ven.
 */
export function DayList({ day, coaches, coach, href, selectedId, verbo = 'Reservar', onVerTodas, lista, angosta = false, ahora }: Props) {
  const byId = new Map(coaches.map((c) => [c.id, c]));
  const suyas = (classes: ClassView[]) => (coach ? classes.filter((c) => c.coachId === coach || c.state === 'mia') : classes);
  const turnos = (['manana', 'tarde'] as const).map((t) => ({ t, classes: day.classes.filter((c) => c.turno === t) })).filter((x) => x.classes.length > 0);
  const quien = coach ? byId.get(coach) : undefined;
  const primeroCel = turnos.findIndex(({ classes }) => suyas(classes).length > 0);
  const raiz = useRef<HTMLDivElement>(null);
  const sinFoto = useFilasSinFoto(raiz, day.date);
  return (
    <div ref={raiz} data-filas-sin-foto={sinFoto || undefined} className={cn('flex flex-col gap-4 lg:gap-6', angosta && '@container/lista')}>
      {quien && primeroCel < 0 ? (
        <div className="flex flex-col items-center gap-3 px-3 pt-10 pb-2 text-center lg:hidden">
          <p className="text-(--a-txt2) [text-wrap:balance]">
            <b className="font-medium text-ink">{`${quien.short} no da clase este día.`}</b> Arriba se apagan los días en que no da clase.
          </p>
          <ATextLink onClick={onVerTodas} className="text-sm">
            Ver todas
          </ATextLink>
        </div>
      ) : null}
      {turnos.map(({ t, classes }, i) => {
        const cel = suyas(classes);
        const pasoPc = turnoPasado(classes);
        const pasoCel = turnoPasado(cel);
        return (
          <section key={t} aria-labelledby={`turno-${t}`} className={cn('flex flex-col gap-3', cel.length === 0 && 'max-lg:hidden')}>
            <div className="flex items-center justify-between gap-3">
              <p id={`turno-${t}`} className={ET}>
                {t === 'manana' ? 'Mañana' : 'Tarde'}
              </p>
              {coach && i === primeroCel ? (
                <ATextLink onClick={onVerTodas} className="text-sm lg:hidden">
                  Ver todas
                </ATextLink>
              ) : null}
            </div>
            {pasoCel ? <YaPasaron turno={t} className="lg:hidden" /> : null}
            {pasoPc ? <YaPasaron turno={t} className="max-lg:hidden" /> : null}
            {pasoCel && pasoPc ? null : (
              <div className={cn('flex flex-col gap-3 lg:gap-0 lg:rounded-[24px] lg:border lg:border-transparent lg:bg-(--a-card) lg:px-5 lg:py-1.5 lg:shadow-(--a-card-shadow)', angosta && ANG_TARJETA, pasoCel && 'max-lg:hidden', pasoPc && 'lg:hidden')}>
                {classes.map((c) => {
                  const q = byId.get(c.coachId);
                  if (!q) return null;
                  return <ClaseRow key={c.id} c={c} coach={q} href={href(c.id)} selected={c.id === selectedId} dimmed={!!coach && c.coachId !== coach && c.state !== 'mia'} verbo={verbo} lista={lista} angosta={angosta} ahora={ahora} />;
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
