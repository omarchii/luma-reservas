/** El botón que lleva un aviso (P3 `.nt .btn`), según a dónde lleva. null = sin botón. */
export function notificationAction(href: string): string | null {
  if (href.startsWith('/panel/equipo/solicitudes/')) return 'Revisar';
  return null;
}
