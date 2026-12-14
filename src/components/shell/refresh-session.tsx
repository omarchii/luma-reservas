'use client';

import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';

/** Una vez por carga de la página: al moverse dentro del panel (sin recargar) no se vuelve a pedir. */
let asked = false;

/**
 * Renueva la sesión de 7 días al abrir el panel. Las páginas del servidor no la renuevan (getPanelSession pide
 * `disableRefresh`) porque ahí no se puede escribir la cookie: la base diría 7 días más y la cookie se vencería.
 * Esta petición pasa por /api/auth/get-session, que renueva la base y la cookie juntas (a lo más una vez al día).
 * Lo monta el armazón del panel. Si falla (sin conexión), no se ve nada: se intenta en la siguiente carga.
 */
export function RefreshPanelSession() {
  useEffect(() => {
    if (asked) return;
    asked = true;
    authClient.getSession().catch(() => undefined);
  }, []);
  return null;
}
