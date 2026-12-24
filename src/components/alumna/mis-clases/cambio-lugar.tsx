'use client';

import { ArrowRightLeft, Clock, Info } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { cambiarClaseAction, cambiarLugarAction } from '@/app/alumna/_acciones/mis-clases';
import { enVueloDe } from '@/components/alumna/compra/tope-accion';
import { dejarAviso } from '@/components/alumna/aviso-al-volver';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { FechaColumna } from '@/components/alumna/horario/fecha-columna';
import { ANotice } from '@/components/alumna/notice';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from '@/components/alumna/reservar/no-puede';
import { Salon, SalonAviso } from '@/components/alumna/reservar/salon';
import { ASheet, ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink, aTextLink } from '@/components/alumna/text-link';
import { useDesktop } from '@/lib/use-desktop';
import { deAhoraTexto } from '@/lib/alumna/cambio-vista';
import type { Clase } from '@/lib/alumna/clase';
import { cambioErrorTexto, cambioGanadoTexto, cambioLlenaTexto, cambioToast } from '@/lib/alumna/mis-clases-textos';
import { siguienteLibre } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

export type CambioLugarProps = {
  clase: Clase;
  /** La reserva que se cambia. */
  bookingId: string;
  /** La clase que deja. */
  desde: { date: string; time: string };
  /** Por qué la clase queda fuera de sus paquetes (`Cambio.fuera`), o null. */
  fuera: string | null;
  /** El día de Cancún, del servidor (nunca del navegador). */
  today: string;
  /** El paso 1: el horario con «Elige tu nueva clase». */
  paso1: string;
};

type Estado = 'elige' | 'ganado' | 'llena' | 'tomado';
type Paquete = 'mismo' | 'siguiente' | 'otro';
/** Lo que falló: sin internet (`red`) o el servidor, con su texto. */
type Falla = { tipo: 'red' } | { tipo: 'servidor'; texto: string };

