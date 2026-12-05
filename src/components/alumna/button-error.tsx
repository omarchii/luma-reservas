import { WifiOff, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { AFieldError } from './field';

/**
 * El aviso del botón que falló (`.falla` del diseño): un renglón junto al botón, con ícono y letra en tierra, sin
 * líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 *
 * H15 (2026-12-04): 16 px arriba y abajo. Sus padres son `flex flex-col gap-2` y en flex el margen se suma al gap:
 * 8 del gap + 8 de `my-2`. La prueba `tests/e2e/errores.alumna.ts` mide la distancia de verdad.
 */
export function AButtonError({ id, icon, children }: { id: string; icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon} className="my-2">
      {children}
    </AFieldError>
  );
}

/** El aviso de «sin internet» de un botón: ya trae el ícono y el texto. */
export function ASinInternet({ id }: { id: string }) {
  return <AButtonError id={id} icon={WifiOff}>{ALUMNA_NETWORK_ERROR}</AButtonError>;
}
