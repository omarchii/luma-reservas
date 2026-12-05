'use client';

import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** `n` cambia con cada aviso: si sale el mismo texto dos veces, se vuelve a animar. */
export type Aviso = { texto: string; arriba: boolean; n: number };

const ARRIBA_CEL = 'top-[calc(env(safe-area-inset-top)+14px)]';
const ABAJO_CEL = 'bottom-[calc(env(safe-area-inset-bottom)+104px)]';
/** Centrado sobre el panel: la mitad de la pantalla, más la mitad del menú (`--a-menu`, alumna.css), menos la mitad del aviso. */
const CENTRADO_PC = 'lg:right-auto lg:left-[calc(50%_+_var(--a-menu)/2_-_220px)]';

/** Dónde va, con los valores de mas-2d.css (`.d2-av`, `.d2-av.arr`) y mas-2f.css (`.ln.pc.f2-dat .d2-av.arr`). */
function lugar(arriba: boolean, centrado: boolean): string {
  if (centrado) return cn(arriba ? `${ARRIBA_CEL} lg:top-1.5` : `${ABAJO_CEL} lg:bottom-8`, CENTRADO_PC);
  return arriba ? `${ARRIBA_CEL} lg:top-6 lg:right-24 lg:left-auto` : `${ABAJO_CEL} lg:right-10 lg:bottom-8 lg:left-auto`;
}

/**
 * El aviso de «Listo» (H17 del 2d, I10 del 2f): tarjeta blanca con línea fina, palomita y ✕, sin color. Abajo (sobre
 * la barra en celular; a la derecha en computadora), salvo `arriba`. `centrado` es la cuenta en computadora (Mis datos,
 * cambiar el correo y Tu salud): arriba y al centro del panel, sin contar el menú. El contenedor está siempre puesto
 * para que el lector de pantalla diga el texto al aparecer. Lo usan el 2f y el 2d (Mis clases).
 * En celular va con el margen de la página de la app (`px-5` del armazón, 20 px), que es lo que significa `var(--l-m)`
 * en el dibujo (allí 24; la diferencia de toda la app queda anotada para el usuario).
 */
export function AvisoListo({ aviso, onClose, centrado = false }: { aviso: Aviso | null; onClose: () => void; centrado?: boolean }) {
  return (
    // `absolute` (no `contents`): fuera del flujo, así no suma un `gap` en la columna, y conserva su rol; con
    // `display: contents` algunos lectores (VoiceOver en Safari) pierden el `role="status"`. El aviso es `fixed`.
    <div role="status" className="absolute">
      {aviso ? (
        <div
          key={aviso.n}
          data-aviso={aviso.arriba ? 'arriba' : 'abajo'}
          className={cn(
            'fixed inset-x-5 z-[60] flex items-center gap-3 rounded-[20px] bg-(--a-card) py-3.5 pr-3.5 pl-[18px] text-sm leading-[1.4] font-medium text-ink shadow-[0_12px_40px_rgb(44_44_44/0.2),inset_0_0_0_1px_rgb(44_44_44/0.1)]',
            'lg:w-[440px]',
            lugar(aviso.arriba, centrado),
            aviso.arriba ? 'motion-safe:animate-[a-aviso-baja_0.5s_var(--a-ease)_both]' : 'motion-safe:animate-[a-aviso-sube_0.5s_var(--a-ease)_both]',
          )}
        >
          {/* `.d2-av>.ic`: 20 px con el trazo de 2 de `.ln .ic` (el de Lucide). */}
          <Check aria-hidden className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          <button
            type="button"
            aria-label="Cerrar el aviso"
            onClick={onClose}
            className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink shadow-[inset_0_0_0_1px_rgb(44_44_44/0.2)] outline-none after:absolute after:-inset-1 focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
