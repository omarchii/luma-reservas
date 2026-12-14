/**
 * El velo detrás de las hojas y las ventanas de la alumna (`ASheet` en sheet.tsx y `AModal` en modal.tsx): el color
 * `--a-veil`, encima de la página y debajo de la hoja (z-40), y su fundido de 300 ms al abrir y al cerrar. Va en el
 * `className` de `Dialog.Backdrop`. El del panel es otro (`bg-scrim`, kit/sheet.tsx).
 */
export const VELO =
  'fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none';
