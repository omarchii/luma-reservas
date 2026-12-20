/* Lo puro del lugar apartado (spec 3b §5). Sin base: lo usan `src/lib/compra/lugar.ts`, los relojes y las pantallas. */

const MIN = 60_000;

/**
 * Spec 3b §5.3: el menor entre el primer `createdAt` de sus lugares en esa clase (sin los `usado`) + `minutosApartado`, y
 * el cierre de la reserva. Así cambiar de paquete, salir y volver o alternar entre dos clases no da más tiempo, y una
 * clase que está por empezar no aparta más allá de su cierre (caso 19). Si ya pasó, quien llama no aparta.
 */
export function venceLugar(input: { primerCreadoEn: Date; minutosApartado: number; cierreReserva: Date }): Date {
  return new Date(Math.min(input.primerCreadoEn.getTime() + input.minutosApartado * MIN, input.cierreReserva.getTime()));
}

/**
 * Cuánto espera un lugar en cero con el pago en proceso o sin respuesta (spec 3b §5.6). Pasado esto, el reloj de reservas
 * lo vence aunque el de pagos esté caído: nadie tiene un lugar detenido más de 13 minutos (10, 2 y 1 del reloj).
 */
export const ESPERA_LUGAR_MS = 120_000;
