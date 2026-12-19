'use client';

import { CalendarX, CircleX, Clock, Lock, Moon, Plus, Sun } from 'lucide-react';
import Link from 'next/link';
import type { MouseEvent } from 'react';
import { Entra } from '@/components/kit/entra';
import { EYEBROW_CLASS, PageHead } from '@/components/kit/page-head';
import { Pista } from '@/components/kit/pista';
import { FiguraLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { FotoDeCoach } from '@/components/panel/foto-coach';
import { Pie } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import { addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cuandoEmpieza } from '@/lib/panel/clases/clase';
import { alTocarLaClase } from '@/lib/panel/clases/clase-sola';
import {
  DIAS_CORTOS,
  cerradoDesde,
  cierreVigente,
  clasesALaVista,
  elDia,
  enEsperaDeClase,
  estadoDelDia,
  etiquetaDeLugares,
  fraseVacio,
  laQueSigue,
  nombreDelDia,
  porReabrir,
  puedeAbrirClases,
  quedanDeClase,
  quienCerro,
  rangoDeSemana,
  sePuedeAbrir,
  turnosDe,
  type EstadoDelDia,
} from '@/lib/panel/clases/dia';
import { hrefClases, lunesDe } from '@/lib/panel/clases/direccion';
import { lugaresDeClase } from '@/lib/panel/lugares';
import { diaDeLaClase, textoLugares } from '@/lib/panel/reservar';
import { cn } from '@/lib/utils';
import { useContextoDeClases, useHojasDeClases, type ParteDelDia } from './contexto';
import { Cuando } from './cuando';
import { HoraClase } from './hora-clase';
import { ErrorAlCargar, Tropiezo } from './tropiezo';

export type VistaDiaProps = {
  dia: string;
  clases: ClaseEquipo[] | null;
  error: string | null;
  /** Los días de su semana cerrados enteros: en los siete días no dicen «Sin abrir» (crítica 1, decisión 1). */
  cerrados?: readonly string[];
  claseAbierta: string | null;
};

const TURNO = { manana: 'Mañana', tarde: 'Tarde' } as const;
/** El sol y la luna de cada turno, en computadora (crítica 1, F4; `c1sol` y `c1luna`, c1-a.js:6-7 y 68). */
const ICONO_TURNO = { manana: Sun, tarde: Moon } as const;
const DIA_Y_SEMANA = [{ value: 'dia', label: 'Día' }, { value: 'semana', label: 'Semana' }] as const;

/*
 * El día se acomoda por el ancho de su lugar (`@container/dia`), no de la pantalla, y en rem: así también cuenta la letra
 * «Grande» y «Más grande» de Cuenta.
 * - Desde 34rem, las clases van en fichas de tres (`d-gr`); con menos, en renglones (`d-cc`). Eso es sin la clase al lado.
 * - Con menos de 19rem (390 con la letra «Más grande»; 320) se va la foto de la coach, lo secundario: el nombre ya dice quién.
 * - Con la clase abierta a un lado, siempre en fichas (`EN_FICHA`): a 1280 el día mide 572 (35.75rem), las tres del dibujo;
 *   a 1440 con la letra «Más grande» mide 31rem, fichas de dos.
 */
const CON_FOTO = '@max-[19rem]/dia:hidden';
/**
 * Las fichas de un turno: de tres desde 34rem de día; desde 1100 (68.75rem), de cuatro (crítica 1, F4; `container c1atu`,
 * c1-a.css:30-32: así «Agregar una clase» cabe junto a las tres de la tarde y no queda sola abajo). Solo la computadora
 * llega a ese ancho.
 */
const FICHAS = 'grid grid-cols-1 gap-2.5 @min-[34rem]/dia:grid-cols-3 @min-[34rem]/dia:gap-3 @min-[68.75rem]/dia:grid-cols-4';
/**
 * Con la clase abierta a un lado (crítica 1, vuelta 2, «Medidas»; `.d-con .d-ce`, c1-c.css:43-45) el día va siempre en fichas
 * (`d-gr`) y se acomoda a lo que le queda: tres por renglón; con 520 o menos (32.5rem), dos; con 380 o menos (23.75rem), una.
 * La clase solo se pone a un lado cuando caben las dos (`ConLado`, `enAngosto="sola"`): si no, la clase toma el lugar del día.
 */
const EN_FICHA = {
  fichas: 'grid grid-cols-1 gap-3 @min-[23.75rem]/dia:grid-cols-2 @min-[32.5rem]/dia:grid-cols-3 @min-[68.75rem]/dia:grid-cols-4',
  /** Sin lugar, los siete días dejan «Sin abrir», como en celular (lo sigue diciendo su nombre). */
  sinAbrir: '@max-[32.5rem]/vista:hidden',
} as const;

/** Lo que se toca: se hunde a .975 (libre-d.css:536) y lleva su aro. Lo usan también los días de celular. */
export const TOQUE =
  'outline-none transition-[scale,translate,box-shadow,background-color,color] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink focus-visible:outline-solid active:scale-[.975] motion-reduce:transition-none motion-reduce:active:scale-100';
/** Al pasar el ratón, una clase sube 2 con sombra (`d-fx`, libre-d.css:539). */
const SUBE = 'lg:hover:-translate-y-0.5 lg:hover:shadow-[var(--sh-card),0_16px_30px_-20px_rgb(70_48_24/.45)] motion-reduce:lg:hover:translate-y-0';
/**
 * Lo que se abre se llena de blanco (crítica 1, F1; `.c1a :is(.d-cc,.d-gc,…,.d-dias button)`, c1-a.css:52): fondo, sombra y
 * letra en .3 s con la curva de siempre (`ease`); el hundirse, en .16 s con `--e-out` (la `--cv` del dibujo), en el orden de
 * `TOQUE`: scale, translate, box-shadow, background-color, color. Sin movimiento, nada (`motion-reduce:transition-none` de `TOQUE`).
 * La curva va con `!`: `cn` no reconoce `ease-ui` de `TOQUE` como curva y no la quita.
 */
const TOQUE_LLENA = cn(TOQUE, 'duration-[160ms,160ms,300ms,300ms,300ms] ease-[var(--e-out),var(--e-out),ease,ease,ease]!');
/** La línea de lo que las alumnas aún no ven, la de la tira de celular (`.c1a-sin`, `.c1a-ds`, c1-a.css:33-35). */
const SIN_ABRIR = 'shadow-[inset_0_0_0_1px_rgb(44_44_44/.3)]';

/**
 * Una liga que navega con lo de Clases (`ir`, `abrirClase`); con Ctrl, ⌘, Mayús o el botón de en medio, otra pestaña. Va en
 * `onClickCapture`, como `alTocarMiga`: con la nota a medias, `PreguntaAlSalir` detendría el clic y haría push a la liga; así
 * preguntan `ir` y `abrirClase` con la misma hoja y, al confirmar, se va por ellas (sin una entrada de más en Atrás).
 */
export const alTocar = (hacer: () => void) => (e: MouseEvent<HTMLAnchorElement>) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  hacer();
};

