import { AButtonError, ASinInternet, type AlError } from '@/components/alumna/button-error';
import { PAGO } from '@/lib/alumna/compra-textos';
import type { Falla } from './elige-paquete';

/** Por qué no empezó la compra, junto al botón que se tocó: los mismos textos que Elige tu paquete (`TextoFalla`). */
export function FallaBoton({ falla, id, al }: { falla: Falla; id: string; al?: AlError }) {
  if (falla.tipo === 'red') return <ASinInternet id={id} al={al} />;
  return (
    <AButtonError id={id} al={al}>
      {falla.tipo === 'muchos' ? (
        <>
          <span className="block font-medium">{PAGO.muchos.fuerte}</span> <span className="block">{PAGO.muchos.resto}</span>
        </>
      ) : (
        falla.mensaje
      )}
    </AButtonError>
  );
}