/** Cambiar a esta clase (`moveBooking` por la acción), y lo que pasa si le ganan el lugar o se llena (H10). */
function useCambiar({ clase: actual, bookingId, desde, today }: CambioLugarProps) {
  const router = useRouter();
  /**
   * Ya se cambió: la clase como estaba al tocar el botón. La acción vuelve a pedir la página (`refresh()`) y ahí la clase
   * ya es suya (`razon: 'mia'`); la pantalla sigue con la de antes hasta que se va a Mis clases.
   */
  const [fija, setFija] = useState<Clase | null>(null);
  const clase = fija ?? actual;
  const [seats, setSeats] = useState(actual.seats);
  const [chosen, setChosen] = useState<string | null>(actual.suggestedId);
  const [estado, setEstado] = useState<Estado>('elige');
  const [recien, setRecien] = useState<string | null>(null);
  const [sacude, setSacude] = useState(0);
  /**
   * Ya se cambió, con otro lugar (le ganaron el que pidió): la reserva nueva, su lugar y de qué paquete se tomó (regla
   * nueva del 2026-12-04: puede ser otro de sus paquetes).
   */
  const [hecho, setHecho] = useState<{ bookingId: string; seatId: string | null; texto: string; pedido: number; nuevo: number; paquete: Paquete } | null>(null);
  const [falla, setFalla] = useState<Falla | null>(null);
  const [pending, startTransition] = useTransition();
  /** Va camino a Mis clases: el botón sigue ocupado para que no se toque dos veces. */
  const [saliendo, setSaliendo] = useState(false);

  function salir(texto: string) {
    setSaliendo(true);
    dejarAviso(texto);
    router.push('/mis-clases');
  }

  function cambiar() {
    if (!chosen) return;
    // La clase se fija antes de esperar: la acción vuelve a pedir la página y, si el cambio se hizo, la clase recién
    // leída ya la trae como suya («ya es tuya»). Si no hubo cambio, se suelta.
    setFija(actual);
    setFalla(null);
    startTransition(async () => {
      const r = await enVueloDe(cambiarClaseAction({ bookingId, toClassId: clase.id, reformerId: chosen })).catch(() => null);
      if (!r || !r.ok || r.data.kind === 'tomado') setFija(null);
      if (!r) return setFalla({ tipo: 'red' });
      if (!r.ok) {
        // Como el dibujo: «No pudimos cambiar tu clase. Sigues en la del…». Y se vuelve a leer la página: si algo cambió
        // (se hizo tarde, la clase empezó, ya no cabe en sus paquetes), la página lo dice; si ya no se puede cambiar,
        // regresa al paso 1, que lo explica.
        setFalla({ tipo: 'servidor', texto: cambioErrorTexto(desde.date) });
        router.refresh();
        return;
      }
      if (r.data.kind === 'tomado') {
        setSacude((n) => n + 1);
        if (r.data.llena) {
          // Se llenó: no se cambia; el salón se queda con todo ocupado.
          setSeats((s) => s.map((x) => ({ ...x, free: false })));
          setChosen(null);
          setEstado('llena');
        } else {
          // Un lugar que ya no sirve (no está en uso; la pantalla solo manda los de `loadClase`): se marca ocupado y queda
          // marcado el libre que sigue, como el sugerido al reservar (4c, quinta página, grupo 3, `h-tom-*`).
          const nuevos = seats.map((x) => (x.id === chosen ? { ...x, free: false } : x));
          setRecien(chosen);
          setSeats(nuevos);
          setChosen(siguienteLibre(nuevos, chosen));
          setEstado('tomado');
        }
        return;
      }
      const d = r.data;
      // Si la nueva se tomó de otro de sus paquetes, el aviso lo dice («Se toma de tu siguiente paquete.»).
      const texto = cambioToast({ date: d.date, time: d.time, reformer: d.reformerNumber }, today, d.paquete);
      if (d.ganado === null) {
        salir(texto);
        return;
      }
      // Le ganaron el que pidió (`ganado`, su número): el cambio ya se hizo con el sugerido (decisión 5 del usuario). El
      // que pidió sale «Ocupado»; el nuevo, «Tuyo».
      const nuevo = seats.find((s) => s.number === d.reformerNumber);
      const perdido = seats.find((s) => s.number === d.ganado);
      setRecien(perdido?.id ?? null);
      setSacude((n) => n + 1);
      setSeats((s) => s.map((x) => (x.id === perdido?.id ? { ...x, free: false } : x.id === nuevo?.id ? { ...x, free: true } : x)));
      setChosen(nuevo?.id ?? null);
      setHecho({ bookingId: d.bookingId, seatId: nuevo?.id ?? null, texto, pedido: d.ganado, nuevo: d.reformerNumber, paquete: d.paquete });
      setEstado('ganado');
    });
  }

  /** Ya en la clase nueva (le ganaron el que pidió): otro lugar de la misma clase. */
  function otroLugar() {
    if (!hecho || !chosen) return;
    setFalla(null);
    startTransition(async () => {
      const r = await enVueloDe(cambiarLugarAction({ bookingId: hecho.bookingId, reformerId: chosen })).catch(() => null);
      if (!r) return setFalla({ tipo: 'red' });
      if (!r.ok) return setFalla({ tipo: 'servidor', texto: cambioGanadoTexto(hecho.pedido, hecho.nuevo).falla });
      if (r.data.kind === 'tomado') {
        // Se lo ganaron también: sale «Ocupado», el salón se sacude y vuelve a marcar el que ya tiene.
        setRecien(chosen);
        setSacude((n) => n + 1);
        setSeats((s) => s.map((x) => (x.id === chosen ? { ...x, free: false } : x)));
        setChosen(hecho.seatId);
        return;
      }
      salir(cambioToast({ date: clase.date, time: clase.time, reformer: r.data.reformerNumber }, today, hecho.paquete));
    });
  }

  const choose = (id: string) => {
    setChosen(id);
    setFalla(null);
    if (estado === 'tomado') setEstado('elige');
  };
  /** Ya en la nueva, tocó otro lugar: «Me quedo con el 5» (el callado) regresa al principio, con el que le tocó. */
  const regresar = () => {
    if (!hecho) return;
    setChosen(hecho.seatId);
    setFalla(null);
  };
  return { clase, seats, chosen, choose, estado, recien, sacude, hecho, falla, pending: pending || saliendo, cambiar, otroLugar, regresar, quedarme: () => hecho && salir(hecho.texto) };
}

