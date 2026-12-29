import type { RenglonAlumna, ReporteAlumnas } from '@/lib/reportes/alumnas';
import type { GrupoDeReporte } from '@/app/panel/reportes/alumnas/alumnas-reporte-vista';

/* Las alumnas inventadas del dibujo de Reportes (`Z.GRU`, rep-r-2.js, y `Z.GRU28`, rep-v.js), para el muestrario y sus fotos. */

/** [nombre, desde, paquete, le quedan, teléfono]. */
type Fila = [string, string, string, number | null, string | null];

const SIN_VENIR: Fila[] = [
  ['Fernanda May', '2027-02-08', '16 clases', 9, '998 645 2290'],
  ['Mariana Ortiz', '2027-02-05', '16 clases', 11, '998 122 4471'],
  ['María Fernanda de la Concepción Villanueva Domínguez', '2027-02-03', '12 clases', 4, '998 640 5572'],
  ['Lucía Peraza', '2027-02-01', 'Ilimitado', null, '998 455 0193'],
  ['Isabel Baeza', '2027-01-29', '16 clases', 12, '998 826 5519'],
  ['Paula Méndez', '2027-01-27', '12 clases', 10, '998 175 6634'],
  ['Regina Canul', '2027-01-25', '8 clases', 6, null],
];
const NO_HAN_VUELTO: Fila[] = [
  ['Regina Canul', '2027-02-10', '8 clases', 0, '998 733 2204'],
  ['Daniela Uc', '2027-02-08', '12 clases', 0, '998 278 3041'],
  ['Sofía Herrera', '2027-02-03', '12 clases', 0, '998 214 5530'],
  ['Paola Rivero', '2027-02-01', 'Ilimitado', 0, '998 487 3302'],
  ['Andrea Lizama', '2027-01-30', '16 clases', 0, '998 701 4456'],
  ['Elena Koh', '2027-01-28', '12 clases', 0, '998 230 9915'],
  ['Natalia Burgos', '2027-01-26', '8 clases', 0, '998 560 1127'],
  ['Sara Marín', '2027-01-22', '12 clases', 0, '998 118 7743'],
  ['Diana Poot', '2027-01-20', 'Ilimitado', 0, '998 904 1260'],
  ['Rocío Tzuc', '2027-01-18', '12 clases', 0, '998 367 8801'],
  ['Ana Laura Pech', '2027-01-15', '8 clases', 0, '998 541 0372'],
  ['Jimena Cab', '2027-01-12', '8 clases', 0, '998 663 9120'],
];
const VENCEN_PRONTO: Fila[] = [
  ['Karla Sosa', '2027-03-12', '8 clases', 2, '998 301 7782'],
  ['Camila Novelo', '2027-03-13', '12 clases', 5, '998 339 8214'],
  ['Valeria Chan', '2027-03-14', '8 clases', 3, '998 592 0078'],
  ['Mónica Vera', '2027-03-16', '12 clases', 1, '998 412 6650'],
  ['Ximena Aguilar', '2027-03-17', 'Ilimitado', null, '998 207 4418'],
];

const renglones = (filas: Fila[]): RenglonAlumna[] => filas.map(([nombre, desde, paquete, leQuedan, telefono], i) => ({ studentId: `muestra-${i}`, nombre, desde, paquete, leQuedan, telefono }));
/** El 14 de enero de 2028: lo de febrero pasa a diciembre de 2027 y lo de enero, a noviembre. */
const en2028 = (filas: Fila[]): Fila[] => filas.map(([n, desde, ...x]) => [n, desde.replace('2027-02', '2027-12').replace('2027-01', '2027-11'), ...x]);
const VENCEN_2028 = VENCEN_PRONTO.map(([n, , ...x], i): Fila => [n, ['2028-01-14', '2028-01-15', '2028-01-16', '2028-01-18', '2028-01-19'][i], ...x]);
const reporte = (sinVenir: Fila[], noHanVuelto: Fila[], vencenPronto: Fila[]): ReporteAlumnas => ({
  sinVenir: renglones(sinVenir),
  noHanVuelto: renglones(noHanVuelto),
  vencenPronto: renglones(vencenPronto),
  dias: { venceAvisoDias: 5, sinVenirDias: 30, renuevaDias: 30 },
});

const [HOY, DE_HOY] = ['2027-03-12', reporte(SIN_VENIR, NO_HAN_VUELTO, VENCEN_PRONTO)];
const [ENERO_28, DE_2028] = ['2028-01-14', reporte(en2028(SIN_VENIR), en2028(NO_HAN_VUELTO), VENCEN_2028)];

export type EstadoDeAlumnas = { hoy: string; reporte: ReporteAlumnas; inicial?: GrupoDeReporte };
/** Cada estado de Alumnas, con el nombre que tiene en el dibujo. `p5-alumnas-nv`: su otro grupo, con las fechas del año pasado. */
export const ALUMNAS: Record<string, EstadoDeAlumnas> = {
  alumnas: { hoy: HOY, reporte: DE_HOY },
  'alumnas-nv': { hoy: HOY, reporte: DE_HOY, inicial: 'no_han_vuelto' },
  'alumnas-vp': { hoy: HOY, reporte: DE_HOY, inicial: 'vencen_pronto' },
  'alumnas-nadie': { hoy: HOY, reporte: reporte([], [], []) },
  'p5-alumnas': { hoy: ENERO_28, reporte: DE_2028 },
  'p5-alumnas-nv': { hoy: ENERO_28, reporte: DE_2028, inicial: 'no_han_vuelto' },
};
