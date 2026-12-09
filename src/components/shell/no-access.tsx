import { Lock } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { buttonVariants } from '@/components/ui/button';

/**
 * La página «sin acceso» (bloque 5, `sinacc`): la misma en todo el panel, con el arco y el candado. Cada página la
 * devuelve cuando la persona no tiene el permiso. Mi perfil le cambia el texto para Gerencia (`miperfil`).
 */
export function NoAccess({
  icono = <Lock />,
  titulo = 'Esta parte no está en tu cuenta',
  texto = 'Si la necesitas para tu trabajo, pídesela a Gerencia.',
  ir = { href: '/panel', etiqueta: 'Ir a Inicio' },
}: {
  icono?: ReactNode;
  titulo?: string;
  texto?: string;
  ir?: { href: string; etiqueta: string };
}) {
  return (
    <EmptyState
      level={1}
      className="rise py-16 lg:pt-[7.5rem]"
      icon={icono}
      title={titulo}
      action={
        <Link href={ir.href} className={buttonVariants({ variant: 'outline' })}>
          {ir.etiqueta}
        </Link>
      }
    >
      <p>{texto}</p>
    </EmptyState>
  );
}
