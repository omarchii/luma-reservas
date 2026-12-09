'use client';

import { ArrowLeftRight, ChevronDown, ChevronRight, Cross, Info, Layers, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { aButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { EN_WHATSAPP } from '@/components/alumna/se-abre';
import { Whats } from '@/components/alumna/whats';
import type { Topic, TopicId } from '@/lib/alumna/escribenos';
import { cn } from '@/lib/utils';

/** El ícono de cada tema (`temasEsc` del dibujo: capas, cambio, cruz e info), con los de la app para lo mismo. */
const ICONO: Record<TopicId, LucideIcon> = { paquete: Layers, clase: ArrowLeftRight, salud: Cross, otra: Info };

/**
 * Los temas de Escríbenos (`temasH` de mas-comp.js, con los íconos en tierra de la tercera vuelta): tarjetas blancas
 * que se abren en su lugar, una a la vez (`S.ui.tema`). Dentro: «Quizá ya está aquí» con sus ligas (si hay), el mensaje
 * ya empezado y «Escribir por WhatsApp» (sin WhatsApp en Datos del estudio, ni el mensaje ni el botón). Un tema sin
 * nada que abrir no se enseña: una tarjeta que no hace nada confunde (decisión del usuario, 2026-12-06).
 */
export function TemasEscribenos({ temas }: { temas: Topic[] }) {
  const [abierto, setAbierto] = useState<TopicId | null>(null);
  const base = useId();
  const visibles = temas.filter(hayDentro);
  if (visibles.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {visibles.map((t) => (
        <Tema key={t.id} tema={t} id={`${base}-${t.id}`} abierto={abierto === t.id} alternar={() => setAbierto((a) => (a === t.id ? null : t.id))} />
      ))}
    </div>
  );
}

/** Si el tema tiene algo que abrir: sus ligas de «Quizá ya está aquí» o el WhatsApp del estudio. */
function hayDentro(tema: Topic): boolean {
  return tema.hints.length > 0 || tema.whatsappUrl !== null;
}

/** El ícono en tierra y el título con su detalle (`.cf-i` y `.cf-x`). */
function Cabeza({ tema }: { tema: Topic }) {
  const Icono = ICONO[tema.id];
  return (
    <>
      <span aria-hidden className="grid w-6 shrink-0 place-items-center text-em">
        <Icono className="size-5" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span>{tema.title}</span>
        {/* El dibujo corta el detalle con «…»; aquí se parte en dos renglones si no cabe (DESIGN_RULES §6: antes que cortar). */}
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{tema.detail}</span>
      </span>
    </>
  );
}

function Tema({ tema, id, abierto, alternar }: { tema: Topic; id: string; abierto: boolean; alternar: () => void }) {
  const mensaje = tema.message.trim();
  return (
    // `.ac.es-t`: tarjeta blanca de radio 16.
    <div className="rounded-[16px] bg-(--a-card)">
      {/* `.es-t .ac-b`: 16 por lado y 14 entre piezas; el ícono en tierra en su lugar de 24 (`.cf-i`), el título y su
          detalle (`.cf-x`, 1 px entre ellos; el detalle hereda el 500 del renglón) y el círculo de 36 (`.circ.s`). */}
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={alternar}
        className="group flex w-full items-center gap-3.5 rounded-[16px] p-4 text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Cabeza tema={tema} />
        {/* `.fxc` del dibujo: el círculo pasa a tierra abierto y al apretarlo; la flecha gira. */}
        <span
          aria-hidden
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full text-background transition-colors duration-300 group-active:bg-luma-tierra motion-reduce:transition-none',
            abierto ? 'bg-luma-tierra' : 'bg-ink',
          )}
        >
          <ChevronDown className={cn('size-4 transition-transform duration-[350ms] ease-(--a-ease) motion-reduce:transition-none', abierto && 'rotate-180')} strokeWidth={2} />
        </span>
      </button>
      {/* `.ac-c`: crece de 0fr a 1fr en 0.35 s y, al cerrar, deja de estar para todos al terminar (como `ADesplegable`). */}
      <div
        id={id}
        className={cn(
          'grid motion-reduce:transition-none',
          abierto
            ? 'visible grid-rows-[1fr] [transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1)]'
            : 'invisible grid-rows-[0fr] [transition:grid-template-rows_.35s_cubic-bezier(.16,1,.3,1),visibility_0s_linear_.35s]',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {/* `.es-t .ac-i`: 16 a los lados y abajo, 16 entre partes, 14 px en gris. */}
          <div className="flex flex-col gap-4 px-4 pb-4 text-sm leading-[1.625] text-(--a-txt2)">
              {tema.hints.length > 0 ? (
                <div className="flex flex-col">
                  <p className={cn(ET, 'mb-2')}>Quizá ya está aquí</p>
                  {tema.hints.map((h) => (
                    // `.es-r`: 12 arriba y abajo, la línea fina arriba, 12 entre el texto y la flecha.
                    <Link
                      key={h.title}
                      href={h.href}
                      className="flex w-full items-center justify-between gap-3 border-t border-(--a-hair) py-3 text-left text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      <span className="flex min-w-0 flex-col gap-px">
                        <span className="font-medium">{h.title}</span>
                        <span className="leading-[1.45] text-(--a-txt2)">{h.detail}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
                    </Link>
                  ))}
                </div>
              ) : null}
              {tema.whatsappUrl ? (
                // `.es-wa`: el mensaje y el botón principal, con 10 entre ellos.
                <div className="flex flex-col gap-2.5">
                  <p className="leading-[1.45]">Tu mensaje ya va empezado: «{mensaje}»</p>
                  {/* `relative`: el texto escondido (A1 del C8) se queda dentro del botón; si no, en los temas cerrados se
                      sale del recorte y alarga la página. */}
                  <a href={tema.whatsappUrl} target="_blank" rel="noreferrer" className={cn(aButton({ block: true }), 'relative [&_svg]:size-4')}>
                    <Whats aria-hidden strokeWidth={2} />
                    Escribir por WhatsApp
                    {EN_WHATSAPP}
                  </a>
                </div>
              ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
