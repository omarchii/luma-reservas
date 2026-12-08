import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** twMerge con las sombras y radios propios de globals.css (@theme): sin esto los toma por colores y no los reemplaza. */
/* Ojo: shadow-lift, shadow-soft y las mezclas de varias sombras entre corchetes no se fusionan con shadow-line-ring; si se juntan, en el CSS gana el anillo. (Sin escribir aquí una clase de ejemplo: Tailwind lee este archivo y una clase con «…» rompe el CSS.) */
const twMerge = extendTailwindMerge({ extend: { theme: { shadow: ["line-ring", "card", "win", "up"], radius: ["card"] } } })

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
