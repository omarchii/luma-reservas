import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AvisosPagina } from '@/components/alumna/avisos/avisos-pagina';
import { ElegirAvisos } from '@/components/alumna/avisos/elegir';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { db } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { getAlumna } from '@/lib/alumna/session';
import { getPrefs } from '@/lib/avisos/preferencias';

export const metadata: Metadata = { title: 'Qué te avisamos' };

/**
 * Elegir qué me avisan (celular; `PINTA.elg2f` de mas-2f.js) y, en computadora, la misma página que /avisos (I2): la
 * bandeja al centro y esto a la derecha. Sin cuenta, primero Entrar y de regreso aquí, como /avisos (el pie de los
 * correos dice «Tu cuenta › Avisos»).
 */
export default async function ElegirAvisosPage() {
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/cuenta/avisos')}`);
  const [prefs, icono] = await Promise.all([getPrefs(db, alumna.id), iconoParaServir(db)]);
  // Solo en celular (`AvisosPagina` la esconde en computadora, donde el h1 es el de la bandeja). `gap-4`: los 26 px
  // de `.cab` a la etiqueta, como en Mis datos.
  const cabecera = (
    <div className="flex flex-col gap-4">
      <CuentaCabeza et="Avisos" titulo="Qué te avisamos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
    </div>
  );
  return <AvisosPagina vista="elegir" cabeceraElegir={cabecera} elegir={<ElegirAvisos prefs={prefs} correo={alumna.email} icono={archivosIcono(icono).apple} />} />;
}
