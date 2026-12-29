import type { EnEspera } from '@/components/panel/reportes/espera';
import type { Proporcion, RenglonRenovacion, ReportePaquetes, Resultado } from '@/lib/reportes/paquetes';
import { periodoDe, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';
import { PIDE_FEBRERO } from './datos';

/*
 * Los números inventados de Paquetes en el dibujo de Reportes (`Z.PAQ`, rep-r-2.js y rep-v.js), para el muestrario y sus
 * fotos. Cada estado se llama igual que en el dibujo.
 */

/** [nombre, paquete, el día en que se le acabó, teléfono]; sin teléfono, su cuenta está desactivada. */
type Fila = [string, string, string, string?];

const A_TIEMPO: Fila[] = [
  ['Karla Sosa', '8 clases', '2027-03-09', '998 301 7782'],
  ['Mónica Vera', '12 clases', '2027-03-06', '998 412 6650'],
  ['María Fernanda de la Concepción Villanueva Domínguez', '8 clases', '2027-03-04', '998 640 5572'],
  ['Valeria Chan', '8 clases', '2027-02-24', '998 592 0078'],
  ['Camila Novelo', '12 clases', '2027-02-27', '998 339 8214'],
  ['Elena Koh', '12 clases', '2027-03-02', '998 230 9915'],
  ['Sara Marín', '12 clases', '2027-03-01', '998 118 7743'],
  ['Ana Laura Pech', '8 clases', '2027-02-26', '998 541 0372'],
  ['Jimena Cab', '8 clases', '2027-02-19', '998 663 9120'],
];
const NO_FEBRERO: Fila[] = [
  ['Sofía Herrera', '12 clases', '2027-02-03', '998 214 5530'],
  ['Daniela Uc', '12 clases', '2027-02-08', '998 278 3041'],
  ['Paola Rivero', 'Ilimitado', '2027-02-01', '998 487 3302'],
  ['Regina Canul', '8 clases', '2027-02-10', '998 733 2204'],
];
const NO_ENERO: Fila[] = [
  ['Andrea Lizama', '16 clases', '2027-01-30', '998 701 4456'],
  ['Natalia Burgos', '8 clases', '2027-01-26', '998 560 1127'],
  ['Sara Marín', '12 clases', '2027-01-22', '998 118 7743'],
  ['Fabiola Itzá', '8 clases', '2027-01-21'],
  ['Diana Poot', 'Ilimitado', '2027-01-20', '998 904 1260'],
  ['Rocío Tzuc', '12 clases', '2027-01-18', '998 367 8801'],
  ['Ana Laura Pech', '8 clases', '2027-01-15', '998 541 0372'],
  ['Jimena Cab', '8 clases', '2027-01-12', '998 663 9120'],
];
const FIN_28 = ['2028-01-11', '2028-01-06', '2028-01-02', '2027-12-29', '2027-12-27', '2027-12-20'];
const A_TIEMPO_28 = FIN_28.map((fin, i): Fila => [A_TIEMPO[i][0], A_TIEMPO[i][1], fin, A_TIEMPO[i][3]]);
const NO_DICIEMBRE_27 = NO_FEBRERO.map(([n, p, fin, t]): Fila => [n, p, fin.replace('2027-02', '2027-12'), t]);

const renglon = (resultado: Resultado) => ([nombre, paquete, fin, tel]: Fila, i: number): RenglonRenovacion => ({
  studentId: `${resultado}-${i}`,
  nombre,
  telefono: tel ? `+52${tel.replaceAll(' ', '')}` : null,
  activa: tel !== undefined,
  packageId: `${resultado}-${i}`,
  paquete,
  fin,
  resultado,
  renovadoPor: resultado === 'renovo' ? '8 clases' : null,
});

/** [sí, todavía a tiempo, no]. */
type Cuantas = [number, number, number];
const proporcion = ([si, aTiempo, no]: Cuantas): Proporcion => {
  const de = si + aTiempo + no;
  return { si, aTiempo, no, de, pct: aTiempo > 0 || de === 0 ? null : Math.round((100 * si) / de) };
};
/** Del periodo anterior solo se ve su por ciento. */
const conPct = (pct: number): Proporcion => ({ si: pct, aTiempo: 0, no: 100 - pct, de: 100, pct });

/** `antes`: con qué se comparan la renovación y las muestras. */
type Escena = { renovacion: Cuantas; muestra: Cuantas; antes?: [number, number]; no?: Fila[]; aTiempoHoy?: Fila[] };

function reporteDe({ renovacion, muestra, antes, no = [], aTiempoHoy = A_TIEMPO }: Escena): ReportePaquetes {
  return {
    renovacion: proporcion(renovacion),
    anterior: antes ? conPct(antes[0]) : null,
    // Las que renovaron también vienen: la pantalla solo enseña las que no.
    renglones: [...Array.from({ length: renovacion[0] }, (_, i): Fila => [`Renovó ${i + 1}`, '8 clases', '2027-02-01', '998 100 0000']).map(renglon('renovo')), ...no.map(renglon('no_renovo'))],
    aTiempoHoy: aTiempoHoy.map(renglon('a_tiempo')),
    muestra: proporcion(muestra),
    muestraAnterior: antes ? conPct(antes[1]) : null,
    renglonesMuestra: [],
    ultimoMes: null,
    primeraClase: '2027-01-04',
    renuevaDias: 30,
  };
}

export type EstadoDePaquetes = { hoy: string; periodo: Periodo; reporte: ReportePaquetes; espera?: EnEspera };

const mes = (dia: string): Seleccion => ({ tipo: 'mes', dia });
function estado(s: Seleccion, escena: Escena, hoy = '2027-03-12'): EstadoDePaquetes {
  const periodo = periodoDe(s, hoy);
  if (!periodo) throw new Error(`El periodo del muestrario no se entiende: ${JSON.stringify(s)}`);
  return { hoy, periodo, reporte: reporteDe(escena) };
}

/** Cada estado de Paquetes, con el nombre que tiene en el dibujo (salvo `paq-nadie`, que no está dibujado). */
export const PAQUETES: Record<string, EstadoDePaquetes> = {
  // 8 · Paquetes
  'paq-feb': estado(mes('2027-02-01'), { renovacion: [11, 3, 4], muestra: [5, 2, 2], no: NO_FEBRERO }),
  'paq-ene': estado(mes('2027-01-01'), { renovacion: [12, 0, 8], muestra: [9, 0, 5], no: NO_ENERO }),
  'paq-mes': estado(mes('2027-03-12'), { renovacion: [2, 6, 0], muestra: [1, 3, 0] }),
  'paq-mar': estado(mes('2027-03-01'), { renovacion: [16, 0, 9], muestra: [7, 0, 4], antes: [61, 56], no: [...NO_ENERO, NO_FEBRERO[0]] }, '2027-05-14'),
  'paq-vac': estado({ tipo: 'fechas', desde: '2027-03-29', hasta: '2027-04-04' }, { renovacion: [0, 0, 0], muestra: [0, 0, 0] }, '2027-04-12'),
  // La vuelta chica
  'p5-paq': estado(mes('2027-12-01'), { renovacion: [14, 5, 4], muestra: [6, 2, 3], no: NO_DICIEMBRE_27, aTiempoHoy: A_TIEMPO_28 }, '2028-01-14'),
  'p6-paq': estado({ tipo: 'fechas', desde: '2027-03-05', hasta: '2027-03-05' }, { renovacion: [0, 1, 0], muestra: [0, 0, 0] }),
  // La señal al escoger un periodo: se pidió Febrero.
  's-paq': { ...estado(mes('2027-03-12'), { renovacion: [2, 6, 0], muestra: [1, 3, 0] }), espera: PIDE_FEBRERO('tarde') },
  // Sin dibujo: hoy no hay nadie a tiempo.
  'paq-nadie': estado(mes('2027-01-01'), { renovacion: [12, 0, 8], muestra: [9, 0, 5], no: NO_ENERO, aTiempoHoy: [] }),
};
