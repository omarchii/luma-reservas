/** ¿El navegador puede mandar avisos y todavía no se le preguntó? (lectura 13). */
export function puedePreguntarAvisos(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default';
}

/**
 * «Sí, avísame»: pide el permiso del navegador, con un toque y nunca al abrir (spec, sección 2).
 * **El 2e** agrega aquí guardar el aparato (`push_subscription`) cuando el permiso se da.
 */
export async function pedirPermisoDeAvisos(): Promise<NotificationPermission | 'no-disponible'> {
  if (!('Notification' in window)) return 'no-disponible';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}
