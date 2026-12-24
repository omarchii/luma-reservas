'use client';

import type { Plan } from '@/lib/alumna/precios';
import { PaquetesElige } from './elige';
import { PedirWhatsApp } from './pedir-whatsapp';

/**
 * Computadora: la ficha del paquete que tocó abre marcada y, bajo el precio, «Pedirlo por WhatsApp» del que esté marcado, también
 * si ella toca otra. `pedir`: a dónde lleva cada paquete (`pedirPaquetes`); el que no está (la muestra), sin botón.
 */
export function PaquetesEligeSenalado({ plans, abre, pedir }: { plans: Plan[]; abre: string; pedir: Record<string, string> }) {
  return <PaquetesElige plans={plans} abre={abre} comprar={(p) => (pedir[p.id] ? <PedirWhatsApp href={pedir[p.id]} nombre={p.name} boton /> : null)} />;
}
