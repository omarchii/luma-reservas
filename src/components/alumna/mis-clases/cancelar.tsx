'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Calendar, Clock, Ticket, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { cancelarAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';
import { CoachAvatar } from '@/components/alumna/coach-avatar';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetFooter } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import type { CoachView } from '@/lib/alumna/horario';
import type { MiClase } from '@/lib/alumna/mis-clases';
import { cancelToast, cancelToastCelular } from '@/lib/alumna/mis-clases-textos';
import { CANCELAR_FALLA, cancelarVista, diaLargo, fallaDelServidor } from '@/lib/alumna/mis-clases-vista';
import { timeLabel } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

type Props = {
  clase: MiClase;
  coach: Pick<CoachView, 'short' | 'photo'>;
  /** El día de Cancún, del servidor. */
  today: string;
  /** El ajuste del admin «Con Ilimitado, cancelar tarde gasta la clase del día» (H9). */
  tardeGasta: boolean;
  /** El ajuste de las horas para cancelar sin costo (`MisClases.reglas.cancelarHoras`). */
  cancelarHoras: number;
  /** `celular`: el texto corto para celular y tableta, si lo hay (`cancelToastCelular`). */
  onHecho: (texto: string, celular?: string) => void;
};

/** El ícono de cada renglón (lo elige `cancelDialog`): `boleto`, `cal` y `reloj` del dibujo. */
const ICONOS = { boleto: Ticket, cal: Calendar, reloj: Clock } as const;

/**
 * Cancelar (H9, `PINTA.canc` de mas-2d.js, clases `.hoja.qp-h.d2-ca`, `.d2-cr2` y `.d2-cq` de mas-2d.css). Es la misma
 * hoja que «¿Quitamos la pausa?»: sube desde abajo en celular y es una ventana de 460 px al centro en computadora; todo
 * centrado y **sin texto bajo el título**. La clase va en una tarjeta blanca y, bajo una línea fina, un solo renglón con
 * su ícono dice qué pasa con ella. A tiempo, primero «Sí, cancelar» y luego «Mejor me quedo»; tarde, primero «Mejor sí
 * voy» y luego «Sí, cancelarla» (de contorno). Se abre con `/mis-clases?cancelar=<bookingId>`.
 *
 * Lo que se pregunta sale de `puede.cancelar`, que el servidor calculó al leer la pantalla (sin `Date.now()` al pintar).
 * Al confirmar manda eso mismo (`expected`): si pasó la hora mientras leía, el servidor no cancela y contesta
 * `ya_es_tarde`; la ventana pasa a la de tarde y vuelve a preguntar (lectura 1). Hecho: se cierra y sale el aviso, sin
 * «Deshacer» (lectura 18).
 */
