'use client';

import { Clock, Info } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { salirDeListaAction, tomarLugarAction } from '@/app/alumna/_acciones/espera';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { Spinner } from '@/components/publish/spinner';
import { ATextLink, aInlineLink, aTextLinkFija } from '@/components/alumna/text-link';
import type { MiFila, Oferta } from '@/lib/alumna/espera';
import {
  ERROR_SALIR,
  ERROR_TOMAR,
  FUERA_DE_USO,
  SIN_CLASE_AL_TOMAR,
  TITULO_NO_SE_PUDO,
  YA_TOMADO,
  delDia,
  filasMisClases,
  frases,
  relojTexto,
  segundosRestantes,
} from '@/lib/alumna/espera-textos';
import type { CoachView } from '@/lib/alumna/horario';
import { diaCorto, diaLargo } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Frases, TituloE } from './piezas';
import { useHoraServidor } from './reloj';

/*
 * La lista de espera en Mis clases (tarea 12; dibujo Ph2sLS… v4, grupo E: `misE` de mas-2e.js y `.e2-*` de mas-2e.css).
 * Se suma a la página del 2d (`MisClasesVista`) sin rehacerla: arriba de todo, su lugar liberado (G14); debajo de sus
 * reservas, el bloque «Lista de espera» (la manera A, en su propio bloque). Los días se escriben como el resto de Mis
 * clases (`diaCorto` y `diaLargo` del 2d).
 */

type Coach = Pick<CoachView, 'short' | 'photo'>;
type CoachDe = (f: Pick<MiFila, 'coachId' | 'coachName'>) => Coach;
type ConOferta = MiFila & { oferta: Oferta };

/** «Saliendo…» con su rueda (`.e2-s`): ocupa el lugar de «Salir» o de «No lo quiero» mientras sale. */
function Saliendo() {
  return (
    <span className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm leading-[1.45] whitespace-nowrap text-(--a-txt2)">
      <Spinner className="size-3.5 border-2 border-current/30 border-t-current" />
      Saliendo…
    </span>
  );
}

/** Salir de una fila: no pregunta (G13); el renglón se va cuando la acción vuelve a pintar la página (lectura 16). */
function useSalir(entryId: string) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const salir = () =>
    start(async () => {
      setError(null);
      const r = await salirDeListaAction({ entryId }).catch(() => null);
      if (!r) setError(ERROR_SALIR);
      else if (!r.ok) setError(r.message);
      else if (r.data.kind === 'ya_tomado') setError(YA_TOMADO);
    });
  return { pending, error, salir };
}

/* ------------------------------------------------ La lista ------------------------------------------------ */

type ListaProps = { filas: MiFila[]; coachDe: CoachDe; today: string };

/** Un renglón de la lista, en celular (`.rg.e2-f`) o en computadora (`.pc-r` dentro de `.e2-ll`). */
function FilaEspera({ f, coach, today, pc }: { f: MiFila; coach: Coach; today: string; pc: boolean }) {
  const { pending, error, salir } = useSalir(f.entryId);
  const errorId = useId();
  const hora = timeLabel(f.time);
  return (
    <div className={cn('flex flex-col border-t border-(--a-hair)', pc && 'first:border-t-0')}>
      <div className={cn('flex items-center py-3', pc ? 'min-h-[68px] gap-4' : 'gap-3')}>
        <CoachAvatar coach={coach} size="m" className={pc ? 'rounded-t-full rounded-b-[8px]' : undefined} />
        <span className={cn('flex min-w-0 flex-col gap-0.5', pc ? 'mr-auto' : 'flex-1')}>
          <b className="font-medium">{`${diaCorto(f.date, today)} · ${hora}`}</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">
            Con {coach.short}
            {!pc && f.lugar !== null ? ` · vas en el lugar ${f.lugar}` : null}
          </span>
        </span>
        {/* Computadora: su lugar en la fila a la derecha, como una marca (`.e2-ll .pc-r>.est`). Solo con la regla encendida. */}
        {pc && f.lugar !== null ? <span className="mr-2 shrink-0 text-sm leading-5 whitespace-nowrap text-(--a-txt2)">Vas en el lugar {f.lugar}</span> : null}
        {pending ? (
          <Saliendo />
        ) : (
          <ATextLink
            className={cn(aTextLinkFija, 'shrink-0')}
            aria-label={`Salir de la lista de espera ${delDia(f.date, today)} a las ${hora}`}
            aria-describedby={error ? errorId : undefined}
            onClick={salir}
          >
            Salir
          </ATextLink>
        )}
      </div>
      {error ? <AButtonError id={errorId}>{error}</AButtonError> : null}
    </div>
  );
}

