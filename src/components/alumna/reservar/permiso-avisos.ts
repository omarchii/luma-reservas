import { pushKeyAction, removeDeviceAction, saveDeviceAction } from '@/app/alumna/_acciones/avisos';
import { saveAfterPermission } from '@/components/alumna/avisos/push-cliente';

/** ¿El navegador puede mandar avisos y todavía no se le preguntó? (lectura 13). */
export function puedePreguntarAvisos(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default';
}

/**
 * «Sí, avísame»: pide el permiso del navegador, con un toque y nunca al abrir (spec, sección 2). Con el permiso dado,
 * guarda este aparato para los avisos de la app (2e) sin que el botón lo espere. Si guardarlo falla, lo arregla
 * PushSync la próxima vez que abra.
 */
export async function pedirPermisoDeAvisos(): Promise<NotificationPermission | 'no-disponible'> {
  if (!('Notification' in window)) return 'no-disponible';
  let permission: NotificationPermission;
  try {
    permission = await Notification.requestPermission();
  } catch {
    return 'default';
  }
  if (permission === 'granted' && 'serviceWorker' in navigator && 'PushManager' in window) {
    // Se lanza en seguida del permiso (Safari: el service worker y la llave ya están en memoria, de PushSync) y no se
    // espera: el botón no se detiene por el servidor. Si falla (sin red, o el service worker no llegó a tiempo), PushSync
    // lo guarda la próxima vez que abra.
    void saveAfterPermission({ key: pushKeyAction, save: saveDeviceAction, remove: removeDeviceAction }).catch(() => {});
  }
  return permission;
}
