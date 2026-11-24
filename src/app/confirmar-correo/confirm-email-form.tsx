'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AuthHeading } from '@/components/auth-layout';
import { Notice } from '@/components/kit/notice';
import { Seal } from '@/components/kit/seal';
import { Button, buttonVariants } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { confirmEmailAction } from './actions';

export function ConfirmEmailForm({ token, firstName, email }: { token: string; firstName: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await confirmEmailAction(token);
      if (r.ok) setDone(true);
      else setError(r.message);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <>
        <Seal tone="ok" className="mb-4.5">
          <Check />
        </Seal>
        <AuthHeading title="Listo," highlight={firstName} id="t-listo" focusable lead={`Desde hoy entras con ${email}. Tu contraseña es la misma.`} />
        <Link href="/entrar" className={buttonVariants({ size: 'lg', className: 'mt-6 w-full lg:mt-6.5' })}>
          Entrar
        </Link>
      </>
    );
  }
  return (
    <>
      <AuthHeading title="Confirma tu" highlight="correo" id="t-confirmar" lead={`${firstName}, vas a entrar al panel con ${email}. Tu contraseña sigue igual.`} />
      <div className="mt-6 flex flex-col gap-4 lg:mt-6.5">
        {error && <Notice tone="err">{error}</Notice>}
        <Button size="lg" className="w-full" onClick={() => void confirm()} loading={busy}>
          Confirmar mi correo
        </Button>
      </div>
    </>
  );
}
