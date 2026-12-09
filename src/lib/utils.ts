import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * ¿Es una mezcla de sombras entre corchetes (`shadow-[var(--shadow),0_0_0_1px_var(--line)]`)? tailwind-merge toma por
 * color de sombra lo que empieza con `var(`. Una coma afuera de los paréntesis separa sombras; la de `rgba()`, no.
 */
export function esMezclaDeSombras(valor: string): boolean {
  if (!valor.startsWith("[") || !valor.endsWith("]")) return false
  let hondo = 0
  for (const c of valor.slice(1, -1)) {
    if (c === "(") hondo++
    else if (c === ")") hondo--
    else if (c === "," && hondo === 0) return true
  }
  return false
}

/** twMerge con las sombras y radios propios de globals.css (@theme) y las mezclas de sombras: sin esto los toma por colores y no los reemplaza. */
const twMerge = extendTailwindMerge({
  extend: { theme: { shadow: ["line-ring", "card", "win", "up", "soft", "lift", esMezclaDeSombras], radius: ["card"] } },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
