'use client';

import { Clock, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { reservarAction } from '@/app/alumna/_acciones/horario';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError } from '@/components/alumna/button-error';
import { ET } from '@/components/alumna/et';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { Hora } from '@/components/alumna/hora';
import { horarioHref, useHorarioParam } from '@/components/alumna/horario/params';
import { ANotice } from '@/components/alumna/notice';
import { aTextLink } from '@/components/alumna/text-link';
import type { Clase } from '@/lib/alumna/clase';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { Salon } from './salon';


/** Elegir y reservar: lo mismo en la hoja (celular) y en la columna derecha (computadora). */
export function useReservar(clase: Clase) {
  const router = useRouter();
  const [seats, setSeats] = useState(clase.seats);
  const [chosen, setChosen] = useState<string | null>(clase.suggestedId);
  const [tomado, setTomado] = useState(false);
  /** Le ganaron el último lugar: la clase quedó llena (lectura 10). */
  const [llena, setLlena] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Reservar falló sin internet: el botón queda marcado y su aviso va abajo. */
  const [offline, setOffline] = useState(false);
  const [pending, startTransition] = useTransition();
  /** Ya reservó y va camino a «Reserva hecha»: el botón sigue ocupado para que no reserve dos veces. */
  const [hecha, setHecha] = useState(false);

  function reservar() {
    if (!chosen) return;
    setError(null);
    setOffline(false);
    startTransition(async () => {
      const r = await reservarAction({ classId: clase.id, reformerId: chosen }).catch(() => ({ ok: false as const, message: ALUMNA_NETWORK_ERROR, offline: true }));
      if (!r.ok) {
        if ('offline' in r) setOffline(true);
        else setError(r.message);
        return;
      }
      if (r.data.kind === 'tomado') {
        // Lectura 10: el salón de nuevo, con el sugerido elegido.
        setSeats(r.data.seats);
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
  return { seats, chosen, choose, tomado, llena, error, offline, pending: pending || hecha, reservar };
}

/** El salón, la nota y el botón (`lugar()` y `railReservaPc` de pantallas.js). */
export function LugarCuerpo({ clase, r }: { clase: Clase; r: ReturnType<typeof useReservar> }) {
  const [coach] = useHorarioParam('coach');
  // Si le ganaron el último lugar mientras confirmaba, la clase ya está llena aunque la página se haya abierto con lugar.
  const closed = r.llena ? 'Esta clase está llena.' : clase.closed;
  // Si la clase se llenó mientras confirmaba, el botón que tenía el foco desaparece: el foco pasa a «Ver el horario».
  const salida = useRef<HTMLAnchorElement>(null);
  const avisoId = useId();
  useEffect(() => {
    if (!r.llena) return;
    salida.current?.focus();
    // La hoja devuelve el foco a sí misma al perder el botón: se reafirma en el cuadro siguiente.
    const frame = requestAnimationFrame(() => salida.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [r.llena]);
  if (closed) {
    return (
      <>
        <ANotice live>
          <span id={avisoId}>{closed}</span>
        </ANotice>
        <Link ref={salida} aria-describedby={avisoId} href={horarioHref(clase.date, coach)} className={aButton({ variant: 'outline', block: true })}>
          Ver el horario
        </Link>
      </>
    );
  }
  const number = r.seats.find((s) => s.id === r.chosen)?.number;
  return (
    <>
      <Salon seats={r.seats} chosen={r.chosen} onChoose={r.choose} disabled={r.pending} />
      {/* Lugar tomado (tarea 16, pendiente de Fable): hasta su dibujo, el aviso de la línea. */}
      {r.tomado ? <ANotice tone="error">Alguien acaba de tomar ese lugar. Elige otro.</ANotice> : null}
      <ANotice icon={Clock}>{clase.nota}</ANotice>
      {r.error ? <ANotice tone="error">{r.error}</ANotice> : null}
      {/* `.pie`: en la hoja lleva 12 px de más arriba; en la columna de computadora, no. */}
      <div className="flex flex-col items-center gap-2 pt-3 lg:pt-0">
        {clase.credit.kind === 'ok' ? (
          <>
            <AButton block loading={r.pending} disabled={!r.chosen} onClick={r.reservar} failed={r.offline} aria-describedby={r.offline ? 'reservar-falla' : undefined}>
              Reservar el lugar {number ?? ''}
            </AButton>
            {r.offline ? (
              <AButtonError id="reservar-falla" icon={WifiOff}>
                {ALUMNA_NETWORK_ERROR}
              </AButtonError>
            ) : null}
            <small className="text-sm leading-[21px] text-(--a-txt2)">{clase.credit.line}</small>
          </>
        ) : (
          <>
            <AButton block disabled>
              Reservar el lugar {number ?? ''}
            </AButton>
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-sm text-(--a-txt2)">{clase.credit.text}</span>
              {clase.credit.paquetes ? (
                <Link href="/paquetes" className={aButton({ variant: 'outline', size: 'sm' })}>
                  Ver paquetes
                </Link>
              ) : null}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Computadora: la columna derecha se vuelve «Tu reserva» (`railReservaPc`). */
export function LugarRail({ clase }: { clase: Clase }) {
  const r = useReservar(clase);
  const [coach] = useHorarioParam('coach');
  // En computadora, al abrir, el foco va al título: no hay que recorrer todo el horario para llegar al salón.
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className="flex flex-col gap-6">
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
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className={ET}>{clase.day.eyebrow}</span>
          <Hora time={clase.time} />
          <span className="text-sm text-(--a-txt2)">
            Con {clase.coach.short} · {clase.duration} minutos
          </span>
        </span>
      </div>
      <h2 ref={titulo} tabIndex={-1} className="font-heading text-xl leading-6 tracking-normal outline-none">
        Elige tu lugar
      </h2>
      <LugarCuerpo clase={clase} r={r} />
    </div>
  );
}
