import { Info, type LucideIcon } from 'lucide-react';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import { cn } from '@/lib/utils';
import { AFieldError } from './field';

/**
 * Cómo se acomoda el aviso (mas-2e.css y mas-2d.css):
 * - `ancho` (el de siempre, `.e2-err`): a todo el ancho y a la izquierda, con el texto pegado al ícono.
 * - `centro` (las hojas que preguntan, `.d2-ca .pie .e2-err`: quitar la pausa, cancelar, borrar la salud): el ícono y el
 *   texto juntos al centro; el texto, a la izquierda y 32 px más angosto que el pie.
 * - `centro-texto` (Conócete, `.gh-con .pie .e2-err`): al centro y el texto también al centro, 28 px más angosto.
 */
export type AlError = 'ancho' | 'centro' | 'centro-texto';

const AL: Record<AlError, { p: string; texto: string }> = {
  ancho: { p: '', texto: 'flex-1' },
  centro: { p: 'justify-center', texto: 'flex-none max-w-[calc(100%-32px)]' },
  'centro-texto': { p: 'justify-center text-center', texto: 'flex-none max-w-[calc(100%-28px)]' },
};

/**
 * El aviso del botón que falló (`.campo-m.e2-err` del diseño): un renglón junto al botón, con ícono y letra en tierra, sin
 * líneas ni caja. El botón lo apunta con `aria-describedby={id}` y se marca con `failed`.
 *
 * H15 (2026-12-04): 16 px arriba y abajo. Sus padres son `flex flex-col gap-2` y en flex el margen se suma al gap:
 * 8 del gap + 8 de `my-2`. La prueba `tests/e2e/errores.alumna.ts` mide la distancia de verdad.
 * Mide todo el ancho (`.e2-err{width:100%}`), también en un pie que centra; en una rejilla con márgenes, `w-auto`.
 */
export function AButtonError({ id, icon, al = 'ancho', className, children }: { id: string; icon?: LucideIcon; al?: AlError; className?: string; children: React.ReactNode }) {
  return (
    <AFieldError id={id} icon={icon} className={cn('my-2 w-full', AL[al].p, className)} textClassName={AL[al].texto}>
      {children}
    </AFieldError>
  );
}

/**
 * El aviso de «sin internet» de un botón: ya trae el texto y el círculo con «i», el ícono de todos los errores del dibujo
 * (`errE`). Entrar pasa el wifi tachado de su dibujo (2b).
 */
export function ASinInternet({ id, icon = Info, al, className }: { id: string; icon?: LucideIcon; al?: AlError; className?: string }) {
  return (
    <AButtonError id={id} icon={icon} al={al} className={className}>
      {ALUMNA_NETWORK_ERROR}
    </AButtonError>
  );
}