export type Cambiar = ReturnType<typeof useCambiar>;

/** `.btn.quieto`: sin fondo ni línea, 49 px de alto y 16 px a los lados. */
const QUIETO = 'border border-transparent px-4 py-[13px] text-sm leading-[21px]';

/** El aviso arriba del salón: al centro, sin las dos líneas ni su relleno, con 8 px entre el ícono y la letra (3e B6, D-63). */
const AVISO = 'justify-center gap-2 border-y-0 py-0 text-center [text-wrap:balance]';

/**
 * Arriba del salón. Le ganaron el lugar: el aviso en tierra, en un renglón (`.gb-cam .nota.err`); con un error, el error va
 * solo y el aviso se va. Se llenó: lo dice el título, y aquí va en gris lo que conserva, con el ícono en carbón
 * (`.nota.gf-n` de la 4c). Le tomaron el que pidió y no se cambió (`tomado`): el aviso va dentro del salón y aquí no va
 * nada, el error va solo (4c, quinta página, grupo 3); regresa al tocar otro lugar. Si no, «En lugar de tu clase del…».
 */
function AvisoArriba({ c, desde }: { c: Cambiar; desde: { date: string; time: string } }) {
  if (c.estado === 'llena') {
    return (
      <>
        {/* El título cambia sin anunciarse: el lector de pantalla oye qué pasó. */}
        <p role="alert" className="sr-only">
          Se llenó la clase.
        </p>
        <ANotice live icon={ArrowRightLeft} className={AVISO}>
          {cambioLlenaTexto(desde.date)}
        </ANotice>
      </>
    );
  }
  if (c.estado === 'ganado' && c.hecho) {
    if (c.falla) return null;
    return (
      // `.nota.err+.salon`: 4 px de más hasta el salón.
      <ANotice tone="error" icon={Info} className={cn('mb-1', AVISO)}>
        {cambioGanadoTexto(c.hecho.pedido, c.hecho.nuevo).aviso}
      </ANotice>
    );
  }
  if (c.estado === 'tomado') return null;
  return <EnLugarDe desde={desde} />;
}

/** «En lugar de tu clase del mié 2 · 7:00 PM» (`.d2-de`). */
function EnLugarDe({ desde }: { desde: { date: string; time: string } }) {
  return (
    <p className="flex w-full items-center gap-2 text-left text-sm leading-[1.45] text-(--a-txt2)">
      <ArrowRightLeft aria-hidden className="size-4 shrink-0" strokeWidth={2} />
      <span>En lugar de tu clase del {deAhoraTexto(desde)}</span>
    </p>
  );
}

/**
 * El salón y lo de abajo: lo mismo en la hoja (celular) y en la columna (computadora). `enHoja`: llena, la hoja sale con su ✕ y
 * sin «No cambiar» (D-69; crítica 1, 2026-12-15); la columna de computadora conserva su «No cambiar».
 */
