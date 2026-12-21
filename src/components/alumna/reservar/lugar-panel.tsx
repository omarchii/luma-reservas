'use client';

import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { reservarAction } from '@/app/alumna/_acciones/horario';
import { AButton, aButton } from '@/components/alumna/button';
import { ASinInternet } from '@/components/alumna/button-error';
import { enVueloDe } from '@/components/alumna/compra/tope-accion';
import { useRecargarAlVolver } from '@/components/alumna/compra/use-recargar-al-volver';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { FechaColumna } from '@/components/alumna/horario/fecha-columna';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';
import type { Clase } from '@/lib/alumna/clase';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { ELEGIR_LUGAR } from '@/lib/alumna/compra-textos';
import { fijaN } from '@/lib/alumna/fechas';
import { NoPuedeBoton, NoPuedeIcono, NoPuedeLead, noPuedeTexto } from './no-puede';
import { Salon, SalonAviso } from './salon';

/** Elegir y reservar: lo mismo en la hoja (celular) y en la columna derecha (computadora). */
export function useReservar(clase: Clase) {
  const router = useRouter();
  // Volver con «Atrás» desde Elige tu paquete o Pago: el salón, su lugar y su saldo pudieron cambiar.
  useRecargarAlVolver(!!clase.comprar);
  const [seats, setSeats] = useState(clase.seats);
  const [chosen, setChosen] = useState<string | null>(clase.suggestedId);
  // R10 del plan de la compra: Elige tu paquete regresa aquí con `?tomado=1` si al empezar la compra le ganaron el lugar
  // (`lugar_tomado`); abre con el aviso de siempre. Solo con «Cobrar en línea» encendido (`clase.comprar`, que el servidor
  // pone solo así): apagado, la bandera no cambia nada.
  const tomadoAlLlegar = useSearchParams().get('tomado') === '1' && !!clase.comprar;
  const [tomado, setTomado] = useState(tomadoAlLlegar);
  /** El reformer que le acaban de ganar (lectura 22) y cuántas veces ha pasado (cada una sacude el salón). */
  const [recien, setRecien] = useState<string | null>(null);
  const [sacude, setSacude] = useState(0);
  /** Le ganaron el último lugar: la clase quedó llena (lectura 10). */
  const [llena, setLlena] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Reservar falló sin internet: el botón queda marcado y su aviso va abajo. */
  const [offline, setOffline] = useState(false);
  const [pending, startTransition] = useTransition();
  /** Ya reservó y va camino a «Reserva hecha»: el botón sigue ocupado para que no reserve dos veces. */
  const [hecha, setHecha] = useState(false);
  // Si la clase o el paquete cambian y ya no se puede reservar, la razón se lee en la columna o en la hoja (y el botón
  // queda apagado): el error de antes sobra, no se repite. Se ajusta al pintar, sin efecto de por medio.
  const puede = !clase.razon && clase.credit.kind === 'ok';
  const [pudo, setPudo] = useState(puede);
  if (pudo !== puede) {
    setPudo(puede);
    if (!puede) setError(null);
  }

  function reservar() {
    if (!chosen) return;
    setError(null);
    setOffline(false);
    setTomado(false);
    startTransition(async () => {
      const r = await enVueloDe(reservarAction({ classId: clase.id, reformerId: chosen })).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else {
          setError(r.message);
          // Algo cambió en la clase o en su paquete: se vuelve a leer la página y, si la clase ya no se puede reservar,
          // la hoja y la columna pasan a su razón (`clase.razon`).
          router.refresh();
        }
        return;
      }
      if (r.data.kind === 'tomado') {
        // Lectura 10: el salón de nuevo, con el sugerido elegido. Si se llenó, todo va ocupado sin «Ocupado» bajo el que
        // pidió: no hay otro que elegir (f-lug de la 4c).
        setRecien(r.data.llena ? null : chosen);
        setSacude((n) => n + 1);
        // Era el último lugar: todo ocupado, aunque al releer hubiera salido uno recién soltado.
        setSeats(r.data.llena ? r.data.seats.map((s) => ({ ...s, free: false })) : r.data.seats);
        setChosen(r.data.suggestedId);
        setTomado(true);
        setLlena(r.data.llena);
        return;
      }
      setHecha(true);
      router.push(`/clase/${clase.id}/hecha`);
    });
  }

  const choose = (id: string) => {
    setChosen(id);
    setTomado(false);
    setError(null);
    setOffline(false);
  };
  return { seats, chosen, choose, tomado, llena, recien, sacude, error, offline, pending: pending || hecha, reservar };
}

