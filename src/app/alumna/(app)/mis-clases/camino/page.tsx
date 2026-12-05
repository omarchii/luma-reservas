import type { Metadata } from 'next';
import { CaminoVista } from '@/components/alumna/camino/camino-vista';
import { db } from '@/db';
import { loadCamino } from '@/lib/alumna/camino';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Tu camino' };

/** Tu camino (H11): los seis sellos, Mes a mes, Lo tuyo y La última. */
export default async function CaminoPage() {
  const alumna = await requireAlumna();
  const now = new Date();
  const camino = await loadCamino(db, alumna.id, now);
  const ids = new Set<string>();
  for (const m of camino.metas) if (m.clase) ids.add(m.clase.coachId);
  if (camino.coach) ids.add(camino.coach.id);
  if (camino.ultima) ids.add(camino.ultima.coachId);
  const coaches = await coachViews(db, [...ids]);
  return <CaminoVista camino={camino} coaches={coaches} today={studioDate(now)} />;
}
