import type { Metadata } from 'next';
import { CongelarVista } from '@/components/alumna/congelar/congelar-vista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadCongelar } from '@/lib/alumna/congelar';
import { requireAlumna } from '@/lib/alumna/session';
import { loadPackages } from '@/lib/booking/core';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Congela tu paquete' };

/**
 * Congelar (H14), sin columna en computadora. `?paquete=<id>` elige cuál; sin él (o con uno que no es suyo ni está
 * vigente), el que está usando: el primero de `loadCongelar`, el mismo orden de Mis clases. Su saldo sale de
 * `loadPackages` (`balance`): `PaqueteCongelable` no lo trae.
 */
export default async function CongelarPage({ searchParams }: { searchParams: Promise<{ paquete?: string | string[] }> }) {
  const alumna = await requireAlumna();
  const now = new Date();
  const [paquetes, rules, pkgs, sp] = await Promise.all([loadCongelar(db, alumna.id, now), getBookingRules(db), loadPackages(db, alumna.id), searchParams]);
  const pedido = typeof sp.paquete === 'string' ? sp.paquete : null;
  const p = paquetes.find((x) => x.id === pedido) ?? paquetes[0] ?? null;
  const quedan = p ? (pkgs.find((x) => x.id === p.id)?.balance ?? 0) : 0;
  return (
    <AppColumns>
      {/* `key`: al cambiar de paquete, el formulario nace limpio. */}
      <CongelarVista key={p?.id ?? 'sin'} p={p} quedan={quedan} today={studioDate(now)} pausaDiasMax={rules.pausaDiasMax} />
    </AppColumns>
  );
}