/**
 * El día: celular p1 y `dias6`; computadora p3 a la izquierda (bloque 1) y `abrir6-pc` (bloque 6). Conserva la raíz con
 * `data-vista="dia"` y `data-dia`. Se queda montado con y sin clase abierta: al cerrarla, el foco regresa a su tarjeta.
 */
export function VistaDia({ dia, clases, error, cerrados = [], claseAbierta }: VistaDiaProps) {
  const { permisos, ventana, ir, yendoA, ahora } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const viendo = yendoA ?? dia;
  const lunes = lunesDe(viendo);
  const estado = estadoDelDia(dia, ventana);
  const esCoach = !permisos.has('clases.ver_todas');
  const puedeAbrir = puedeAbrirClases(permisos) && estado !== 'pasado';
  const aLaVista = clases ? clasesALaVista(clases) : [];
  const enPie = aLaVista.some((c) => c.status === 'programada');
  const porEmpezar = laQueSigue(aLaVista, ahora);
  const cierre = clases ? cierreVigente(clases, ahora) : null;
  const porAbrirDeNuevo = clases ? porReabrir(clases, 'dia', ahora) : [];
  // Solo si queda una por empezar: las demás no se cancelan (`closeDay`: «Ese día ya no tiene clases por cancelar.»).
  const puedeCerrar = !yendoA && !error && porEmpezar !== null && cierre !== 'dia' && estado !== 'pasado' && permisos.has('clases.cancelar') && !esCoach;

  const cerrarDia = puedeCerrar && (
    <Button variant="link" className="gap-1.5" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'cerrar-dia', dia })}>
      <Lock aria-hidden className="size-3.5" /> Cerrar este día
    </Button>
  );

  return (
    // `@container/vista`: lo que mide el día entero, con sus siete días (`.d-ce`, c1-c.css:43).
    <section data-vista="dia" data-dia={dia} aria-label="El día" aria-busy={yendoA !== null || undefined} className="@container/vista flex flex-col gap-4">
      {/* Computadora: qué semana es, el día, «Día | Semana» y los siete días (p3). En celular los pone `DiasCelular` (B4). */}
      <div className="hidden flex-col gap-4 lg:flex">
        <PageHead eyebrow={rangoDeSemana(lunes)} title={diaDeLaClase(viendo, ventana.hoy)} actions={cerrarDia || undefined} />
        <Pista label="Ver por" selectOnFocus={false} options={DIA_Y_SEMANA} value="dia" onChange={(v) => v === 'semana' && ir({ vista: 'semana', semana: lunes })} className="self-start" />
        <nav aria-label="Días de esta semana" className="grid grid-cols-7 gap-2.5">
          {Array.from({ length: 7 }, (_, i) => addDays(lunes, i)).map((f) => {
            // Lo que las alumnas aún no ven: sin fondo, con línea, y «Sin abrir» bajo el número (crítica 1, F1; `.c1a-ds`,
            // `em.c1a-sa`, c1-a.css:35-44). Elegido, en carbón como siempre y «Sin abrir» en marfil. Un día cerrado entero no lo
            // lleva (decisión 1 del plan; `c1est`, c1-a.js:25).
            const sinAbrir = estadoDelDia(f, ventana) === 'sinAbrir' && !cerrados.includes(f);
            return (
              <Link
                key={f}
                href={hrefClases({ dia: f })}
                scroll={false}
                onClickCapture={alTocar(() => f !== viendo && ir({ dia: f }))}
                aria-current={f === viendo ? 'date' : undefined}
                aria-label={`${nombreDelDia(f)} ${Number(f.slice(8))}${f === ventana.hoy ? ', hoy' : sinAbrir ? ', sin abrir' : ''}`}
                className={cn(
                  TOQUE_LLENA,
                  'flex h-16 flex-col items-center justify-center rounded-full',
                  sinAbrir ? 'gap-0.5' : 'gap-[3px]',
                  f === viendo ? 'bg-ink text-background' : sinAbrir ? cn(SIN_ABRIR, 'hover:bg-card') : 'bg-card shadow-card hover:bg-arena',
                )}
              >
                <span className={cn('text-[0.75rem] leading-none font-semibold tracking-[.06em]', f !== viendo && 'text-muted-ink')}>
                  {f === ventana.hoy ? 'HOY' : DIAS_CORTOS[weekdayOf(f)]}
                </span>
                <b className={cn('font-heading leading-none font-normal', sinAbrir ? 'text-[1.125rem]' : 'text-[1.25rem]')}>{Number(f.slice(8))}</b>
                {sinAbrir && (
                  <span
                    className={cn(
                      'text-[0.6875rem] leading-none font-normal whitespace-nowrap',
                      f === viendo ? 'text-background' : 'text-muted-ink',
                      claseAbierta !== null && EN_FICHA.sinAbrir,
                    )}
                  >
                    Sin abrir
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {yendoA ? (
        <Cargando />
      ) : error || !clases ? (
        <ErrorAlCargar que="las clases" />
      ) : cierre === 'dia' && !enPie ? (
        <Tropiezo
          icono={<Lock aria-hidden />}
          titulo={estado === 'hoy' ? 'Hoy el estudio está cerrado' : `El ${elDia(dia)} el estudio ${estado === 'pasado' ? 'estuvo' : 'está'} cerrado`}
          texto={`Lo cerró ${quienCerro(clases, 'dia') ?? 'el estudio'}.`}
          accion={
            puedeAbrir &&
            // Si ya no queda cuál abrir (empezaron todas, o su coach ya no da clases), aún se puede agregar otra.
            (porAbrirDeNuevo.length > 0 ? (
              <Button variant="secondary" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'reabrir', dia, parte: 'dia', ids: porAbrirDeNuevo.map((c) => c.id), horas: porAbrirDeNuevo.map((c) => c.time) })}>
                Volver a abrir el día
              </Button>
            ) : (
              <Button variant="secondary" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'agregar', dia })}>
                Agregar una clase
              </Button>
            ))
          }
        />
      ) : aLaVista.length === 0 && !cierre ? (
        <Tropiezo
          icono={<CalendarX aria-hidden />}
          {...fraseVacio({ pasado: estado === 'pasado', esCoach, descansa: ventana.descansa.includes(weekdayOf(dia)), nombreDia: nombreDelDia(dia) })}
          accion={
            puedeAbrir && (
              <Button variant="secondary" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'agregar', dia })}>
                Agregar una clase
              </Button>
            )
          }
        />
      ) : (
        <LasClases
          key={dia}
          dia={dia}
          clases={clases}
          estado={estado}
          esCoach={esCoach}
          puedeAbrir={puedeAbrir}
          claseAbierta={claseAbierta}
          sigue={estado === 'hoy' ? porEmpezar : null}
          cerrarDia={cerrarDia}
        />
      )}
    </section>
  );
}

