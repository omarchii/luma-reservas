'use client';

import { Clock, Ticket } from 'lucide-react';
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
import { aTextLink } from '@/components/alumna/text-link';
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
  relojVozFrase,
  segundosRestantes,
} from '@/lib/alumna/espera-textos';
import type { CoachView } from '@/lib/alumna/horario';
import { PAQUETES_DESDE_MIS, diaCorto } from '@/lib/alumna/mis-clases-vista';
import { describedBy } from '@/lib/aria-campo';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Frases, SinClaseLinea, TituloE } from './piezas';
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

/** La línea fina tierra al 45 % del lugar liberado, en celular y en computadora (`.gc-of` y `.gc-bo`, D-63): sin fondo ni sombra. */
const LINEA_TIERRA = 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--em)_45%,transparent)]';

/**
 * «Salir» o «No lo quiero» como liga, que mientras sale dice «Saliendo…» con su rueda (`.e2-s`). A6: es el mismo botón
 * (con `aria-busy`), no un texto en su lugar, así el foco no se pierde mientras trabaja ni si falla.
 */
function LigaSalir({ pending, className, children, onClick, ...props }: React.ComponentProps<'button'> & { pending: boolean }) {
  return (
    <button
      type="button"
      {...props}
      aria-label={pending ? undefined : props['aria-label']}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      className={
        pending
          ? 'inline-flex min-h-11 shrink-0 cursor-progress items-center gap-2 rounded-sm text-sm leading-[1.45] whitespace-nowrap text-(--a-txt2) outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background'
          : cn(aTextLink, className)
      }
      onClick={pending ? undefined : onClick}
    >
      {pending ? (
        <>
          <Spinner className="size-3.5 border-2 border-current/30 border-t-current" />
          Saliendo…
        </>
      ) : (
        <span>{children}</span>
      )}
    </button>
  );
}

/**
 * A6: al salir bien de la lista, el renglón o la tarjeta se van; el foco pasa al título de «Lista de espera» que se ve
 * (celular o computadora) o, si ya no queda ninguna fila, al título de la página.
 */
export function enfocarTrasSalir() {
  const visible = (el: HTMLElement | null) => (el && el.getClientRects().length > 0 ? el : null);
  const t = visible(document.getElementById('espera-cel-t')) ?? visible(document.getElementById('espera-pc-t')) ?? document.getElementById('mis-clases-t');
  t?.focus();
}

/**
 * Salir de una fila: no pregunta (G13); el renglón se va cuando la acción vuelve a pintar la página (lectura 16). Si ya
 * había tomado ese lugar, la acción también vuelve a pintar (el renglón se va y la clase sale con sus reservas): el
 * porqué no puede quedarse bajo un renglón que ya no existe, así que va en el aviso de la página (`onAviso`). Si salió
 * bien, `onSalio` (A6: lo anuncia y lleva el foco).
 */
function useSalir(entryId: string, onAviso: (texto: string) => void, onSalio: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const salir = () =>
    start(async () => {
      setError(null);
      const r = await salirDeListaAction({ entryId }).catch(() => null);
      if (!r) setError(ERROR_SALIR);
      else if (!r.ok) setError(r.message);
      else if (r.data.kind === 'ya_tomado') onAviso(YA_TOMADO);
      else onSalio();
    });
  return { pending, error, salir };
}

/* ------------------------------------------------ La lista ------------------------------------------------ */

type ListaProps = {
  filas: MiFila[];
  coachDe: CoachDe;
  today: string;
  /** El aviso de la página (`AvisoListo` de `MisClasesVista`). */
  onAviso: (texto: string) => void;
  /** Salió bien de la lista (A6): la página lo anuncia y lleva el foco (`enfocarTrasSalir`). */
  onSalio: () => void;
};

/** Un renglón de la lista, en celular (`.rg.e2-f`) o en computadora (`.pc-r` dentro de `.e2-ll`). */
function FilaEspera({ f, coach, today, pc, onAviso, onSalio }: { f: MiFila; coach: Coach; today: string; pc: boolean; onAviso: (texto: string) => void; onSalio: () => void }) {
  const { pending, error, salir } = useSalir(f.entryId, onAviso, onSalio);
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
        <LigaSalir
          pending={pending}
          className="shrink-0"
          aria-label={`Salir de la lista de espera ${delDia(f.date, today)} a las ${hora}`}
          aria-describedby={error ? errorId : undefined}
          onClick={salir}
        >
          Salir
        </LigaSalir>
      </div>
      {/* `.gc-fe` (3e): 4 px bajo la fila; en computadora, 16 abajo hasta la orilla de la tarjeta. */}
      {error ? (
        <AButtonError id={errorId} className={cn('mt-1', pc ? 'mb-4' : 'mb-0')}>
          {error}
        </AButtonError>
      ) : null}
    </div>
  );
}

