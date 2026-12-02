/*
 * El empujón (lectura 1): al dejar un aviso en la bandeja, que el ciclo de envíos corra en unos segundos en vez de
 * esperar al minuto. Sin ciclo (pruebas, scripts) no hace nada. No importa nada: así src/lib/booking/core.ts lo
 * usa sin ciclos de importación. Vive en globalThis, como el reloj.
 */
const g = globalThis as unknown as { __lumaAvisosEmpujon?: () => void };

export function setDeliveryKick(fn: (() => void) | undefined): void {
  g.__lumaAvisosEmpujon = fn;
}

export function kickDelivery(): void {
  g.__lumaAvisosEmpujon?.();
}