/**
 * «Elegir paquete» (N1 de la compra, `N1_A` de la pieza a) con «Cobrar en línea» encendido: el renglón bajo el botón si un
 * paquete nuevo le sirve (nunca tuvo, se le acabó o vence antes de la clase); null si no (el Ilimitado de ese día, la pausa,
 * el que empieza después: comprar otro no lo arregla) o con el cobro apagado, y entonces todo queda como siempre.
 */
export function motivoElegirPaquete(clase: Pick<Clase, 'credit' | 'comprar'>): string | null {
  if (!clase.comprar || clase.credit.kind === 'ok') return null;
  switch (clase.credit.reason) {
    case 'terminado':
      return ELEGIR_LUGAR.terminado;
    case 'nunca':
      return ELEGIR_LUGAR.nunca;
    case 'vence_antes':
      return clase.comprar.vence ? ELEGIR_LUGAR.vence(clase.comprar.vence) : clase.credit.text;
    default:
      return null;
  }
}

/** A Elige tu paquete con su clase y el reformer que marcó. */
export const elegirPaqueteHref = (classId: string, reformerId: string | null) => `/comprar?clase=${classId}${reformerId ? `&lugar=${reformerId}` : ''}`;

/**
 * El salón, la nota y el botón (`lugar()` y `railReservaPc` de pantallas.js). `columna`: la columna de computadora. Como
 * la 4c (`f-lug`): en la hoja (celular y tableta) va sin la nota de llegar y cancelar, que sale en «Reserva hecha», y la
 * frase del botón apagado es la corta; en la columna caben la nota y la frase larga. Con un error (le ganaron el lugar,
 * sin internet, se llenó) el error va solo: sin la nota ni el renglón de abajo del botón, también en la columna.
 */
