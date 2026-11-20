import type { CSSProperties, HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Anchos de la ventana simulada que se usan en el panel y en la comparación con la web. */
export const WEB_DESKTOP = 1280;
export const WEB_PHONE = 390;

type Props = HTMLAttributes<HTMLDivElement> & {
  /**
   * Ancho de la ventana que se simula, en px. Decide qué variantes web-sm/web-md/web-lg aplican
   * (los sm:/md:/lg: de la web: 640, 768 y 1024 px). No fija el ancho del contenedor.
   */
  viewport?: number;
};

/** Nombre del grupo para lectores de pantalla: la vista previa se lee una vez, como un bloque. */
export const WEB_PREVIEW_LABEL = 'Vista previa de tu página';

/**
 * Contrato del destello, igual en los cuatro componentes:
 * - `changed`: los campos que cambiaron; esos nodos llevan la clase `flash`.
 * - `flashKey`: súbelo (p. ej. un contador) en cada guardado o edición. Es la `key` de los nodos que
 *   destellan, así que se vuelven a montar y la animación se repite aunque `changed` no cambie.
 */
export type FlashProps<F extends string = string> = { changed?: readonly F[]; flashKey?: number };

/**
 * El entorno de lumapilates.mx dentro del panel: letra base de 16 px, Outfit y Young Serif, interlineado
 * 1.5, los colores luma-* y las medidas de Tailwind en px (ver .web-scope en globals.css). Dentro, los
 * componentes usan las clases de los .astro; donde la web dice md:x, aquí va web-md:x.
 * No anidar WebScope: las variantes web-md: miran cualquier [data-web-md] de arriba, y un WebScope de
 * teléfono dentro de uno de computadora tomaría las medidas de computadora.
 * Es un grupo con nombre (role="group"): el lector de pantalla anuncia "Vista previa de tu página" una vez.
 */
export function WebScope({ viewport = WEB_DESKTOP, className, style, ...rest }: Props) {
  return (
    <div
      role="group"
      aria-label={WEB_PREVIEW_LABEL}
      {...rest}
      // --web-vw: el 1vw de la ventana simulada, para los anchos en vw de la web (w-[80vw] → w-[calc(var(--web-vw)*80)]).
      style={{ '--web-vw': `${viewport / 100}px`, ...style } as CSSProperties}
      className={cn('web-scope', className)}
      data-web-sm={viewport >= 640 ? '' : undefined}
      data-web-md={viewport >= 768 ? '' : undefined}
      data-web-lg={viewport >= 1024 ? '' : undefined}
    />
  );
}

/** "flash" si el campo está entre los que cambiaron (destello de la vista previa), si no nada. */
export function flashIf(changed: readonly string[] | undefined, field: string) {
  return changed?.includes(field) ? 'flash' : undefined;
}

/** La `key` de un nodo que puede destellar: cambia con `flashKey` solo si el campo cambió (ver FlashProps). */
export function flashKeyOf(changed: readonly string[] | undefined, field: string, flashKey = 0) {
  // Con el nombre del campo: los nodos hermanos (nombre, rol, certificación) necesitan keys distintas.
  return changed?.includes(field) ? `${field}-flash-${flashKey}` : `${field}-still`;
}

/**
 * Destello encima de una foto: la animación pinta el fondo, y el de una caja con foto no se ve.
 * Va como capa aparte, sobre la foto y sin atrapar clics.
 */
export function FlashLayer({ on, flashKey = 0 }: { on: boolean; flashKey?: number }) {
  return on ? <span key={flashKey} aria-hidden="true" className="flash pointer-events-none absolute inset-0" /> : null;
}