export function CancelarVentana({ clase: c, coach, today, tardeGasta, cancelarHoras, onHecho }: Props) {
  const router = useRouter();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [kind, setKind] = useState<'a_tiempo' | 'tarde'>(c.puede.cancelar ?? 'tarde');
  const [yaTarde, setYaTarde] = useState(false);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  const [mensaje, setMensaje] = useState(CANCELAR_FALLA);
  const [pending, startTransition] = useTransition();
  const v = cancelarVista(c, kind, yaTarde, tardeGasta, cancelarHoras, today);
  const Icono = ICONOS[v.icono];
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  // El lector de pantalla y el teclado empiezan en el título, como en las demás hojas (`ASheetHeader`).
  useEffect(() => {
    titulo.current?.focus();
    const f = requestAnimationFrame(() => titulo.current?.focus());
    return () => cancelAnimationFrame(f);
  }, []);

  function confirmar() {
    setFalla(null);
    startTransition(async () => {
      const r = await cancelarAction({ bookingId: c.bookingId, expected: kind }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) {
        setMensaje(fallaDelServidor(r.message, CANCELAR_FALLA));
        return setFalla('servidor');
      }
      if (r.data.kind === 'ya_es_tarde') {
        setKind('tarde');
        setYaTarde(true);
        return;
      }
      onHecho(cancelToast(r.data.kind, c.date, today, c.ilimitado, tardeGasta), cancelToastCelular(r.data.kind, c.date, today, c.ilimitado, tardeGasta));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  const tarde = v.primero === 'keep';
  const cancela = (
    <AButton
      block
      variant={tarde ? 'outline' : 'primary'}
      loading={pending}
      failed={falla !== null}
      onClick={confirmar}
      aria-describedby={falla ? 'cancelar-falla' : undefined}
    >
      {pending ? 'Cancelando…' : v.confirm}
    </AButton>
  );
  // `.d2-ca .pie .e2-err`: el ícono y el texto juntos, al centro del pie.
  const error = falla === 'red' ? <ASinInternet id="cancelar-falla" al="centro" /> : falla === 'servidor' ? <AButtonError id="cancelar-falla" al="centro">{mensaje}</AButtonError> : null;

  return (
    // Mientras cancela no se cierra (ni con Esc ni arrastrándola): sin `onClose`, la hoja no se deja cerrar.
    <ASheet open onClose={pending ? undefined : cerrar} size="ventana">
      {/* `.hoja.d2-ca .hoja-c`: el renglón chico (solo a tiempo) y el título al centro, con 40 px a los lados para la ✕. El título
          lleva 8 más en celular (48: la ✕ de 44 y un respiro) para no tocarla a 360 y 390; el renglón chico cabe en uno con 40. */}
      <div className="relative flex flex-col items-center gap-2 px-10 text-center">
        {v.eyebrow ? <p className={ET}>{v.eyebrow}</p> : null}
        <Dialog.Title ref={titulo} tabIndex={-1} className="px-2 font-heading text-[24px] leading-[1.1] font-normal text-ink outline-none lg:px-0 lg:text-[28px]">
          {v.title}
        </Dialog.Title>
        <Dialog.Close
          aria-label="Cerrar"
          disabled={pending}
          className={cn(CERRAR_CIRCULO, 'absolute top-0 right-0 size-11 disabled:opacity-50 lg:size-10')}
        >
          <X aria-hidden className="size-[18px]" />
        </Dialog.Close>
      </div>
      {/* `.tj.d2-cr2`: la clase y, bajo una línea fina, lo que pasa con ella (`.d2-cq`, en tierra si se pierde). */}
      <div className="flex flex-col rounded-[24px] border border-transparent bg-(--a-card) px-[18px] py-0.5 shadow-(--a-card-shadow)">
        <div className="flex items-center justify-center gap-3 border-b border-(--a-hair) py-3">
          <CoachAvatar coach={coach} size="m" className="lg:rounded-t-full lg:rounded-b-[8px]" />
          <span className="flex min-w-0 flex-col gap-0.5 text-left">
            <b className="font-medium">{`${diaLargo(c.date, today)} · ${timeLabel(c.time)}`}</b>
            <span className="text-sm leading-[1.45] text-(--a-txt2)">
              Con {coach.short} · reformer {c.reformer}
            </span>
          </span>
        </div>
        <Dialog.Description
          aria-live="polite"
          className={cn('flex items-start justify-center gap-2 py-3 text-left text-sm leading-[1.4] font-medium', v.tierra ? 'text-em' : 'text-ink')}
        >
          <Icono aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <span>{v.renglon}</span>
        </Dialog.Description>
      </div>
      {/* `.pie`: tarde va primero «Mejor sí voy»; el aviso de la falla, junto al botón que cancela (H15). */}
      <ASheetFooter>
        {tarde ? (
          <>
            <AButton block onClick={cerrar} disabled={pending}>
              {v.keep}
            </AButton>
            {cancela}
            {error}
          </>
        ) : (
          <>
            {cancela}
            {error}
            {/* `.btn.quieto`: sin fondo ni línea, 49 px de alto y 16 px a los lados. */}
            <ATextLink onClick={cerrar} disabled={pending} className="border border-transparent px-4 py-[13px] text-sm leading-[21px]">
              {v.keep}
            </ATextLink>
          </>
        )}
      </ASheetFooter>
    </ASheet>
  );
}
