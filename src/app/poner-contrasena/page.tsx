import { AuthLayout } from '@/components/auth-layout';
import { db } from '@/db';
import { auth } from '@/lib/auth';
import { findResetLinkPerson } from '@/lib/reset-link';
import { ExpiredLink } from './expired-link';
import { SetPasswordForm } from './set-password-form';

/**
 * Elegir contraseña, desde el enlace de la invitación o de "Olvidé mi contraseña". El enlace del correo pasa
 * por /api/auth/reset-password/:token, que manda aquí con ?token=… si sirve o con ?error=INVALID_TOKEN si venció.
 * Aquí se vuelve a revisar (pudo vencer después) para saludar por su nombre o decir de entrada que ya no sirve.
 */
export default async function PonerContrasenaPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const person = error ? null : await findResetLinkPerson(db, auth, token);
  return (
    <AuthLayout>
      {person && token ? (
        <SetPasswordForm token={token} firstName={person.name.trim().split(/\s+/)[0] ?? ''} email={person.email} />
      ) : (
        <ExpiredLink />
      )}
    </AuthLayout>
  );
}
