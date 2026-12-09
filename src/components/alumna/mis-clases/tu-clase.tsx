'use client';

import { Clock, Info } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cambiarLugarAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { ANotice } from '@/components/alumna/notice';
import { Salon } from '@/components/alumna/reservar/salon';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { aTextLink, aTextLinkFija } from '@/components/alumna/text-link';
import type { Seat } from '@/lib/alumna/clase';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { lugarToast } from '@/lib/alumna/mis-clases-textos';
import { diaLargo, lugarFalla, lugarGanado, notaTuClase } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';
import { Renglones } from './renglones';

export type TuClaseDatos = { clase: MiClase; seats: Seat[]; coach: Pick<CoachView, 'short' | 'photo'>; duration: number };

/**
 * «Tu clase» (H8, `PINTA.tucl` de mas-2d.js): la hoja en celular y la ventana de 560 px en computadora
 * (`ASheet size="lg"`, `.hoja.d2-tu`). El salón con «Tuyo», «Nuevo» y «El de ahora»; «Cambiar al lugar N» solo sale al
 * elegir otro. Tarde se puede cambiar de lugar, no de clase (lectura 4). Abajo, «Cambiar a otra clase» (tarea 14) y
 * «Cancelar la clase» (tarea 13). Si alguien le gana el lugar, sigue en el suyo: el que pidió sale «Ocupado», el salón
 * se sacude y la página se vuelve a leer.
 */
export function TuClase({ datos, today, cancelarHoras, onHecho }: { datos: TuClaseDatos; today: string; cancelarHoras: number; onHecho: (texto: string) => void }) {
  const router = useRouter();
  const { clase: c, coach, duration } = datos;
  const nota = notaTuClase(c, cancelarHoras);
  const mine = datos.seats.find((s) => s.number === c.reformer)?.id ?? null;
  const [chosen, setChosen] = useState<string | null>(mine);
  /** El que le acaban de ganar: hasta que la página se vuelve a leer, se pinta ocupado («Ocupado»). */
  const [ganado, setGanado] = useState<{ id: string; number: number } | null>(null);
  const [sacude, setSacude] = useState(0);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  const [pending, startTransition] = useTransition();
  const seats = ganado ? datos.seats.map((s) => (s.id === ganado.id ? { ...s, free: false } : s)) : datos.seats;
  const nuevo = chosen && chosen !== mine ? (seats.find((s) => s.id === chosen && s.free) ?? null) : null;
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };
  // Mientras cambia de lugar las ligas no llevan a ningún lado: ni con el dedo ni con Enter, y salen del recorrido del teclado.
  const apagada = pending ? { 'aria-disabled': true, tabIndex: -1, onClick: (e: React.MouseEvent) => e.preventDefault() } : {};

  function elegir(id: string) {
    setChosen(id);
    setGanado(null);
    setFalla(null);
  }

  function cambiar() {
    if (!nuevo) return;
    setFalla(null);
    startTransition(async () => {
      const r = await cambiarLugarAction({ bookingId: c.bookingId, reformerId: nuevo.id }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) return setFalla('servidor');
      if (r.data.kind === 'tomado') {
        // Le ganaron: sigue en el suyo, el que pidió sale «Ocupado», el salón se sacude y se vuelve a leer.
        setGanado({ id: nuevo.id, number: nuevo.number });
        setSacude((n) => n + 1);
        setChosen(mine);
        router.refresh();
        return;
      }
      onHecho(lugarToast(r.data.reformerNumber));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  return (
    <ASheet open onClose={pending ? undefined : cerrar} size="lg">
      <ASheetHeader compact step={<p className={ET}>{`${diaLargo(c.date, today)} · ${timeLabel(c.time)}`}</p>} title="Tu clase." />
      {/* `.datos.cen`: la coach y los minutos, al centro. */}
      <div className="flex flex-wrap justify-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) py-2 pr-4 pl-2 text-sm leading-5 font-medium whitespace-nowrap">
          <CoachAvatar coach={coach} size="xs" className="-my-0.5 size-6 text-xs" />
          {coach.short}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-(--a-card) px-4 py-2 text-sm leading-5 font-medium whitespace-nowrap">
          <Clock aria-hidden className="size-4" />
          {duration} min
        </span>
      </div>
      {ganado ? (
        // `.nota.err` arriba del salón, con 4 px de más (`.nota.err+.salon`).
        <ANotice tone="error" icon={Info} className="mb-1">
          <Renglones texto={lugarGanado(ganado.number, c.reformer)} />
        </ANotice>
      ) : null}
      <Salon
        seats={seats}
        chosen={chosen}
        mine={mine}
        recien={ganado?.id ?? null}
        sacude={sacude}
        onChoose={elegir}
        disabled={pending}
        className="lg:gap-2.5 lg:px-4"
        aviso={
          // Le ganaron el lugar: el aviso de arriba lo dice, abajo no va nada (`false`, no `null`: así no sale «Elegiste…»).
          ganado ? (
            false
          ) : (
            <p className="text-center text-sm leading-[1.45] text-(--a-txt2)">
              {nuevo ? (
                <>
                  Cambias del reformer {c.reformer} al <b className="font-medium text-ink">reformer {nuevo.number}</b>
                </>
              ) : (
                <>
                  Tienes el <b className="font-medium text-ink">reformer {c.reformer}</b>. Toca otro para cambiarlo.
                </>
              )}
            </p>
          )
        }
      />
      {/* Tarde, las horas; marcada como que llegó, ese porqué (`notaTuClase`, 2026-12-08). */}
      {nota ? (
        <ANotice icon={c.llego ? Info : Clock}>
          <Renglones texto={nota} />
        </ANotice>
      ) : null}
      {/* El error del botón va a lo ancho y a la izquierda (`.campo-m`); solo Cancelar y Quitar la pausa lo centran. */}
      <ASheetFooter className="[&>[role=alert]]:self-stretch [&>[role=alert]]:text-left">
        {nuevo ? (
          <>
            <AButton block loading={pending} failed={falla !== null} onClick={cambiar} aria-describedby={falla ? 'lugar-falla' : undefined}>
              {pending ? 'Cambiando…' : `Cambiar al lugar ${nuevo.number}`}
            </AButton>
            {falla === 'red' ? <ASinInternet id="lugar-falla" /> : falla === 'servidor' ? <AButtonError id="lugar-falla">{lugarFalla(c.reformer)}</AButtonError> : null}
          </>
        ) : null}
        {/* `.d2-ligas`: las dos ligas al centro, a 28 px una de otra. */}
        <div className="flex w-full flex-wrap justify-center gap-x-7">
          {c.puede.cambiarClase ? (
            <Link href={`/mis-clases/cambiar/${c.bookingId}`} className={cn(aTextLink, aTextLinkFija, pending && 'pointer-events-none opacity-50')} {...apagada}>
              <span>Cambiar a otra clase</span>
            </Link>
          ) : null}
          {/* Marcada como que llegó ya no se cancela (`puede.cancelar` null, decisión del 2026-12-08): sin la liga. */}
          {c.puede.cancelar !== null ? (
            <Link
              href={`/mis-clases?cancelar=${c.bookingId}`}
              replace
              scroll={false}
              className={cn(aTextLink, aTextLinkFija, pending && 'pointer-events-none opacity-50')}
              {...apagada}
            >
              <span>Cancelar la clase</span>
            </Link>
          ) : null}
        </div>
      </ASheetFooter>
    </ASheet>
  );
}
