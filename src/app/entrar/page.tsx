import { redirect } from 'next/navigation';
import { getCurrentMember } from '@/lib/session';
import { safeNext } from '@/lib/safe-next';
import { AuthHeading, AuthLayout } from '@/components/auth-layout';
import { Notice } from '@/components/kit/notice';
import { SignInForm } from './sign-in-form';

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string; listo?: string }>;
}) {
  const { volver, listo } = await searchParams;
  const next = safeNext(volver);
  if (await getCurrentMember()) redirect(next); // ya tiene sesión: no tiene que volver a entrar
  return (
    <AuthLayout>
      {listo === '1' && (
        <div role="status" className="mb-6">
          <Notice tone="ok">Listo, tu contraseña quedó guardada. Ya puedes entrar.</Notice>
        </div>
      )}
      <AuthHeading eyebrow="Panel del equipo" title="Qué gusto" highlight="verte." id="t-entrar" />
      <SignInForm next={next} />
    </AuthLayout>
  );
}
