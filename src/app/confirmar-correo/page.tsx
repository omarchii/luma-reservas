import type { Metadata } from 'next';
import { Clock } from 'lucide-react';
import Link from 'next/link';
import { AUTH_BOTON, AUTH_FORMA, AuthHeading, AuthLayout } from '@/components/auth-layout';
import { Seal } from '@/components/kit/seal';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db';
import { findEmailChange } from '@/lib/accounts/email-change';
import { auth } from '@/lib/auth';
import { resetLinkDurationText } from '@/lib/reset-link-duration';
import { ConfirmEmailForm } from './confirm-email-form';

export const metadata: Metadata = { title: 'Confirma tu correo · LÜMA Pilates' };

/** Desde el enlace del correo. Abrirla no cambia nada (algunos correos abren los enlaces solos): se confirma con el botón. */
export default async function ConfirmarCorreoPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const value = typeof token === 'string' ? token : null;
  const change = await findEmailChange(db, auth, value);
  return (
    <AuthLayout>
      {change && value ? (
        <ConfirmEmailForm token={value} firstName={change.name.trim().split(/\s+/)[0] ?? ''} email={change.email} />
      ) : (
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
            lead={`Los enlaces duran ${resetLinkDurationText()} y se usan una sola vez. Pide en el estudio que te manden otro.`}
          />
          <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
            Ir a entrar
          </Link>
        </div>
      )}
    </AuthLayout>
  );
}
