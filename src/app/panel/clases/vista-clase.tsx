'use client';

import { Menu } from '@base-ui/react/menu';
import { ArrowRightLeft, Calendar, Check, CircleX, Ellipsis, Heart, House, Pencil, Plus, Ticket, Timer, Users, type LucideIcon } from 'lucide-react';
import { startTransition, useId, useMemo, useOptimistic, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/kit/avatar';
import { Entra } from '@/components/kit/entra';
import { PreguntaAlSalir } from '@/components/kit/guardar';
import { Pista } from '@/components/kit/pista';
import { Sheet } from '@/components/kit/sheet';
import { Forma } from '@/components/panel/forma';
import { FotoDeCoach } from '@/components/panel/foto-coach';
import { Pie } from '@/components/panel/hoja-d33';
import { FOCO_HIJA } from '@/components/shell/hija-abierta';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { laHora, studioTime, timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo, LugarEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { NETWORK_ERROR } from '@/lib/messages';
import { abreLlegoSinReserva, cortarNota, cuandoEmpieza, largoDeNota, marcaDe, nombreCorto, notaCambiada, quienNoSeEntero, senasDe, textoDeSalud, vienenAlumnas } from '@/lib/panel/clases/clase';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { hayLugarLibre } from '@/lib/panel/reservar';
import { sinLista, tomadosDe } from '@/lib/panel/lugares';
import { inicial } from '@/lib/text';
import { useDesktop } from '@/lib/use-desktop';
import { cn } from '@/lib/utils';
import { guardarNotaAction, pasarListaAction } from './actions';
import { ConPunto } from './con-punto';
import { useContextoDeClases, useGuardando, useHojasDeClases, type HojaDeClases } from './contexto';
import { Cuando } from './cuando';
import { AlumnaEnLaLista } from './hoja-alumna';
import { ErrorAlCargar, Tropiezo } from './tropiezo';
import { useReleerConRed } from './use-reloj';
import { salvoRedireccion } from '@/lib/panel/sin-sesion';

/** `alCerrar` = `cerrarClase` del contexto (B2; contrato de A5). Si algo de esta vista cierra la clase, llama esto. */
export type VistaClaseProps = { clase: ClaseEquipo | null; error: string | null; alCerrar: () => void };

const NOTA_MAX = 140;
type Marca = 'llego' | 'falta' | null;
const MARCAS = [
  { value: 'llego', label: 'Llegó' },
  { value: 'falta', label: 'Faltó' },
] as const;

/** Un botón que, si su texto no cabe (320 con letra grande), baja a dos renglones en lugar de salirse. */
const CABE = 'h-auto min-h-12 max-w-full py-2 whitespace-normal';

/** Sin red la acción rechaza: se dice como cualquier otro fallo y no llega al `error.tsx`. */
const sinRed = () => ({ ok: false as const, message: NETWORK_ERROR });

/**
 * Una clase y su lista (celular p2, pantalla hija; computadora p3, a la derecha del día). Conserva `data-vista="clase"`.
 * «Dónde estás» y la ✕ los pone el armazón.
 */
export function VistaClase({ clase: c, error }: VistaClaseProps) {
  const { yendoAClase } = useContextoDeClases();
  // Cargando (claseRota, p1-linea.js:105): solo si se va a otra clase. Al cerrarla o al cambiar de día se queda como está
  // hasta que se va: no asoma «Cargando la lista…» de una clase que ya nadie pidió.
  const cargando = yendoAClase !== null && yendoAClase !== c?.id;
  if (error && !cargando) {
    return (
      <section data-vista="clase" data-clase="" aria-label="La clase">
        <ErrorAlCargar que="la lista" />
      </section>
    );
  }
  if (!c || cargando) {
    return (
      <section data-vista="clase" data-clase={yendoAClase ?? ''} aria-label="La clase" aria-busy="true" className="flex flex-col gap-2.5 rounded-[1.5rem] bg-surface p-5 shadow-card">
        <p className="text-[0.8125rem] text-muted-ink">Cargando la lista…</p>
        <div aria-hidden className="w-[44%]">
          <Forma alto={30} renglones={1} />
        </div>
        <Forma alto={52} renglones={3} />
      </section>
    );
  }
  return (
    <section data-vista="clase" data-clase={c.id} aria-label="La clase">
      {/* `key`: cada clase entra de nuevo (D-47) y empieza en blanco, sin la nota a medias ni «Corregir» de la anterior. */}
      <Entra key={c.id}>
        <UnaClase clase={c} />
      </Entra>
    </section>
  );
}

function UnaClase({ clase: c }: { clase: ClaseEquipo }) {
  const { abrir } = useHojasDeClases();
  const { permisos, ventana, ahora } = useContextoDeClases();
  const [llego, setLlego] = useState(false);
  const cancelada = c.status === 'cancelada';
  // Quien solo ve sus clases (la coach): la cabecera va sin su foto y dice «Tu clase».
  const soloSuyas = !permisos.has('clases.ver_todas');
  const hayReservas = c.lugares.some((l) => l.reserva);
  // Cancelada y sin empezar: a quién falta avisarle, si esta persona lo puede ver (lo manda el servidor).
  const sinEnterarse = cancelada && ahora < c.startsAt ? quienNoSeEntero(c.cancelada?.sinEnterarse ?? []) : null;
  // «Llegó sin reserva» (Alumnas) va en «Reservar por una alumna» en una clase de hoy sin terminar (cambio aceptado 25).
  // Con su entrada en `null`, el reservar de siempre.
  const { LlegoSinReserva } = ENTRADAS_ALUMNAS;
  const recibir = abreLlegoSinReserva(c, ventana.hoy, permisos, !!LlegoSinReserva);
  // En la clase vacía, sin el «+», como el dibujo.
  const reservar = (conMas: boolean) =>
    !cancelada && (c.acceso.reservar || recibir) ? (
      <Button data-abre="reservar" variant="secondary" className={CABE} onClick={() => (recibir ? setLlego(true) : abrir({ tipo: 'reservar', dia: c.localDate, clase: c }))}>
        {conMas && <Plus aria-hidden className="size-[1.125rem]" />}
        Reservar por una alumna
      </Button>
    ) : null;
  return (
    // 16 entre piezas en celular (`d-cu`, libre-d.css:33) y 18 en la columna (`d-de2`, :54).
    <div className="@container/clase flex flex-col gap-4 lg:gap-[1.125rem]">
      <Cabecera clase={c} soloSuyas={soloSuyas} />
      {sinEnterarse && <Pie icono={<House aria-hidden />}>{sinEnterarse}</Pie>}
      {!cancelada && (
        <>
          <NotaDeClase clase={c} deCoach={soloSuyas} />
          {hayReservas ? (
            <Lista clase={c} esHoy={c.localDate === ventana.hoy} reservar={reservar(true)} />
          ) : (
            <>
              <Tropiezo icono={<Users aria-hidden />} titulo="Nadie ha reservado esta clase." accion={reservar(false)} className="lg:px-2 lg:py-14" />
              <EnEspera fila={c.fila} />
            </>
          )}
        </>
      )}
      {/* Su propia hoja (A6); montada mientras exista la entrada, para que baje con lo suyo aunque la clase termine. */}
      {LlegoSinReserva && <LlegoSinReserva open={llego} onOpenChange={setLlego} clase={c} />}
    </div>
  );
}

/**
 * La cabeza de la clase abierta, en arena (`d-kh d-kv`, libre-d.css:198-205 y 373-380; D-44: el arena marca lo que está
 * pasando). A quien solo ve las suyas, en celular, sin foto y al centro (`d-kh.ce`, libre-d.css:493-498).
 */
function Cabecera({ clase: c, soloSuyas }: { clase: ClaseEquipo; soloSuyas: boolean }) {
  const { ahora } = useContextoDeClases();
  const cancelada = c.status === 'cancelada';
  const a = c.acceso;
  // Como su tarjeta: lo apartado para la espera o mientras pagan no está libre; ya terminada, no va.
  const llena = !c.terminada && !hayLugarLibre(c);
  const hayMenu = !cancelada && (a.mover || a.cambiarCoach || a.cancelar);
  // Los tres puntos van arriba a la derecha, fuera del renglón: solo «cuándo» y la hora les dejan su lugar.
  const aire = hayMenu && (soloSuyas ? 'lg:pr-11' : 'pr-11');
  return (
    <header className={cn('relative flex items-center gap-4 rounded-[1.5rem] bg-arena p-4 text-ink', soloSuyas && 'max-lg:flex-col max-lg:gap-2.5 max-lg:text-center')}>
      {!soloSuyas && <FotoEnArco coach={c.coach} gris={cancelada} />}
      <div className={cn('min-w-0 flex-1', soloSuyas && 'max-lg:flex-none')}>
        <p className={cn('flex min-h-[1.3125rem] items-center text-[0.875rem]', soloSuyas && 'max-lg:justify-center', aire)}>
          {cancelada ? (
            <span className="inline-flex items-center gap-[0.4375rem]">
              <CircleX aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
              Cancelada
            </span>
          ) : (
            <>
              <Cuando {...cuandoEmpieza(c, ahora, 'celular')} className="lg:hidden" />
              <Cuando {...cuandoEmpieza(c, ahora, 'computadora')} className="max-lg:hidden" />
            </>
          )}
        </p>
        <h2
          // Recibe el foco al abrirse donde toma el lugar del día (`useDondeIba`); no es un control: sin aro.
          {...{ [FOCO_HIJA]: true }}
          tabIndex={-1}
          className={cn(
            'outline-none font-heading text-[2.25rem] leading-[1.05] font-normal tracking-[-.02em] lg:text-[2rem] lg:leading-[1.05]',
            soloSuyas && 'max-lg:text-[3.125rem] max-lg:leading-[1.05]',
            // Tachada como la tarjeta (`HoraClase`; decisión del usuario del 2026-12-12): apagada con el color y no con `opacity`,
            // para que la raya vaya en carbón entero. .6 y no el .5 del dibujo: sobre arena, con .5 la letra grande no llega a 3:1.
            cancelada && 'text-ink/60 line-through decoration-ink decoration-[1.5px]',
            aire,
          )}
        >
          {timeLabel(c.time)}
        </h2>
        <p className="mt-[3px] text-[0.9375rem]">
          {cancelada ? (
            `La canceló ${c.cancelada?.por ?? 'el estudio'}`
          ) : (
            <ConPunto
              className={soloSuyas ? 'max-lg:justify-center' : undefined}
              partes={[soloSuyas ? 'Tu clase' : `con ${c.coach.short}`, llena ? 'llena' : `${tomadosDe(c)}\u00a0de\u00a0${c.lugares.length}\u00a0lugares`]}
            />
          )}
        </p>
      </div>
      {hayMenu && <MenuDeClase clase={c} />}
    </header>
  );
}

/** La foto de la coach en arco (`d-ft.xl` en `d-kv`): 72 × 92 en celular y 64 × 82 en computadora; sin foto, su inicial. */
function FotoEnArco({ coach, gris }: { coach: ClaseEquipo['coach']; gris: boolean }) {
  const cls = cn(
    'grid h-[5.75rem] w-[4.5rem] shrink-0 place-items-center overflow-hidden rounded-[999px_999px_0.875rem_0.875rem] bg-surface object-cover object-top lg:h-[5.125rem] lg:w-16',
    // Sin lugar junto a la hora y los tres puntos (letra grande en celular), se va la foto: «con Cami» ya dice quién.
    '@max-[20rem]/clase:hidden',
    gris && 'opacity-70 grayscale',
  );
  return <FotoDeCoach coach={coach} className={cls} letra="font-heading text-[2.375rem] font-normal lg:text-[2.125rem]" />;
}

type Opcion = { texto: string; Icono: LucideIcon; hoja: HojaDeClases; rojo?: boolean };

/**
 * Los tres puntos: lo que se hace con la clase, según `acceso`. En el orden y con los textos del dibujo (p1-linea.js:99 y
 * 114). Computadora: el menú chico (`c-mas`, libre-c.css:207-210). Celular: la hoja que sube, con sus opciones
 * (`d-ops`/`d-op`, libre-d.css:244-247); se cierra con la ✕, sin «Cerrar» abajo (decisión del usuario, 2026-12-11).
 */
function MenuDeClase({ clase: c }: { clase: ClaseEquipo }) {
  const { abrir } = useHojasDeClases();
  const [enCelular, setEnCelular] = useState(false);
  const eligio = useRef(false);
  const opciones: Opcion[] = [];
  if (c.acceso.cambiarCoach) opciones.push({ texto: 'Cambiar de coach', Icono: ArrowRightLeft, hoja: { tipo: 'coach', clase: c } });
  if (c.acceso.mover) opciones.push({ texto: 'Mover la clase', Icono: Calendar, hoja: { tipo: 'mover', clase: c } });
  if (c.acceso.cancelar) opciones.push({ texto: 'Cancelar la clase', Icono: CircleX, hoja: { tipo: 'cancelar-clase', clase: c }, rojo: true });
  return (
    <div className="absolute top-3 right-3">
      <Menu.Root>
        <Menu.Trigger render={<Button variant="icono" size="icon" aria-label="Más opciones de la clase" className="hidden lg:inline-flex" />}>
          <Ellipsis aria-hidden strokeWidth={1.8} />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="end" sideOffset={8} className="z-50 outline-none">
            <Menu.Popup className="min-w-[12.5rem] rounded-[1.125rem] bg-surface p-1.5 text-ink shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.3)] outline-none motion-safe:transition-[opacity,translate] motion-safe:duration-150 motion-safe:ease-ui data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0">
              {opciones.map((o) => (
                <Menu.Item
                  key={o.texto}
                  onClick={() => abrir(o.hoja)}
                  className={cn('flex min-h-11 cursor-pointer items-center rounded-[0.75rem] px-3.5 text-[0.9375rem] outline-none data-highlighted:bg-background', o.rojo ? 'text-irreversible' : 'data-highlighted:text-em')}
                >
                  {o.texto}
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Button
        variant="icono"
        size="icon"
        aria-label="Más opciones de la clase"
        aria-haspopup="dialog"
        className="lg:hidden"
        onClick={() => {
          eligio.current = false;
          setEnCelular(true);
        }}
      >
        <Ellipsis aria-hidden strokeWidth={1.8} />
      </Button>
      <Sheet
        open={enCelular}
        onOpenChange={setEnCelular}
        sinSalida // solo trae opciones que abren otras hojas: sin otra salida, lleva la ✕ (D-66)
        title={`La clase de ${laHora(c.time)}`}
        // Al elegir, el foco ya es de la hoja que se abre: esta no lo regresa a los tres puntos.
        finalFocus={() => !eligio.current}
      >
        <div className="flex flex-col divide-y divide-hair">
          {opciones.map((o) => (
            <button
              key={o.texto}
              type="button"
              onClick={() => {
                eligio.current = true;
                setEnCelular(false);
                abrir(o.hoja);
              }}
              className={cn(
                'flex min-h-14 items-center gap-3.5 text-left text-[1.0625rem] outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-ink motion-safe:transition-[scale] motion-safe:duration-[160ms] motion-safe:ease-ui motion-safe:active:scale-[.975]',
                o.rojo && 'text-irreversible',
              )}
            >
              <o.Icono aria-hidden className="size-[1.375rem] shrink-0" strokeWidth={1.8} />
              {o.texto}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/**
 * La nota del equipo (`b1-nota`, p1-linea.css:128-134): el servidor la manda solo a quien puede leerla y `acceso.nota` dice
 * quién la escribe aquí. En celular va al centro (el usuario, 2026-12-11); `deCoach`: bajo la cabecera de la coach, además sin
 * ícono (:133-134).
 */
function NotaDeClase({ clase: c, deCoach }: { clase: ClaseEquipo; deCoach: boolean }) {
  const campo = useId();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  useGuardando(guardando);
  // Al cerrar el campo, el foco regresa al botón que lo abrió.
  const regresaElFoco = useRef(false);
  if (!c.acceso.nota && !c.nota) return null;

  const lugar = 'flex items-start gap-2.5 text-left text-[0.9375rem] leading-[1.4] wrap-anywhere max-lg:self-center max-lg:text-center';
  const icono = <Pencil aria-hidden className={cn('mt-0.5 size-[1.125rem] shrink-0 text-em', deCoach && 'max-lg:hidden')} strokeWidth={1.8} />;
  if (!c.acceso.nota) {
    return (
      <p className={lugar}>
        {icono}
        {c.nota}
      </p>
    );
  }

  const abrirla = () => {
    setTexto(c.nota ?? '');
    setError(null);
    setEditando(true);
  };
  const enfocar = (el: HTMLButtonElement | null) => {
    if (!el || !regresaElFoco.current) return;
    regresaElFoco.current = false;
    el.focus();
  };
  if (!editando) {
    return c.nota ? (
      <button
        ref={enfocar}
        type="button"
        onClick={abrirla}
        className={cn(lugar, '-my-2.5 min-h-11 rounded-[0.75rem] py-2.5 outline-none hover:text-em focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ink active:opacity-60')}
      >
        {icono}
        <span>
          <span className="sr-only">Cambiar la nota: </span>
          {c.nota}
        </span>
      </button>
    ) : (
      <Button ref={enfocar} variant="link" onClick={abrirla} className="-my-2 max-w-full gap-1.5 self-start text-left whitespace-normal max-lg:self-center">
        <Pencil aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />
        Dejar una nota para el equipo
      </Button>
    );
  }

  const cerrar = () => {
    regresaElFoco.current = true;
    setEditando(false);
  };
  const guardar = () => {
    setError(null); // fuera de la transición: así se quita ya y el mismo error se vuelve a mecer
    empezar(async () => {
      const r = await guardarNotaAction({ classId: c.id, text: texto.trim() }).catch(salvoRedireccion(sinRed));
      // Dentro de la transición: el campo se va cuando la nota nueva ya llegó, sin que se asome la de antes.
      startTransition(() => (r.ok ? cerrar() : setError(r.message)));
    });
  };
  return (
    // El campo entra al abrirse (D-47); el error se mece una vez y toma el lugar del apoyo (D-54).
    <Entra className="flex w-full flex-col gap-1.5">
      <PreguntaAlSalir cambios={notaCambiada(texto, c.nota)} />
      <label htmlFor={campo} className="text-[0.8125rem] font-medium">
        Nota para el equipo
      </label>
      <div className="relative">
        {/* Sin `maxLength`: cuenta unidades UTF-16 y el servidor cuenta letras; se corta con `cortarNota`. */}
        <Textarea
          id={campo}
          autoFocus
          readOnly={guardando}
          rows={3}
          value={texto}
          onChange={(e) => setTexto(cortarNota(e.target.value, NOTA_MAX))}
          aria-describedby={`${campo}-apoyo`}
          aria-invalid={error ? true : undefined}
          className="block field-sizing-content min-h-[4.25rem] resize-none pt-3 pb-[1.625rem] leading-[1.4]"
        />
        <span className="pointer-events-none absolute right-3.5 bottom-2 text-[0.75rem] text-muted-ink tabular-nums">
          {largoDeNota(texto)} de {NOTA_MAX}
        </span>
      </div>
      {error ? (
        <p key={error} id={`${campo}-apoyo`} role="alert" className="mece text-[0.8125rem] font-medium text-em">
          {error}
        </p>
      ) : (
        <p id={`${campo}-apoyo`} className="text-[0.8125rem] text-muted-ink">
          No escribas datos de salud aquí
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-x-2">
        <Button variant="ghost" size="sm" disabled={guardando} onClick={cerrar}>
          Cancelar
        </Button>
        <Button size="sm" loading={guardando} onClick={guardar}>
          Guardar
        </Button>
      </div>
    </Entra>
  );
}

/**
 * Los lugares, las alumnas, la fila de espera y los botones de abajo. La marca se ve al tocar, arriba y en su renglón a la
 * vez. A quien pasa lista, la cuenta va desde que se abre («0 de 4 llegaron»): con la primera marca no se mueve nada. Al
 * terminar, quien la pasa marca con «Llegó | Faltó» en cada renglón (decisión del usuario, 2026-12-11); por eso, si además
 * corrige, no sale «Corregir la lista».
 */
function Lista({ clase: c, esHoy, reservar }: { clase: ClaseEquipo; esHoy: boolean; reservar: React.ReactNode }) {
  const { abrir } = useHojasDeClases();
  const [corrigiendo, setCorrigiendo] = useState(false);
  // En computadora la alumna se abre aquí mismo, una a la vez; en celular, en su hoja.
  const escritorio = useDesktop() === true;
  const [vista, setVista] = useState<string | null>(null);
  const reservas = useMemo(() => c.lugares.flatMap((l) => (l.reserva ? [{ lugar: l.reformer.number, r: l.reserva }] : [])), [c.lugares]);
  // Los apartados mientras pagan (H8), en el orden de sus reformers: van al final de la lista y no cuentan entre las que vienen.
  const enPago = c.lugares.flatMap((l) => (l.enPago && !l.reserva ? [{ id: l.reformer.id, ...l.enPago }] : []));
  // Terminada hoy y con alguna sin marcar: solo cuentan las marcadas, como en su tarjeta.
  const falta = sinLista(c, esHoy);
  const delServidor = useMemo(() => new Map<string, Marca>(reservas.map(({ r }) => [r.id, marcaDe(r, c.terminada, falta)])), [reservas, c.terminada, falta]);
  // Vuelve a lo que diga el servidor al terminar: `pasarListaAction` refresca la pantalla.
  const [marcas, ponerMarca] = useOptimistic(delServidor, (antes, n: { id: string; marca: Marca }) => new Map(antes).set(n.id, n.marca));
  // La que se acaba de marcar da un brinquito (`d-pop`); al abrir la clase, ninguna.
  const [brinca, setBrinca] = useState<string | null>(null);
  const [marcando, empezar] = useTransition();
  useGuardando(marcando);
  const releer = useReleerConRed();
  const marcar = (id: string, marca: Marca) => {
    setBrinca(id);
    empezar(async () => {
      ponerMarca({ id, marca });
      // Con la sesión vencida, la marca se queda puesta hasta que sale Entrar (bloque 12).
      const r = await pasarListaAction({ bookingId: id, mark: marca ?? 'sin_marcar' }).catch(salvoRedireccion(() => null));
      if (r?.ok) return;
      toast.error((r ?? sinRed()).message);
      if (!r) releer(); // sin respuesta: pudo guardarse (y quizá no hay red: `releer` pregunta antes)
    });
  };
  const puedeCorregir = c.acceso.corregirLista && !c.acceso.pasarLista;
  const corrige = c.terminada && (c.acceso.pasarLista || (corrigiendo && puedeCorregir));
  const llegaron = reservas.filter(({ r }) => marcas.get(r.id) === 'llego').length;
  const algunaMarca = reservas.some(({ r }) => marcas.get(r.id) != null);
  const empezada = c.terminada || algunaMarca;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <span aria-hidden className="flex flex-wrap gap-[0.3125rem]">
          {c.lugares.map((l) => (
            <Lugar key={l.reformer.id} lugar={l} marca={l.reserva ? (marcas.get(l.reserva.id) ?? null) : null} brinca={l.reserva?.id === brinca} />
          ))}
        </span>
        {empezada || c.acceso.pasarLista ? (
          // Terminada y sin nadie marcada, «0 de 5 llegaron» se leería como que nadie fue: guarda su lugar hasta la primera marca.
          <p className={cn('flex items-baseline gap-2 text-[0.9375rem] whitespace-nowrap text-muted-ink', falta && !algunaMarca && 'invisible')}>
            <b className="font-heading text-[1.375rem] font-normal text-ink">
              {llegaron} de {reservas.length}
            </b>
            {llegaron === 1 ? 'llegó' : 'llegaron'}
          </p>
        ) : (
          // Sin ninguna marca y sin terminar: cuántas vienen (`lugaresFila`, libre-d.js:461; `espera8`, `coach8`). Los círculos
          // van ocultos al lector: esto se lo dice.
          <p className="text-[0.9375rem] whitespace-nowrap text-muted-ink">{vienenAlumnas(reservas.length)}</p>
        )}
      </div>
      <ul className="flex flex-col gap-2.5 lg:gap-0">
        {reservas.map(({ lugar, r }) => (
          <RenglonAlumna
            key={r.id}
            clase={c}
            reserva={r}
            lugar={lugar}
            esHoy={esHoy}
            marca={marcas.get(r.id) ?? null}
            pendiente={empezada && (!c.terminada || falta)}
            brinca={brinca === r.id}
            corrige={corrige}
            abierta={escritorio ? vista === r.id : undefined}
            alAbrir={() => (escritorio ? setVista((x) => (x === r.id ? null : r.id)) : abrir({ tipo: 'alumna', clase: c, reserva: r }))}
            alMarcar={(m) => marcar(r.id, m)}
          />
        ))}
        {enPago.map((p) => (
          <RenglonEnPago key={p.id} nombre={p.alumna.nombre} hasta={p.hasta} />
        ))}
      </ul>
      <EnEspera fila={c.fila} />
      {(puedeCorregir || reservar) && (
        <div className="mt-3.5 flex flex-wrap gap-2.5 lg:justify-center">
          {puedeCorregir && (
            <Button variant="secondary" className={CABE} onClick={() => setCorrigiendo((x) => !x)}>
              {corrige ? <Check aria-hidden className="size-[1.125rem]" /> : <Pencil aria-hidden className="size-[1.125rem]" />}
              {corrige ? 'Listo' : 'Corregir la lista'}
            </Button>
          )}
          {reservar}
        </div>
      )}
    </>
  );
}

/**
 * La fila de espera, en su orden (`d-esp`, libre-d.css:226-228; libre-d.js:480): después de las alumnas y antes de los
 * botones, con el nombre completo, como el dibujo del bloque 1 (ELECCIONES-P8 F). También cuando nadie tiene reserva.
 */
function EnEspera({ fila }: { fila: ClaseEquipo['fila'] }) {
  if (fila.length === 0) return null;
  return (
    <section aria-label="En espera" className="mt-1.5 flex flex-col gap-2">
      <h3 className="text-[0.75rem] leading-[1.5] font-semibold tracking-[.2em] text-muted-ink uppercase">En espera</h3>
      <ol className="flex flex-col gap-2">
        {fila.map((f, i) => (
          <li key={f.alumna.id} className="flex items-center gap-3 text-base">
            <span aria-hidden className="grid size-[1.625rem] shrink-0 place-items-center rounded-full text-[0.8125rem] shadow-[inset_0_0_0_1px_var(--line-2)]">
              {i + 1}
            </span>
            <span className="min-w-0 wrap-anywhere">{`${f.alumna.name} ${f.alumna.lastName}`.trim()}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const CARBON = 'bg-ink text-background';
const BRINCO = 'motion-safe:animate-[luma-pop_.22s_var(--e-ui)]';

/**
 * Un lugar (`d-lug-c`, libre-d.css:382-385): la inicial de quien lo tiene; oscuro si ya llegó, en tierra si faltó, punteado
 * si está libre y arena si está apartado para la espera. El apartado mientras pagan (`p16-lc`, p16.css:61-62): punteado como
 * el libre, con el cronómetro de 16 en tierra.
 */
function Lugar({ lugar: l, marca, brinca }: { lugar: LugarEquipo; marca: Marca; brinca: boolean }) {
  if (!l.reserva && l.enPago) {
    return (
      <i data-lugar="pago" className="grid size-9 place-items-center rounded-full border-[1.5px] border-dashed border-line-2 text-em not-italic">
        <Timer aria-hidden className="size-4" strokeWidth={1.8} />
      </i>
    );
  }
  return (
    <i
      className={cn(
        'grid size-9 place-items-center rounded-full text-[0.875rem] font-semibold not-italic motion-safe:transition-[background-color,color] motion-safe:duration-200 motion-safe:ease-ui',
        l.reserva
          ? marca === 'llego'
            ? CARBON
            : marca === 'falta'
              ? 'text-em shadow-[inset_0_0_0_1.5px_var(--em)]'
              : 'text-muted-ink shadow-[inset_0_0_0_1.5px_var(--line-2)]'
          : l.apartado
            ? 'bg-arena'
            : 'border-[1.5px] border-dashed border-line-2',
        brinca && marca && BRINCO,
      )}
    >
      {l.reserva ? inicial(l.reserva.alumna.name) : undefined}
    </i>
  );
}

/**
 * El lugar apartado mientras una alumna paga en línea (`d-al p16-ap`, p16.css:50-60; DIBUJO-q.md §4.12): la misma tarjeta que
 * una alumna, al final de la lista. En vez de su inicial, el círculo punteado de 40 con el cronómetro de 20 en tierra; su
 * nombre completo y «Apartado mientras paga»; a la derecha, hasta qué hora. No se toca: no es botón ni liga. El tiempo no
 * corre: se dice con la hora.
 */
function RenglonEnPago({ nombre, hasta }: { nombre: string; hasta: Date }) {
  return (
    <li
      data-lugar="pago"
      className="flex min-h-16 flex-nowrap items-center gap-3 rounded-[1.375rem] bg-surface py-2 pr-3 pl-1.5 shadow-card lg:rounded-none lg:border-t lg:border-line lg:bg-transparent lg:px-0 lg:shadow-none"
    >
      <span aria-hidden className="ml-1.5 grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-2 text-em lg:ml-0">
        <Timer className="size-5" strokeWidth={1.8} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left leading-[1.3] wrap-anywhere">
        <b className="text-base font-medium">{nombre}</b>
        <em className="text-[0.875rem] text-pretty text-muted-ink not-italic">Apartado mientras paga</em>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-px text-right leading-[1.3]">
        <em className="text-[0.8125rem] text-muted-ink not-italic">hasta las</em>
        <b className="text-[0.9375rem] font-medium whitespace-nowrap">{timeLabel(studioTime(hasta))}</b>
      </span>
    </li>
  );
}

type RenglonProps = {
  clase: ClaseEquipo;
  reserva: ReservaEquipo;
  /** El número de su reformer, como en su hoja («Lugar 4»). */
  lugar: number;
  esHoy: boolean;
  marca: Marca;
  /** La lista ya empezó y no está completa (en curso, o terminada hoy): la que no tiene marca dice «Aún no». */
  pendiente: boolean;
  brinca: boolean;
  /** Con la pista «Llegó | Faltó»: al corregir y, a quien pasa lista, en cuanto termina la clase. */
  corrige: boolean;
  /** Abierta en la lista (computadora); en celular, sin valor: abre su hoja. */
  abierta: boolean | undefined;
  alAbrir: () => void;
  alMarcar: (marca: Marca) => void;
};

/**
 * Una alumna en la lista (`d-al`, libre-d.css:214-222 y 230-236): en celular, su tarjeta; en computadora, un renglón. Su
 * nombre abre lo suyo; a la derecha, el círculo con que la coach marca que llegó (`c-lle`, libre-c.css:221-223), lo que
 * dice la lista a quien solo la ve, o la pista. De su salud, solo que hay algo que cuidar; qué, al tocarla. Abierta en
 * computadora (`.d-al.ab`, p1-linea.css:162-165): en su cuadro blanco, con lo suyo abajo, y el renglón siguiente sin raya.
 */
function RenglonAlumna({ clase: c, reserva: r, lugar, esHoy, marca, pendiente, brinca, corrige, abierta, alAbrir, alMarcar }: RenglonProps) {
  const nombre = nombreCorto(r.alumna);
  const marcaAqui = c.acceso.pasarLista && !corrige;
  // Con el círculo no hay dónde leer «Faltó» (solo dice si llegó): va con sus señas.
  const senas = senasDe(r, esHoy);
  const cuidar = textoDeSalud(r.salud) !== null;
  const avisos = (
    <>
      {senas.length > 0 && (
        <span className="flex items-start gap-1.5 text-[0.875rem] text-muted-ink">
          <Ticket aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
          {senas.join(' · ')}
        </span>
      )}
      {cuidar && (
        <span className="flex items-start gap-1.5 text-[0.875rem] text-muted-ink">
          <Heart aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
          Algo que cuidar
        </span>
      )}
    </>
  );
  // En celular, con la pista junto al nombre no caben: van abajo, a todo lo ancho.
  const abajo = corrige && abierta === undefined && (cuidar || senas.length > 0);
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-2 rounded-[1.375rem] bg-surface py-1 pr-3 pl-1.5 shadow-card lg:rounded-none lg:border-t lg:border-line lg:bg-transparent lg:p-0 lg:shadow-none',
        abierta && 'lg:-mx-3.5 lg:my-2 lg:rounded-[1.375rem] lg:border-t-0 lg:bg-surface lg:px-3.5 lg:pt-0.5 lg:pb-3.5 lg:shadow-card lg:[&+li]:border-t-0',
      )}
    >
      <button
        type="button"
        aria-expanded={abierta}
        onClick={alAbrir}
        className="group flex min-h-[3.875rem] min-w-[8.5rem] flex-1 items-center gap-3 rounded-[1.125rem] p-1.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ink active:opacity-60 lg:min-h-[3.625rem] lg:px-0"
      >
        <Avatar name={r.alumna.name} className="size-10 text-[0.9375rem]" />
        <span className="flex min-w-0 flex-col gap-0.5 leading-[1.3] wrap-anywhere">
          <b className="text-[1.0625rem] font-medium lg:text-base lg:leading-[1.3] lg:group-hover:text-em">{nombre}</b>
          <span className="text-[0.875rem] text-muted-ink">
            Lugar {lugar}
            {marcaAqui && marca === 'falta' && ' · Faltó'}
          </span>
          {!abajo && avisos}
        </span>
      </button>
      {corrige ? (
        // Si no cabe a la derecha del nombre, baja debajo. Sin `selectOnFocus`: mover las flechas no marca (cada marca se
        // guarda sola); Espacio o Enter eligen. Solo aquí la pista mide lo que sus palabras (`b1-seg b8-lf`, p8-clases.css:20-21):
        // 40 de alto, letra 14 y 8 de aire en celular (p5-v2.css:173), 14 en computadora. El aire va en `px` (la palabra se
        // sale 4 de su caja, pista-estilos.ts) y sin el `after` que ensancha la pista en computadora. La elegida, en negrita
        // (600; la otra, 500), solo aquí (decisión del usuario del 2026-12-11).
        <Pista
          label={`Marca de ${nombre}`}
          selectOnFocus={false}
          options={MARCAS}
          value={marca}
          onChange={alMarcar}
          className="my-1.5 w-auto shrink-0 max-lg:ml-auto max-lg:[container-type:normal] lg:after:content-none [&>button]:min-h-10 [&>button]:px-3 [&>button]:text-[0.875rem] lg:[&>button]:px-[1.125rem] [&>button[aria-checked=true]]:font-semibold"
        />
      ) : marcaAqui ? (
        <button
          type="button"
          aria-pressed={marca === 'llego'}
          aria-label={`Marcar a ${nombre}: llegó`}
          onClick={() => alMarcar(marca === 'llego' ? null : 'llego')}
          className={cn(
            // 40 a la vista en computadora (libre-d.css:235) y 48 para tocar, con `before`.
            "relative grid size-12 shrink-0 place-items-center rounded-full outline-none before:absolute before:-inset-1 before:rounded-full before:content-[''] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-[scale,background-color,color,box-shadow] motion-safe:duration-200 motion-safe:ease-ui motion-safe:active:scale-[.94] max-lg:before:inset-0 lg:size-10",
            marca === 'llego' ? CARBON : 'text-transparent shadow-[inset_0_0_0_1.5px_var(--line-2)]',
            brinca && marca === 'llego' && BRINCO,
          )}
        >
          <Check aria-hidden className="size-[1.375rem]" strokeWidth={1.8} />
        </button>
      ) : marca === 'llego' ? (
        <span className="mr-1.5 inline-flex items-center gap-[0.3125rem] text-[0.875rem] font-medium whitespace-nowrap lg:mr-0">
          <Check aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />
          Llegó
        </span>
      ) : marca === 'falta' || pendiente ? (
        <span className="mr-1.5 text-[0.875rem] whitespace-nowrap text-muted-ink lg:mr-0">{marca === 'falta' ? 'Faltó' : 'Aún no'}</span>
      ) : null}
      {/* A la altura del nombre: el relleno del botón, la foto y su espacio. */}
      {abajo && <span className="flex basis-full flex-col gap-0.5 pb-2 pl-[3.625rem] leading-[1.3] wrap-anywhere">{avisos}</span>}
      {abierta ? (
        // Entra al abrirse (D-47).
        <div className="basis-full pt-1 motion-safe:animate-[luma-entra_.22s_var(--e-ui)]">
          <AlumnaEnLaLista clase={c} reserva={r} />
        </div>
      ) : null}
    </li>
  );
}
