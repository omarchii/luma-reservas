import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import type { BookingRules } from '@/lib/booking/rules';
import { addDays, daysBetween } from '@/lib/booking/time';

/*
 * Los ocho filtros de Alumnas y la seña de cada alumna, con una sola definición que usan la lista, su botón, «Para
 * seguimiento» y los números del Inicio (spec del panel, parte 2, sección 4). Funciones puras: `hoy` y los días son de
 * Cancún ('YYYY-MM-DD'); los datos de cada alumna los trae `datosDeFiltros` (filtros-datos.ts) en una sola tanda.
 */

export const FILTROS = ['todas', 'sin_clases', 'vencen_pronto', 'sin_venir', 'no_han_vuelto', 'solo_muestra', 'en_pausa', 'nuevas'] as const;
export type Filtro = (typeof FILTROS)[number];
export type FiltroReal = Exclude<Filtro, 'todas'>;
export type Sena =
  | { tipo: 'solo_muestra' }
  | { tipo: 'sin_clases' }
  | { tipo: 'vence'; dias: number }
  | { tipo: 'sin_venir'; dias: number }
  | { tipo: 'en_pausa' }
  | { tipo: 'nueva' };

/** Los días de cada filtro salen de las reglas: `venceAvisoDias` (Vencen pronto), `sinVenirDias`, `renuevaDias` (No han vuelto), `nuevaDias` (Nuevas y Solo su muestra). */
export type ReglasFiltros = Pick<BookingRules, 'venceAvisoDias' | 'sinVenirDias' | 'renuevaDias' | 'nuevaDias'>;

/** Lo que hace falta saber de una alumna para sus filtros. */
export type DatosAlumna = {
  pkgs: PackageView[];
  /** El día de su alta (`student.createdAt` en día del estudio), la haya dado de alta ella o el equipo. */
  altaDia: string;
  /** El día de su última clase: una reserva `reservada` o `tomada` en una clase no cancelada que ya empezó. */
  ultimaClase: string | null;
  /** Tiene una reserva `reservada` en una clase no cancelada que todavía no empieza (la lista de espera no cuenta). */
  reservaPorVenir: boolean;
  /** El día de su clase muestra tomada más reciente, o null. */
  muestraTomada: string | null;
  /** Tiene algún paquete que no es de muestra (vendido o de cortesía, vigente o no). */
  otroPaquete: boolean;
  /** Su último paquete, si todos se le acabaron y alguno no era muestra ni suelta (4b §6); si no, o si no se leyó (`sinAcabados`), null. */
  seLeAcabo: { paquete: string; fin: string } | null;
};

/**
 * El orden de las señas: la primera que le toque. «Solo su muestra» antes que «Sin clases» (spec, sección 4). «No han
 * vuelto» no tiene seña propia (4b §6).
 */
const ORDEN_SENAS: FiltroReal[] = ['solo_muestra', 'sin_clases', 'vencen_pronto', 'sin_venir', 'en_pausa', 'nuevas'];

/** `/panel/alumnas?filtro=<clave>`: una clave que no existe abre «Todas». */
export function filtroDe(valor: string | null | undefined): Filtro {
  return (FILTROS as readonly string[]).includes(valor ?? '') ? (valor as Filtro) : 'todas';
}

const sirve = (p: PackageView) => p.classes === null || p.balance > 0;

/** El último día en que todavía tiene algo que tomar: el vencimiento más lejano de lo que le sirve, empiece hoy o después. */
export function ultimoDia(pkgs: PackageView[], hoy: string): string | null {
  const sirven = pkgs.filter((p) => p.expiresOn >= hoy && sirve(p));
  return sirven.length === 0 ? null : sirven.map((p) => p.expiresOn).sort().at(-1)!;
}

const sinClases = (pkgs: PackageView[], hoy: string) => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'nunca' || s.kind === 'terminado';
};
const enPausa = (pkgs: PackageView[], hoy: string) => pkgs.some((p) => p.pauses.some((x) => x.from <= hoy && hoy <= x.to));

/**
 * El inicio del paquete que usa hoy: el menor `startsOn` que ya llegó entre los que le sirven hoy. Un paquete que estuvo
 * en fila guarda en `startsOn` el día en que de verdad empezó: `acomodarFila` se lo reescribe mientras espera
 * (`filaFechas`, solo a los que siguen `enFila`) y deja de tocarlo al empezar.
 */
function inicioDeUso(pkgs: PackageView[], hoy: string): string | null {
  const ya = pkgs.filter((p) => p.startsOn <= hoy && hoy <= p.expiresOn && sirve(p));
  return ya.length === 0 ? null : ya.map((p) => p.startsOn).sort()[0];
}

/** El último día de su última pausa aceptada que ya terminó (las de `PackageView` ya son solo las aceptadas). */
function finDeUltimaPausa(pkgs: PackageView[], hoy: string): string | null {
  return pkgs.flatMap((p) => p.pauses.map((x) => x.to)).filter((to) => to < hoy).sort().at(-1) ?? null;
}