/** Celular: el bloque «Lista de espera» después de «Después», en su tarjeta (`.e2-sec`). Sin filas que esperan, no sale. */
export function ListaEsperaCelular({ filas, coachDe, today }: ListaProps) {
  const { esperando } = filasMisClases(filas);
  if (esperando.length === 0) return null;
  return (
    <section aria-labelledby="espera-cel-t" className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <div className="flex items-center justify-between gap-3">
        <h2 id="espera-cel-t" className="font-heading text-[20px] leading-6 font-normal">
          Lista de espera
        </h2>
        <Cuenta n={esperando.length} />
      </div>
      <p className="mt-2 mb-3 text-sm leading-[1.45] text-(--a-txt2)">Te avisamos si se libera un lugar. Anotarte no usa clases.</p>
      {esperando.map((f) => (
        <FilaEspera key={f.entryId} f={f} coach={coachDe(f)} today={today} pc={false} />
      ))}
    </section>
  );
}

/**
 * Computadora: debajo de los boletos, el título con su número fuera de la tarjeta (`.e2-lt`) y los renglones, más ligeros
 * que un boleto y sin talón (`.e2-ll`): todavía no tiene reformer.
 */
export function ListaEsperaComputadora({ filas, coachDe, today }: ListaProps) {
  const { esperando } = filasMisClases(filas);
  if (esperando.length === 0) return null;
  return (
    <section aria-labelledby="espera-pc-t" className="mt-2 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="espera-pc-t" className="font-heading text-[20px] leading-6 font-normal">
          Lista de espera
        </h2>
        <Cuenta n={esperando.length} />
      </div>
      <div className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)">
        {esperando.map((f) => (
          <FilaEspera key={f.entryId} f={f} coach={coachDe(f)} today={today} pc />
        ))}
      </div>
    </section>
  );
}

/** `.cuenta`: el número en su círculo de línea fina, como «Después». */
function Cuenta({ n }: { n: number }) {
  return <span className="grid h-7 min-w-7 place-items-center rounded-full px-2 text-sm leading-[21px] font-medium shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]">{n}</span>;
}

/* ------------------------------------------- Su lugar liberado ------------------------------------------- */

type NoSePudo = { clave: string; f: ConOferta; final: 'sin_clase' | 'fuera_de_uso' };

const claveDe = (f: ConOferta) => `${f.entryId}:${f.oferta.expiresAt}`;

/**
 * Arriba de todo, antes de «Tu próxima clase» (celular) o de los boletos (computadora): una tarjeta por lugar liberado,
 * primero el que vence antes (G14). El aviso al abrir la app no sale en Mis clases (lectura 26): esto lo cubre.
 * Si no se pudo tomar (ya no tenía clase, o el reformer salió de uso), el porqué se dice aquí (revisión del plan, C9):
 * la acción ya volvió a pintar la página sin esa oferta, así que el aviso lo guarda este bloque hasta «Entendido».
 */
export function OfertasMisClases({ filas, coachDe, today, ahora }: ListaProps & { ahora: string }) {
  const { ofertas } = filasMisClases(filas);
  const [avisos, setAvisos] = useState<NoSePudo[]>([]);
  // Tomó el lugar: la tarjeta sigue, cargando, hasta que llega `/hecha` (como la ventana, C10), aunque la acción ya la haya quitado.
  const [yendo, setYendo] = useState<ConOferta | null>(null);
  const servidor = useHoraServidor(ahora, ofertas.length > 0 || yendo !== null);

  const tarjetas = ofertas.filter((f) => !avisos.some((a) => a.clave === claveDe(f)) && segundosRestantes(f.oferta.expiresAt, servidor) > 0);
  if (yendo && !tarjetas.some((f) => claveDe(f) === claveDe(yendo))) tarjetas.unshift(yendo);
  if (tarjetas.length === 0 && avisos.length === 0) return null;

  return (
    // Celular: 16 px hasta «Tu próxima clase» (`.mis-g`); computadora: 20 px hasta los boletos (`.e2-bo`, margen de −4).
    <div className="-mb-2 flex flex-col gap-4 lg:-mb-1 lg:gap-3">
      {avisos.map((a) => (
        <NoSePudoTarjeta key={a.clave} a={a} today={today} onEntendido={() => setAvisos((xs) => xs.filter((x) => x.clave !== a.clave))} />
      ))}
      {tarjetas.map((f) => (
        <OfertaTarjeta
          key={claveDe(f)}
          f={f}
          coach={coachDe(f)}
          today={today}
          seg={segundosRestantes(f.oferta.expiresAt, servidor)}
          yendo={yendo !== null && claveDe(yendo) === claveDe(f)}
          onYendo={() => setYendo(f)}
          onNoSePudo={(final) => setAvisos((xs) => [...xs, { clave: claveDe(f), f, final }])}
        />
      ))}
    </div>
  );
}

