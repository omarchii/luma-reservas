import type { PortadaVistaProps } from '@/app/panel/reportes/portada-vista';
import type { Cuenta } from '@/lib/reportes/clases';
import type { Proporcion } from '@/lib/reportes/paquetes';
import { mesDe, periodoDe } from '@/lib/reportes/periodo-fechas';
import { CLASES } from './datos';

/* La portada de Reportes, con los números inventados y el día del dibujo (`Z.PORT` y `portada`, rep-r.js y rep-v.js). */

type Paquetes = Exclude<PortadaVistaProps['paquetes'], 'mal' | undefined>;

/** Solo se ve cuántas son: los renglones van vacíos. */
const grupos = (sinVenir: number, noHanVuelto: number) => ({ sinVenir: Array(sinVenir).fill(null), noHanVuelto: Array(noHanVuelto).fill(null) });
const resuelta = (si: number, de: number): Proporcion => ({ si, aTiempo: 0, no: de - si, de, pct: de === 0 ? null : Math.round((100 * si) / de) });
/** El último mes completo y, si tuvo, el por ciento del anterior. */
const completo = (dia: string, renovacion: Proporcion, antes: number | null = null): Paquetes => ({
  ultimoMes: { mes: mesDe(dia), renovacion, anterior: antes === null ? null : resuelta(antes, 100) },
  aTiempoHoy: [],
  primeraClase: '2027-01-04',
  renuevaDias: 30,
});
/** Recién abierto: todavía no hay un mes completo. */
const aTiempo = (n: number, primeraClase: string | null = '2027-01-04'): Paquetes => ({ ultimoMes: null, aTiempoHoy: Array(n).fill(null), primeraClase, renuevaDias: 30 });

const deClases = (estado: string) => ({ hoy: CLASES[estado].hoy, mes: CLASES[estado].periodo, clases: CLASES[estado].reporte });
const cuenta = (vinieron: number, lugares: number): Cuenta => ({ clases: lugares / 5, lugares, vinieron, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0 });
const [MAYO, ENE_1] = ['2027-05-14', '2027-01-01'];
const mayo = { hoy: MAYO, mes: periodoDe({ tipo: 'mes', dia: MAYO }, MAYO)!, clases: { total: cuenta(262, 320), anterior: cuenta(80, 100) }, alumnas: grupos(9, 15) };
const primerDia = { hoy: ENE_1, mes: periodoDe({ tipo: 'mes', dia: ENE_1 }, ENE_1)!, clases: { total: cuenta(0, 0), anterior: null }, alumnas: grupos(0, 0) };

const portada: PortadaVistaProps = { ...deClases('clases'), alumnas: grupos(7, 12), paquetes: completo('2027-01-01', resuelta(12, 20)) };
const nuevo: PortadaVistaProps = { ...deClases('clases-nuevo'), alumnas: grupos(2, 0), paquetes: aTiempo(3) };

/** Cada estado, con el nombre que tiene en el dibujo (los que se llaman igual que uno de Clases llevan «portada»). */
export const PORTADA: Record<string, PortadaVistaProps> = {
  portada,
  'portada-nuevo': nuevo,
  'portada-mayo': { ...mayo, paquetes: completo('2027-03-01', resuelta(16, 25), 61) },
  // Un mes cualquiera, con sus dos comparaciones: lo que miden los huesos (R3, 2026-12-30).
  'portada-comun': { ...mayo, clases: { total: cuenta(232, 295), anterior: cuenta(75, 100) }, paquetes: completo('2027-03-01', resuelta(16, 25), 61) },
  'portada-solo-clases': { ...portada, alumnas: undefined, paquetes: undefined },
  'portada-solo-alumnas': { ...portada, clases: undefined },
  // Una parte que no cargó (plan de las pantallas, T7): con la forma de `parteMal` (rep-r-3.js).
  'portada-mal-clases': { ...portada, clases: 'mal' },
  'portada-mal-alumnas': { ...portada, alumnas: 'mal' },
  'portada-mal-paquetes': { ...portada, paquetes: 'mal' },
  // La vuelta chica
  'p1-portada': { ...deClases('p1-clases'), alumnas: grupos(7, 12), paquetes: aTiempo(6) },
  'p2-cero': { ...nuevo, paquetes: aTiempo(0) },
  'p2-sin': { ...portada, paquetes: completo('2027-01-01', resuelta(0, 0)) },
  'p2-ant': { ...mayo, paquetes: completo('2027-03-01', resuelta(16, 25)) },
  'p5-portada': { ...deClases('p5-mes'), alumnas: grupos(8, 14), paquetes: completo('2027-11-01', resuelta(15, 24), 61) },
  p8: { ...primerDia, paquetes: aTiempo(4, null) },
  'p8-cero': { ...primerDia, paquetes: aTiempo(0, null) },
};
