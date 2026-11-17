import { redirect } from 'next/navigation';
import { getCurrentMember } from '@/lib/session';
import { safeNext } from '@/lib/safe-next';
import { AuthLayout } from '@/components/auth-layout';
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
    <AuthLayout title="Entrar">
      {listo === '1' && (
        <p className="mb-6 rounded-xl bg-secondary px-4 py-3">
          Listo, tu contraseña quedó guardada. Ya puedes entrar.
        </p>
      )}
      <SignInForm next={next} />
    </AuthLayout>
  );
}
