import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * El ancho de una página del panel (crítica 1, F4; spec §7; `.c1a-m-t1280 .d-pg`, c1-a.css:20): tope de 1280 al centro. Con
 * los 40 de `<main>` en computadora (shell.tsx), el relleno de cada lado queda en `max(40px, (100% - 1280px) / 2)`, igual que
 * Ajustes antes. Con `ConLado` adentro, su rejilla se come los 40 de la derecha: las dos columnas juntas topan en 1360 con sus
 * rellenos (`.d-pg.d-con`, c1-a.css:24). La usan Inicio, Clases (día y semana), Alumnas, Mi perfil, Cuentas y Ajustes; Cuenta
 * se queda en 960 (un formulario) y Avisos, en su ancho. Se puede pintar en el servidor.
 */
export function AnchoPagina({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('mx-auto w-full max-w-[1280px]', className)} />;
}
