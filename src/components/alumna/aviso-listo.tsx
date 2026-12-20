'use client';

import { Check, type LucideIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { conCorreos } from '@/components/alumna/correo-entero';
import { useCuentaPausable } from '@/components/alumna/use-cuenta-pausable';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

/**
 * `n` cambia con cada aviso: si sale el mismo texto dos veces, se vuelve a animar. `celular`: otro texto, más corto, para
 * celular y tableta (menos de 1024), cuando el dibujo lo trae (los de cancelar una clase, `cancelToastCelular`; 4c, grupo 5).
 */
export type Aviso = {
  texto: string;
  n: number;
  celular?: string;
  /** El ícono, si no es la palomita (la campana de «Sin avisos…», `l-avs-*-no`). */
  icono?: LucideIcon;
};

/** Cuánto se queda el aviso a la vista si el cursor no está encima (caso 26 de Fable, 2026-12-05). */
export const AVISO_DURA_MS = 6000;

/** En tableta, de 600 a 1023, las dos frases van una por renglón solo si no caben en uno (`ge-a-l` del dibujo). */
const LARGO_TABLETA = 56;

/**
 * El aviso de «Listo» (H17 del 2d, I10 del 2f; 4c, `e-av-*` de mas-3e-e.css): tarjeta blanca con línea fina y palomita,
 * sin color y sin ✕ (la quitó el usuario el 2026-12-11). Una sola regla para todas las páginas: arriba y al centro,
 * abrazando su texto. Celular: a 16 de arriba (más la zona segura), hasta la pantalla menos 152 (20 de orilla, 44 del
 * botón y 12 de aire por lado: así queda igual de lejos de la flecha que de la ✕ o la campana). Tableta: a 28, hasta 408.
 * Computadora: a 20, hasta 560 o la columna menos 80. El centro es el de la columna de la página, sin el menú ni la
 * columna derecha (en celular y tableta, la pantalla): el contenedor mide lo que ella (va **dentro** de `AppColumns`) y lo
 * `fixed`, sin `left` ni `right`, se queda donde lo pone. El contenedor está siempre puesto para que el lector de
 * pantalla diga el texto al aparecer. Mientras está, se apaga lo que quedaría debajo (`data-apaga-con-aviso`, alumna.css).
 *
 * Se va solo a los 6 segundos (2026-12-05, caso 26 de Fable) y entonces llama a `onClose`. Mientras el cursor está
 * encima, la cuenta se pausa y sigue al salir (WCAG 2.2.1). Entra en 250 ms desde 8 px arriba; al irse, sube y se
 * desvanece; con «reducir movimiento», aparece y se quita sin moverse.
 * Un correo en el texto baja entero si cabe y solo se parte si no cabe en un renglón (`conCorreos`, caso 19): no se sale
 * de la tarjeta.
 */
export function AvisoListo({ aviso, onClose, centrado = false }: { aviso: Aviso | null; onClose: () => void; centrado?: boolean }) {
  return (
    // `absolute` (no `contents`): fuera del flujo, así no suma un `gap` en la columna, y conserva su rol; con
    // `display: contents` algunos lectores (VoiceOver en Safari) pierden el `role="status"`. El aviso es `fixed`. Es
    // contenedor (`@container`) para que el aviso sepa cuánto mide la columna (`cqw`).
    <div role="status" className="@container absolute inset-x-0 top-0 flex justify-center">
      {aviso ? <Tarjeta key={aviso.n} aviso={aviso} onClose={onClose} centrado={centrado} /> : null}
    </div>
  );
}

/**
 * Las frases del aviso, cada una sin partirse si cabe (`text-wrap: balance`). Con dos o más, en celular va una por renglón;
 * en tableta, solo si el texto pasa de 56 letras; en computadora, seguidas (`avisoE` de mas-3e-e.js).
 */
function Frases({ texto, centrado }: { texto: string; centrado: boolean }) {
  const partes = texto.split(/(?<=\.) /);
  const varias = partes.length > 1 && !centrado;
  return partes.map((frase, i) => (
    <Fragment key={i}>
      {i > 0 ? ' ' : null}
      <i className={cn('inline-block not-italic text-balance', varias && 'max-[600px]:block', varias && texto.length > LARGO_TABLETA && 'min-[600px]:max-lg:block')}>{conCorreos(frase)}</i>
    </Fragment>
  ));
}

/**
 * Una por aviso (`key` es su `n`): cada aviso nuevo empieza su cuenta de cero. `centrado`: el de «Gracias, Sofía. Ya puedes
 * seguir.» al aceptar los textos (bloque 14, C7, `.p14c-av` de p14-c.css), el único que lo pide: el texto al centro, las
 * frases sin forzar renglón (cada una entera; en celular el tope parte una por renglón y la tarjeta llega a él), la palomita
 * en tierra a media altura y la sombra del dibujo. El glifo es el mismo `check` de la 4c.
 */
function Tarjeta({ aviso, onClose, centrado }: { aviso: Aviso; onClose: () => void; centrado: boolean }) {
  const Icono = aviso.icono ?? Check;
  const [encima, setEncima] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  // Con el puntero encima, la cuenta se pausa y sigue al salir; ya saliendo, no cuenta.
  useCuentaPausable(AVISO_DURA_MS, encima || saliendo, () => {
    if (prefersReducedMotion()) onClose();
    else setSaliendo(true);
  });

  return (
    <div
      data-aviso
      data-saliendo={saliendo || undefined}
      onPointerEnter={() => setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      onAnimationEnd={(e) => {
        if (saliendo && e.target === e.currentTarget) onClose();
      }}
      className={cn(
        // `.d2-av.gd-a.ge-a`: 14/20, relleno 10 × 16 (14 a la izquierda, por la palomita), radio 22, alto 44 (40 en computadora).
        'fixed top-[calc(env(safe-area-inset-top)+16px)] z-[60] flex min-h-11 w-max max-w-[calc(100%-152px)] items-center gap-2.5 rounded-[22px] bg-(--a-card) py-2.5 pr-4 pl-3.5 text-left text-sm leading-5 font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
        'min-[600px]:top-7 min-[600px]:max-w-[408px] lg:top-5 lg:min-h-10 lg:max-w-[min(560px,calc(100cqw-80px))]',
        // `.p14c-av`: el texto al centro y su sombra (0 0 0 1px de línea, 0 14px 30px -14px).
        centrado && 'text-center shadow-[0_0_0_1px_var(--a-hair),0_14px_30px_-14px_rgb(70_48_24/0.35)]',
        saliendo ? 'animate-[a-aviso-sale_0.3s_var(--a-ease)_both]' : 'motion-safe:animate-[a-aviso-entra_0.25s_var(--a-ease)_both]',
      )}
    >
      {/* `.gd-a>.ic`: 20 px con el trazo de 2 de `.ln .ic` (el de Lucide), arriba junto al primer renglón. */}
      <Icono aria-hidden className={cn('mt-0.5 size-5 shrink-0 self-start lg:mt-0', centrado && 'mt-0 self-center text-em')} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {aviso.celular ? (
          <>
            <span className="lg:hidden">
              <Frases texto={aviso.celular} centrado={centrado} />
            </span>
            <span className="max-lg:hidden">
              <Frases texto={aviso.texto} centrado={centrado} />
            </span>
          </>
        ) : (
          <Frases texto={aviso.texto} centrado={centrado} />
        )}
      </span>
    </div>
  );
}
