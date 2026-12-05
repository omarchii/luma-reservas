import type { DbOrTx } from '@/db';
import { loadPackages } from '@/lib/booking/core';
import { esperaEnFila, type PackageView } from '@/lib/booking/decide';
import { dayMonth, studioDate } from '@/lib/booking/time';

/*
 * El saldo de la alumna (lectura 15 del plan del 2c): la tarjeta blanca del menú de computadora y el pase de Tu cuenta.
 * Solo lee. Los paquetes y su saldo salen de `loadPackages` (2a), y se lee con las convenciones del 2a:
 * - vencido es `expiresOn < hoy` (como `freezeProblem` y `dueExpiryNotices`); el día que vence todavía cuenta;
 * - Ilimitado es `classes === null` (`PackageView`);
 * - un paquete en fila (regla 1) suma sus clases, pero un Ilimitado en fila (`esperaEnFila`) todavía no es «Ilimitado»;
 * - una pausa no quita clases: alarga `expiresOn` al aceptarse (`freeze.ts`), así que aquí no se mira.
 */

/** Lo que le queda (lectura 15). `vence` es un día de Cancún: "2026-12-30". */
export type Saldo =
  | { kind: 'nunca' }
  | { kind: 'terminado' }
  | { kind: 'clases'; quedan: number; /** Clases del paquete, si es uno solo. */ de: number | null; vence: string }
  | { kind: 'ilimitado'; vence: string };

/** Los paquetes de clases vigentes hoy que todavía tienen clases, del que vence primero al último. */
function paquetesConClases(pkgs: PackageView[], today: string): PackageView[] {
  return pkgs.filter((p) => p.classes !== null && p.expiresOn >= today && p.balance > 0).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
}

/** Cuántas clases le quedan hoy: la suma de sus paquetes de clases vigentes (el número del saldo). */
export function clasesQuedan(pkgs: PackageView[], today: string): number {
  return paquetesConClases(pkgs, today).reduce((sum, p) => sum + p.balance, 0);
}

/** El saldo de hoy, a partir de sus paquetes con su saldo ya sumado. */
export function saldoResumen(pkgs: PackageView[], today: string): Saldo {
  if (pkgs.length === 0) return { kind: 'nunca' };
  // Un Ilimitado que espera en fila todavía no corre: manda el paquete que está usando (regla 1). Con `esperaEnFila`,
  // como el boleto y el menú: si el de adelante empieza otro día y ya no tiene clases, el Ilimitado ya no espera (el
  // caso raro, 2026-12-05) y Tu cuenta no dice «Se terminó» mientras el menú dice «∞».
  const ilimitado = pkgs.filter((p) => p.classes === null && p.expiresOn >= today && !esperaEnFila(p, pkgs, today)).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
  if (ilimitado) return { kind: 'ilimitado', vence: ilimitado.expiresOn };
  const con = paquetesConClases(pkgs, today);
  if (con.length === 0) return { kind: 'terminado' };
  return { kind: 'clases', quedan: clasesQuedan(pkgs, today), de: con.length === 1 ? con[0].classes : null, vence: con[0].expiresOn };
}

export type SaldoTexto = { big: number | '∞'; title: string; sub: string; /** Sin paquete: el lector de pantalla no dice el 0. */ sinNumero?: true };

/** Cómo se dice en la tarjeta: el número grande, «clases te quedan» y «de 8 · vence 30 dic» (`saldoLadoPc` del diseño). */
export function saldoTexto(s: Saldo): SaldoTexto {
  switch (s.kind) {
    case 'clases':
      return { big: s.quedan, title: s.quedan === 1 ? 'clase te queda' : 'clases te quedan', sub: `${s.de ? `de ${s.de} · ` : ''}vence ${dayMonth(s.vence)}` };
    case 'ilimitado':
      return { big: '∞', title: 'Ilimitado', sub: `vence ${dayMonth(s.vence)}` };
    case 'terminado':
      return { big: 0, title: 'clases te quedan', sub: 'Se terminó' };
    default:
      return { big: 0, title: 'Aún sin paquete', sub: 'Elige el tuyo', sinNumero: true };
  }
}

export async function loadSaldo(db: DbOrTx, studentId: string, now: Date): Promise<Saldo> {
  return saldoResumen(await loadPackages(db, studentId), studioDate(now));
}

/** Las fichas que se dibujan como mucho: más de eso se vuelve «+N». */
export const FICHAS_MAX = 16;

export type Fichas = { total: number; llenas: number; mas: number };

/**
 * Las fichas de «Tu paquete»: una por clase. Con un solo paquete, las de sus clases con las que quedan llenas;
 * con varios, tantas como clases quedan, todas llenas. Ilimitado y sin clases no llevan fichas.
 */
export function saldoFichas(s: Saldo): Fichas | null {
  if (s.kind !== 'clases') return null;
  // Si le quedan más que las de su paquete (un abono a mano), cuentan las que le quedan: nunca hay más llenas que fichas.
  const n = s.de === null ? s.quedan : Math.max(s.de, s.quedan);
  return { total: Math.min(n, FICHAS_MAX), llenas: Math.min(s.quedan, FICHAS_MAX), mas: Math.max(0, n - FICHAS_MAX) };
}
