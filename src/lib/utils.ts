import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** twMerge con las sombras y radios propios de globals.css (@theme): sin esto los toma por colores y no los reemplaza. */
const twMerge = extendTailwindMerge({ extend: { theme: { shadow: ["line-ring", "card", "win", "up"], radius: ["card"] } } })

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
