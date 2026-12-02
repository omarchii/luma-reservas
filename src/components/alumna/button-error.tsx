import { WifiOff, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { AFieldError } from './field';

/**
 * El aviso del botón que falló (`.falla` del diseño): un renglón justo debajo del botón, con ícono y letra en
 * tierra, sin líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 */
export function AButtonError({ id, icon, children }: { id: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon}>
      {children}
    </AFieldError>
  );
}

/** El aviso de «sin internet» de un botón: ya trae el ícono y el texto. */
export function ASinInternet({ id }: { id: string }) {
  return <AButtonError id={id} icon={WifiOff}>{ALUMNA_NETWORK_ERROR}</AButtonError>;
}
