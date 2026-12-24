import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { googleEnabled } from '@/lib/alumna-auth';
import { googleReturn } from '@/lib/alumna/auth-messages';
import { MENSAJE_NO_LLEGA, loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { splitName } from '@/lib/alumna/profile';
import { safeReturn } from '@/lib/alumna/safe-return';
import { getAlumna } from '@/lib/alumna/session';
import { getLegalTexts } from '@/lib/legal/texts';
import { VitrinaHorario } from '../(app)/vitrina-horario';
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
    ? { step: alumna.firstTime, account: { email: alumna.email, phone: alumna.phone, terminosAceptados: alumna.terminosAceptados, ...(alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name)) } }
    : null;

  const legales = await getLegalTexts(db);
  const whatsapp = (await loadStudioContact(db)).whatsapp?.digits ?? null;
  return (
    <EntrarFlow
      next={next}
      google={googleEnabled()}
      inApp={inAppBrowser((await headers()).get('user-agent') ?? '')}
      // Better Auth regresa con ?error=… a nuestro errorCallbackURL: CUENTA_DESACTIVADA si está en pausa; otro, si falló.
      googleError={googleReturn(error, googleEnabled())}
      whatsapp={whatsapp}
      waCodigo={whatsapp ? whatsappLink(whatsapp, MENSAJE_NO_LLEGA) : null}
      start={start}
      consentText={legales.permisoSalud.texto}
      termsVersion={legales.version}
      backdrop={<VitrinaHorario />}
    />
  );
}
