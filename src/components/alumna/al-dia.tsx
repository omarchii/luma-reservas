'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { hayHojaAbierta, ponerseAlDia, tocaPonerseAlDia } from '@/lib/alumna/al-dia';

/**
 * Pone al día Reservar y Mis clases al volver a la app tras un rato fuera y a la medianoche de Cancún (5a, F12; las reglas,
 * en `ponerseAlDia`). No pinta nada: solo vuelve a leer con `router.refresh()`. Lo monta el armazón de la app, con o sin
 * cuenta (el horario sin cuenta también dice «Hoy»).
 */
export function PonerseAlDia() {
  const router = useRouter();
  const pathname = usePathname();
  const toca = tocaPonerseAlDia(pathname);
  useEffect(() => {
    if (!toca) return;
    return ponerseAlDia({ leer: () => router.refresh(), doc: document, win: window, hayHojaAbierta });
  }, [toca, router]);
  return null;
}
