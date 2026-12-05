import type { Metadata } from 'next';
import { CongelarVista } from '@/components/alumna/congelar/congelar-vista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadCongelar } from '@/lib/alumna/congelar';
import { requireAlumna } from '@/lib/alumna/session';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Congela tu paquete' };

/**
 * Congelar (H14), sin columna en computadora. `?paquete=<id>` elige cuál; sin él (o con uno que no es suyo ni está
 * vigente), el que está usando: el primero de `loadCongelar`, el mismo orden de Mis clases (que ya trae su saldo).
 */
export default async function CongelarPage({ searchParams }: { searchParams: Promise<{ paquete?: string | string[] }> }) {
  const alumna = await requireAlumna();
  const now = new Date();
  const [paquetes, rules, sp] = await Promise.all([loadCongelar(db, alumna.id, now), getBookingRules(db), searchParams]);
  const pedido = typeof sp.paquete === 'string' ? sp.paquete : null;
  const p = paquetes.find((x) => x.id === pedido) ?? paquetes[0] ?? null;
  return (
    <AppColumns>
      {/* `key`: al cambiar de paquete, el formulario nace limpio. */}
      <CongelarVista key={p?.id ?? 'sin'} p={p} today={studioDate(now)} pausaDiasMax={rules.pausaDiasMax} />
    </AppColumns>
  );
}
