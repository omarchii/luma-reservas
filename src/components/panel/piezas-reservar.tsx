'use client';

import { ChevronRight, Plus, Ticket } from 'lucide-react';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/kit/avatar';
import { BotonesHoja, Tropiezo } from '@/components/panel/hoja-d33';
import { Button } from '@/components/ui/button';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';

/*
 * Piezas de «Reservar por una alumna» que también usa Alumnas. Aquí no se importa `entradas-alumnas` ni `hoja-reservar`:
 * lo que Alumnas pone en las entradas las importa, y se cerraría un ciclo.
 */

/** El título del paso sin clases (crítica 1, 2026-12-15: una frase que quepa en un renglón a 390, sin el nombre). */
export const TITULO_SIN_CLASES = 'Sin clases para este día';

/**
 * «Sin clases para este día» (crítica 1, 2026-12-15; antes «A Regina no le quedan clases para este día»; el usuario,
 * 2026-12-09: cierto también con el paquete vencido, en pausa o el Ilimitado ya usado; por eso, sin vender, no dice que
 * necesita un paquete). Sin renglón de apoyo y solo «Vender un paquete», que sigue el flujo de vender y reservar; sin
 * «Elegir a otra alumna». Sin vender, el aviso solo, sin botones: se sale con la ✕ de la hoja (D-69: solo avisa).
 * Dibujo: (vender6, p6-linea.js:296-297; p1-linea.js:287-288). `alOtra`: solo «Llegó sin reserva», que lo sigue usando
 * sin vender («Elegir a otra alumna», como estaba: la crítica 1 no la tocó; se barre en otra tanda).
 */
export function PasoSinClases({ conVender, motivo, alVender, alOtra }: { conVender: boolean; motivo?: string | null; alVender: () => void; alOtra?: () => void }) {
  // `motivo`: sin la venta, por qué no entra (caso 11 del dinero, opción A, aprobado el 2026-12-12: un paquete que ese día no
  // le sirve; `textoNoSirve`). Es el único renglón de apoyo de la hoja.
  return (
    <>
      <Tropiezo icono={<Ticket />} titulo={TITULO_SIN_CLASES} texto={conVender ? undefined : (motivo ?? undefined)} parejo={!conVender && !!motivo} />
      {conVender ? (
        <BotonesHoja principal={<Button onClick={alVender}>Vender un paquete</Button>} />
      ) : alOtra ? (
        <BotonesHoja
          principal={
            <Button variant="outline" onClick={alOtra}>
              Elegir a otra alumna
            </Button>
          }
        />
      ) : null}
    </>
  );
}

/**
 * La alumna elegida (b1-per, p1-linea.css:66-73), con «Cambiar» si se puede elegir a otra. `detalle`: bajo su nombre (cuántas
 * clases le quedan). `extra`: un renglón más, abajo (lo que ya tiene reservado, desde la ficha).
 */
export function FilaAlumna({ a, detalle, extra, alCambiar, apagado = false }: { a: AlumnaElegida; detalle?: string; extra?: ReactNode; alCambiar?: () => void; apagado?: boolean }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 shadow-card">
      <Avatar name={a.name} className="size-10 text-[0.9375rem]" />
      <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
        <b className="text-[1.0625rem] font-medium wrap-break-word">
          {a.name} {a.lastName}
        </b>
        {detalle ? <span className="text-[0.875rem] text-muted-ink">{detalle}</span> : null}
        {extra}
      </span>
      {alCambiar ? (
        <Button variant="link" aria-label="Cambiar de alumna" disabled={apagado} onClick={alCambiar}>
          Cambiar
        </Button>
      ) : null}
    </div>
  );
}

/** «Es una alumna nueva · Darla de alta» (b1-nva, p1-linea.js:286; p1-linea.css:72). Se toca como los renglones de buscar. */
export function FilaNueva({ alTocar }: { alTocar: () => void }) {
  return (
    <button
      type="button"
      onClick={alTocar}
      className="group flex min-h-16 w-full items-center gap-3 rounded-[1.375rem] bg-surface px-3.5 py-2.5 text-left shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-ui motion-safe:active:scale-[.98] motion-safe:lg:hover:-translate-y-0.5"
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full text-em shadow-[inset_0_0_0_1.5px_var(--line-2)]">
        <Plus className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.3]">
        <b className="text-[1.0625rem] font-medium">Es una alumna nueva</b>
        <span className="text-[0.875rem] text-muted-ink">Darla de alta</span>
      </span>
      <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui motion-safe:lg:group-hover:translate-x-1 lg:group-hover:text-ink" />
    </button>
  );
}
