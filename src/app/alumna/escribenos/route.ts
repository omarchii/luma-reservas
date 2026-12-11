import { redirect } from 'next/navigation';
import { db } from '@/db';
import { loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { getAlumna } from '@/lib/alumna/session';

/**
 * «Escríbenos» desde una pantalla que se abre con o sin cuenta (la 404): con la cuenta lista, a Escríbenos de su cuenta;
 * si no, al WhatsApp del estudio, que no pide entrar. Con la cuenta a medias (un paso de la primera vez, o Términos o
 * Privacidad por aceptar) también al WhatsApp: su cuenta la mandaría a ese paso y no a la ayuda. Sin WhatsApp en Datos
 * del estudio, a Entrar y de regreso ahí.
 */
export async function GET() {
  const alumna = await getAlumna();
  if (alumna && !alumna.firstTime && !alumna.textosPendientes) redirect('/cuenta/escribenos');
  const wa = (await loadStudioContact(db)).whatsapp;
  redirect(wa ? whatsappLink(wa.digits, 'Hola. ') : `/entrar?volver=${encodeURIComponent('/cuenta/escribenos')}`);
}
