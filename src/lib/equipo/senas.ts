import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import { addDays, daysBetween } from '@/lib/booking/time';

/*
 * La seña de una alumna en la lista y en su ficha (D-36, 1; decisión 11): una sola, la que más urge, y los filtros de
 * arriba. Funciones puras: `hoy` y `altaDia` son días de Cancún ('YYYY-MM-DD').
 */

export const FILTROS = ['todas', 'sin_clases', 'vencen_pronto', 'en_pausa', 'nuevas'] as const;
export type Filtro = (typeof FILTROS)[number];
export type Sena = { tipo: 'sin_clases' } | { tipo: 'vence'; dias: number } | { tipo: 'en_pausa' } | { tipo: 'nueva' };

/** «Vencen pronto»: lo último que tiene vigente vence en estos días o menos. */
export const VENCE_PRONTO_DIAS = 5;
/** «Nuevas»: dadas de alta en estos días o menos. */
export const NUEVA_DIAS = 30;

/** El último día en que todavía tiene algo que tomar: el vencimiento más lejano de lo que le sirve (con clases o Ilimitado). */
export function ultimoDia(pkgs: PackageView[], hoy: string): string | null {
  const sirven = pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0));
  return sirven.length === 0 ? null : sirven.map((p) => p.expiresOn).sort().at(-1)!;
}

const sinClases = (pkgs: PackageView[], hoy: string) => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'nunca' || s.kind === 'terminado';
};
const enPausa = (pkgs: PackageView[], hoy: string) => pkgs.some((p) => p.pauses.some((x) => x.from <= hoy && hoy <= x.to));
const esNueva = (altaDia: string, hoy: string) => altaDia >= addDays(hoy, -NUEVA_DIAS);

export function senaDe(pkgs: PackageView[], hoy: string, altaDia: string): Sena | null {
  if (sinClases(pkgs, hoy)) return { tipo: 'sin_clases' };
  const ultimo = ultimoDia(pkgs, hoy);
  if (ultimo) {
    const dias = daysBetween(hoy, ultimo);
    if (dias <= VENCE_PRONTO_DIAS) return { tipo: 'vence', dias };
  }
  if (enPausa(pkgs, hoy)) return { tipo: 'en_pausa' };
  if (esNueva(altaDia, hoy)) return { tipo: 'nueva' };
  return null;
}

/** En qué filtros cae (además de «todas»). */
export function filtrosDe(pkgs: PackageView[], hoy: string, altaDia: string): Exclude<Filtro, 'todas'>[] {
  const out: Exclude<Filtro, 'todas'>[] = [];
  const sin = sinClases(pkgs, hoy);
  if (sin) out.push('sin_clases');
  const ultimo = ultimoDia(pkgs, hoy);
  if (!sin && ultimo && daysBetween(hoy, ultimo) <= VENCE_PRONTO_DIAS) out.push('vencen_pronto');
  if (enPausa(pkgs, hoy)) out.push('en_pausa');
  if (esNueva(altaDia, hoy)) out.push('nuevas');
  return out;
}
