'use client';

import { toast } from 'sonner';

 * «La invitación de Sofi no salió. Mándala otra vez desde su cuenta.»: lo saca Agregar persona y lo quita su
 * «Agregamos a Sofi, pero la invitación no salió. Vuelve a mandarla desde su cuenta.»: lo saca Agregar persona y lo quita su
 * cuenta en cuanto deja de ser cierto. Si se quedara, invitaría a mandarla otra vez, y eso anula el enlace que sí le llegó.
 */

const idDelAviso = (cuentaId: string) => `invitacion-${cuentaId}`;

/** Falta hacer algo: no se va solo, se cierra con su ✕ (de 44, a la derecha y sin fondo; la de sonner mide 20 y va en la esquina). */
export function avisarQueNoSalio(cuentaId: string, texto: string): void {
  toast.warning(texto, {
    id: idDelAviso(cuentaId),
    duration: Infinity,
    closeButton: true,
    classNames: {
      toast: '!pr-14',
      closeButton: '!top-1/2 !right-1.5 !left-auto !size-11 ![transform:translateY(-50%)] !border-0 !bg-transparent !text-ink hover:!text-em focus-visible:!shadow-[0_0_0_2px_var(--em)] [&>svg]:!size-5',
    },
  });
}

/** La invitación ya salió (volver a mandar, volver a invitar, otro correo) o ya no hace falta (cancelada, desactivada). Sin aviso, no hace nada. */
export function quitarAvisoDeInvitacion(cuentaId: string): void {
  toast.dismiss(idDelAviso(cuentaId));
}