type TarjetaProps = {
  f: ConOferta;
  coach: Coach;
  today: string;
  seg: number;
  yendo: boolean;
  onYendo: () => void;
  onNoSePudo: (final: NoSePudo['final']) => void;
};

/** «Te quedan 26:41», con el reloj, siempre en tierra (`.av-u.rj`). */
function Queda({ seg }: { seg: number }) {
  return (
    <span role="timer" className="inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium text-em">
      <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
      <span>
        Te quedan <b className="font-semibold tabular-nums">{relojTexto(seg)}</b>
      </span>
    </span>
  );
}

/** Ya no tiene clase para ese día (G17): «Tomar mi lugar» va apagado y aquí dice por qué, como en la ventana (`.e2-no`). */
function SinClase({ o, id }: { o: Oferta; id: string }) {
  return (
    <p id={id} className="flex items-start gap-2.5 text-sm leading-[1.4] text-em">
      <Info aria-hidden className="mt-px size-[18px] shrink-0" strokeWidth={1.6} />
      <span>
        {o.usa}{' '}
        {o.paquetes ? (
          <Link href="/paquetes" className={aInlineLink}>
            Ver paquetes
          </Link>
        ) : null}
      </span>
    </p>
  );
}

function OfertaTarjeta({ f, coach, today, seg, yendo, onYendo, onNoSePudo }: TarjetaProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [accion, setAccion] = useState<'tomar' | 'soltar' | null>(null);
  const [error, setError] = useState<{ en: 'tomar' | 'soltar'; texto: string } | null>(null);
  // Cada ancho con sus propios id (las dos tarjetas están en la página; una va oculta).
  const base = useId();
  const id = (que: 'titulo' | 'error' | 'sin', pc: boolean) => `${base}-${que}-${pc ? 'pc' : 'cel'}`;
  const o = f.oferta;
  const hora = timeLabel(f.time);
  const cual = `${delDia(f.date, today)} a las ${hora}`;
  const tomando = yendo || (pending && accion === 'tomar');
  const soltando = pending && accion === 'soltar';

  function tomar() {
    setError(null);
    setAccion('tomar');
    start(async () => {
      const r = await tomarLugarAction({ entryId: f.entryId }).catch(() => null);
      if (!r) return setError({ en: 'tomar', texto: ERROR_TOMAR });
      if (!r.ok) return setError({ en: 'tomar', texto: r.message });
      if (r.data.kind === 'hecha') {
        onYendo();
        router.push(`/clase/${r.data.classId}/hecha`);
        return;
      }
      if (r.data.kind === 'sin_clase' || r.data.kind === 'fuera_de_uso') return onNoSePudo(r.data.kind);
      // `tiempo` (lectura 19): puede no ser el tiempo; la acción ya volvió a pintar la página y la tarjeta se va, sin final.
    });
  }

  function soltar() {
    setError(null);
    setAccion('soltar');
    start(async () => {
      const r = await salirDeListaAction({ entryId: f.entryId }).catch(() => null);
      if (!r) return setError({ en: 'soltar', texto: ERROR_SALIR });
      if (!r.ok) return setError({ en: 'soltar', texto: r.message });
      if (r.data.kind === 'ya_tomado') setError({ en: 'soltar', texto: YA_TOMADO });
    });
  }

  const describe = (en: 'tomar' | 'soltar', pc: boolean) => [error?.en === en ? id('error', pc) : null, en === 'tomar' && o.sinClase ? id('sin', pc) : null].filter(Boolean).join(' ') || undefined;
  const fallo = (pc: boolean) => (error ? <AButtonError id={id('error', pc)}>{error.texto}</AButtonError> : null);
  const tomarBoton = (pc: boolean) => (
    <AButton
      size="sm"
      className={pc ? 'px-4' : 'px-2'}
      loading={tomando}
      disabled={o.sinClase || soltando}
      failed={error?.en === 'tomar'}
      aria-label={tomando ? undefined : `Tomar mi lugar ${cual}`}
      aria-describedby={describe('tomar', pc)}
      onClick={tomar}
    >
      {tomando ? 'Tomando…' : 'Tomar mi lugar'}
    </AButton>
  );
  const noLoQuiero = `No lo quiero: suelta tu lugar ${cual}`;

  return (
    <>
      {/* Celular (`.prox.e2-ofc`): como «Tu próxima clase», con su reloj y los dos botones. En `<article>`, no en una
          región: con dos lugares liberados habría dos regiones con el mismo nombre. */}
      <article aria-labelledby={id('titulo', false)} className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:hidden">
        <h2 id={id('titulo', false)} className={cn(ET, 'font-sans')}>
          Se liberó tu lugar
        </h2>
        <div className="flex items-center gap-4">
          <CoachAvatar coach={coach} size="l" />
          <span className="flex min-w-0 flex-col gap-[3px]">
            <Hora time={f.time} />
            <b className="font-medium">{diaLargo(f.date, today)}</b>
            <span className="text-sm leading-[1.45] text-(--a-txt2)">
              Con {coach.short} · reformer {o.reformer}
            </span>
            <Queda seg={seg} />
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {tomarBoton(false)}
          <AButton
            size="sm"
            variant="outline"
            className="px-2"
            loading={soltando}
            disabled={tomando}
            failed={error?.en === 'soltar'}
            aria-label={soltando ? undefined : noLoQuiero}
            aria-describedby={describe('soltar', false)}
            onClick={soltar}
          >
            {soltando ? 'Saliendo…' : 'No lo quiero'}
          </AButton>
        </div>
        {o.sinClase ? <SinClase o={o} id={id('sin', false)} /> : null}
        {fallo(false)}
      </article>

      {/* Computadora (`.mis-b.e2-bo`): un boleto como los de sus reservas, con su reformer apartado en el talón. */}
      <article
        aria-labelledby={id('titulo', true)}
        className="hidden grid-cols-[minmax(0,1fr)_auto_84px] items-center overflow-hidden rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow) lg:grid"
      >
        <div className="flex min-w-0 items-center gap-3.5 py-3.5 pr-3 pl-[18px]">
          <CoachAvatar coach={coach} size="m" className="rounded-t-full rounded-b-[8px]" />
          <span className="flex min-w-0 flex-col gap-[3px]">
            <h2 id={id('titulo', true)} className={cn(ET, 'font-sans')}>
              Se liberó tu lugar · {diaCorto(f.date, today)}
            </h2>
            <Hora time={f.time} className="text-[24px] leading-[1.1]" />
            <span className="text-sm leading-[1.45] text-(--a-txt2)">Con {coach.short}</span>
            <Queda seg={seg} />
            {o.sinClase ? <SinClase o={o} id={id('sin', true)} /> : null}
          </span>
        </div>
        <div className="flex max-w-60 flex-col items-end pr-4">
          <div className="flex items-center gap-3.5">
            {tomarBoton(true)}
            {soltando ? (
              <Saliendo />
            ) : (
              <ATextLink className="whitespace-nowrap" disabled={tomando} aria-label={noLoQuiero} aria-describedby={describe('soltar', true)} onClick={soltar}>
                No lo quiero
              </ATextLink>
            )}
          </div>
          {fallo(true)}
        </div>
        <div className="flex flex-col items-center justify-center gap-0.5 self-stretch border-l border-dashed border-ink/28 bg-(--a-sand)">
          <p className="text-[10px] leading-[15px] font-semibold tracking-[.12em] text-(--a-txt2) uppercase">Reformer</p>
          <span className="font-heading text-[44px] leading-none">{o.reformer}</span>
        </div>
      </article>
    </>
  );
}

