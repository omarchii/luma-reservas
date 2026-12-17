'use client';

import { Dialog } from '@base-ui/react/dialog';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { quitarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetFooter } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { useTituloConFoco } from '@/components/alumna/use-titulo-con-foco';
import { quitarFechaCambio, quitarTextos, quitarToast } from '@/lib/alumna/mis-clases-textos';
import { fallaDelServidor } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';

/**
 * H6 (`hojaQP` de mas-2d.js, clases `.hoja.qp-h.d2-ca` de mas-2d.css): se confirma ahí mismo. Sube desde abajo en
 * celular y es una ventana al centro en tableta y en computadora, de 520 (4c, quinta página, grupos 16 a 18: `h-tab-qp`,
 * `h-win-qp`). Lo mismo en todos los anchos (`e-hoj-qp-390`): la fecha nueva en la etiqueta, el título en dos renglones
 * parejos y un solo renglón de apoyo con su copo, sin tarjeta y sin ✕. Si la pausa todavía no empieza (`empieza`; crítica
 * 1, `m-pau-q`): «Se pausa el 21 dic», sin renglón de apoyo y una tarjeta con la fecha. La fecha nueva ya viene del servidor
 * (`venceSiQuita`). Se abre con `/mis-clases?quitar=pausa&paquete=<id>` (`quitarPausaDe`; también desde Elegir lugar,
 * tarea 26, y Congelar). Todos los textos salen de `quitarTextos` (tarea 24).
 * Al confirmar manda la fecha que le dijo (`expectedExpiry`). Si cambió mientras tanto (reservó en otra pestaña), no se
 * quitó (`fecha_cambio`, decidido por el usuario el 2026-12-04): la ventana sigue abierta, su texto dice la fecha nueva
 * y junto al botón sale `quitarFechaCambio` con `AButtonError` (16 px, como los otros errores); confirma otra vez con la
 * nueva. Fable revisa ese texto en la fidelidad de la tarea 17 (paso 7).
 */
export function QuitarPausa({
  requestId,
  venceSiQuita,
  empieza,
  onHecho,
}: {
  requestId: string;
  venceSiQuita: string;
  /** El primer día de la pausa si todavía no empieza (crítica 1). */
  empieza: string | null;
  onHecho: (texto: string) => void;
}) {
  const router = useRouter();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [falla, setFalla] = useState<'red' | 'servidor' | 'fecha' | null>(null);
  // Lo que dijo el servidor al no quitarla (como «Esa pausa ya no está en curso.»), o `t.error` si no dijo por qué.
  const [mensaje, setMensaje] = useState<string | null>(null);
  // La fecha que le dice la ventana: la del servidor al abrir, o la nueva si cambió al confirmar.
  const [vence, setVence] = useState(venceSiQuita);
  const [pending, startTransition] = useTransition();
  const t = quitarTextos(vence, empieza);
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  // El lector de pantalla y el teclado empiezan en el título, como en las demás hojas (`ASheetHeader`).
  useTituloConFoco(titulo);

  function quitar() {
    setFalla(null);
    startTransition(async () => {
      const r = await quitarPausaAction({ requestId, expectedExpiry: vence }).catch(() => null);
      if (!r) return setFalla('red');
      if (!r.ok) {
        setMensaje(fallaDelServidor(r.message, t.error));
        return setFalla('servidor');
      }
      if (!r.data.ok) {
        setVence(r.data.newExpiry);
        return setFalla('fecha');
      }
      onHecho(quitarToast(r.data.newExpiry));
      router.replace('/mis-clases', { scroll: false });
    });
  }

  return (
    // Mientras la quita no se cierra (ni con Esc ni arrastrándola): sin `onClose`, la hoja no se deja cerrar.
    <ASheet open onClose={pending ? undefined : cerrar} size="sm">
      {/* `.hoja.d2-ca .hoja-c`: el renglón chico y el título al centro, con 48 px a los lados en celular y tableta y 40 en
          computadora; el título en dos renglones parejos, de 9em como máximo (B7). Sin ✕: «No, dejarla» ya es la salida
          (D-67, D-69); se sigue bajando deslizando, con Esc o tocando fuera. */}
      <div className="relative flex flex-col items-center gap-2 px-12 text-center lg:px-10">
        <p className={cn(ET, 'text-balance')}>{t.eyebrow}</p>
        <Dialog.Title ref={titulo} tabIndex={-1} className="max-w-[9em] font-heading text-(length:--a-l-h2) leading-[1.1] font-normal text-balance text-ink outline-none lg:text-[28px]">
          {t.title}
        </Dialog.Title>
      </div>
      {/* Con un error, el error va solo. Pausa que todavía no empieza (crítica 1, `m-pau-q`): sin renglón de apoyo, lo que pasa
          va en su tarjeta (`.tj.d2-qpb`: radio 24, su borde transparente como las demás tarjetas, 16 y 18 de relleno, al centro, la sombra de las tarjetas). Ya en pausa
          (`.ge-qp-a` de la 4c): el copo de 18 y el renglón, al centro. */}
      {falla ? null : t.tarjeta ? (
        <Dialog.Description className="rounded-[24px] border border-transparent bg-(--a-card) px-[18px] py-4 text-center text-(length:--a-l-txt) leading-normal text-(--a-txt2) shadow-(--a-card-shadow)">
          {t.tarjeta.antes}
          <b className="font-medium text-ink">{t.tarjeta.fecha}</b>.
        </Dialog.Description>
      ) : (
        <Dialog.Description className="flex items-start justify-center gap-2 text-sm leading-[1.45] text-(--a-txt2)">
          <Copo aria-hidden className="mt-px size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
          <span className="text-left">{t.nota}</span>
        </Dialog.Description>
      )}
      <ASheetFooter>
        <AButton block loading={pending} failed={falla !== null} onClick={quitar} aria-describedby={falla ? 'quitar-falla' : undefined}>
          {pending ? t.ocupado : t.confirm}
        </AButton>
        {falla === 'red' ? (
          <ASinInternet id="quitar-falla" al="centro" />
        ) : falla === 'servidor' ? (
          <AButtonError id="quitar-falla" al="centro">{mensaje ?? t.error}</AButtonError>
        ) : falla === 'fecha' ? (
          <AButtonError id="quitar-falla" al="centro">{quitarFechaCambio(vence)}</AButtonError>
        ) : null}
        {/* `.btn.quieto`: sin fondo ni línea, 49 px de alto y 16 px a los lados. */}
        <ATextLink onClick={cerrar} disabled={pending} className="border border-transparent px-4 py-[13px] text-sm leading-[21px]">
          {t.keep}
        </ATextLink>
      </ASheetFooter>
    </ASheet>
  );
}