export function CambioCuerpo({ c, fuera, desde, paso1, enHoja = false }: { c: Cambiar; enHoja?: boolean } & Pick<CambioLugarProps, 'fuera' | 'desde' | 'paso1'>) {
  const fallaId = useId();
  // Si se llenó, el botón que tenía el foco desaparece: el foco pasa a «Elegir otra clase».
  const salida = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (c.estado !== 'llena') return;
    salida.current?.focus();
    // La hoja devuelve el foco a sí misma al perder el botón: se reafirma en el cuadro siguiente (como Elegir lugar).
    const frame = requestAnimationFrame(() => salida.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [c.estado]);
  const number = c.seats.find((s) => s.id === c.chosen)?.number;
  const g = c.hecho ? cambioGanadoTexto(c.hecho.pedido, c.hecho.nuevo) : null;
  const error = c.falla?.tipo === 'red' ? <ASinInternet id={fallaId} /> : c.falla ? <AButtonError id={fallaId}>{c.falla.texto}</AButtonError> : null;
  const describe = c.falla ? fallaId : undefined;
  return (
    <>
      <AvisoArriba c={c} desde={desde} />
      <Salon
        seats={c.seats}
        chosen={c.chosen}
        onChoose={c.choose}
        disabled={c.pending || c.estado === 'llena'}
        recien={c.recien}
        sacude={c.sacude}
        // Ya en la nueva (le ganaron el que pidió): el que le tocó es el suyo y dice «Tuyo» también al elegir otro (4c); sin el
        // rótulo «Elegiste el reformer N», que lo dice el botón.
        mine={c.estado === 'ganado' ? (c.hecho?.seatId ?? null) : null}
        mioTexto="Tuyo"
        sinRotulo={c.estado === 'ganado'}
        aviso={c.estado === 'tomado' ? <SalonAviso lineas={['Alguien tomó ese lugar. Elige otro.']} /> : undefined}
      />
      {/* `.pie`: en la hoja lleva 12 px de más arriba; en la columna de computadora, no. */}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {c.estado === 'llena' ? (
          <>
            <Link ref={salida} href={paso1} className={aButton({ block: true })}>
              Elegir otra clase
            </Link>
            {enHoja ? null : (
              <Link href="/mis-clases" className={cn(aTextLink, QUIETO)}>
                <span>No cambiar</span>
              </Link>
            )}
          </>
        ) : c.estado === 'ganado' && c.hecho ? (
          c.chosen === c.hecho.seatId ? (
            // B6 (3e): sin el renglón de apoyo «Tu clase ya es…», que repetía el título y el aviso de arriba.
            <AButton block onClick={c.quedarme} loading={c.pending}>
              {g?.boton}
            </AButton>
          ) : (
            <>
              <AButton block loading={c.pending} onClick={c.otroLugar} failed={!!c.falla} aria-describedby={describe}>
                {c.pending ? 'Cambiando…' : `Cambiar al lugar ${number ?? ''}`}
              </AButton>
              {error}
              {/* Tocó otro lugar: «Me quedo con el 5» baja a botón callado y regresa al principio (4c). */}
              <ATextLink onClick={c.regresar} disabled={c.pending} className={QUIETO}>
                {g?.boton}
              </ATextLink>
            </>
          )
        ) : fuera ? (
          <>
            <AButton block disabled>
              Cambiar a esta clase
            </AButton>
            {/* B6 (3e): la frase al centro y «Ver paquetes» debajo (`.gb-cam .ap-r`), con 12 de más bajo el botón
                (`.pie .btn+.ap-r`): 20 del botón a la frase. */}
            <div className="ap-r mt-3 flex w-full flex-col items-center gap-2.5 text-center">
              <span className="text-sm text-(--a-txt2) [text-wrap:balance]">{fuera}</span>
              <Link href="/paquetes" className={cn(aButton({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
                Ver paquetes
              </Link>
            </div>
          </>
        ) : (
          <>
            <AButton block loading={c.pending} disabled={!c.chosen} onClick={c.cambiar} failed={!!c.falla} aria-describedby={describe}>
              {c.pending ? 'Cambiando…' : `Cambiar a esta clase · lugar ${number ?? ''}`}
            </AButton>
            {error}
          </>
        )}
      </div>
    </>
  );
}

/** Computadora: la columna derecha es «Tu nueva clase» (`railReservaPc` con los cambios de `PINTA.otra`). */
export function CambioLugarRail(props: CambioLugarProps) {
  const c = useCambiar(props);
  const { clase } = c;
  const { desde, paso1, fuera } = props;
  // Al abrir, el foco va al título: no hay que recorrer todo el horario para llegar al salón (como Elegir lugar).
  const titulo = useRef<HTMLHeadingElement>(null);
  const vista = clase.razon ?? 'salon';
  useEffect(() => titulo.current?.focus(), [vista]);
  const t = clase.razon ? noPuedeTexto(clase) : null;
  return (
    // Con el botón apagado la columna se aprieta (`.pc-rail:has(.ap-r)`): 16 px entre piezas.
    <div className="flex flex-col gap-6 has-[.ap-r]:gap-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>Tu nueva clase</p>
        <Link href={paso1} className={aTextLink}>
          <span>Cerrar</span>
        </Link>
      </div>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={clase.coach} size="l" />
        {/* `flex-1`: la fecha mide el ancho que tiene, no el de su texto (`FechaColumna`). */}
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <FechaColumna day={clase.day} />
          <Hora time={clase.time} />
          <span className="text-sm text-(--a-txt2)">
            Con {clase.coach.short} · {clase.duration} minutos
          </span>
        </span>
      </div>
      {t ? (
        <>
          <div className="mt-1 flex flex-col items-center gap-2.5 py-2 text-center">
            <NoPuedeIcono t={t} />
            <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 outline-none">
              {t.titulo}
            </h2>
            <p className="text-(--a-txt2) [text-wrap:balance]">
              <NoPuedeLead t={t} />
            </p>
          </div>
          <NoPuedeBoton t={t} horario={paso1} />
        </>
      ) : (
        <>
          <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 tracking-normal outline-none">
            {c.estado === 'ganado' ? 'Ya cambiaste tu clase' : c.estado === 'llena' ? 'Se llenó la clase' : 'Elige tu lugar'}
          </h2>
          <CambioCuerpo c={c} fuera={fuera} desde={desde} paso1={paso1} />
        </>
      )}
    </div>
  );
}

/** Las dos pastillas: la coach y los minutos, al centro (`.datos.cen`). */
function Datos({ clase }: { clase: Clase }) {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-1.5 pr-4 pl-2 text-sm font-medium">
        <CoachAvatar coach={clase.coach} size="xs" className="size-6" />
        {clase.coach.short}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm font-medium">
        <Clock aria-hidden className="size-4" strokeWidth={1.6} />
        {clase.duration} min
      </span>
    </div>
  );
}

/** Celular: la hoja sobre el horario (`lugar()` de Elegir lugar con los cambios de `PINTA.otra`). En computadora no se abre. */
export function CambioLugarSheet(props: CambioLugarProps) {
  const desktop = useDesktop();
  const router = useRouter();
  const c = useCambiar(props);
  const { clase } = c;
  const { desde, paso1, fuera } = props;
  const paso = <p className={ET}>{`${clase.day.short} · ${timeLabel(clase.time)}`}</p>;
  // Ya cambiada (le ganaron el lugar): cerrar la hoja es quedarse con el que tiene. Llena: la ✕, deslizar o Esc hacen lo que
  // hacía «No cambiar», regresar a Mis clases con su clase como estaba (D-69; crítica 1, 2026-12-15). Mientras guarda no se cierra.
  const cerrar = () => {
    if (c.pending) return false;
    if (c.estado === 'ganado') c.quedarme();
    else if (c.estado === 'llena') router.push('/mis-clases');
    else router.push(paso1);
  };
  if (clase.razon) {
    const t = noPuedeTexto(clase);
    return (
      <ASheet open={desktop === false} onClose={cerrar}>
        <ASheetHeader key="razon" compact center icon={<NoPuedeIcono t={t} />} step={paso} title={t.titulo} lead={<NoPuedeLead t={t} />} />
        <Datos clase={clase} />
        <div className="pt-3">
          <NoPuedeBoton t={t} horario={paso1} />
        </div>
      </ASheet>
    );
  }
  return (
    <ASheet open={desktop === false} onClose={cerrar}>
      {/* Ya cambiada, sin ✕: «Me quedo con el 5» es la salida (D-67); sigue bajando al deslizar. Llena, con ✕ y sin «No cambiar»
          (D-69; crítica 1, 2026-12-15). */}
      <ASheetHeader
        key={c.estado === 'ganado' ? 'ganado' : 'elige'}
        compact
        sinCerrar={c.estado === 'ganado'}
        step={paso}
        title={c.estado === 'ganado' ? 'Ya cambiaste tu clase.' : c.estado === 'llena' ? 'Se llenó la clase.' : 'Elige tu lugar.'}
      />
      <Datos clase={clase} />
      <CambioCuerpo c={c} fuera={fuera} desde={desde} paso1={paso1} enHoja />
    </ASheet>
  );
}
