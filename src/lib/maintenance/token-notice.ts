const DAY = 24 * 60 * 60_000;

/** ¿Hay que avisar hoy? Dentro de 30 días antes de vencer (o ya vencido), una vez por semana. */
export function tokenNotice(expires: Date | null, lastNotice: Date | null, now: Date): { daysLeft: number } | null {
  if (!expires) return null;
  const daysLeft = Math.floor((expires.getTime() - now.getTime()) / DAY);
  if (daysLeft > 30) return null;
  if (lastNotice && now.getTime() - lastNotice.getTime() < 7 * DAY) return null;
  return { daysLeft };
}
