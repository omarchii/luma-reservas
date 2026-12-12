'use client';

import { Dialog } from '@base-ui/react/dialog';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { quitarPausaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { Copo } from '@/components/alumna/copo';
import { ET } from '@/components/alumna/et';
import { ASheet, ASheetFooter } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { diaMesLargo, quitarFechaCambio, quitarTextos, quitarToast } from '@/lib/alumna/mis-clases-textos';
import { fallaDelServidor } from '@/lib/alumna/mis-clases-vista';
import { cn } from '@/lib/utils';

/** «3 de enero» en negritas dentro del texto, como el dibujo (`<b class="fu">`). */
function ConFecha({ texto, fecha }: { texto: string; fecha: string }) {
  const i = texto.lastIndexOf(fecha);
  if (i < 0) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <b className="font-medium text-ink">{fecha}</b>
      {texto.slice(i + fecha.length)}
    </>
  );
}

/**
 * H6 (`hojaQP` de mas-2d.js, clases `.hoja.qp-h.d2-ca` y `.d2-qpb` de mas-2d.css): se confirma ahí mismo. Como el
 * dibujo, es la hoja de siempre: sube desde abajo en celular y es una ventana de 460 px al centro en computadora; todo
 * centrado y el texto en una tarjeta blanca. La fecha nueva ya viene del servidor (`venceSiQuita`). Se abre con
 * `/mis-clases?quitar=pausa&paquete=<id>` (`quitarPausaDe`; también desde Elegir lugar, tarea 26, y Congelar). Todos los textos salen de `quitarTextos` (tarea 24).
 * `sinEmpezar`: la pausa aceptada todavía no empieza (revisión C3): «Pausa aceptada» y «Tu paquete vuelve a vencer el…».
 * Al confirmar manda la fecha que le dijo (`expectedExpiry`). Si cambió mientras tanto (reservó en otra pestaña), no se
 * quitó (`fecha_cambio`, decidido por el usuario el 2026-12-04): la ventana sigue abierta, su texto dice la fecha nueva
 * y junto al botón sale `quitarFechaCambio` con `AButtonError` (16 px, como los otros errores); confirma otra vez con la
 * nueva. Fable revisa ese texto en la fidelidad de la tarea 17 (paso 7).
 */
export function QuitarPausa({ requestId, venceSiQuita, sinEmpezar, onHecho }: { requestId: string; venceSiQuita: string; sinEmpezar: boolean; onHecho: (texto: string) => void }) {
  const router = useRouter();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [falla, setFalla] = useState<'red' | 'servidor' | 'fecha' | null>(null);
  // Lo que dijo el servidor al no quitarla (como «Esa pausa ya no está en curso.»), o `t.error` si no dijo por qué.
  const [mensaje, setMensaje] = useState<string | null>(null);
  // La fecha que le dice la ventana: la del servidor al abrir, o la nueva si cambió al confirmar.
  const [vence, setVence] = useState(venceSiQuita);
  const [pending, startTransition] = useTransition();
  const t = quitarTextos(vence, sinEmpezar);
  const cerrar = () => {
    if (!pending) router.replace('/mis-clases', { scroll: false });
  };

  // El lector de pantalla y el teclado empiezan en el título, como en las demás hojas (`ASheetHeader`).
  useEffect(() => {
    titulo.current?.focus();
    const f = requestAnimationFrame(() => titulo.current?.focus());
    return () => cancelAnimationFrame(f);
  }, []);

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
    <ASheet open onClose={pending ? undefined : cerrar} size="ventana">
      {/* `.hoja.d2-ca .hoja-c`: el renglón chico y el título al centro, con 48 px a los lados en celular y tableta y 40 en
          computadora. En celular el título va en dos renglones parejos, de 9em como máximo (B7); en la ventana, en uno.
          Sin ✕: «Dejarla como está» ya es la salida (D-67); se sigue bajando deslizando, con Esc o tocando fuera.
          En celular (`e-hoj-qp-390` de la 4c) la etiqueta dice la fecha nueva y abajo queda un solo renglón de apoyo, sin
          la tarjeta; en tableta y computadora, como siempre. */}
      <div className="relative flex flex-col items-center gap-2 px-12 text-center lg:px-10">
        <p className={cn(ET, 'text-balance')}>
          <span className="min-[600px]:hidden">{t.eyebrowCel}</span>
          <span className="max-[600px]:hidden">{t.eyebrow}</span>
        </p>
        <Dialog.Title
          ref={titulo}
          tabIndex={-1}
          className="font-heading text-[24px] leading-[1.1] font-normal text-ink outline-none max-[600px]:max-w-[9em] max-[600px]:text-balance lg:text-[28px]"
        >
          {t.title}
        </Dialog.Title>
      </div>
      {/* `.ge-qp-a`: el copo de 18 y el renglón, al centro. Con un error, el error va solo. */}
      {falla ? null : (
        <p className="flex items-start justify-center gap-2 text-sm leading-[1.45] text-(--a-txt2) min-[600px]:hidden">
          <Copo aria-hidden className="mt-px size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
          <span className="text-left">{t.notaCel}</span>
        </p>
      )}
      <div className="flex flex-col gap-3 rounded-[24px] border border-transparent bg-(--a-card) px-[18px] py-4 text-center shadow-(--a-card-shadow) max-[600px]:hidden">
        <Dialog.Description className="text-(--a-txt2)">
          <ConFecha texto={t.texto} fecha={diaMesLargo(vence)} />
        </Dialog.Description>
        <p className="flex items-start justify-center gap-2 border-t border-(--a-hair) pt-3 text-sm leading-[1.45] text-(--a-txt2)">
          <Copo aria-hidden className="mt-[3px] size-[18px] shrink-0 text-(--a-copo)" strokeWidth={1.5} />
          <span className="text-left">{t.nota}</span>
        </p>
      </div>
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
