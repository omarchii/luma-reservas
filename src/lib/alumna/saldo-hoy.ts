import { cache } from 'react';
import { db } from '@/db';
import { loadSaldo } from '@/lib/alumna/saldo';

/**
 * El saldo de hoy de una alumna, leído una sola vez por petición: el armazón (la tarjeta del menú) y Tu cuenta
 * lo piden en la misma carga, y `cache` de React les da el mismo resultado.
 */
export const loadSaldoHoy = cache((studentId: string) => loadSaldo(db, studentId, new Date()));
