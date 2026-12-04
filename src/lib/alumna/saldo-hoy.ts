import { cache } from 'react';
import { db } from '@/db';
import { loadSaldo } from '@/lib/alumna/saldo';
import { loadTuPaquete, saldoCardTexto } from '@/lib/alumna/tu-paquete';

/**
 * El saldo de hoy de una alumna, leído una sola vez por petición: el armazón (la tarjeta del menú) y Tu cuenta
 * lo piden en la misma carga, y `cache` de React les da el mismo resultado.
 */
export const loadSaldoHoy = cache((studentId: string) => loadSaldo(db, studentId, new Date()));

/** El texto de la tarjeta del menú de computadora: sale de la misma vista que el boleto de Paquetes. */
export const loadSaldoCardHoy = cache(async (studentId: string) => {
  const { t, vista } = await loadTuPaquete(db, studentId, new Date());
  return saldoCardTexto(vista, t.kind === 'sin');
});