/**
 * Celular: el bloque «Lista de espera» después de «Después», en su tarjeta (`.e2-sec`). Sin filas que esperan, no sale.
 * C2 (3e): el error va solo; mientras una fila trae su aviso de fallo, no sale el renglón de apoyo de arriba.
 */
export function ListaEsperaCelular({ filas, coachDe, today, onAviso, onSalio }: ListaProps) {
  const { esperando } = filasMisClases(filas);
  if (esperando.length === 0) return null;
  return (
    <section aria-labelledby="espera-cel-t" className="group/lista flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <div className="flex items-center justify-between gap-3 group-has-[[role=alert]]/lista:mb-3">
        <h2 id="espera-cel-t" tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 font-normal outline-none">
          Lista de espera
        </h2>
        <Cuenta n={esperando.length} />
      </div>
      <p className="mt-2 mb-3 text-sm leading-[1.45] text-(--a-txt2) group-has-[[role=alert]]/lista:hidden">Te avisamos si se libera un lugar. Anotarte no usa clases.</p>
      {esperando.map((f) => (
        <FilaEspera key={f.entryId} f={f} coach={coachDe(f)} today={today} pc={false} onAviso={onAviso} onSalio={onSalio} />
      ))}
    </section>
  );
}

/**
 * Computadora: debajo de los boletos, el título con su número fuera de la tarjeta (`.e2-lt`) y los renglones, más ligeros
 * que un boleto y sin talón (`.e2-ll`): todavía no tiene reformer.
 */
