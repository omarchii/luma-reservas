import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AvisosPagina } from '@/components/alumna/avisos/avisos-pagina';
import { ElegirAvisos } from '@/components/alumna/avisos/elegir';
import { db } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { getAlumna } from '@/lib/alumna/session';
import { getPrefs } from '@/lib/avisos/preferencias';

export const metadata: Metadata = { title: 'Tus avisos' };

/**
 * Tus avisos (celular) y la página de avisos de computadora (spec 2A, sección 5), con «Qué te avisamos» en la columna
 * derecha (I2; en celular no se ve). Sin cuenta, primero Entrar y de regreso aquí, como Paquetes y la clase (se llega
 * desde un correo o un aviso del celular). Con un paso pendiente de la primera vez, lo hace el layout.
 */
export default async function AvisosPage() {
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/avisos')}`);
  const [prefs, icono] = await Promise.all([getPrefs(db, alumna.id), iconoParaServir(db)]);
  return <AvisosPagina vista="bandeja" elegir={<ElegirAvisos prefs={prefs} correo={alumna.email} icono={archivosIcono(icono).apple} />} />;
}
