import { redirect } from 'next/navigation';
import { db } from '@/db';
import { loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { getAlumna } from '@/lib/alumna/session';

/**
 * «Escríbenos» desde una pantalla que se abre con o sin cuenta (la 404): con sesión, a Escríbenos de su cuenta; sin
 * sesión, al WhatsApp del estudio, que no pide entrar. Sin WhatsApp en Datos del estudio, a Entrar y de regreso ahí.
 */
export async function GET() {
  if (await getAlumna()) redirect('/cuenta/escribenos');
  const wa = (await loadStudioContact(db)).whatsapp;
  redirect(wa ? whatsappLink(wa.digits, 'Hola. ') : `/entrar?volver=${encodeURIComponent('/cuenta/escribenos')}`);
}
