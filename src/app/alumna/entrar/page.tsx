import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Vitrina } from '@/components/alumna/vitrina';
import { db } from '@/db';
import { googleEnabled } from '@/lib/alumna-auth';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { splitName } from '@/lib/alumna/profile';
import { safeReturn } from '@/lib/alumna/safe-return';
import { getAlumna } from '@/lib/alumna/session';
import { getLegalTexts } from '@/lib/legal/texts';
import { EntrarFlow } from './entrar-flow';

export const metadata: Metadata = { title: 'Entrar' };

type Search = { volver?: string | string[]; error?: string | string[] };

export default async function EntrarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { volver, error } = await searchParams;
  const next = safeReturn(volver);
  const alumna = await getAlumna();
  // Ya terminó la primera vez: no tiene que volver a entrar.
  if (alumna && !alumna.firstTime) redirect(next);

  // Con Google el nombre llega completo en `name`: se reparte para que lo corrija.
  const start = alumna?.firstTime
    ? { step: alumna.firstTime, account: { email: alumna.email, ...(alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name)) } }
    : null;

  return (
    <EntrarFlow
      next={next}
      google={googleEnabled()}
      inApp={inAppBrowser((await headers()).get('user-agent') ?? '')}
      // Better Auth regresa con ?error=… (unable_to_create_user, unable_to_create_session…) a nuestro errorCallbackURL.
      googleFailed={googleEnabled() && !!error}
      start={start}
      consentText={(await getLegalTexts(db)).permisoSalud.texto}
      backdrop={
        <Vitrina>
          {/* El 2c pone aquí el horario de la semana y los precios. */}
          <h2 className="sr-only">Horario</h2>
        </Vitrina>
      }
    />
  );
}
