'use client';

/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { Calendar, ChevronLeft, ChevronRight, Clock, Lock, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Entra } from '@/components/kit/entra';
import { Pista } from '@/components/kit/pista';
import { showAviso } from '@/components/kit/undo-toast';
import { FiguraLugares, LeyendaLugares } from '@/components/panel/figura-lugares';
import { Forma } from '@/components/panel/forma';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import { addDays, timeLabel, weekdayOf } from '@/lib/booking/time';
import { TURNOS, type Turno } from '@/lib/booking/turno';
import type { ClaseDeLaSemana, DiaDeLaSemana, SemanaEquipo } from '@/lib/equipo/semana';
import { domingoPorAgregar, seAgregaElDia } from '@/lib/panel/clases/agregar';
import { alTocarLaClase } from '@/lib/panel/clases/clase-sola';
import { DIAS_CORTOS, elDia, estadoDelDia, puedeAbrirClases } from '@/lib/panel/clases/dia';
import { hrefClases, lunesDe } from '@/lib/panel/clases/direccion';
import {
  EN_LA,
  diaCerrado,
  etiquetaDeCierre,
  etiquetaDeClase,
  horaCorta,
  porAbrir,
  rangoLargo,
  renglonesDelTurno,
  resumenDeSemana,
  resumenDelDia,
  seAgregaEnElTurno,
  sePuedeAbrirYa,
  tituloDeSemana,
  turnosDeLaSemana,
  type TurnoDeLaSemana,
} from '@/lib/panel/clases/semana';
import { lugaresDeSemana, tomadosDeSemana } from '@/lib/panel/lugares';
import { releerAlIrse } from '@/lib/panel/releer-con-red';
import { inicial } from '@/lib/text';
import { cn } from '@/lib/utils';
import { ConPunto } from './con-punto';
import { useContextoDeClases, useGuardando, useHojasDeClases } from './contexto';
import { alAbrirSemana, alDeshacerYContar, siSeAbrio, type PantallaDeAbrirSemana } from './guardar-abrir-semana';
import { ErrorAlCargar } from './tropiezo';
import { alTocar } from './vista-dia';

export type VistaSemanaProps = { semana: SemanaEquipo | null; error: string | null; lunes: string; dia: string; foto: string | null };

const NOMBRE_TURNO: Record<Turno, string> = { manana: 'Mañana', tarde: 'Tarde' };
/** El aviso de que no se pudo abrir la semana: uno a la vez, y se quita si al final sí se abrió. */
const AVISO = 'abrir-semana';
const avisarError = (texto: string) => void toast.error(texto, { id: AVISO });
/** Ir a ese día o, con `clase`, a esa clase en su día. */
type ADia = (dia: string, clase?: string | null) => void;
const DIA_Y_SEMANA = [{ value: 'dia', label: 'Día' }, { value: 'semana', label: 'Semana' }] as const;

/*
 * Cuándo se aprieta la semana. Se mide su lugar, no la pantalla, y en rem: así también cuenta la letra «Grande» y «Más
 * grande». Dos contenedores: `semana` (todo el ancho) decide cuántos días van por renglón, para que ninguno quede tan
 * angosto que sus cinco círculos no quepan; `dia` (cada tarjeta) decide si la hora y sus círculos van lado a lado.
 * - Angosta (p6-linea.css:228-229): sin la foto de la coach y con la hora arriba de sus círculos. El dibujo lo decide a
 *   860 de toda la semana; aquí, a 148 de cada tarjeta, que es lo que piden «10:00» y cinco círculos de 13 sin encimarse.
 * - Con la letra grande a 1024 y el menú abierto, los seis días van en dos renglones de tres (siete, de cuatro y tres).
 */
const REJILLA = 'grid gap-2 @min-[53.75rem]/semana:gap-2.5';
const COLUMNAS = { 6: 'grid-cols-3 @min-[40.5rem]/semana:grid-cols-6', 7: 'grid-cols-4 @min-[47.25rem]/semana:grid-cols-7' } as const;
const columnas = (dias: number) => (dias > 6 ? COLUMNAS[7] : COLUMNAS[6]);

/** La tarjeta de un día (`b1-w1-d`, p1-linea.css:176): `16 12 14`, radio 24, 14 entre piezas. */
const TARJETA = 'flex h-full min-w-0 flex-col gap-3.5 rounded-[1.5rem] px-3 pt-4 pb-3.5 text-ink @max-[9.25rem]/dia:px-2.5';
/** Un turno (`b1-w1-t`, :183): 156 de alto, 2 entre renglones; angosta, el alto que pida. */
const TURNO = 'flex min-h-[9.75rem] flex-col gap-0.5 @max-[9.25rem]/dia:min-h-0';
/**
 * Un renglón, clase o hueco (`b1-w1-r`, :189-191): 34 de alto, radio 10; al pasar el ratón se pinta de marfil. Se sale 6 a
 * los lados (el dibujo, 4): así a 1280 caben «10:00» y sus cinco círculos en un renglón.
 */
