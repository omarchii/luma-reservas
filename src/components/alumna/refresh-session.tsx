'use client';

import { useEffect } from 'react';
import { alumnaAuthClient } from '@/lib/alumna-auth-client';

/** Una vez por carga de la página: al moverse dentro de la app (sin recargar) no se vuelve a pedir. */
let asked = false;

/**
 * Renueva la sesión de 90 días al abrir la app. Las páginas del servidor no la renuevan (getAlumna pide
 * `disableRefresh`) porque ahí no se puede escribir la cookie: la base diría 90 días más y la cookie se vencería.
 * Esta petición pasa por /api/alumna/auth/get-session, que renueva la base y la cookie juntas (a lo más una vez al día).
 * Lo monta el armazón de la app con cuenta. Si falla (sin conexión), no se ve nada: se intenta en la siguiente carga.
 */
export function RefreshAlumnaSession() {
  useEffect(() => {
    if (asked) return;
    asked = true;
    alumnaAuthClient.getSession().catch(() => undefined);
  }, []);
  return null;
}
