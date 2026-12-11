'use client';

import { Check } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { conCorreos } from '@/components/alumna/correo-entero';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

/** `n` cambia con cada aviso: si sale el mismo texto dos veces, se vuelve a animar. */
export type Aviso = { texto: string; n: number };

/**
 * A qué altura sale en computadora: 8 px bajo el renglón del título, que termina en otro lugar según lo que la página
 * lleve arriba. `solo`: el renglón chico y el título; `migas`: con la liga a la página madre («Cuenta · Mis datos»);
 * `congelar`: la campana en su propio renglón, las migas, el título y lo que le queda al paquete.
 */
const BAJO_TITULO = { solo: 'lg:top-[122px]', migas: 'lg:top-[148px]', congelar: 'lg:top-[206px]' } as const;

/** Cuánto se queda el aviso a la vista si el cursor no está encima (caso 26 de Fable, 2026-12-05). */
export const AVISO_DURA_MS = 6000;

/**
 * El aviso de «Listo» (H17 del 2d, I10 del 2f): tarjeta blanca con línea fina y palomita, sin color y sin ✕ (la quitó el usuario el
 * 2026-12-11: hacía el aviso más alto y tapaba «Cambiar» en Mis datos). Una sola regla
 * para todas las páginas (D-60): arriba, debajo de la cabecera, para no tapar «LÜMA», la ✕, las migas ni la campana. En
 * celular, a 80 px de arriba con el margen de la página; en tableta igual, con 520 al centro; en computadora, 440 de
 * ancho bajo el renglón del título (`titulo`) y al centro de la columna de la página, sin contar el menú ni la columna
 * derecha. Ese centro es el de la columna de `AppColumns` (el contenedor mide lo que ella y lo `fixed`, sin `left` ni
 * `right`, se queda donde lo pone): si la columna derecha cambia de ancho, el aviso la sigue. Por eso va **dentro** de
 * `AppColumns`. El contenedor está siempre puesto para que el lector de pantalla diga el texto al aparecer.
 *
 * Se va solo a los 6 segundos (2026-12-05, caso 26 de Fable) y entonces llama a `onClose`. Mientras el cursor está
 * encima, la cuenta se pausa y sigue al salir (WCAG 2.2.1). Al irse, sube 16 px y se desvanece; con «reducir
 * movimiento», se quita sin animarse.
 * Un correo en el texto baja entero si cabe y solo se parte si no cabe en un renglón (`conCorreos`, caso 19): no se sale
 * de la tarjeta.
 */
export function AvisoListo({ aviso, onClose, titulo = 'solo' }: { aviso: Aviso | null; onClose: () => void; titulo?: keyof typeof BAJO_TITULO }) {
  return (
    // `absolute` (no `contents`): fuera del flujo, así no suma un `gap` en la columna, y conserva su rol; con
    // `display: contents` algunos lectores (VoiceOver en Safari) pierden el `role="status"`. El aviso es `fixed`.
    <div role="status" className="absolute inset-x-0 top-0 flex justify-center">
      {aviso ? <Tarjeta key={aviso.n} aviso={aviso} onClose={onClose} titulo={titulo} /> : null}
    </div>
  );
}

/** Una por aviso (`key` es su `n`): cada aviso nuevo empieza su cuenta de cero. */
function Tarjeta({ aviso, onClose, titulo }: { aviso: Aviso; onClose: () => void; titulo: keyof typeof BAJO_TITULO }) {
  const [encima, setEncima] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const quedan = useRef(AVISO_DURA_MS);
  const irse = useEffectEvent(() => {
    if (prefersReducedMotion()) onClose();
    else setSaliendo(true);
  });
  useEffect(() => {
    if (encima || saliendo) return;
    const desde = Date.now();
    const timer = setTimeout(() => irse(), Math.max(quedan.current, 0));
    return () => {
      clearTimeout(timer);
      quedan.current -= Date.now() - desde;
    };
  }, [encima, saliendo]);

  return (
    <div
      data-aviso
      onPointerEnter={() => setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      onAnimationEnd={(e) => {
        if (saliendo && e.target === e.currentTarget) onClose();
      }}
      className={cn(
        'fixed inset-x-5 top-[calc(env(safe-area-inset-top)+80px)] z-[60] max-lg:mx-auto max-lg:max-w-[520px] flex items-center gap-3 rounded-[20px] bg-(--a-card) py-3.5 pr-3.5 pl-[18px] text-sm leading-[1.4] font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
        'lg:inset-x-auto lg:w-[440px]',
        BAJO_TITULO[titulo],
        saliendo ? 'animate-[a-aviso-sale_0.3s_var(--a-ease)_both]' : 'motion-safe:animate-[a-aviso-entra_0.5s_var(--a-ease)_both]',
      )}
    >
      {/* `.d2-av>.ic`: 20 px con el trazo de 2 de `.ln .ic` (el de Lucide). */}
      <Check aria-hidden className="size-5 shrink-0" />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{conCorreos(aviso.texto)}</span>
    </div>
  );
}
