"use client"

import { Toaster as Sonner } from "sonner"
import { pauseUndoToasts, resumeUndoToasts } from "@/components/kit/undo-toast"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/**
 * Avisos P3: superficie de carbón con texto marfil; "Deshacer" en marfil subrayado.
 * Éxito y error (classNames, no richColors) usan los tonos suaves de la marca. Contrastes: marfil/carbón ~12:1,
 * ok sobre ok-soft ~6:1, err-ink sobre err-soft ~8:1.
 */
// Sin props a propósito: la configuración vive aquí para que todas las pantallas muestren los mismos avisos.
const Toaster = () => {
  return (
    // El foco dentro de un aviso con Deshacer pausa su tiempo (el cursor ya lo pausa sonner).
    <div
      onFocusCapture={pauseUndoToasts}
      onBlurCapture={(e) => {
        const box = e.currentTarget
        if (box.contains(e.relatedTarget as Node | null)) return
        // Un blur sin destino (relatedTarget nulo) puede ser solo un cambio entre botones: se revisa al siguiente turno.
        setTimeout(() => {
          if (!box.contains(document.activeElement)) resumeUndoToasts()
        }, 0)
      }}
    >
      <Sonner
        theme="light"
        position="bottom-right"
        className="toaster group"
        containerAriaLabel="Avisos"
        // Arriba de la barra del celular y de la tarjeta de Publicar (--bottom-h y --float-h, globals.css).
        // También de 600 a 1023 px, donde sonner ya usa el margen de computadora pero la barra sigue ahí.
        // En computadora, también arriba de la barra de guardar mientras se ve (--savebar-h, kit/save-bar.tsx).
        offset={{ bottom: "calc(var(--bottom-h, 0px) + var(--float-h, 0px) + var(--savebar-h, 0px) + var(--sticky-h, 0px) + 24px)" }}
        mobileOffset={{ bottom: "calc(var(--bottom-h, 0px) + var(--float-h, 0px) + var(--savebar-h, 0px) + var(--sticky-h, 0px) + 1.125rem)" }}
        icons={{
          success: <CircleCheckIcon className="size-5" />,
          info: <InfoIcon className="size-5" />,
          warning: <TriangleAlertIcon className="size-5" />,
          error: <OctagonXIcon className="size-5" />,
          loading: <Loader2Icon className="size-5 animate-spin" />,
        }}
        style={
          {
            "--normal-bg": "var(--ink)",
            "--normal-text": "var(--bg)",
            "--normal-border": "transparent",
            "--border-radius": "20px",
            "--width": "min(460px, calc(100vw - 24px))",
          } as React.CSSProperties
        }
        toastOptions={{
          closeButtonAriaLabel: "Cerrar aviso",
          classNames: {
            toast: "cn-toast !min-h-14 !text-base !py-2 !pr-2 !pl-4 !shadow-[0_18px_40px_-12px_rgba(0,0,0,.55)]",
            success: "!bg-ok-soft !text-ok !border-transparent",
            info: "!bg-ink !text-background !border-transparent",
            warning: "!bg-ink !text-background !border-transparent",
            error: "!bg-err-soft !text-err-ink !border-transparent",
            actionButton:
              "!h-11 !min-h-11 !px-4 !text-base !font-medium !bg-transparent !text-[var(--bg)] !underline !underline-offset-4 hover:!bg-white/15",
            cancelButton: "!h-11 !min-h-11 !px-4 !text-base",
          },
        }}
      />
    </div>
  )
}

export { Toaster }