/** Cuántos días lleva sin venir, o null si no cuenta para «Sin venir» (sin clases, en pausa, con reserva o sin empezar). */
export function diasSinVenir(d: DatosAlumna, hoy: string): number | null {
  if (sinClases(d.pkgs, hoy) || enPausa(d.pkgs, hoy) || d.reservaPorVenir) return null;
  const inicio = inicioDeUso(d.pkgs, hoy);
  if (inicio === null) return null;
  const ref = [d.ultimaClase, inicio, finDeUltimaPausa(d.pkgs, hoy)].filter((x): x is string => x !== null).sort().at(-1)!;
  return daysBetween(ref, hoy);
}

/**
 * Si a una alumna ya se le acabó todo, su último paquete y el día en que se acabó; si no, null. Recibe todos los suyos no
 * anulados. La muestra no cuenta como paquete que tuvo; la cortesía sí. Solo con sueltas no entra, pero una suelta después
 * de su paquete sí mueve la fecha. Cuántos días tienen que pasar para «No han vuelto» lo dice `filtrosDe`.
 */
export function noHaVuelto(paquetes: { id: string; name: string; fin: string | null; muestra: boolean; suelta: boolean }[]): DatosAlumna['seLeAcabo'] {
  if (!paquetes.some((p) => !p.muestra && !p.suelta)) return null;
  let ultimo: { id: string; paquete: string; fin: string } | null = null;
  for (const { id, name, fin, muestra } of paquetes) {
    if (fin === null) return null;
    if (muestra) continue;
    if (ultimo === null || fin > ultimo.fin || (fin === ultimo.fin && id > ultimo.id)) ultimo = { id, paquete: name, fin };
  }
  return ultimo && { paquete: ultimo.paquete, fin: ultimo.fin };
}

/** En qué filtros cae (además de «todas»). No se excluyen: puede estar en varios. */
export function filtrosDe(d: DatosAlumna, hoy: string, r: ReglasFiltros): FiltroReal[] {
  const out: FiltroReal[] = [];
  const sin = sinClases(d.pkgs, hoy);
  if (sin) out.push('sin_clases');
  const ultimo = ultimoDia(d.pkgs, hoy);
  if (!sin && ultimo && daysBetween(hoy, ultimo) <= r.venceAvisoDias) out.push('vencen_pronto');
  const sv = diasSinVenir(d, hoy);
  if (sv !== null && sv >= r.sinVenirDias) out.push('sin_venir');
  if (d.seLeAcabo !== null && daysBetween(d.seLeAcabo.fin, hoy) >= r.renuevaDias) out.push('no_han_vuelto');
  if (d.muestraTomada !== null && !d.otroPaquete && daysBetween(d.muestraTomada, hoy) <= r.nuevaDias) out.push('solo_muestra');
  if (enPausa(d.pkgs, hoy)) out.push('en_pausa');
  if (d.altaDia >= addDays(hoy, -r.nuevaDias)) out.push('nuevas');
  return out;
}

/**
 * La seña de la lista y de la ficha: la primera que le toque en `ORDEN_SENAS`. Con `filtro` (la lista dentro de un filtro),
 * la de ese filtro si está en él (decidido el 2026-12-11: en «Sin venir», «Sin venir N días» aunque también venza pronto);
 * en «Todas», en «No han vuelto» (sin seña propia, 4b §6) o si no está en ese filtro, la que más urge.
 */
export function senaDe(d: DatosAlumna, hoy: string, r: ReglasFiltros, filtro: Filtro = 'todas'): Sena | null {
  const en = filtrosDe(d, hoy, r);
  const f = filtro !== 'todas' && filtro !== 'no_han_vuelto' && en.includes(filtro) ? filtro : ORDEN_SENAS.find((x) => en.includes(x));
  switch (f) {
    case 'solo_muestra':
      return { tipo: 'solo_muestra' };
    case 'sin_clases':
      return { tipo: 'sin_clases' };
    case 'vencen_pronto':
      return { tipo: 'vence', dias: daysBetween(hoy, ultimoDia(d.pkgs, hoy)!) };
    case 'sin_venir':
      return { tipo: 'sin_venir', dias: diasSinVenir(d, hoy)! };
    case 'en_pausa':
      return { tipo: 'en_pausa' };
    case 'nuevas':
      return { tipo: 'nueva' };
    default:
      return null;
  }
}

/** Cuántas hay en cada filtro. «Todas» no es la suma: una alumna puede estar en varios. */
export function contarFiltros(filtros: FiltroReal[][]): Record<Filtro, number> {
  const c = Object.fromEntries(FILTROS.map((f) => [f, 0])) as Record<Filtro, number>;
  for (const en of filtros) {
    c.todas++;
    for (const f of en) c[f]++;
  }
  return c;
}
