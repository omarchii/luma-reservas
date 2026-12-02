import type { DbOrTx } from '@/db';
import { loadStudioContact, type StudioContact } from '@/lib/alumna/contacto';
import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import { getLegalTexts, type LegalDocument } from '@/lib/legal/texts';

/*
 * Términos y privacidad (`/cuenta/politicas`). Abre también sin cuenta: Entrar lleva aquí («Al continuar aceptas…»),
 * antes de que haya sesión. Con cuenta, desde el menú.
 */

export type PoliticasTab = 'terminos' | 'privacidad';

/** `?ver=privacidad` abre Privacidad; cualquier otra cosa, Términos. */
export function politicasTab(ver: string | string[] | undefined): PoliticasTab {
  return ver === 'privacidad' ? 'privacidad' : 'terminos';
}

export type PoliticaDoc = LegalDocument & { /** «31 de octubre de 2026». */ actualizadoTexto: string };

export async function loadPoliticas(db: DbOrTx): Promise<{ terminos: PoliticaDoc; privacidad: PoliticaDoc; contacto: StudioContact }> {
  const [textos, contacto] = await Promise.all([getLegalTexts(db), loadStudioContact(db)]);
  // A mediodía de Cancún: el día no se corre por la zona horaria.
  const doc = (d: LegalDocument): PoliticaDoc => ({ ...d, actualizadoTexto: longDate(studioInstant(d.actualizado, '12:00')) });
  return { terminos: doc(textos.terminos), privacidad: doc(textos.privacidad), contacto };
}
