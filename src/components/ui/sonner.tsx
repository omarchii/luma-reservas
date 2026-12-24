"use client"

import { Toaster as Sonner } from "sonner"
import { pauseUndoToasts, resumeUndoToasts } from "@/components/kit/undo-toast"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon } from "lucide-react"
import { Aro } from "@/components/publish/spinner"

/**
 * «Listo» con «Deshacer» (b1-toast, p1-linea.css:23-27): una tarjeta blanca ARRIBA que baja al llegar (b5x-baja,
 * p5-v2.css:229-230, .25 s con la curva única), con el ícono en tierra y «Deshacer» como botón de texto. Éxito y error
 * se ven igual de tarjeta: el ícono y el texto dicen qué pasó (sin cajas de color). En celular, de orilla a orilla; en
 * computadora al centro, sin llegar al menú abierto (14.5rem), y mientras está se esconde el buscador (globals.css).
 * Medidas del bloque 11 (puntos 2 a 6; `.b1-toast` de hojas-2026-12-11\linea.css:1051-1055): texto en 400 con interlínea 1.35,
 * sin la orilla de sonner (dos renglones miden 57), palomita de 22 y trazo 1.8 sin los márgenes de sonner (el texto empieza a
 * 48 de la orilla: 16 + 22 + 10), sin palabra sola al final (`text-wrap: pretty`); en computadora mide lo que su texto, al centro,
 * con tope de 600. En tableta (600 a 1023; dibujo del 2026-12-24, 1798121430-3a78), igual, sin llegar al logo ni a la ✕ o la
 * campana. Con «Más grande» y «Deshacer» va sin palomita (globals.css).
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
        // Un solo aviso a la vez (elegido por el usuario el 2026-12-13, N2): como cada uno mide lo que su texto, el de atrás
        // asomaba más ancho por los lados. El nuevo se ve; el anterior espera escondido mientras le dure su tiempo.
        visibleToasts={1}
        // sonner pone su --width en línea: se le pasa --aviso-w, que cambia con el ancho. En computadora, la pantalla
        // menos dos menús abiertos (14.5rem cada uno) y 2rem de aire: centrado en la pantalla, nunca tapa el menú.
        // En tableta, la pantalla menos 120 por lado: 24 de orilla, 80.6 del logo y 15.4 de aire. En px y no en rem: el logo no
        // crece con la letra grande (top-bars.tsx). Desde 600 es el tope: el aviso mide lo que su texto (max-content) y se
        // centra dentro de ese ancho. A 600 exactos sonner aún aplica su regla de celular a la lista: se corrige en globals.css.
        className="toaster group [--aviso-w:min(37.5rem,calc(100vw_-_2rem))] ventana:[--aviso-w:min(37.5rem,calc(100vw_-_240px))] lg:[--aviso-w:min(37.5rem,calc(100vw_-_31rem))]"
        containerAriaLabel="Avisos"
        // Arriba: 14 en celular con 16 a los lados (p1-linea.css:23); 20 en tableta y computadora (:27).
        offset={{ top: "1.25rem" }}
        mobileOffset={{ top: "0.875rem", left: "1rem", right: "1rem" }}
        icons={{
          success: <CircleCheckIcon className="size-[1.375rem]" strokeWidth={1.8} />,
          info: <InfoIcon className="size-[1.375rem]" strokeWidth={1.8} />,
          warning: <TriangleAlertIcon className="size-[1.375rem]" strokeWidth={1.8} />,
          error: <OctagonXIcon className="size-[1.375rem]" strokeWidth={1.8} />,
          loading: <Aro />,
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
              "cn-toast !min-h-14 !gap-2.5 !border-0 !px-4 !py-2 !text-[0.9375rem] !leading-[1.35] !shadow-[0_0_0_1px_var(--line),0_14px_30px_-14px_rgba(70,48,24,.35)] [&_[data-icon]]:!text-em" +
              // La palomita: caja de 22 sin los márgenes de sonner (16 de caja y -3/4 de margen).
              // Su svg también trae un margen de sonner (--toast-svg-margin-start, -1 px): fuera.
              " [&_[data-icon]]:!m-0 [&_[data-icon]]:!size-[1.375rem] [&_[data-icon]_svg]:!m-0" +
              // El texto: sonner le pone 500 y 1.5 a [data-title] y el leading del aviso no le llega.
              " [&_[data-title]]:!font-normal [&_[data-title]]:!leading-[1.35] [&_[data-title]]:[text-wrap:pretty]" +
              // Desde 600: mide lo que su texto, con tope en el ancho de la lista (--aviso-w), al centro sin transform (sonner lo usa al bajar).
              " ventana:!inset-x-0 ventana:!mx-auto ventana:!w-max ventana:!max-w-full" +
              // Baja al llegar (b5x-baja): sonner lo trae de -100 % en 400 ms; aquí de 14 px arriba en .25 s con la curva única.
              // Sus estilos no van en capa y ganan a las utilidades: por eso el «!». Al arrastrarlo (data-swiping) sonner
              // quita la transición: no se le pisa. La transición va con motion-safe: sin él, su selector pesa más que
              // motion-reduce:!transition-none y con «Reducir movimiento» el aviso seguía bajando.
              " data-[mounted=false]:![--y:translateY(-0.875rem)] motion-safe:data-[swiping=false]:![transition:transform_.25s_var(--e-ui),opacity_.25s_var(--e-ui),height_.25s_var(--e-ui),box-shadow_.2s] motion-reduce:!transition-none" +
              // El ícono hace un pop al llegar (d-pop, p5-v2.css:251).
              " motion-safe:[&_[data-icon]]:animate-[luma-pop_.25s_.15s_var(--e-ui)_backwards]",
            success: "!bg-surface !text-ink",
            info: "!bg-surface !text-ink",
            warning: "!bg-surface !text-ink",
            error: "!bg-surface !text-em",
            actionButton:
              // «Deshacer», junto a la frase, sin relleno a los lados: en 600 y sin raya en celular y tableta (D-61); desde lg en 500,
              // también sin raya en reposo: sale al pasar el ratón, del color de la letra (bloque 11, punto 6; linea.css:1033-1034).
              "!h-11 !min-h-11 !bg-transparent !px-0 !text-[0.875rem] !font-semibold !text-ink lg:!font-medium !underline-offset-4 hover:!text-em lg:hover:!underline",
            cancelButton: "!h-11 !min-h-11 !px-4 !text-[0.875rem]",
          },
        }}
      />
    </div>
  )
}

export { Toaster }
