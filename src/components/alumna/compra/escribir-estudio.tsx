import { MessageCircle } from 'lucide-react';
import { aButton } from '@/components/alumna/button';
import { PAGO } from '@/lib/alumna/compra-textos';
import { cn } from '@/lib/utils';
import type { Falla } from './elige-paquete';

/**
 * «Escribir al estudio» de muchos intentos (`btO('Escribir al estudio', { ic: 'msg' })`; DIBUJO-o, 12): toma el lugar del botón
 * de la compra, en Pago y donde empieza una (respuesta 6). Con carga completa (`<a>`, R2). `contorno`: donde el botón que
 * sustituye es el chico de contorno («Comprar» en computadora).
 */
export function EscribirEstudio({ href, contorno = false, className, ...props }: Omit<React.ComponentProps<'a'>, 'href' | 'children'> & { href: string; contorno?: boolean }) {
  return (
    <a href={href} className={cn(contorno ? aButton({ variant: 'outline', size: 'sm', block: true }) : aButton({ block: true }), className)} {...props}>
      <MessageCircle aria-hidden strokeWidth={1.8} className="size-[18px]!" />
      {PAGO.escribir}
    </a>
  );
}

/** La liga de «Escribir al estudio» si la compra no empezó por muchos intentos; null con otra falla o sin WhatsApp: queda el botón de siempre. */
export const escribirPor = (falla: Falla | null, escribirUrl: string | null): string | null => (falla?.tipo === 'muchos' ? escribirUrl : null);