/** Una tarjeta con «Cargando las clases…» y tres huesos de 56 (p6-linea.js:52; `c-car`, libre-c.css:50). */
function Cargando() {
  return (
    <div className="flex flex-col gap-2.5 rounded-[1.5rem] bg-card p-5 shadow-card">
      <p className="text-[0.8125rem] text-muted-ink">Cargando las clases…</p>
      <Forma alto={56} renglones={3} />
    </div>
  );
}

type LasClasesProps = {
  dia: string;
  clases: ClaseEquipo[];
  estado: EstadoDelDia;
  esCoach: boolean;
  puedeAbrir: boolean;
  claseAbierta: string | null;
  sigue: ClaseEquipo | null;
  cerrarDia: React.ReactNode;
};

/**
 * Las clases del día, por turno con su título, en todos los anchos (p1; crítica 1, F4: en computadora también, con su sol o
 * su luna de 18 en tierra, `.c1a-tu .d-sec`, c1-a.css:4 y 28-29; antes iban en una sola rejilla, duda 24). «Abrir ya», en el
 * renglón del primer título.
 */
function LasClases({ dia, clases, estado, esCoach, puedeAbrir, claseAbierta, sigue, cerrarDia }: LasClasesProps) {
  const { ventana } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const aLaVista = clasesALaVista(clases);
  const turnos = turnosDe(sigue ? aLaVista.filter((c) => c.id !== sigue.id) : aLaVista);
  // Solo hasta lo armado: después, `abrirDia` lo rechaza.
  const abrirYa = estado === 'sinAbrir' && puedeAbrir && sePuedeAbrir(dia, ventana) && (
    <Button variant="link" className="-my-2 lg:text-[0.9375rem]!" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'abrir-ya', dia })}>
      Abrir ya
    </Button>
  );
  const agregar = () => abrir({ tipo: 'agregar', dia });
  const siempreFicha = claseAbierta !== null; // la clase está a un lado: siempre en fichas (`EN_FICHA`)
  const fichas = siempreFicha ? EN_FICHA.fichas : FICHAS;
  // Gerencia la ve siempre en un día que no pasó (spec 6.2): la última ficha de la rejilla (`d-abre`, libre-d.css:341-342)
  // o, en renglones, al final del día junto a «Cerrar este día» (`b6-pd`).
  const ficha = puedeAbrir && (
    <li className={siempreFicha ? undefined : 'hidden @min-[34rem]/dia:block'}>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={agregar}
        className={cn(
          TOQUE,
          'flex h-full min-h-[8.5rem] w-full flex-col items-center justify-center gap-2 rounded-[1.25rem] border-[1.5px] border-dashed border-line-2 px-2 text-center text-muted-ink hover:bg-arena',
        )}
      >
        <Plus aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
        <b className="text-[0.9375rem] font-medium">Agregar una clase</b>
      </button>
    </li>
  );
  let lugar = sigue ? 1 : 0; // en qué orden entra cada tarjeta
  return (
    <div className="@container/dia flex flex-col gap-4">
      <AvisoDeCierre dia={dia} clases={clases} estado={estado} puedeAbrir={puedeAbrir} />
      {sigue && (
        <Entra>
          <LaQueSigue clase={sigue} esCoach={esCoach} abierta={sigue.id === claseAbierta} />
        </Entra>
      )}
      {turnos.length > 0 && (
        <div className="flex flex-col gap-4">
          {turnos.map((t, n) => {
            const Icono = ICONO_TURNO[t.turno];
            return (
              // `.c1a-tu` (c1-a.css:8): 12 entre el título y sus clases, en todos los anchos (crítica 1, F4: «12, como el dibujo»).
              <section key={t.turno} aria-label={TURNO[t.turno]} className="flex flex-col gap-3">
                {/* `d-sec`, libre-d.css:21-23; en computadora, 4 arriba (c1-a.css:28). */}
                <header className="mt-2 flex min-h-7 items-center justify-between gap-3 lg:mt-1">
                  <h2 className={cn(EYEBROW_CLASS, 'inline-flex items-center gap-2')}>
                    <Icono aria-hidden strokeWidth={1.8} className="hidden size-[1.125rem] shrink-0 text-em lg:block" />
                    {TURNO[t.turno]}
                  </h2>
                  {n === 0 && abrirYa}
                </header>
                <ul className={fichas}>
                  {t.clases.map((c) => (
                    <li key={c.id}>
                      <Entra i={lugar++} className="h-full">
                        <TarjetaClase clase={c} estado={estado} esCoach={esCoach} abierta={c.id === claseAbierta} siempreFicha={siempreFicha} />
                      </Entra>
                    </li>
                  ))}
                  {n === turnos.length - 1 && ficha}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {/* Nada más a la vista (la única clase es la que sigue, o se cerró la parte que las tenía): la ficha sola. */}
      {turnos.length === 0 && ficha && <ul className={siempreFicha ? EN_FICHA.fichas : 'hidden grid-cols-3 gap-3 @min-[34rem]/dia:grid'}>{ficha}</ul>}
      {aLaVista.length > 0 && <PieDelDia estado={estado} />}
      {/* Al final del día (`b6-pd`, p6-linea.css:35-37): agregar, si no va de ficha, y cerrar, que en computadora va junto al título. */}
      {(puedeAbrir || cerrarDia) && (
        <div
          className={cn(
            'mt-1 flex flex-wrap items-center justify-center gap-x-7',
            // Sin nada que enseñar no ocupa su renglón (en fichas, «Agregar una clase» es la última).
            siempreFicha ? (cerrarDia ? 'lg:hidden' : 'hidden') : cerrarDia ? 'lg:@min-[34rem]/dia:hidden' : '@min-[34rem]/dia:hidden',
            !puedeAbrir && 'lg:hidden',
          )}
        >
          {puedeAbrir && (
            <Button variant="link" className={cn('gap-1.5', siempreFicha ? 'hidden' : '@min-[34rem]/dia:hidden')} aria-haspopup="dialog" onClick={agregar}>
              <Plus aria-hidden className="size-[1.125rem] text-em" strokeWidth={1.8} /> Agregar una clase
            </Button>
          )}
          {cerrarDia && <span className="contents lg:hidden">{cerrarDia}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * Lo que está cerrado, con clases a la vista: un solo renglón arriba, bajo los días (`b1-nota`, p1-linea.css:128-133;
 * p1-linea.js:350). La mañana o la tarde, o el día cerrado con una clase que ya había empezado y se queda (duda 19).
 */
function AvisoDeCierre({ dia, clases, estado, puedeAbrir }: Pick<LasClasesProps, 'dia' | 'clases' | 'estado' | 'puedeAbrir'>) {
  const { abrir } = useHojasDeClases();
  const { ahora } = useContextoDeClases();
  const parte = cierreVigente(clases, ahora);
  if (!parte) return null;
  const vuelven = porReabrir(clases, parte, ahora);
  const esta = estado === 'pasado' ? 'estuvo' : 'está';
  const desde = parte === 'dia' ? cerradoDesde(clases) : null;
  const este = estado === 'hoy' ? 'Hoy' : `El ${elDia(dia)}`;
  const AVISO: Record<ParteDelDia, { texto: string; volver: string }> = {
    dia: { texto: desde ? `${este} quedó cerrado desde ${laHora(desde)}.` : `${este} ${esta} cerrado.`, volver: 'Volver a abrir el día' },
    manana: { texto: `La mañana ${esta} cerrada.`, volver: 'Volver a abrir la mañana' },
    tarde: { texto: `La tarde ${esta} cerrada.`, volver: 'Volver a abrir la tarde' },
  };
  return (
    <p className="flex items-start gap-2.5 text-[0.9375rem] leading-[1.4]">
      <Lock aria-hidden className="mt-0.5 size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      <span>
        {AVISO[parte].texto}{' '}
        {puedeAbrir && vuelven.length > 0 && (
          <button
            type="button"
            aria-label={AVISO[parte].volver}
            aria-haspopup="dialog"
            onClick={() => abrir({ tipo: 'reabrir', dia, parte, ids: vuelven.map((c) => c.id), horas: vuelven.map((c) => c.time) })}
            // Dentro de la frase: en 600 y sin raya (D-61); el `after` le da sus 44 de alto para el dedo.
            className="relative rounded-sm font-semibold whitespace-nowrap decoration-(--line-2) decoration-1 underline-offset-4 outline-none transition-[color,opacity] duration-200 after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink focus-visible:outline-solid active:opacity-60 motion-reduce:transition-none lg:font-medium lg:hover:text-em lg:hover:underline"
          >
            Volver a abrir
          </button>
        )}
      </span>
    </p>
  );
}

/** El pie (`dias6`): un solo renglón de apoyo, el que toca (D-54). */
function PieDelDia({ estado }: { estado: EstadoDelDia }) {
  if (estado === 'pasado') return <Pie icono={<Clock aria-hidden />}>Este día ya pasó.</Pie>;
  if (estado === 'abierto') return <p className="text-[0.875rem] text-muted-ink">Las listas se abren el día de la clase.</p>;
  return null;
}

/**
 * La foto de la coach (`d-ft`, libre-d.css:9-16): 48×64 con radio 12 en celular; en computadora, 32×42 en arco. `xl`, la de
 * «La que sigue» (310-313, 322-327): 96×124 y 84×108, siempre en arco. Sin foto, su inicial. Cancelada, en gris (spec 6.2).
 */
function FotoCoach({ coach, gris, xl, fondo }: { coach: ClaseEquipo['coach']; gris?: boolean; xl?: boolean; fondo: string }) {
  const cls = cn(
    'grid shrink-0 place-items-center object-cover object-top',
    xl
      ? 'h-[7.75rem] w-24 self-end rounded-[999px_999px_0.875rem_0.875rem] lg:h-[6.75rem] lg:w-[5.25rem] lg:self-center'
      : 'h-16 w-12 rounded-[0.75rem] lg:h-[2.625rem] lg:w-8 lg:rounded-[999px_999px_0.5rem_0.5rem]',
    fondo,
    gris && 'opacity-70 grayscale',
    CON_FOTO,
  );
  return <FotoDeCoach coach={coach} className={cls} letra={cn('font-heading font-normal', xl ? 'text-[2.375rem] lg:text-[2.125rem]' : 'text-[1.25rem] lg:text-[1rem]')} marca />;
}

/**
 * La que sigue, en grande (`d-sig`, libre-d.css:314-327; libre-d.js:139-147). Celular: arena, con «Abrir la clase»; la coach la
 * ve al centro (`d-sig.ce`, 481-485), sin foto y con «Pasar lista». Computadora: blanca, sin botón; abierta, arena.
 * Arriba, «Sigue en 8 min» con su punto desde una hora antes; con más, «La que sigue» (`et`, libre-d.js:141).
 */
function LaQueSigue({ clase: c, esCoach, abierta }: { clase: ClaseEquipo; esCoach: boolean; abierta: boolean }) {
  const { abrirClase, ahora } = useContextoDeClases();
  const cuando = cuandoEmpieza(c, ahora, 'celular'); // el del celular también en computadora, como el dibujo
  const queda = quedanDeClase(c, 'hoy');
  const quien = esCoach ? `Tu clase · ${etiquetaDeLugares(c, 'hoy', true)}` : `con ${c.coach.short}`;
  return (
    <Link
      href={hrefClases({ dia: c.localDate, clase: c.id })}
      scroll={false}
      onClickCapture={alTocar(() => abrirClase(c.id))}
      aria-current={abierta ? 'true' : undefined}
      // Al lector, cuántos quedan sin «2 en espera»: llena dice «Llena» (decisión del usuario del 2026-12-11). Se ve igual.
      aria-label={`La que sigue: ${timeLabel(c.time)}, ${quien}${queda ? `, ${textoLugares(c)}` : ''}${cuando.punto ? `, ${cuando.texto.toLowerCase()}` : ''}`}
      className={cn(
        TOQUE,
        'flex items-stretch justify-between gap-3.5 rounded-[1.5rem] bg-arena p-[1.125rem] lg:items-center lg:px-6 lg:py-5',
        !abierta && cn('lg:bg-card lg:shadow-card', SUBE),
        esCoach && 'max-lg:justify-center max-lg:text-center',
      )}
    >
      <span className={cn('flex min-w-0 flex-col items-start gap-2', esCoach && 'max-lg:items-center')}>
        <Cuando texto={cuando.punto ? cuando.texto : 'La que sigue'} punto={cuando.punto} className="text-[0.875rem] font-medium" />
        <HoraClase time={c.time} sobreArena className={cn('text-[2.75rem] tracking-[-.02em] lg:text-[3rem]', esCoach && 'max-lg:text-[3.375rem]')} />
        <span className="text-[1rem] leading-[1.2] [overflow-wrap:anywhere]">{quien}</span>
        {/* Si no cabe en un renglón, cuántos quedan baja debajo de la figura. */}
        <span className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.9375rem]', esCoach && 'max-lg:justify-center')}>
          <FiguraLugares lugares={lugaresDeClase(c)} etiqueta={`Clase de ${laHora(c.time)}`} />
          {queda && <b className="font-medium">{queda}</b>}
        </span>
        <span className={cn('mt-2 inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-[0.9375rem] font-medium text-primary-foreground lg:hidden', esCoach && 'min-w-[12.5rem]')}>
          {esCoach ? 'Pasar lista' : 'Abrir la clase'}
        </span>
      </span>
      {!esCoach && <FotoCoach coach={c.coach} xl fondo={abierta ? 'bg-card' : 'bg-card lg:bg-arena'} />}
    </Link>
  );
}

/**
 * Una clase del día, con sus dos formas en el mismo enlace (su lugar elige cuál se ve; el nombre lo da `aria-label`):
 * - En renglón (`d-cc`, libre-d.css:174-180; libre-d.js:130-134): la foto, la hora y «con Cami»; a la derecha, los lugares y la
 *   figura. La coach, sin foto y con «4 alumnas» bajo la hora.
 * - En ficha (`d-gc`, 330-341; libre-d.js:148-152): la hora y la foto, «con Cami», cuántos quedan y, abajo, la figura con
 *   «n de 5». Lo que ya pasó y lo que no se ha abierto dicen «Llegaron 3» o «Sin abrir» ahí, una sola vez.
 * Hoy, la que ya empezó dice «En clase» o «Ya terminó» con su punto: en renglón, bajo la figura (`d-cc-d`, libre-d.js:133); en
 * ficha, en lugar de cuántos quedan (`tarjPc`, :151). «Sigue en 8 min» es solo de «La que sigue».
 * Cancelada: «Cancelada» con su ✕, la hora tachada y la foto en gris, sin figura ni lugares (p1-linea.css:135-139). La
 * abierta, en arena (`d-gc.on`).
 */
function TarjetaClase({
  clase: c,
  estado: delDia,
  esCoach,
  abierta,
  siempreFicha,
}: {
  clase: ClaseEquipo;
  estado: EstadoDelDia;
  esCoach: boolean;
  abierta: boolean;
  /** Siempre en ficha, con cualquier ancho: la clase abierta está a un lado (`EN_FICHA`). */
  siempreFicha: boolean;
}) {
  const { abrirClase, ahora, permisos } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  // La abierta sola de un día sin abrir se ve como las de un día abierto: blanca y con sus lugares (crítica 1, F1).
  const estado: EstadoDelDia = delDia === 'sinAbrir' && c.abiertaSola ? 'abierto' : delDia;
  const sinAbrir = estado === 'sinAbrir';
  // Gerencia, en un día sin abrir: abrirla sola o volver a cerrarla; con alguien dentro, o sin «Abrir días», entra (vuelta 2).
  const toque = alTocarLaClase(c, delDia === 'sinAbrir', puedeAbrirClases(permisos));
  const alPresionar = () =>
    toque === 'entrar'
      ? abrirClase(c.id)
      : abrir({ tipo: toque === 'abrir' ? 'abrir-clase' : 'cerrar-clase', clase: { id: c.id, dia: c.localDate, time: c.time, coach: c.coach }, desde: 'dia' });
  const cancelada = c.status === 'cancelada';
  const cuando = estado !== 'hoy' || cancelada ? null : c.terminada || c.startsAt.getTime() <= ahora.getTime() ? cuandoEmpieza(c, ahora, 'celular') : null;
  const lugares = etiquetaDeLugares(c, estado, esCoach);
  const queda = quedanDeClase(c, estado);
  // Llena y con lista de espera: «Llena · 1 en espera» en la ficha (`espera8`). En renglón no va bajo la figura: no está en
  // ningún dibujo. En su nombre, solo «Llena», una vez: a Gerencia ya se lo dicen sus lugares; a la coach, se suma (decisiones
  // del usuario del 2026-12-11).
  const esperan = cancelada ? 0 : enEsperaDeClase(c, estado);
  // A la coach, sus alumnas en lugar de su propio nombre; de una cancelada no queda nadie que contar.
  const quien = !esCoach ? `con ${c.coach.short}` : cancelada ? null : lugares;
  const fondo = abierta ? 'bg-card' : 'bg-arena';
  const figura = <FiguraLugares lugares={lugaresDeClase(c, null, estado === 'hoy')} etiqueta={`Clase de ${laHora(c.time)}`} />;
  const marcaCancelada = (
    <span className="inline-flex items-center gap-[0.4375rem] text-[0.875rem] whitespace-nowrap text-muted-ink">
      <CircleX aria-hidden className="size-[1.125rem]" strokeWidth={1.8} /> Cancelada
    </span>
  );
  const enFicha = queda ?? (esCoach ? null : lugares);
  // Junto a la figura de la ficha, lo que no se haya dicho arriba: a la coach, «Llegaron 3» ya va en lugar de su nombre. La
  // de hoy que ya empezó lo lleva siempre, también a la coach («5 alumnas … ●●●●● 5 de 5»; bloque 8, `fin8`).
  const cuantos = etiquetaDeLugares(c, estado, false);
  const junto = queda ? (cuantos === queda && !cuando ? null : cuantos) : cuando && cuantos !== quien ? cuantos : null; // «Llena», una sola vez
  const vaAsi = cuando && <Cuando {...cuando} className={cn('text-[0.875rem]', !abierta && 'text-em')} />;
  return (
    <Link
      href={hrefClases({ dia: c.localDate, clase: c.id })}
      scroll={false}
      onClickCapture={alTocar(alPresionar)}
      aria-haspopup={toque === 'entrar' ? undefined : 'dialog'}
      aria-current={abierta ? 'true' : undefined}
      aria-label={[timeLabel(c.time), quien, cancelada ? 'Cancelada' : !esCoach && lugares, esCoach && esperan > 0 && 'Llena', cuando?.texto].filter(Boolean).join(', ')}
      className={cn(
        TOQUE_LLENA,
        'block h-full',
        siempreFicha ? 'rounded-[1.25rem]' : 'rounded-[1.5rem] @min-[34rem]/dia:rounded-[1.25rem]',
        abierta
          ? 'bg-arena'
          : sinAbrir
            ? // `.c1a-sin` y su `:hover` (c1-a.css:33-34): blanca con la misma línea; sube como las demás.
              cn(SIN_ABRIR, 'lg:hover:-translate-y-0.5 lg:hover:bg-card motion-reduce:lg:hover:translate-y-0')
            : cn('bg-card shadow-card', SUBE),
      )}
    >
      <span
        className={cn(
          'flex min-h-[5.5rem] items-center gap-3.5 py-3 pr-[1.125rem]',
          siempreFicha ? 'hidden' : '@min-[34rem]/dia:hidden',
          esCoach ? 'pl-5' : 'pl-3 @max-[19rem]/dia:pl-5',
        )}
      >
        {!esCoach && <FotoCoach coach={c.coach} gris={cancelada} fondo={fondo} />}
        <span className="flex min-w-0 flex-col items-start gap-[0.4375rem]">
          <HoraClase time={c.time} tachada={cancelada} sobreArena={abierta} className="text-[1.75rem]" />
          {quien && <span className={cn('text-[0.9375rem] leading-[1.2] [overflow-wrap:anywhere]', !abierta && 'text-muted-ink')}>{quien}</span>}
        </span>
        <span className="ml-auto flex shrink-0 flex-col items-end gap-[0.3125rem]">
          {cancelada ? (
            marcaCancelada
          ) : (
            <>
              {!esCoach && <b className="text-[0.9375rem] font-medium">{lugares}</b>}
              {figura}
              {vaAsi}
            </>
          )}
        </span>
      </span>
      <span className={cn('h-full min-h-[8.5rem] flex-col items-start gap-1 px-4 py-3.5', siempreFicha ? 'flex' : 'hidden @min-[34rem]/dia:flex')}>
        <span className="mb-1.5 flex w-full items-center justify-between gap-2">
          <HoraClase time={c.time} tachada={cancelada} sobreArena={abierta} className="text-[1.625rem]" />
          {!esCoach && <FotoCoach coach={c.coach} gris={cancelada} fondo={fondo} />}
        </span>
        {quien && <b className="text-[1rem] leading-[1.3] font-medium [overflow-wrap:anywhere]">{quien}</b>}
        {cancelada ? marcaCancelada : vaAsi ? vaAsi : enFicha && <span className={cn('text-[0.875rem] leading-[1.3]', !abierta && 'text-muted-ink')}>{enFicha}</span>}
        {!cancelada && (
          <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2">
            {figura}
            {junto && <b className="text-[0.875rem] font-medium whitespace-nowrap">{junto}</b>}
          </span>
        )}
      </span>
    </Link>
  );
}