/**
 * «No se pudo tomar el lugar» (G9 y G18, con el texto de la ventana): en lugar de la tarjeta, hasta «Entendido». El foco
 * pasa a su título: el botón que lo tenía ya no existe.
 */
function NoSePudoTarjeta({ a, today, onEntendido }: { a: NoSePudo; today: string; onEntendido: () => void }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => titulo.current?.focus(), []);
  return (
    <article aria-labelledby={id} className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow) lg:p-5">
      <p className={ET}>
        {diaCorto(a.f.date, today)} · {timeLabel(a.f.time)}
      </p>
      <h2 ref={titulo} id={id} tabIndex={-1} className="font-heading text-[20px] leading-6 font-normal outline-none">
        <TituloE t={TITULO_NO_SE_PUDO} />
      </h2>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">
        <Frases lineas={frases(a.final === 'sin_clase' ? SIN_CLASE_AL_TOMAR : FUERA_DE_USO)} />
      </p>
      <div className="flex flex-wrap gap-3">
        {a.final === 'sin_clase' ? (
          <Link href="/paquetes" className={aButton({ size: 'sm' })}>
            Ver paquetes
          </Link>
        ) : null}
        <AButton size="sm" variant={a.final === 'sin_clase' ? 'outline' : 'primary'} onClick={onEntendido}>
          Entendido
        </AButton>
      </div>
    </article>
  );
}
