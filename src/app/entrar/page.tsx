import { redirect } from 'next/navigation';
import { getCurrentMember } from '@/lib/session';
import { safeNext } from '@/lib/safe-next';
import { AUTH_FORMA, AuthHeading, AuthLayout } from '@/components/auth-layout';
import { Notice } from '@/components/kit/notice';
import { SESION_CERRADA } from '@/lib/panel/volver';
import { db } from '@/db';
import { studioDate } from '@/lib/booking/time';
import { clasesDeHoy } from '@/lib/panel/hoy-en-entrar-lectura';
import { SignInForm } from './sign-in-form';
import { HoyDelEstudio } from './hoy-del-estudio';

/** La barra de horarios de la foto (computadora): si la base no contesta, Entrar sale sin ella, nunca con error. */
async function barraDeHoy() {
  const now = new Date();
  const clases = await clasesDeHoy(db, now).catch((err: unknown) => {
    console.error('[entrar] no se leyeron las clases de hoy', err);
    return null;
  });
  return clases && <HoyDelEstudio dia={studioDate(now)} clases={clases} ahora={now.getTime()} />;
}

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string | string[]; listo?: string; [SESION_CERRADA.param]?: string }>;
}) {
  const { volver, listo, [SESION_CERRADA.param]: sesion } = await searchParams;
  const next = safeNext(volver);
  if (await getCurrentMember()) redirect(next); // ya tiene sesión: no tiene que volver a entrar
  return (
    <AuthLayout enLaFoto={await barraDeHoy()}>
      <div className={AUTH_FORMA}>
        {listo === '1' && (
          <div role="status">
            <Notice tone="ok">Listo, tu contraseña quedó guardada. Ya puedes entrar.</Notice>
          </div>
        )}
        {/* Llegó porque la sesión se cerró (bloque 12, ELECCIONES-P12): el renglón toma el lugar del de siempre. */}
        <AuthHeading
          title="Entra al panel"
          id="t-entrar"
          lead={sesion === SESION_CERRADA.valor ? 'Tu sesión se cerró. Entra para seguir.' : 'Con tu correo y tu contraseña del equipo.'}
        />
        <SignInForm next={next} />
      </div>
    </AuthLayout>
  );
}