const PINTA =
  'outline-none transition-[scale,background-color] duration-200 ease-ui hover:bg-[var(--pinta,var(--background))] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink focus-visible:outline-solid active:scale-[.98] motion-reduce:transition-none motion-reduce:active:scale-100';
const RENGLON = cn(
  PINTA,
  '-mx-1.5 flex min-h-[2.125rem] items-center justify-between gap-1 rounded-[0.625rem] px-1.5',
  // Angosta, en columna: la hora arriba (p6-linea.css:229).
  '@max-[9.25rem]/dia:min-h-[3.125rem] @max-[9.25rem]/dia:flex-col @max-[9.25rem]/dia:items-start @max-[9.25rem]/dia:justify-center @max-[9.25rem]/dia:gap-[3px] @max-[9.25rem]/dia:py-[5px]',
);
/**
 * Lo que se abre se llena de blanco (crítica 1, F1; `.c1a :is(…,.b1-w1-r,…)`, c1-a.css:52): fondo, sombra y letra en .3 s con
 * `ease`; el hundirse en .16 s con `--e-out` (la `--cv` del dibujo). Como `TOQUE_LLENA` del día, con las propiedades de `PINTA`;
 * la curva va con `!` porque `cn` no reconoce `ease-ui` como curva y no la quita.
 */
const LLENA = 'transition-[scale,background-color,box-shadow,color] duration-[160ms,300ms,300ms,300ms] ease-[var(--e-out),ease,ease,ease]!';
/** Un turno sin clases (`b1-w1-t va`, :194) o cerrado: lo que dice, al centro. */
const VACIO = 'items-center justify-center text-center text-[0.8125rem] leading-[1.4] text-muted-ink';
const HORA = 'shrink-0 font-heading text-[1.0625rem] font-normal whitespace-nowrap @max-[9.5rem]/dia:text-[0.9375rem] @max-[9.25rem]/dia:leading-none';

