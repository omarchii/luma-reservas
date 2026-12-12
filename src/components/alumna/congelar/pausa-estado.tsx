'use client';

import { Check, Info, Ticket } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { retirarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton, aButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { ATextLink, aTextLink } from '@/components/alumna/text-link';
import { Spinner } from '@/components/publish/spinner';
import { diaLargo, mayuscula, rangoTexto, type EstadoCongelar } from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
import { DIAS } from '@/lib/alumna/fechas';
import { MOTIVOS, diaMesLargo, pausaAceptadaTexto, usadaTexto } from '@/lib/alumna/mis-clases-textos';
import { quitarPausaDe } from '@/lib/alumna/mis-clases-vista';
import { weekdayOf } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

/*
 * Lo que enseña Congelar cuando no toca pedir (`estadoCong` de mas-2d.js; `.d2-eg`, `.np-i`, `.d2-dts` y `.d2-dt` de
 * mas-2d.css): centrado, con el ícono en un círculo blanco de 56 px, el título (`.t2`, 24 y 28 px), sus datos en una
 * tarjeta y los botones abajo.
 */

export type EstadoVista = Exclude<EstadoCongelar, 'pedir'> | 'enviada';

const claseDel = (date: string) => `Tu clase del ${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;

/** `.btn.quieto`: sin fondo ni línea, 49 px de alto y 16 px a los lados. */
const QUIETO = 'border border-transparent px-4 py-[13px] text-sm leading-[21px]';

/** Un renglón de la tarjeta (`.d2-dt`): lo que es, chico, y su valor. */
function Dato({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-(--a-hair) py-3 first:border-t-0">
      <span className="text-sm leading-[1.45] text-(--a-txt2)">{a}</span>
      <b className="font-medium">{b}</b>
    </div>
  );
}

/**
 * «Retirar solicitud» (`.btn.quieto`). Mientras corre, el mismo botón queda apagado con «Retirando…» y su rueda; si
 * falla, el foco vuelve a él (al apagarse, el navegador se lo quita) y sale el aviso debajo (H15).
 */
function Retirar({ requestId, onRetirada }: { requestId: string; onRetirada: () => void }) {
  const [pending, startTransition] = useTransition();
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (falla && !pending) boton.current?.focus();
  }, [falla, pending]);
  const retirar = () =>
    startTransition(async () => {
      setFalla(null);
      const r = await retirarPausaAction({ requestId }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) return setFalla('servidor');
      onRetirada();
    });
  return (
    <>
      <ATextLink
        ref={boton}
        onClick={retirar}
        disabled={pending}
        aria-describedby={falla ? id : undefined}
        className={cn(QUIETO, 'disabled:cursor-wait disabled:text-(--a-txt2) disabled:opacity-100', falla && !pending && 'text-em')}
      >
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <Spinner className="size-4 border-2 border-current/30 border-t-current" />
            Retirando…
          </span>
        ) : (
          'Retirar solicitud'
        )}
      </ATextLink>
      <span role="status" className="sr-only">
        {pending ? 'Retirando tu solicitud…' : ''}
      </span>
      {falla === 'red' ? <ASinInternet id={id} /> : falla ? <AButtonError id={id}>No pudimos retirar tu solicitud. Inténtalo de nuevo.</AButtonError> : null}
    </>
  );
}

/**
 * Los estados de después (`estadoCong`). `today` (de Cancún, del servidor) distingue la pausa aceptada que todavía no
 * empieza (revisión C3). «Quitar la pausa» lleva a su ventana en Mis clases (H6), con este paquete (`quitarPausaDe`).
 */
export function PausaEstado({ estado, p, today, onPedirOtra, onRetirada }: { estado: EstadoVista; p: PaqueteCongelable | null; today: string; onPedirOtra: () => void; onRetirada: () => void }) {
  const pausa = p?.pausa ?? null;
  const volver = (
    <Link href="/mis-clases" className={cn(aTextLink, QUIETO)}>
      <span>Volver a Mis clases</span>
    </Link>
  );
  const volverBoton = (
    <Link href="/mis-clases" className={aButton({ block: true })}>
      Volver a Mis clases
    </Link>
  );
  let icono: 'copo' | 'si' | 'info' | 'boleto' = 'copo';
  let titulo: React.ReactNode;
  let lead: string;
  let datos: React.ReactNode = null;
  let pie: React.ReactNode = volverBoton;

  if ((estado === 'enviada' || estado === 'revision') && pausa?.estado === 'revision') {
    icono = estado === 'enviada' ? 'si' : 'copo';
    titulo =
      estado === 'enviada' ? (
        <>
          Solicitud <em>enviada.</em>
        </>
      ) : (
        <>
          Tu solicitud está en <em>revisión.</em>
        </>
      );
    lead = 'Te avisamos en cuanto el equipo la revise. Mientras, tu paquete sigue igual.';
    const motivo = MOTIVOS.find((m) => m.value === pausa.motivo)?.label ?? '';
    datos = (
      <>
        {/* Con «Otro», lo que escribió (solo ella lo ve aquí; nunca va a un aviso ni al registro, lectura 16). */}
        <Dato a="Motivo" b={pausa.motivoTexto ? `${motivo}: «${pausa.motivoTexto}»` : motivo} />
        <Dato a="Fechas" b={mayuscula(rangoTexto(pausa.from, pausa.to))} />
        <Dato a="Si se acepta" b={`Tu paquete vencería el ${diaMesLargo(pausa.venceria)}`} />
        {pausa.reservas.map((r) => (
          <Dato key={r.bookingId} a={claseDel(r.date)} b="Regresaría a tu paquete" />
        ))}
      </>
    );
    pie = (
      <>
        {volverBoton}
        <Retirar requestId={pausa.requestId} onRetirada={onRetirada} />
      </>
    );
  } else if (estado === 'pausa' && p && pausa?.estado === 'pausa') {
    // Aceptada pero todavía sin empezar (revisión C3): hoy sus días corren y puede reservar. El título lo revisa Fable en
    // la fidelidad de la tarea 17 (el dibujo no lo trae). Una sola fecha: «Sigue el…» (decisión 3 del usuario).
    const sinEmpezar = pausa.from > today;
    titulo = sinEmpezar ? (
      <>
        Tu pausa está <em>aceptada.</em>
      </>
    ) : (
      <>
        Tu paquete está en <em>pausa.</em>
      </>
    );
    lead = sinEmpezar ? pausaAceptadaTexto(pausa.from, pausa.to) : `Sigue el ${diaLargo(pausa.sigue)}. Mientras, tus días no corren.`;
    datos = (
      <>
        <Dato a="Tu paquete" b={`Vence el ${diaMesLargo(pausa.vence)}`} />
        <Dato a={sinEmpezar ? 'Si la quitas' : 'Si la quitas hoy'} b={`Vence el ${diaMesLargo(pausa.venceSiQuita)}`} />
        {pausa.reservas.map((r) => (
          <Dato key={r.bookingId} a={claseDel(r.date)} b="Regresó a tu paquete" />
        ))}
      </>
    );
    pie = (
      <>
        <Link href={quitarPausaDe(p.id)} className={aButton({ variant: 'outline', block: true })}>
          Quitar la pausa
        </Link>
        {volver}
      </>
    );
  } else if (estado === 'no' && pausa?.estado === 'no') {
    icono = 'info';
    titulo = (
      <>
        No se pudo congelar tu <em>paquete.</em>
      </>
    );
    lead = pausa.nota ? `El equipo te escribió: «${pausa.nota}»` : 'El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.';
    pie = (
      <>
        <AButton block onClick={onPedirOtra}>
          Pedir otras fechas
        </AButton>
        <Link href="/cuenta/escribenos" className={cn(aTextLink, QUIETO)}>
          <span>Escríbenos</span>
        </Link>
      </>
    );
  } else if (estado === 'usada' && pausa?.estado === 'usada') {
    titulo = (
      <>
        Ya usaste la pausa de este <em>paquete.</em>
      </>
    );
    // Si la quitó antes de que empezara, no se dicen fechas: nunca estuvo congelado (revisión C10).
    lead = usadaTexto(pausa);
  } else if (estado === 'fila') {
    icono = 'boleto';
    titulo = (
      <>
        Tu paquete todavía no <em>empieza.</em>
      </>
    );
    lead = 'Lo puedes congelar cuando empiece.';
  } else {
    icono = 'boleto';
    titulo = (
      <>
        No tienes un paquete que <em>congelar.</em>
      </>
    );
    lead = 'Cuando tengas uno, aquí podrás pedir tu pausa.';
    pie = (
      <>
        <Link href="/paquetes" className={aButton({ block: true })}>
          Ver paquetes
        </Link>
        {volver}
      </>
    );
  }

  // B6 (3e, `.gb-nose`): en «No se pudo» todo el bloque va al centro de la pantalla, también a lo alto, y los botones
  // ya no van pegados abajo: a 24 px del texto. Los demás estados, como estaban.
  const alCentro = estado === 'no' && pausa?.estado === 'no';
  return (
    // Celular: ocupa lo que queda de la pantalla y los botones van hasta abajo (`.d2-eg .pie{margin-top:auto}`). Con el
    // bloque al centro, 24 px abajo compensan lo que la cabecera ocupa arriba: queda al centro de la pantalla entera.
    <div
      className={cn(
        'mx-auto flex w-full flex-col items-center gap-5 pt-8 text-center max-lg:min-h-[calc(100dvh-var(--a-bottom)-env(safe-area-inset-top)-128px)] lg:max-w-[520px] lg:pt-6',
        alCentro && 'justify-center pt-0 max-lg:pb-6 lg:flex-1 lg:pt-0',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 shrink-0 place-items-center rounded-full shadow-(--a-card-shadow)',
          icono === 'si' ? 'bg-ink text-background' : 'bg-(--a-card)',
          icono === 'copo' ? 'text-(--a-copo)' : icono !== 'si' && 'text-ink',
        )}
      >
        {icono === 'copo' ? (
          <Copo className="size-6" strokeWidth={1.4} />
        ) : icono === 'si' ? (
          <Check className="size-6" />
        ) : icono === 'info' ? (
          <Info className="size-6" />
        ) : (
          <Ticket className="size-6" />
        )}
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-[24px] leading-[1.1] font-normal lg:text-[28px] [&_em]:not-italic">{titulo}</h1>
        <p className="text-(--a-txt2)">{lead}</p>
      </div>
      {/* Computadora: el texto llega a 520 px; la tarjeta y los botones, a 440 (como el dibujo). En «No se pudo», los
          botones también a 520 (`b-con-1280`). */}
      {datos ? <section className="w-full rounded-[24px] border border-transparent bg-(--a-card) px-4 py-2 text-left shadow-(--a-card-shadow) lg:max-w-[440px]">{datos}</section> : null}
      <div className={cn('mt-auto flex w-full flex-col items-center gap-2 pt-2 lg:mt-2 lg:max-w-[440px] lg:pt-0', alCentro && 'mt-1 pt-0 lg:mt-1 lg:max-w-[520px]')}>{pie}</div>
    </div>
  );
}
