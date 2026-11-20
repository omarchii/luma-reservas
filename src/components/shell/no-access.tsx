import { Lock } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';

/**
 * Sección sin permiso (diseño 12, "Sin acceso"): un vacío con nicho, no un error. Dice quién la lleva
 * y deja volver a Inicio.
 */
export function NoAccess() {
  return (
    <EmptyState
      level={1}
      className="rise max-w-[520px] pt-14"
      icon={<Lock />}
      title={
        <>
          Esta parte la llevan <em className="hl">las dueñas</em>
        </>
      }
      action={
        <Link href="/panel" className={buttonVariants({ size: 'lg' })}>
          Volver al inicio
        </Link>
      }
    >
      <p className="text-[17px]">Si necesitas algo de aquí, pídeselo a cualquiera de ellas.</p>
    </EmptyState>
  );
}