/** La semana (bloque 1, `sem-pc`; las pasadas, bloque 6, `sem6`; spec 6.2). Solo computadora: en celular sigue el día. */
export function VistaSemana({ semana, error, lunes, dia, foto }: VistaSemanaProps) {
  const { permisos, ventana, ir, yendo, ahora } = useContextoDeClases();
  // La semana que se pidió: mientras llega, la foto y las tarjetas ya dicen cuál es (el dibujo la carga con sus fechas).
  const [destino, setDestino] = useState<string | null>(null);
  const cargando = yendo && destino !== null && destino !== lunes;
  const viendo = cargando ? destino : lunes;
  const [abriendo, empezar] = useTransition();
  const esCoach = !permisos.has('clases.ver_todas');
  const lunesDeHoy = lunesDe(ventana.hoy);
  const pasada = viendo < lunesDeHoy;
  // El domingo, si no sale en la semana (el estudio descansa) y aún se le puede agregar algo: «Agregar el domingo 13» arriba,
  // antes de las otras ligas (F2·1, elegido «liga arriba»; c1-a.js:133).
  const domingo = semana && !cargando && puedeAbrirClases(permisos) ? domingoPorAgregar(lunes, semana.dias.length, ahora, ventana) : null;
  const hayPorAbrir = !cargando && puedeAbrirClases(permisos) && semana !== null && porAbrir(semana.dias, ventana).length > 0;
  const aOtra = (l: string) => {
    setDestino(l);
    ir({ vista: 'semana', semana: l });
  };

  // A un día o a una de sus clases: mientras llega, la pista ya marca «Día».
  const aDia: ADia = (d, clase = null) => {
    setDestino(null);
    ir({ dia: d, clase });
  };
  // De lunes a sábado; con domingo, si la semana que se ve lo trae.
  const dias = semana?.dias.length ?? 6;

  const router = useRouter();
  // En cuanto el servidor conteste, y aunque ya se esté viendo el día: el «Deshacer» se puede tocar desde ahí.
  const refrescar = useCallback(() => releerAlIrse(() => router.refresh()), [router]);
  useGuardando(abriendo);
  const ocupada = useRef(false);
  const perdida: PantallaDeAbrirSemana['perdida'] = useRef(null);
  /** Se abrió: cuando el botón se va, el foco que se pierde con él va al título. */
  const abrio = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  /** «Volver a esta semana» se va al tocarla: el foco pasa al título en cuanto dice la nueva. */
  const focoAlTitulo = useRef(false);
  useLayoutEffect(() => {
    if (!focoAlTitulo.current) return;
    focoAlTitulo.current = false;
    titulo.current?.focus({ preventScroll: true });
  }, [viendo]);
  const { abrir: abrirHoja } = useHojasDeClases();
  const listo = useCallback(
    (texto: string, lote?: string) => {
      abrio.current = true;
      toast.dismiss(AVISO);
      // Con «Deshacer»: si todo regresó, «Listo, quedó como estaba.»; si no, el cuadro con lo que no regresó (`des8`), que vive
      // con las hojas de Clases y sale aunque ya se esté viendo el día.
      if (lote)
        showAviso(
          texto,
          {
            label: 'Deshacer',
            onClick: () =>
              void alDeshacerYContar(lote, {
                refrescar,
                listo: (t) => void toast.success(t),
                error: (t) => void toast.error(t),
                cuadro: (renglones) => abrirHoja({ tipo: 'deshecho', renglones }),
              }),
          },
          'listo',
        );
      else avisarListo(texto);
    },
    [refrescar, abrirHoja],
  );
  // Un intento sin respuesta que sí abrió (o que no): la lectura nueva lo dice.
  useEffect(() => {
    if (semana) siSeAbrio(semana, ventana, { perdida, listo, error: avisarError });
  }, [semana, ventana, listo]);
  useEffect(() => {
    if (hayPorAbrir || !abrio.current) return;
    abrio.current = false;
    if (!document.activeElement || document.activeElement === document.body) titulo.current?.focus({ preventScroll: true });
  }, [hayPorAbrir]);
  const abrirSemana = () => {
    if (!semana || ocupada.current) return;
    toast.dismiss(AVISO);
    empezar(() =>
      alAbrirSemana(semana, ventana, {
        ocupada,
        perdida,
        listo,
        error: avisarError,
        refrescar,
      }),
    );
  };

  return (
    <section data-vista="semana" data-semana={lunes} aria-label="La semana" className="@container/semana flex flex-col gap-6">
      {/* La foto con qué semana es (`d-ban f-baja b1-wb`, libre-d.css:71-74 y 600-603). Sin foto, arena. */}
      <header className={cn('relative flex min-h-[8.25rem] items-end overflow-hidden rounded-[1.5rem] py-[1.125rem] pr-[8.5rem] pl-8', foto ? 'bg-hueso text-background' : 'bg-arena text-ink')}>
        {foto && (
          <>
            <img src={foto} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_40%]" />
            <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(44_44_44/.2)_10%,rgb(44_44_44/.74))]" />
          </>
        )}
        <div className="relative flex min-w-0 flex-col items-start gap-1.5">
          <p className="text-[0.75rem] leading-normal font-semibold tracking-[.2em] uppercase">{tituloDeSemana(viendo, lunesDeHoy)}</p>
          <h1 ref={titulo} tabIndex={-1} className="text-[2rem] outline-none leading-[1.1] tracking-[-.025em]">{rangoLargo(semana && !cargando ? semana.dias.map((d) => d.fecha) : [viendo, addDays(viendo, dias - 1)])}</h1>
          {semana && !cargando && <p className="text-[0.9375rem] leading-[1.45]">{resumenDeSemana(semana.dias, { esCoach, pasada })}</p>}
        </div>
        {/* Las flechas (`b1-wn`, p1-linea.css:232-234). Hacia atrás, sin límite; hacia adelante, hasta lo armado. Con `ir`: mientras llega la otra, su forma de cargando. */}
        <div role="group" aria-label="Qué semana" className="absolute right-[1.125rem] bottom-4 flex gap-2">
          <Flecha etiqueta="La semana anterior" alTocar={() => aOtra(addDays(viendo, -7))}>
            <ChevronLeft aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
          </Flecha>
          <Flecha etiqueta="La semana que sigue" alTocar={() => aOtra(addDays(viendo, 7))} apagada={viendo >= lunesDe(ventana.armadoHasta)}>
            <ChevronRight aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
          </Flecha>
        </div>
      </header>

      {/* El renglón de la pista (`b1-wr`, p1-linea.css:230); en las pasadas, la leyenda junto a ella (p6-linea.css:64). */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <Pista
          label="Ver por"
          options={DIA_Y_SEMANA}
          // Como en el día: las flechas solo mueven el foco, no cambian de pantalla.
          selectOnFocus={false}
          // Al ir al día, la pista ya lo marca mientras llega; a otra semana (también de regreso a la que se ve), no.
          value={yendo && destino === null ? 'dia' : 'semana'}
          onChange={(v) => v === 'dia' && aDia(lunes <= dia && dia <= addDays(lunes, 6) ? dia : lunes)}
        />
        {pasada && semana && (
          <div className="mr-auto ml-2">
            <LeyendaLugares />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-6">
          {domingo && (
            // La liga del dibujo (`.c-tx` con su ícono, c1-a.js:133): como «Volver a esta semana».
            <Button variant="link" className="min-h-10 gap-1.5" aria-haspopup="dialog" onClick={() => abrirHoja({ tipo: 'agregar', dia: domingo })}>
              <Plus aria-hidden className="size-[1.125rem]" strokeWidth={1.8} /> Agregar el {elDia(domingo)}
            </Button>
          )}
          {viendo !== lunesDeHoy && (
            <Button
              variant="link"
              className="min-h-10 gap-1.5"
              onClick={() => {
                focoAlTitulo.current = true;
                aOtra(lunesDeHoy);
              }}
            >
              <Calendar aria-hidden className="size-[1.125rem]" strokeWidth={1.8} /> Volver a esta semana
            </Button>
          )}
          {hayPorAbrir && (
            <Button variant="link" loading={abriendo} onClick={abrirSemana}>
              Abrir ya toda la semana
            </Button>
          )}
        </div>
      </div>

      {cargando ? (
        <Cargando lunes={viendo} dias={dias} />
      ) : error || !semana ? (
        <ErrorAlCargar que="la semana" />
      ) : (
        <ol key={lunes} className={cn(REJILLA, columnas(semana.dias.length))}>
          {semana.dias.map((d, i) => (
            <li key={d.fecha} className="@container/dia">
              <Entra i={i} className="h-full">
                <TarjetaDelDia d={d} pasada={pasada} esCoach={esCoach} aDia={aDia} />
              </Entra>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Flecha({ etiqueta, alTocar, apagada = false, children }: { etiqueta: string; alTocar: () => void; apagada?: boolean; children: React.ReactNode }) {
  return (
    <Button
      variant="icono"
      size="icon"
      aria-label={etiqueta}
      onClick={alTocar}
      disabled={apagada}
      // Apagada se queda enfocable: quien llega con el teclado a la última semana no pierde su lugar.
      focusableWhenDisabled
      className="size-10 shadow-none aria-disabled:not-aria-busy:opacity-45"
    >
      {children}
    </Button>
  );
}

/** Hoy, en arena y sin sombra (:177); sin abrir, solo la línea (:238); lo demás, blanca. */
function ropaDelDia(esHoy: boolean, sinAbrir: boolean) {
  if (esHoy) return 'bg-arena';
  // Sin abrir deja ver el marfil del fondo: al pasar el ratón, sus renglones se pintan de blanco.
  return sinAbrir ? 'shadow-[inset_0_0_0_1.5px_var(--line-2)] [--pinta:var(--surface)]' : 'bg-card shadow-card';
}
/**
 * Un día que ya pasó, en la semana de hoy, va apagado (:178). El dibujo lo pone todo al .55, que deja la letra en 2.9:1; aquí
 * la letra baja al .68 (4.5:1 también sobre el marfil) y solo la foto va al .55.
 */
const APAGADO = '[--ink:rgb(44_44_44/.68)] [--muted-ink:rgb(44_44_44/.68)] [&_img]:opacity-55';
const ETIQUETA_TURNO = 'text-[0.6875rem] leading-[1.15] font-semibold tracking-[.12em] text-muted-ink uppercase';

/**
 * La fecha (`b1-w1-f`, :179-182): el día a la izquierda y el número a la derecha. «HOY» va en carbón, como toda la letra chica
 * sobre arena: en el tierra del dibujo (:182) da 4.03:1 y pide 4.5:1.
 * Sin abrir (crítica 1, F1; `.c1a-fd`, `em.c1a-sa`, c1-a.css:16-17 y 40): «Sin abrir» bajo el día, 3 entre los dos, a 12 y en
 * letra secundaria; todas las fechas centradas y de 33 de alto. Con menos de 148 por día (c1-a.css:82-83), «Sin abrir» baja a
 * su propio renglón, el día va a 11 y el número a 22, y todas guardan ese renglón (44 de alto) para que los turnos no se desfasen.
 */
const FECHA =
  'flex min-h-[2.0625rem] items-center justify-between px-0.5 @max-[9.25rem]/dia:min-h-11 @max-[9.25rem]/dia:flex-wrap @max-[9.25rem]/dia:content-start @max-[9.25rem]/dia:gap-y-1';
function Fecha({ fecha, esHoy, sinAbrir = false }: { fecha: string; esHoy: boolean; sinAbrir?: boolean }) {
  return (
    <>
      <span className="flex flex-col items-start gap-[3px] @max-[9.25rem]/dia:contents">
        <span
          className={cn(
            'text-[0.75rem] font-semibold tracking-[.14em] @max-[9.25rem]/dia:text-[0.6875rem] @max-[9.25rem]/dia:tracking-[.04em]',
            esHoy ? 'text-ink' : 'text-muted-ink',
          )}
        >
          {esHoy ? 'HOY' : DIAS_CORTOS[weekdayOf(fecha)]}
        </span>
        {sinAbrir && <span className="order-9 text-[0.75rem] leading-none font-normal whitespace-nowrap text-muted-ink @max-[9.25rem]/dia:basis-full">Sin abrir</span>}
      </span>
      <b className="font-heading text-[2.25rem] leading-[.9] font-normal @max-[9.25rem]/dia:text-[1.375rem]">{Number(fecha.slice(8))}</b>
    </>
  );
}

/** Mientras llega otra semana: las tarjetas con su fecha y sus turnos, y huesos en lo demás (`semTarj` con `car`, p1-linea.js:205-227). */
function Cargando({ lunes, dias }: { lunes: string; dias: number }) {
  const { ventana } = useContextoDeClases();
  const pasada = lunes < lunesDe(ventana.hoy);
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Cargando la semana…
      </p>
      <div aria-hidden className={cn(REJILLA, columnas(dias))}>
        {Array.from({ length: dias }, (_, i) => {
          const fecha = addDays(lunes, i);
          const estado = estadoDelDia(fecha, ventana);
          return (
            <div key={fecha} className="@container/dia">
              <div className={cn(TARJETA, ropaDelDia(estado === 'hoy', estado === 'sinAbrir'), estado === 'pasado' && !pasada && APAGADO)}>
                <div className={FECHA}>
                  <Fecha fecha={fecha} esHoy={estado === 'hoy'} />
                </div>
                {TURNOS.map((t) => (
                  <div key={t} className={TURNO}>
                    <div className="mb-1.5 flex h-[2.625rem] flex-col justify-center gap-1 px-0.5">
                      <span className={ETIQUETA_TURNO}>{NOMBRE_TURNO[t]}</span>
                      <Forma alto={14} renglones={1} className="w-3/5" />
                    </div>
                    {/* Un hueso de 14 por clase, a la altura de su renglón (34 y 2 entre uno y otro). */}
                    <Forma alto={14} renglones={3} className="gap-[1.375rem] py-2.5" />
                  </div>
                ))}
                <div className="mt-auto min-h-[2.375rem] border-t border-line pt-2.5">
                  <Forma alto={14} renglones={1} className="w-[70%]" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Un día (`b1-w1-d`): su fecha, sus dos turnos (las clases por coach y los huecos) y el pie. */
function TarjetaDelDia({ d, pasada, esCoach, aDia }: { d: DiaDeLaSemana; pasada: boolean; esCoach: boolean; aDia: ADia }) {
  const { permisos, ventana, ahora } = useContextoDeClases();
  const esHoy = d.fecha === ventana.hoy;
  const sinAbrir = !d.pasado && !d.abierto;
  // «Sin abrir» en la cabeza, salvo si el día está cerrado (`c1-a.js:128`: solo los `sin`; decisión 1).
  const marcaSinAbrir = sinAbrir && !diaCerrado(d, ahora);
  const agrega = !d.pasado && puedeAbrirClases(permisos);
  const huecos = agrega ? (d.huecos ?? []) : [];
  const { abrir } = useHojasDeClases();
  // «Agregar» al pie de cada día que no ha pasado ni está cerrado y que aún tiene horas (F2·1, elegido «renglón al pie»).
  const alPie = agrega && !diaCerrado(d, ahora) && seAgregaElDia(d.fecha, ahora, ventana);
  return (
    <article
      data-dia={d.fecha}
      aria-current={esHoy ? 'date' : undefined}
      className={cn(
        TARJETA,
        // Al abrirse, el día se llena de blanco en .3 s (`.b1-w1-d`, c1-a.css:52 y 60).
        'transition-[background-color,box-shadow,color] duration-300 ease-[ease] motion-reduce:transition-none',
        ropaDelDia(esHoy, sinAbrir),
        d.pasado && !pasada && APAGADO,
      )}
    >
      {/* La fecha lleva a ese día. */}
      <Link
        href={hrefClases({ dia: d.fecha })}
        scroll={false}
        // Son muchas ligas y cada toque ya enseña que va: traerlas antes solo pediría de más (como en los días de celular).
        prefetch={false}
        onClick={alTocar(() => aDia(d.fecha))}
        aria-label={`Ver el ${elDia(d.fecha)}${esHoy ? ', hoy' : marcaSinAbrir ? ', sin abrir' : ''}`}
        className={cn(
          FECHA,
          'rounded-[0.625rem] outline-none transition-[scale] duration-[160ms] ease-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink focus-visible:outline-solid active:scale-[.98] motion-reduce:transition-none motion-reduce:active:scale-100',
        )}
      >
        <Fecha fecha={d.fecha} esHoy={esHoy} sinAbrir={marcaSinAbrir} />
      </Link>
      {turnosDeLaSemana(d, huecos, ahora).map(({ turno, ...t }) =>
        turno === 'dia' ? <Cerrado key={turno} fecha={d.fecha} turno={turno} aDia={aDia} /> : <TurnoDelDia key={turno} turno={turno} {...t} d={d} esHoy={esHoy} esCoach={esCoach} agrega={agrega} aDia={aDia} />,
      )}
      <PieDelDia d={d} pasada={pasada} sinAbrir={sinAbrir} />
      {alPie && (
        // `.c-tx.c1a-mp` (c1-a.css:66-67): a la izquierda, 28 de alto, -6 arriba y -4 abajo, letra 13; el + de 16 en tierra.
        <Button
          variant="link"
          className="-mt-1.5 -mb-1 min-h-7 gap-1.5 self-start text-[0.8125rem]!"
          aria-haspopup="dialog"
          aria-label={`Agregar una clase el ${elDia(d.fecha)}`}
          onClick={() => abrir({ tipo: 'agregar', dia: d.fecha })}
        >
          <Plus aria-hidden className="size-4 text-em" strokeWidth={1.8} /> Agregar
        </Button>
      )}
    </article>
  );
}

type TurnoDelDiaProps = Omit<TurnoDeLaSemana<ClaseDeLaSemana>, 'turno'> & { turno: Turno; d: DiaDeLaSemana; esHoy: boolean; esCoach: boolean; agrega: boolean; aDia: ADia };
function TurnoDelDia({ turno, d, clases, huecos, cerrado, esHoy, esCoach, agrega, aDia }: TurnoDelDiaProps) {
  const { abrir } = useHojasDeClases();
  const { ventana, ahora } = useContextoDeClases();
  const agregar = (hora?: string) => abrir({ tipo: 'agregar', dia: d.fecha, hora, turno });
  if (cerrado && clases.length === 0) return <Cerrado fecha={d.fecha} turno={turno} aDia={aDia} />;
  if (clases.length === 0 && (huecos.length > 0 || (agrega && seAgregaEnElTurno(d.fecha, turno, ahora, ventana))))
    // Un turno sin clases, para Gerencia (`b1-w1-t va ab`, :223-227; `semVacio`, p1-linea.js:197; `sem8`): un solo botón, con
    // la primera hora de siempre libre del turno ya elegida. Sin horas de siempre en ese turno (el sábado en la tarde), igual
    // se agrega (D-50): la hoja abre como desde el día (en la primera hora de siempre libre, o con «Elige la hora»).
    // «Agregar una clase» y no «Abrir una clase» (D-55).
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => agregar(huecos[0])}
        className={cn(
          TURNO,
          PINTA,
          'items-center justify-center gap-1.5 rounded-[1rem] border-[1.5px] border-dashed border-line-2 px-2 text-center text-[0.8125rem] leading-[1.4] text-muted-ink @max-[9.25rem]/dia:px-1 @max-[9.25rem]/dia:py-2.5',
        )}
      >
        <Plus aria-hidden className="size-[1.375rem] shrink-0 text-ink" strokeWidth={1.8} />
        <b className="text-[0.875rem] font-medium text-ink">Agregar una clase</b>
        <span>{EN_LA[turno]}</span>
      </button>
    );
  const grupos = renglonesDelTurno(clases, huecos);
  if (grupos.length === 0)
    // Un turno vacío (textos de p1-linea.js:198 y p6-linea.js:169).
    return (
      <p className={cn(TURNO, VACIO)}>
        <span>
          {esCoach ? (d.pasado ? 'No diste clase' : 'No das clase') : 'Sin clases'}
          <br />
          {EN_LA[turno]}
        </span>
      </p>
    );
  const repartido = grupos.length > 1;
  return (
    <div className={TURNO}>
      {grupos.map((g, i) => (
        <div key={g.renglones[0].clase?.id ?? g.renglones[0].hora} className="flex flex-col gap-0.5">
          <CabezaDeGrupo turno={i === 0 ? NOMBRE_TURNO[turno] : null} coach={g.coach} nombre={esCoach ? 'Tus clases' : g.coach.short} esHoy={esHoy} />
          {g.renglones.map((r) =>
            r.clase ? (
              <RenglonDeClase key={r.clase.id} c={r.clase} fecha={d.fecha} conCoach={repartido && !esCoach} sinAbrir={!d.pasado && !d.abierto} aDia={aDia} />
            ) : (
              // El hueco (`b1-w1-r ab`, :221-222): línea punteada y letra apagada. «Agregar» y no «Abrir» (D-55).
              <button
                key={`hueco-${r.hora}`}
                type="button"
                aria-haspopup="dialog"
                aria-label={`Agregar una clase a las ${timeLabel(r.hora)}`}
                onClick={() => agregar(r.hora)}
                className={cn(RENGLON, 'border-[1.5px] border-dashed border-line-2 text-muted-ink')}
              >
                <span className={HORA}>{horaCorta(r.hora)}</span>
                <span className="flex items-center gap-1 text-[0.8125rem]">
                  <Plus aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} /> Agregar
                </span>
              </button>
            ),
          )}
        </div>
      ))}
      {/* Lo demás del turno, después de la que ya había empezado. */}
      {cerrado && <Cerrado fecha={d.fecha} turno={turno} aDia={aDia} enRenglon />}
    </div>
  );
}

/**
 * Lo cerrado (decisión del usuario, 2026-12-11): solo «Cerrado» donde irían sus clases, con la letra del turno vacío, y su
 * candado en tierra a la izquierda (bloque 8, `sem8`; `b8-cer`, p8-clases.css:6-7: en fila, 6 entre los dos, ícono de 18).
 * Lleva a ese día, donde está «Volver a abrir». `enRenglon`: debajo de una clase que se quedó; ahí el candado va pegado al
 * texto, no en la otra orilla.
 */
function Cerrado({ fecha, turno, aDia, enRenglon = false }: { fecha: string; turno: Turno | 'dia'; aDia: ADia; enRenglon?: boolean }) {
  return (
    <Link
      href={hrefClases({ dia: fecha })}
      scroll={false}
      prefetch={false}
      onClick={alTocar(() => aDia(fecha))}
      aria-label={etiquetaDeCierre(fecha, turno)}
      className={
        enRenglon
          ? cn(RENGLON, 'justify-start gap-1.5 text-[0.8125rem] text-muted-ink @max-[9.25rem]/dia:flex-row @max-[9.25rem]/dia:items-center')
          : // El día entero toma el lugar de los dos turnos; angosta, al menos el alto de un renglón.
            cn(PINTA, TURNO, VACIO, 'flex-row gap-1.5 rounded-[1rem] @max-[9.25rem]/dia:min-h-[3.125rem]', turno === 'dia' && 'grow')
      }
    >
      <Lock aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
      Cerrado
    </Link>
  );
}

/** La cabeza de un grupo (`b1-w1-c`, :184-187 y 220): la foto, el turno (solo en la primera) y de quién son. */
function CabezaDeGrupo({ turno, coach, nombre, esHoy }: { turno: string | null; coach: ClaseDeLaSemana['coach']; nombre: string; esHoy: boolean }) {
  const arco = cn(
    'h-[2.625rem] w-8 shrink-0 rounded-[999px_999px_0.5rem_0.5rem] @max-[9.25rem]/dia:hidden',
    esHoy ? 'bg-background' : 'bg-arena',
  );
  return (
    <p className={cn('mb-1.5 flex items-center gap-2 px-0.5', turno === null && 'mt-2')}>
      {coach.photo ? (
        <img data-foto-coach="" src={coach.photo} alt="" loading="lazy" decoding="async" className={cn(arco, 'object-cover object-top')} />
      ) : (
        <span data-foto-coach="" aria-hidden className={cn('grid place-items-center font-heading text-base', arco)}>
          {inicial(coach.first)}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        {turno && <span className={ETIQUETA_TURNO}>{turno}</span>}
        <b className="wrap-anywhere text-[0.9375rem] leading-[1.15] font-medium">{nombre}</b>
      </span>
    </p>
  );
}

/**
 * Una clase (`b1-w1-r`): su hora y sus círculos; abre esa clase en su día. En un día sin abrir, quien abre días la abre sola o
 * la vuelve a cerrar (crítica 1, F1), y «Ver la clase» lleva a su día con la clase.
 */
function RenglonDeClase({ c, fecha, conCoach, sinAbrir, aDia }: { c: ClaseDeLaSemana; fecha: string; conCoach: boolean; sinAbrir: boolean; aDia: ADia }) {
  const { permisos } = useContextoDeClases();
  const { abrir } = useHojasDeClases();
  const cancelada = c.status === 'cancelada';
  const toque = alTocarLaClase(c, sinAbrir, puedeAbrirClases(permisos));
  // La abierta sola de un día sin abrir va en su propio blanco (`.b1-w1-r.c1a-ra`, c1-a.css:49).
  const sola = sinAbrir && c.abiertaSola;
  return (
    <Link
      href={hrefClases({ dia: fecha, clase: c.id })}
      scroll={false}
      prefetch={false}
      onClick={alTocar(() =>
        toque === 'entrar'
          ? aDia(fecha, c.id)
          : abrir({ tipo: toque === 'abrir' ? 'abrir-clase' : 'cerrar-clase', clase: { id: c.id, dia: fecha, time: c.time, coach: c.coach }, desde: 'semana' }),
      )}
      aria-haspopup={toque === 'entrar' ? undefined : 'dialog'}
      aria-label={etiquetaDeClase(c, conCoach, sinAbrir && !c.abiertaSola)}
      className={cn(
        RENGLON,
        LLENA,
        sola && 'bg-card shadow-card',
        // Con más reformers que los que caben en un renglón, los círculos bajan de renglón en lugar de salirse.
        '[&_[data-forma]]:flex-wrap [&_[data-forma]]:justify-end @max-[9.25rem]/dia:[&_[data-forma]]:justify-start',
      )}
    >
      {/* Cancelada (:192): la hora tachada. En letra secundaria y no al .5 del dibujo, que no llega al contraste. */}
      <b className={cn(HORA, cancelada && 'text-muted-ink line-through')}>{horaCorta(c.time)}</b>
      {cancelada ? (
        <span className="text-[0.75rem] text-muted-ink">Cancelada</span>
      ) : (
        <FiguraLugares lugares={lugaresDeSemana(c)} forma="circulos" pasada={c.terminada} etiqueta={`Clase de las ${timeLabel(c.time)}`} />
      )}
    </Link>
  );
}

/** El pie de un día (`b1-w1-p`, :195-196; pasadas, `b6-wp`; sin abrir, en columna, :239-241). */
function PieDelDia({ d, pasada, sinAbrir }: { d: DiaDeLaSemana; pasada: boolean; sinAbrir: boolean }) {
  const { abrir } = useHojasDeClases();
  const { permisos, ventana, ahora } = useContextoDeClases();
  const marco = 'mt-auto min-h-[2.375rem] border-t border-line px-0.5 pt-2.5 text-[0.8125rem] leading-[1.3] text-muted-ink';
  // Cerrado completo, aún sin abrir: «Cerrado» va solo, como en su día, que tampoco ofrece abrirlo.
  const cerrado = diaCerrado(d, ahora);
  if (sinAbrir && d.abreEl && !cerrado)
    return (
      <footer className={cn(marco, 'flex flex-col items-start gap-1')}>
        <p className="flex items-start gap-[0.3125rem]">
          <Clock aria-hidden className="-mt-px size-[1.125rem] shrink-0" strokeWidth={1.8} />
          {/* El día corto, como el dibujo («Se abre el jue 10»); si aun así no cabe, se parte antes de la fecha, nunca dentro de ella. */}
          <span>
            Se abre el <span className="whitespace-nowrap">{elDia(d.abreEl).replace(/^\S+/, (s) => s.slice(0, 3))}</span>
          </span>
        </p>
        {/* Solo en los días ya armados: los de después, el servidor los rechaza (`sePuedeAbrir`). */}
        {puedeAbrirClases(permisos) && sePuedeAbrirYa(d, ventana) && (
          <Button variant="link" aria-haspopup="dialog" aria-label={`Abrir ya el ${elDia(d.fecha)}`} onClick={() => abrir({ tipo: 'abrir-ya', dia: d.fecha })} className="text-[0.8125rem]!">
            Abrir ya
          </Button>
        )}
      </footer>
    );
  const enPie = d.clases.filter((c) => c.status === 'programada');
  const porDar = enPie.filter((c) => !c.terminada);
  const libres = porDar.reduce((s, c) => s + Math.max(c.cupo - tomadosDeSemana(c), 0), 0);
  const { n, texto, faltaron } = pasada ? resumenDelDia(d) : { n: libres, texto: libres === 1 ? 'lugar libre' : 'lugares libres', faltaron: null };
  const soloTexto = pasada ? null : d.pasado || (enPie.length > 0 && porDar.length === 0) ? 'Ya pasó' : libres === 0 ? 'Todo lleno' : null;
  return (
    // En las pasadas, si no cabe, cuántas faltaron baja entero a su renglón; en las demás el texto se parte al lado del número.
    <footer className={cn(marco, !pasada && 'flex items-baseline gap-x-1.5')}>
      {soloTexto && (d.pasado || enPie.length > 0) ? (
        <span>{soloTexto}</span>
      ) : enPie.length > 0 && pasada ? (
        <ConPunto
          className="gap-y-0.5"
          partes={[
            <Fragment key="llegaron">
              <b className="mr-[0.1875rem] font-heading text-[1.375rem] leading-none font-normal text-ink">{n}</b> {texto}
            </Fragment>,
            ...(faltaron ? [faltaron] : []),
          ]}
        />
      ) : enPie.length > 0 ? (
        <>
          <b className="font-heading text-[1.375rem] leading-none font-normal text-ink">{n}</b> <span>{texto}</span>
        </>
      ) : null}
    </footer>
  );
}
