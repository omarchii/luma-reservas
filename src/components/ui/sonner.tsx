"use client"

import { Toaster as Sonner } from "sonner"
import { pauseUndoToasts, resumeUndoToasts } from "@/components/kit/undo-toast"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/**
 * «Listo» con «Deshacer» (b1-toast, p1-linea.css:23-27): una tarjeta blanca ARRIBA que baja al llegar (b5x-baja,
 * p5-v2.css:229-230, .25 s con la curva única), con el ícono en tierra y «Deshacer» como botón de texto. Éxito y error
 * se ven igual de tarjeta: el ícono y el texto dicen qué pasó (sin cajas de color). En celular, de orilla a orilla; en
 * computadora al centro, sin llegar al menú abierto (14.5rem), y mientras está se esconde el buscador (globals.css).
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
        position="top-center"
        // sonner pone su --width en línea: se le pasa --aviso-w, que cambia con el ancho. En computadora, la pantalla
        // menos dos menús abiertos (14.5rem cada uno) y 2rem de aire: centrado en la pantalla, nunca tapa el menú.
        className="toaster group [--aviso-w:min(37.5rem,calc(100vw_-_2rem))] lg:[--aviso-w:min(37.5rem,calc(100vw_-_31rem))]"
        containerAriaLabel="Avisos"
        // Arriba: 14 en celular con 16 a los lados (p1-linea.css:23); 20 en computadora (:27).
        offset={{ top: "1.25rem" }}
        mobileOffset={{ top: "0.875rem", left: "1rem", right: "1rem" }}
        icons={{
          success: <CircleCheckIcon className="size-5" />,
          info: <InfoIcon className="size-5" />,
          warning: <TriangleAlertIcon className="size-5" />,
          error: <OctagonXIcon className="size-5" />,
          loading: <Loader2Icon className="size-5 animate-spin" />,
        }}
        style={
          {
            "--normal-bg": "var(--surface)",
            "--normal-text": "var(--ink)",
            "--normal-border": "transparent",
            "--border-radius": "1.25rem",
            "--width": "var(--aviso-w)",
            // sonner le pone la letra del sistema a su lista ([data-sonner-toaster]); en línea gana y vuelve a la de la página.
            fontFamily: "inherit",
          } as React.CSSProperties
        }
        toastOptions={{
          closeButtonAriaLabel: "Cerrar aviso",
          classNames: {
            toast:
              "cn-toast !min-h-14 !gap-2.5 !px-4 !py-2 !text-[0.9375rem] !leading-[1.35] !shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)] [&_[data-icon]]:!text-em" +
              // Baja al llegar (b5x-baja): sonner lo trae de -100 % en 400 ms; aquí de 14 px arriba en .25 s con la curva única.
              // Sus estilos no van en capa y ganan a las utilidades: por eso el «!». Al arrastrarlo (data-swiping) sonner
              // quita la transición: no se le pisa. La transición va con motion-safe: sin él, su selector pesa más que
              // motion-reduce:!transition-none y con «Reducir movimiento» el aviso seguía bajando.
              " data-[mounted=false]:![--y:translateY(-0.875rem)] motion-safe:data-[swiping=false]:![transition:transform_.25s_var(--e-ui),opacity_.25s_var(--e-ui),height_.25s_var(--e-ui),box-shadow_.2s] motion-reduce:!transition-none" +
              // El ícono hace un pop al llegar (d-pop, p5-v2.css:251).
              " motion-safe:[&_[data-icon]]:animate-[luma-pop_.25s_.15s_var(--e-ui)_backwards]",
            success: "!bg-surface !text-ink !border-transparent",
            info: "!bg-surface !text-ink !border-transparent",
            warning: "!bg-surface !text-ink !border-transparent",
            error: "!bg-surface !text-em !border-transparent",
            actionButton:
              // «Deshacer», junto a la frase: en 600 y sin raya en celular y tableta (D-61).
              "!h-11 !min-h-11 !bg-transparent !px-2 !text-[0.875rem] !font-semibold !text-ink lg:!font-medium lg:!underline !decoration-(--line-2) !underline-offset-4 hover:!text-em",
            cancelButton: "!h-11 !min-h-11 !px-4 !text-[0.875rem]",
          },
        }}
      />
    </div>
  )
}

export { Toaster }