export function ListaEsperaComputadora({ filas, coachDe, today, onAviso, onSalio }: ListaProps) {
  const { esperando } = filasMisClases(filas);
  if (esperando.length === 0) return null;
  return (
    <section aria-labelledby="espera-pc-t" className="mt-2 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="espera-pc-t" tabIndex={-1} className="font-heading text-[20px] leading-6 font-normal outline-none">
          Lista de espera
        </h2>
        <Cuenta n={esperando.length} />
      </div>
      <div className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) px-4 py-1 shadow-(--a-card-shadow)">
        {esperando.map((f) => (
          <FilaEspera key={f.entryId} f={f} coach={coachDe(f)} today={today} pc onAviso={onAviso} onSalio={onSalio} />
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
export function OfertasMisClases({ filas, coachDe, today, ahora, onAviso, onSalio }: ListaProps & { ahora: string }) {
  const router = useRouter();
  const { ofertas } = filasMisClases(filas);
  const [avisos, setAvisos] = useState<NoSePudo[]>([]);
  // Tomó el lugar: la tarjeta sigue, cargando, hasta que llega `/hecha` (como la ventana, C10), aunque la acción ya la haya quitado.
  const [yendo, setYendo] = useState<ConOferta | null>(null);
  // Las que ya llegaron a cero con la página abierta: cada una pide la página otra vez una sola vez (abajo).
  const [vencidas, setVencidas] = useState<string[]>([]);
  const vivas = ofertas.filter((f) => !vencidas.includes(claveDe(f)));
  // El reloj corre solo si queda alguna con tiempo por delante, o mientras va a `/hecha`.
  const servidor = useHoraServidor(ahora, vivas.length > 0 || yendo !== null);

  // Al llegar a cero, la tarjeta se va y la página se vuelve a pedir (lecturas 5 y 24): sin la oferta, la fila sale de
  // la lista. Se guarda al pintar (como `OfertaAviso`), una vez por oferta, para que no se repita si el servidor
  // todavía la enseña.
  const nuevas = vivas.filter((f) => claveDe(f) !== (yendo && claveDe(yendo)) && segundosRestantes(f.oferta.expiresAt, servidor) === 0).map(claveDe);
  if (nuevas.length > 0) setVencidas((v) => [...v, ...nuevas]);
  useEffect(() => {
    if (vencidas.length > 0) router.refresh();
  }, [vencidas.length, router]);

  const tarjetas = vivas.filter((f) => !avisos.some((a) => a.clave === claveDe(f)) && segundosRestantes(f.oferta.expiresAt, servidor) > 0);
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
          onAviso={onAviso}
          onSalio={onSalio}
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
  onAviso: (texto: string) => void;
  onSalio: () => void;
};

/** «Te quedan 26:41», con el reloj, siempre en tierra (`.av-u.rj`). */
function Queda({ seg }: { seg: number }) {
  return (
    // La voz del reloj grande (revisión de G25): con «3 h 56 min» el lector diría las letras sueltas.
    <span role="timer" aria-label={relojVozFrase(seg)} className="inline-flex items-center gap-[5px] text-sm leading-[1.45] font-medium text-em">
      <Clock aria-hidden className="size-3.5 shrink-0" strokeWidth={1.8} />
      <span>
        Te quedan <b className="font-semibold tabular-nums">{relojTexto(seg)}</b>
      </span>
    </span>
  );
}

function OfertaTarjeta({ f, coach, today, seg, yendo, onYendo, onNoSePudo, onAviso, onSalio }: TarjetaProps) {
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
      // Ya lo había tomado (en otro aparato): la acción volvió a pintar y la tarjeta se va; el porqué, en el aviso de la página.
      if (r.data.kind === 'ya_tomado') onAviso(YA_TOMADO);
      else onSalio();
    });
  }

  // G33: el renglón sin clases no se pinta mientras está el aviso de fallo; entonces «Tomar mi lugar» tampoco lo nombra.
  // Desde el 3e (C2) también en celular: el error va solo, sin «Ya no te quedan clases. Ver paquetes».
  const sinVisible = o.sinClase && !error;
  const describe = (en: 'tomar' | 'soltar', pc: boolean) => describedBy(error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null);
  const tomarBoton = (pc: boolean) => (
    <AButton
      size="sm"
      className={pc ? 'px-4' : 'px-2'}
      loading={tomando}
      apagado={o.sinClase}
      disabled={soltando}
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
      {/* Celular (`.gc-of`, D-63): ya no es otra tarjeta blanca como «Tu próxima clase». Sin relleno ni sombra, con una
          línea fina tierra al 45 %, el letrero en tierra con su boleto y la clase en un renglón chico (foto de 48). En
          `<article>`, no en una región: con dos lugares liberados habría dos regiones con el mismo nombre. */}
      <article aria-labelledby={id('titulo', false)} className={cn('flex flex-col gap-3.5 rounded-[24px] p-4 lg:hidden', LINEA_TIERRA)}>
        <h2 id={id('titulo', false)} className={cn(ET, 'flex items-center gap-2 font-sans text-em')}>
          <Ticket aria-hidden className="size-[18px] shrink-0" strokeWidth={1.6} />
          Se liberó tu lugar
        </h2>
        <div className="flex items-center gap-3.5">
          <CoachAvatar coach={coach} size="m" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <b className="font-medium">{`${f.date === today ? 'Hoy' : diaCorto(f.date, today)} · ${hora}`}</b>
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
        {/* El error va solo (C2): en su lugar no sale el renglón sin clases. A 16 px de los botones (`.gc-ce`). */}
        {sinVisible ? <SinClaseLinea usa={o.usa} paquetes={o.paquetes} href={PAQUETES_DESDE_MIS} id={id('sin', false)} /> : null}
        {error ? (
          <AButtonError id={id('error', false)} className="mt-0.5 mb-0">
            {error.texto}
          </AButtonError>
        ) : null}
      </article>

      {/* Computadora (`.mis-b.e2-bo`): un boleto como los de sus reservas, con su reformer apartado en el talón.
          D-31 (`mas-e5.css`, `.e5-bol.e5-ang.e5-B`; `e5.js`, `MIN_BOL`): el boleto es el contenedor `bol`. Con menos de
          580 px de boleto, «No lo quiero» baja debajo de «Tomar mi lugar», los dos al centro de una columna de 172 px a lo
          más; el boleto conserva su forma. Con su contorno de 1 px por lado, 580 de boleto son 578 de ancho interior.
          D-63 (`.gc-bo`): no es otro boleto blanco; sin relleno ni sombra, con la línea fina tierra y el letrero en tierra.
          El talón sigue en arena y abarca los dos renglones: el de arriba y, si lo hay, el del aviso de fallo (C2). */}
      <article
        aria-labelledby={id('titulo', true)}
        className={cn('@container/bol hidden grid-cols-[minmax(0,1fr)_auto_84px] items-center overflow-hidden rounded-[24px] border border-transparent lg:grid', LINEA_TIERRA)}
      >
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-3.5 py-3.5 pr-3 pl-[18px]">
          <CoachAvatar coach={coach} size="m" className="rounded-t-full rounded-b-[8px]" />
          <span className="flex min-w-0 flex-col gap-[3px]">
            {/* Con menos de 640 px de boleto, «Hoy 30» baja a su renglón y el punto se quita (C2). */}
            <h2 id={id('titulo', true)} className={cn(ET, 'font-sans text-em')}>
              <span>Se liberó tu lugar</span>
              <span className="@max-[640px]/bol:hidden"> · </span>
              <span className="@max-[640px]/bol:block">{diaCorto(f.date, today)}</span>
            </h2>
            <Hora time={f.time} className="text-(length:--a-l-h2) leading-[1.1]" />
            <span className="text-sm leading-[1.45] text-(--a-txt2)">Con {coach.short}</span>
            <Queda seg={seg} />
          </span>
        </div>
        {/* El mismo aire arriba y abajo que la columna de la hora (py-3.5): con el renglón sin clases en dos y el aviso de
            fallo, esta columna es la más alta y el boleto crece por ella, sin que los botones toquen su orilla. */}
        <div className="col-start-2 row-start-1 flex max-w-60 flex-col items-end py-3.5 pr-4 @max-[578px]/bol:max-w-[172px] @max-[578px]/bol:items-center">
          <div className="flex items-center gap-3.5 @max-[578px]/bol:flex-col @max-[578px]/bol:gap-0">
            {tomarBoton(true)}
            <LigaSalir pending={soltando} className="whitespace-nowrap" disabled={tomando} aria-label={noLoQuiero} aria-describedby={describe('soltar', true)} onClick={soltar}>
              No lo quiero
            </LigaSalir>
          </div>
          {/* G23 con la salida B (decisión del 2026-12-05): sin clases para ese día, el renglón va bajo los botones, a 8 px y
              pegado a la derecha, sin «Ver paquetes». Vive dentro de esta columna (240 px con su margen) y parte aquí cuando
              no cabe en uno: nunca se sale hacia la del reloj, y cuando cabe en uno el boleto no crece. */}
          {/* Con los botones uno sobre otro, el renglón va pegado a «No lo quiero», que ya mide 44 px, en forma angosta:
              132 px a lo más y renglones parejos (C2). G33 (elegido el 2026-12-06): mientras se ve el aviso de fallo, el
              renglón sin clases no sale; vuelve cuando el aviso se quita. */}
          {sinVisible ? (
            <SinClaseLinea
              usa={o.usa}
              paquetes={o.paquetes}
              liga={false}
              id={id('sin', true)}
              className="mt-2 [&>span]:[text-wrap:balance] @max-[578px]/bol:mt-0 @max-[578px]/bol:max-w-[132px]"
            />
          ) : null}
        </div>
        {/* El talón abarca los dos renglones (`.gc-bo .mis-bb`). */}
        <div className="col-start-3 row-span-2 row-start-1 flex flex-col items-center justify-center gap-0.5 self-stretch border-l border-dashed border-ink/28 bg-(--a-sand)">
          <p className="text-[10px] leading-[15px] font-semibold tracking-[.12em] text-(--a-txt2) uppercase">Reformer</p>
          <span className="font-heading text-[44px] leading-none">{o.reformer}</span>
        </div>
        {/* C2: el aviso de fallo en su propio renglón, a lo ancho del boleto y alineado con la hora (80 = 18 + 48 + 14),
            en renglones parejos (`.gc-be`: márgenes −2 / 16 / 14 / 80). */}
        {error ? (
          <AButtonError id={id('error', true)} className="col-span-2 col-start-1 row-start-2 mt-[-2px] mr-4 mb-3.5 ml-20 w-auto [text-wrap:balance]">
            {error.texto}
          </AButtonError>
        ) : null}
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
      <h2 ref={titulo} id={id} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 font-normal outline-none">
        <TituloE t={TITULO_NO_SE_PUDO} />
      </h2>
      <p className="text-sm leading-[1.45] text-(--a-txt2)">
        <Frases lineas={frases(a.final === 'sin_clase' ? SIN_CLASE_AL_TOMAR : FUERA_DE_USO)} />
      </p>
      <div className="flex flex-wrap gap-3">
        {a.final === 'sin_clase' ? (
          <Link href={PAQUETES_DESDE_MIS} className={aButton({ size: 'sm' })}>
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
