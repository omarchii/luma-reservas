import { Clock } from 'lucide-react';
import Link from 'next/link';
import { AuthHeading } from '@/components/auth-layout';
import { Seal } from '@/components/kit/seal';
import { buttonVariants } from '@/components/ui/button';
import { resetLinkDurationText } from '@/lib/reset-link-duration';

/** El enlace venció o ya se usó: se dice antes de que escriba nada y se ofrece pedir otro. */
export function ExpiredLink() {
  return (
    <>
      <Seal tone="warn" className="mb-4.5">
        <Clock />
      </Seal>
      <AuthHeading
        title="Este enlace ya"
        highlight="no sirve"
        id="t-vencido"
        focusable
        lead={`Los enlaces duran ${resetLinkDurationText()} y se usan una sola vez. Pide uno nuevo y te llega en unos minutos.`}
      />
      <div className="mt-6 flex flex-col gap-4 lg:mt-6.5">
        <Link href="/olvide-mi-contrasena" className={buttonVariants({ size: 'lg', className: 'w-full' })}>
          Pedir otro enlace
        </Link>
        <Link
          href="/entrar"
          className="inline-flex min-h-11 items-center self-center px-2.5 font-medium text-em underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Volver a entrar
        </Link>
      </div>
    </>
  );
}
