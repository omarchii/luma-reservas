'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AUTH_BOTON, AUTH_FORMA, AuthHeading } from '@/components/auth-layout';
import { Notice } from '@/components/kit/notice';
import { Seal } from '@/components/kit/seal';
import { Button, buttonVariants } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { confirmEmailAction } from './actions';

export function ConfirmEmailForm({ token, firstName, email }: { token: string; firstName: string; email: string }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Al confirmar, el botón que tenía el foco desaparece: el foco pasa al título «Listo».
  useEffect(() => {
    if (done) document.getElementById('t-listo')?.focus();
  }, [done]);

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
      <div className={AUTH_FORMA}>
        <Seal className="self-center">
          <Check />
        </Seal>
        <AuthHeading centered title="Listo," highlight={firstName} id="t-listo" focusable lead={`Desde hoy entras con ${email}. Tu contraseña es la misma.`} />
        <Link href="/entrar" className={buttonVariants({ className: AUTH_BOTON })}>
          Entrar
        </Link>
      </div>
    );
  }
  return (
    <div className={AUTH_FORMA}>
      <AuthHeading title="Confirma tu" highlight="correo" id="t-confirmar" lead={`${firstName}, vas a entrar al panel con ${email}. Tu contraseña sigue igual.`} />
      {/* La región está desde el principio para que el lector anuncie el error al aparecer. */}
      <div role="alert" className="empty:sr-only">
        {error && <Notice tone="err">{error}</Notice>}
      </div>
      <Button className={AUTH_BOTON} onClick={() => void confirm()} loading={busy}>
        Confirmar mi correo
      </Button>
    </div>
  );
}
