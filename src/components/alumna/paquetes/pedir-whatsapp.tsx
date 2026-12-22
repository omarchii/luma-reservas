import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { CONTORNO_CARBON } from '@/components/alumna/compra/contorno';
import { aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/**
 * «Pedirlo por WhatsApp» (parte u del dibujo de la compra, U3; `.gu-wa`): el chat del estudio con el mensaje ya escrito o,
 * sin WhatsApp en Datos del estudio, Escríbenos (`pedirPaquetes`). En la tarjeta de celular y tableta es una liga de 44, a
 * 15 px; con `boton`, el de contorno chico de computadora, con la forma de «Comprar» (N4).
 */
export function PedirWhatsApp({ href, nombre, boton = false }: { href: string; nombre: string; boton?: boolean }) {
  const props = {
    'aria-label': `Pedir ${nombre} por WhatsApp`,
    className: boton ? cn(aButton({ variant: 'outline', size: 'sm', block: true }), CONTORNO_CARBON) : cn(aTextLink, 'text-[15px]'),
    children: <span>Pedirlo por WhatsApp</span>,
  };
  return href.startsWith('/') ? <Link href={href} {...props} /> : <a href={href} target="_blank" rel="noreferrer" {...props} />;
}
