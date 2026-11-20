"use client"

import { Toaster as Sonner } from "sonner"
import { pauseUndoToasts, resumeUndoToasts } from "@/components/kit/undo-toast"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/**
 * Avisos P3: superficie de carbón con texto marfil; "Deshacer" en marfil subrayado.
 * Éxito y error usan los tonos suaves de la marca. Contrastes: marfil/carbón ~12:1,
 * ok sobre ok-soft ~6:1, err-ink sobre err-soft ~8:1.
 */
const Toaster = () => {
  return (
    // El foco dentro de un aviso con Deshacer pausa su tiempo (el cursor ya lo pausa sonner).
    <div
      onFocusCapture={pauseUndoToasts}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) resumeUndoToasts()
      }}
    >
    <Sonner
      theme="light"
      position="bottom-right"
      className="toaster group"
      containerAriaLabel="Avisos"
      // En el teléfono, arriba de la barra flotante y del área segura.
      mobileOffset={{ bottom: "calc(6rem + env(safe-area-inset-bottom))" }}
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
          "--success-bg": "var(--ok-soft)",
          "--success-text": "var(--ok)",
          "--success-border": "transparent",
          "--error-bg": "var(--err-soft)",
          "--error-text": "var(--err-ink)",
          "--error-border": "transparent",
          "--border-radius": "20px",
          "--width": "min(460px, calc(100vw - 24px))",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: "Cerrar aviso",
        classNames: {
          toast: "cn-toast !min-h-14 !text-base !shadow-lg",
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
