import { Calendar, ChevronRight, Clock, Ticket } from 'lucide-react';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { Hora } from '@/components/alumna/hora';
import { aTextLink } from '@/components/alumna/text-link';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { claseDe, claseEstado, diaCorto, diaLargo, tocaPara } from '@/lib/alumna/mis-clases-vista';
import type { vacio } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/*
 * Las clases de Mis clases (`celMis`, `rgD`, `bolPc` y `vacioD` de mas-2d.js). Los valores salen del dibujo: `.prox`,
 * `.prox-t`, `.prox-p`, `.e2-sec`, `.rg`, `.cuenta`, `.mis-b*` y `.d2-va` (medidos en la página del dibujo).
 */

type Coach = Pick<CoachView, 'short' | 'photo'>;
type Props = { c: MiClase; coach: Coach; today: string; cancelarHoras: number };

const abrir = (c: MiClase) => `/mis-clases?clase=${c.bookingId}`;

/** `.est`: «Faltan menos de 6 horas» con el reloj en tierra; «Ya empezó», gris y sin negritas. */
function Pastilla({ c, cancelarHoras }: Pick<Props, 'c' | 'cancelarHoras'>) {
  const e = claseEstado(c, cancelarHoras);
  if (!e) return null;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm leading-5 whitespace-nowrap', e.tierra ? 'font-medium text-em' : 'text-(--a-txt2)')}>
      <Clock aria-hidden className="size-3.5 shrink-0" />
      {e.texto}
    </span>
  );
}

/** `.circ.s`: el círculo carbón de 36 px con la flecha. */
const Circulo = () => (
  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-background">
    <ChevronRight className="size-4" />
  </span>
);

/** Celular: «Tu próxima clase», en grande (acomodo A). La parte de abajo abre «Tu clase». */
export function ProximaCelular({ c, coach, today, cancelarHoras }: Props) {
  return (
    <section aria-labelledby="proxima-t" className="flex flex-col gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <h2 id="proxima-t" className={cn(ET, 'font-sans')}>
        Tu próxima clase
      </h2>
      <div className="flex items-center gap-4">
        <CoachAvatar coach={coach} size="l" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <Hora time={c.time} />
          <b className="font-medium">{diaLargo(c.date, today)}</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">
            Con {coach.short} · reformer {c.reformer}
          </span>
          <Pastilla c={c} cancelarHoras={cancelarHoras} />
        </span>
      </div>
      {c.puede.cambiarLugar ? (
        <Link
          href={abrir(c)}
          scroll={false}
          // A9 del C8: el lector dice de cuál clase; empieza con lo que se ve.
          aria-label={`${tocaPara(c.puede)}: ${claseDe(c.date, today, c.time)}`}
          className="flex min-h-12 items-center justify-between gap-3 border-t border-(--a-hair) pt-3 outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{tocaPara(c.puede)}</span>
          <Circulo />
        </Link>
      ) : null}
    </section>
  );
}

/** Celular: las demás, en «Después», con su cuenta (`.e2-sec`, `.rg`). Sin el aviso de tiempo: el dibujo no lo pone aquí (`rgD` sin `conEst`). */
export function DespuesCelular({ clases, coachDe, today }: { clases: MiClase[]; coachDe: (c: MiClase) => Coach; today: string }) {
  return (
    <section aria-labelledby="despues-t" className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) p-4 shadow-(--a-card-shadow)">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="despues-t" className="font-heading text-(length:--a-l-h3) leading-6 font-normal">
          Después
        </h2>
        <span className="grid h-7 min-w-7 place-items-center rounded-full px-2 text-sm leading-[21px] font-medium shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)]">{clases.length}</span>
      </div>
      {clases.map((c) => {
        const coach = coachDe(c);
        const cuerpo = (
          <>
            <CoachAvatar coach={coach} size="m" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="font-medium">{`${diaCorto(c.date, today)} · ${timeLabel(c.time)}`}</b>
              <span className="text-sm leading-[1.45] text-(--a-txt2)">
                Con {coach.short} · lugar {c.reformer}
              </span>
            </span>
          </>
        );
        const fila = 'flex min-h-16 items-center gap-3 border-t border-(--a-hair) py-3 text-left';
        return c.puede.cambiarLugar ? (
          <Link key={c.bookingId} href={abrir(c)} scroll={false} className={cn(fila, 'outline-none focus-visible:ring-2 focus-visible:ring-ink')}>
            {cuerpo}
            <Circulo />
          </Link>
        ) : (
          <div key={c.bookingId} className={fila}>
            {cuerpo}
          </div>
        );
      })}
    </section>
  );
}

/**
 * Computadora: cada clase en su boleto (`bolPc`, `.mis-b`): la clase a la izquierda, «Cambiar» y «Cancelar» y, a la
 * derecha, el reformer en arena con su línea punteada.
 */
export function ClaseBoleto({ c, coach, today, cancelarHoras }: Props) {
  // «tu clase del jueves 10…», «… de hoy, martes 8…» (`claseDe`, igual que la próxima de celular).
  const cuando = claseDe(c.date, today, c.time);
  return (
    <article className="grid grid-cols-[minmax(0,1fr)_auto_84px] items-center overflow-hidden rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)">
      <div className="flex min-w-0 items-center gap-3.5 py-3.5 pr-3 pl-[18px]">
        <CoachAvatar coach={coach} size="m" className="rounded-t-full rounded-b-[8px]" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className={ET}>{diaCorto(c.date, today)}</span>
          <Hora time={c.time} className="text-(length:--a-l-h2) leading-[1.1]" />
          <span className="text-sm leading-[1.45] text-(--a-txt2)">Con {coach.short}</span>
          <Pastilla c={c} cancelarHoras={cancelarHoras} />
        </span>
      </div>
      <div className="flex items-center gap-3.5 pr-4">
        {c.puede.cambiarLugar ? (
          <>
            <Link href={abrir(c)} scroll={false} aria-label={`Cambiar ${cuando}`} className={cn(aButton({ variant: 'outline', size: 'sm' }), 'px-4')}>
              Cambiar
            </Link>
            {/* Marcada como que llegó ya no se cancela (`puede.cancelar` null, decisión del 2026-12-08). */}
            {c.puede.cancelar !== null ? (
              <Link href={`/mis-clases?cancelar=${c.bookingId}`} scroll={false} aria-label={`Cancelar ${cuando}`} className={aTextLink}>
                <span>Cancelar</span>
              </Link>
            ) : null}
          </>
        ) : null}
      </div>
      <div className="flex flex-col items-center justify-center gap-0.5 self-stretch border-l border-dashed border-ink/28 bg-(--a-sand)">
        <p className="text-[10px] leading-[15px] font-semibold tracking-[.12em] text-(--a-txt2) uppercase">Reformer</p>
        <span className="font-heading text-[44px] leading-none">{c.reformer}</span>
      </div>
    </article>
  );
}

/** Sin clases reservadas (`vacioD`, `.d2-va`). */
export function SinClases({ v }: { v: ReturnType<typeof vacio> }) {
  const Icono = v.icono === 'boleto' ? Ticket : Calendar;
  return (
    <section className="flex flex-col items-center gap-3.5 rounded-[24px] border border-transparent bg-(--a-card) px-4 py-7 text-center shadow-(--a-card-shadow)">
      <span aria-hidden className="grid size-14 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
        <Icono className="size-6" />
      </span>
      <p className="text-(--a-txt2)">{v.texto}</p>
      {v.accion ? (
        <Link href={v.accion.href} className={aButton({ size: 'sm' })}>
          {v.accion.label}
        </Link>
      ) : null}
    </section>
  );
}
