/** Saludo según la hora en Cancún. */
export function greetingFor(date: Date): string {
  const raw = Number(
    new Intl.DateTimeFormat('es-MX', { hour: 'numeric', hour12: false, timeZone: 'America/Cancun' }).format(date),
  );
  const h = raw % 24; // algunos motores devuelven 24 a medianoche
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}
