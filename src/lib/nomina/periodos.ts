import { addDays, weekdayOf } from '@/lib/booking/time';
import type { Cada, Calendario, PeriodoN } from './tipos';

export const claveDe = (p: Pick<PeriodoN, 'desde' | 'hasta' | 'cada'>) => `${p.desde}|${p.hasta}|${p.cada}`;
/** Las claves de `nomina_cierre`. */
export type Cierres = ReadonlySet<string>;
/** Por fecha y, el mismo día, lo último que se escribió. Sin fecha va primero: es «desde el principio». */
export const porDesde = (a: { desde: string | null; orden: number }, b: { desde: string | null; orden: number }) =>
  (a.desde ?? '') < (b.desde ?? '') ? -1 : (a.desde ?? '') > (b.desde ?? '') ? 1 : a.orden - b.orden;

export function naturalDe(cada: Cada, dia: string): { desde: string; hasta: string } {
  if (cada === 'semana') {
    const desde = addDays(dia, -weekdayOf(dia));
    return { desde, hasta: addDays(desde, 6) };
  }
  const mes = dia.slice(0, 8);
  if (dia.slice(8) <= '15') return { desde: `${mes}01`, hasta: `${mes}15` };
  return { desde: `${mes}16`, hasta: addDays(`${addDays(`${mes}01`, 31).slice(0, 8)}01`, -1) };
}

/** `coachId` null: la de todas. */
export function frecuenciaEn(cal: Calendario, coachId: string | null, dia: string): Cada {
  const manda = (de: string | null) => cal.frecuencias.filter((f) => f.coachId === de && (f.desde === null || f.desde <= dia)).sort(porDesde).at(-1);
  const propia = coachId === null ? undefined : manda(coachId);
  const f = propia && propia.cada !== 'la_de_todas' ? propia : manda(null);
  if (!f || f.cada === 'la_de_todas') throw new Error('El pago a coaches no tiene la frecuencia de todas.');
  return f.cada;
}

const enOtroAno = (hoy: string, n: number) => `${Number(hoy.slice(0, 4)) + n}${hoy.slice(4)}`;
/**
 * Hasta dos años después de hoy, incluido. Es un tope técnico, no una regla de dinero: con un año mal escrito (9999) se
 * recorrerían miles de periodos. Lo revisa, antes del candado, lo que recorre hasta un día que manda la pantalla.
 */
export const antesDelTope = (dia: string, hoy: string) => dia <= enOtroAno(hoy, 2);
/** Para el día de inicio, también dos años antes (0202): desde ahí recorre cada lectura. */
export const diaCercano = (dia: string, hoy: string) => dia >= enOtroAno(hoy, -2) && antesDelTope(dia, hoy);

/** Uno tras otro desde el inicio, sin huecos: si la frecuencia cambia a medio periodo, se corta ahí. No termina: quien la usa la detiene. */
export function* periodos(cal: Calendario, coachId: string | null): Generator<PeriodoN> {
  const cambios = [...new Set(cal.frecuencias.flatMap((f) => (f.desde !== null && (f.coachId === null || f.coachId === coachId) ? [f.desde] : [])))].sort();
  for (let desde = cal.inicio; ; ) {
    const cada = frecuenciaEn(cal, coachId, desde);
    const natural = naturalDe(cada, desde);
    const corte = cambios.find((c) => c > desde && c <= natural.hasta && frecuenciaEn(cal, coachId, c) !== cada);
    const hasta = corte ? addDays(corte, -1) : natural.hasta;
    yield { desde, hasta, cada, corto: desde !== natural.desde || hasta !== natural.hasta };
    desde = addDays(hasta, 1);
  }
}
/** Hasta el que tiene ese día. Siempre trae al menos el primero. */
export function periodosHasta(cal: Calendario, coachId: string | null, dia: string): PeriodoN[] {
  const out: PeriodoN[] = [];
  for (const p of periodos(cal, coachId)) {
    out.push(p);
    if (p.hasta >= dia) break;
  }
  return out;
}
export const periodoEn = (cal: Calendario, coachId: string | null, dia: string): PeriodoN | null => (dia < cal.inicio ? null : periodosHasta(cal, coachId, dia).at(-1)!);
/** El más antiguo sin cerrar. Todo lo de antes está cerrado: se cierra en orden. */
export function primerAbierto(cal: Calendario, coachId: string | null, cierres: Cierres): PeriodoN {
  for (const p of periodos(cal, coachId)) if (!cierres.has(claveDe(p))) return p;
  throw new Error('No hay periodo abierto.');
}
/** Con algún cierre de ella, también lo de antes del inicio: una tarifa que empieza ahí ya entró en él. */
export function diaCerrado(cal: Calendario, coachId: string, cierres: Cierres, dia: string): boolean {
  const abierto = primerAbierto(cal, coachId, cierres).desde;
  return abierto > cal.inicio && dia < abierto;
}
