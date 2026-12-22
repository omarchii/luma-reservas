import type { Escribenos } from './escribenos';

/** La liga de «Escribir al estudio» de la compra: el WhatsApp del estudio con el mensaje de «Un pago o mi paquete» (D5). Sin WhatsApp, null. */
export function escribirDePago(e: Pick<Escribenos, 'topics'>): string | null {
  return e.topics.find((t) => t.id === 'paquete')?.whatsappUrl ?? null;
}
