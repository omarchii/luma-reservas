import { Clock } from 'lucide-react';
import Link from 'next/link';
import { AUTH_BOTON, AUTH_FORMA, AUTH_LIGA, AuthHeading } from '@/components/auth-layout';
import { Seal } from '@/components/kit/seal';
import { buttonVariants } from '@/components/ui/button';
import { resetLinkDurationText } from '@/lib/reset-link-duration';

/** El enlace venció o ya se usó: se dice antes de que escriba nada y se ofrece pedir otro. */
export function ExpiredLink() {
  return (
    <div className={AUTH_FORMA}>
      <Seal className="self-center">
        <Clock />
      </Seal>
      <AuthHeading
        centered
        title="Este enlace ya"
        highlight="no sirve"
        id="t-vencido"
        focusable
        lead={`Los enlaces duran ${resetLinkDurationText()} y se usan una sola vez. Pide uno nuevo y te llega en unos minutos.`}
      />
      <Link href="/olvide-mi-contrasena" className={buttonVariants({ className: AUTH_BOTON })}>
        Pedir otro enlace
      </Link>
      <Link href="/entrar" className={buttonVariants({ variant: 'link', className: AUTH_LIGA })}>
        Volver a entrar
      </Link>
    </div>
  );
}