export function LugarCuerpo({ clase, r, columna = false }: { clase: Clase; r: ReturnType<typeof useReservar>; columna?: boolean }) {
  const [coach] = useHorarioParam('coach');
  // Si le ganaron el último lugar el salón se queda (todo ocupado), no pasa a «Esta clase está llena.» (lectura 22).
  // Las clases que ya no se pueden reservar no llegan aquí: la hoja y la columna pintan su razón antes (lectura 28).
  // Si la clase se llenó mientras confirmaba, el botón que tenía el foco desaparece: el foco pasa a «Ver el horario».
  const salida = useRef<HTMLAnchorElement>(null);
  const fallaId = useId();
  const llenaId = useId();
  const sinCobroId = useId();
  const porqueId = useId();
  useEffect(() => {
    if (!r.llena) return;
    salida.current?.focus();
    // La hoja devuelve el foco a sí misma al perder el botón: se reafirma en el cuadro siguiente.
    const frame = requestAnimationFrame(() => salida.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [r.llena]);
  const number = r.seats.find((s) => s.id === r.chosen)?.number;
  const falla = r.tomado || r.llena || r.offline || !!r.error;
  const motivo = motivoElegirPaquete(clase);
  // Le ganaron ese lugar: el aviso en un renglón, donde iba el rótulo. Se llenó: lo dice el título («Se llenó la clase.»).
  const aviso = r.tomado && !r.llena ? <SalonAviso lineas={['Alguien tomó ese lugar. Elige otro.']} /> : undefined;
  return (
    <>
      {r.llena ? (
        // El título cambia sin anunciarse: el lector de pantalla oye qué pasó.
        <p id={llenaId} role="alert" className="sr-only">
          Se llenó la clase.
        </p>
      ) : null}
      <Salon seats={r.seats} chosen={r.chosen} onChoose={r.choose} disabled={r.pending || r.llena} recien={r.recien} sacude={r.sacude} aviso={aviso} />
      {columna && !falla ? (
        <ANotice icon={Clock}>
          {clase.notaLineas.map((l) => (
            <span key={l} className="block">
              {l}{' '}
            </span>
          ))}
        </ANotice>
      ) : null}
      {r.error ? <ANotice tone="error">{r.error}</ANotice> : null}
      {/* `.pie`: en la hoja lleva 12 px de más arriba; en la columna de computadora, no. */}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {r.llena ? (
          <>
            <Link ref={salida} aria-describedby={`${llenaId} ${sinCobroId}`} href={horarioHref(clase.date, coach)} className={aButton({ block: true })}>
              Ver el horario
            </Link>
            <small id={sinCobroId} className="text-sm leading-[21px] text-(--a-txt2)">No se usó ninguna clase de tu paquete.</small>
          </>
        ) : clase.credit.kind === 'ok' ? (
          <>
            <AButton block loading={r.pending} disabled={!r.chosen} onClick={r.reservar} failed={r.offline} aria-describedby={r.offline ? fallaId : undefined}>
              {r.pending ? 'Reservando…' : `Reservar el lugar ${number ?? ''}`}
            </AButton>
            {r.offline ? <ASinInternet id={fallaId} /> : null}
            {falla ? null : <small className="text-sm leading-[21px] text-(--a-txt2)">{clase.credit.line}</small>}
          </>
        ) : motivo ? (
          <>
            {/* Con carga completa (plan de la compra, T8): `<a>`, no `<Link>`. */}
            <a href={elegirPaqueteHref(clase.id, r.chosen)} aria-describedby={falla ? undefined : porqueId} className={aButton({ block: true })}>
              {ELEGIR_LUGAR.boton}
            </a>
            {falla ? null : (
              <small id={porqueId} className="text-sm leading-[21px] text-(--a-txt2)">
                {fijaN(motivo)}
              </small>
            )}
          </>
        ) : (
          <>
            {/* A5: apagado sin salir del orden de Tab, con la frase del porqué (`aria-describedby`). */}
            <AButton block apagado aria-describedby={porqueId}>
              Reservar el lugar {number ?? ''}
            </AButton>
            {/* `.pie .btn+.ap-r`: 12 de más bajo el botón, 20 del botón a la frase (como Cambiar de clase). */}
            <div className="ap-r mt-3 flex w-full items-center justify-between gap-3 text-left">
              {/* En la hoja, la frase corta, en un renglón (4c); en la columna cabe la larga, con su dato. */}
              <span id={porqueId} className="text-sm text-(--a-txt2) [text-wrap:balance]">
                {fijaN(columna ? clase.credit.frase : clase.credit.text)}
              </span>
              <Link href={clase.credit.accion.href} className={cn(aButton({ variant: 'outline', size: 'sm' }), 'shrink-0')}>
                {clase.credit.accion.label}
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Lo de arriba de la columna «Tu reserva»: «Cerrar», la coach, el día y la hora (también con su lugar apartado, N5 de la compra). */
export function RailCabeza({ clase }: { clase: Clase }) {
  const [coach] = useHorarioParam('coach');
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className={ET}>
          Tu reserva
        </p>
        <Link href={horarioHref(clase.date, coach)} className={aTextLink}>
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
    </>
  );
}

/** Computadora: la columna derecha se vuelve «Tu reserva» (`railReservaPc`). */
export function LugarRail({ clase }: { clase: Clase }) {
  const r = useReservar(clase);
  const [coach] = useHorarioParam('coach');
  // En computadora, al abrir, el foco va al título: no hay que recorrer todo el horario para llegar al salón. Si la clase
  // cambia mientras la ve (reservar falló y se volvió a leer), el botón que tenía el foco desaparece o se apaga: el foco
  // pasa al título de lo que se ve ahora («Esta clase ya empezó.», «Elige tu lugar»).
  const titulo = useRef<HTMLHeadingElement>(null);
  const vista = clase.razon ?? clase.credit.kind;
  const conCobro = !!clase.comprar;
  useEffect(() => {
    // Con «Se acabó el tiempo.» encima (N5 de la compra) la columna cambia debajo: el foco se queda en la ventana.
    if (conCobro && document.querySelector('[role="dialog"]')) return;
    titulo.current?.focus();
  }, [vista, conCobro]);
  const t = clase.razon ? noPuedeTexto(clase) : null;
  return (
    // Con el botón apagado la columna se aprieta (`.pc-rail:has(.ap-r)`): 16 px entre piezas; los 28 px de arriba y abajo los pone el aside (`shell.tsx`).
    <div className="flex flex-col gap-6 has-[.ap-r]:gap-4">
      <RailCabeza clase={clase} />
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
          <NoPuedeBoton t={t} horario={horarioHref(clase.date, coach)} />
        </>
      ) : (
        <>
          <h2 ref={titulo} tabIndex={-1} className="font-heading text-(length:--a-l-h3) leading-6 tracking-normal outline-none">
            {r.llena ? 'Se llenó la clase' : 'Elige tu lugar'}
          </h2>
          <LugarCuerpo clase={clase} r={r} columna />
        </>
      )}
    </div>
  );
}
