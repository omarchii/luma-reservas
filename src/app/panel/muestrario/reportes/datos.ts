import type { EnEspera } from '@/components/panel/reportes/espera';
import { addDays } from '@/lib/booking/time';
import type { DosFechas } from '@/lib/panel/reportes/opciones-periodo';
import type { Lugar } from '@/lib/panel/reportes/rejilla';
import type { Cuenta, ReporteClases } from '@/lib/reportes/clases';
import { periodoDe, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';

/*
 * Los números inventados del dibujo de Reportes (rep-datos.js, rep-r.js y rep-v.js), para el muestrario y sus fotos. Cada
 * estado se llama igual que en el dibujo. Los de Alumnas y Paquetes van en su propio archivo, junto a este.
 */

/** Una hora: [vinieron, lugares, clases, faltaron]; null si no hubo clase. */
type Hora = [number, number, number, number] | null;

const HORAS = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'];
/** Quién da la mañana y quién la tarde de cada día. */
const TURNO = [['Mary Tere', 'José'], ['Cami', 'Andy'], ['José', 'Mary Tere'], ['Ross', 'Andy'], ['Mary Tere', 'Cami'], ['Cami', 'Cami'], ['Cami', 'Ross']];

const MARZO: Hora[][] = [
  [[10, 10, 2, 0], [9, 10, 2, 1], [6, 10, 2, 1], [8, 10, 2, 1], [10, 10, 2, 0], [7, 10, 2, 0]],
  [[9, 10, 2, 0], [8, 10, 2, 1], [5, 10, 2, 0], [9, 10, 2, 1], [10, 10, 2, 0], [6, 10, 2, 1]],
  [[10, 10, 2, 0], [8, 10, 2, 0], [6, 10, 2, 0], [8, 10, 2, 2], [9, 10, 2, 1], [6, 10, 2, 1]],
  [[9, 10, 2, 0], [7, 10, 2, 1], [4, 10, 2, 1], [9, 10, 2, 0], [10, 10, 2, 0], [7, 10, 2, 1]],
  [[9, 10, 2, 0], [8, 10, 2, 1], [5, 10, 2, 0], [4, 5, 1, 0], [3, 5, 1, 0], null],
  [[5, 5, 1, 0], [5, 5, 1, 0], [3, 5, 1, 0], null, null, null],
];
const SEMANA: Hora[][] = [
  [[5, 5, 1, 0], [5, 5, 1, 0], [3, 5, 1, 0], [4, 5, 1, 1], [5, 5, 1, 0], [3, 5, 1, 0]],
  [[4, 5, 1, 0], [4, 5, 1, 1], [2, 5, 1, 0], [5, 5, 1, 0], [5, 5, 1, 0], [3, 5, 1, 0]],
  [[5, 5, 1, 0], [4, 5, 1, 0], [3, 5, 1, 0], [4, 5, 1, 0], [4, 5, 1, 1], [3, 5, 1, 0]],
  [[5, 5, 1, 0], [3, 5, 1, 0], [2, 5, 1, 1], [4, 5, 1, 0], [5, 5, 1, 0], [4, 5, 1, 0]],
  [[4, 5, 1, 0], [4, 5, 1, 0], [3, 5, 1, 0]],
];
/** Siete días y ocho horas, por si el horario crece. */
const HORAS_GRANDE = ['07:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00'];
const GRANDE: Hora[][] = [0, 1, 2, 3, 4, 5, 6].map((i) =>
  HORAS_GRANDE.map((_, j): Hora => {
    if ((i === 6 && j > 3) || (i === 5 && j > 5)) return null;
    const n = Math.max(2, Math.min(10, [9, 10, 9, 6, 7, 9, 10, 7][j] - (i === 6 ? 3 : i === 3 ? 1 : 0) + (((i * 7 + j * 3) % 3) - 1)));
    return [n, 10, 2, (i + j) % 5 === 0 && n < 10 ? 1 : 0];
  }),
);
/** Otro periodo, a partir de marzo: cuántas clases por hora, qué tan llenas, una semilla y qué tantas faltas. */
const otro = (clases: number | ((i: number, j: number) => number), llenas: number, semilla: number, faltas: number): Hora[][] =>
  MARZO.map((dia, i) =>
    dia.map((x, j): Hora => {
      if (!x) return null;
      const n = typeof clases === 'number' ? clases : clases(i, j);
      const l = n * 5;
      const v = Math.max(1, Math.min(l, Math.round(((l * x[0]) / x[1]) * llenas + (((i * 3 + j * 5 + semilla) % 3) - 1) * 0.4)));
      return [v, l, n, Math.min(l - v, Math.round(((i * 5 + j * 3 + semilla) % 5) * faltas))];
    }),
  );
const unDia = (i: number, horas: Hora[]): Hora[][] => [0, 1, 2, 3, 4, 5].map((d) => (d === i ? horas : []));

/** Quién repite: [nombre, faltas, cancelaciones tarde]. */
type Repite = [string, number, number][];
const REPITE: Repite = [['Daniela Uc', 2, 1], ['Valeria Chan', 1, 2], ['Camila Novelo', 0, 2], ['Mónica Vera', 2, 0]];
const REPITE_FEB: Repite = [['Daniela Uc', 3, 1], ['Paola Rivero', 2, 2], ['Valeria Chan', 1, 2], ['Sara Marín', 2, 0], ['Rocío Tzuc', 0, 2], ['Mónica Vera', 2, 0], ['Elena Koh', 1, 1]];

type Escena = {
  horas: Hora[][];
  cuales?: string[];
  /** Con qué se compara: [ocupación, faltas de cada 100]. */
  antes?: [number, number];
  tarde?: number;
  sinMarcar?: number;
  canceladas?: number;
  aproximadas?: number;
  repite?: Repite;
  /** Quién más dio una hora, por «día hora»: todas, en orden de nombre. */
  entre?: Record<string, string[]>;
};

const NADA: Cuenta = { clases: 0, lugares: 0, vinieron: 0, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0 };
const mas = (t: Cuenta, c: Cuenta): Cuenta => ({ ...t, clases: t.clases + c.clases, lugares: t.lugares + c.lugares, vinieron: t.vinieron + c.vinieron, faltaron: t.faltaron + c.faltaron });

/** La escena, como la da `reporteClases`. `conFicha`: quien mira puede abrir la ficha de una alumna. */
function reporteDe(e: Escena, conFicha: boolean): ReporteClases {
  const cuales = e.cuales ?? HORAS;
  const tarde = cuales.findIndex((h) => h >= '12:00');
  const porHora = e.horas.flatMap((dia, i) =>
    dia.flatMap((x, j) => {
      if (!x) return [];
      const [vinieron, lugares, clases, faltaron] = x;
      const suya = TURNO[i][j < tarde ? 0 : 1];
      return [{ ...NADA, vinieron, lugares, clases, faltaron, diaSemana: i, hora: cuales[j], suya, coaches: e.entre?.[`${i} ${cuales[j]}`] ?? [suya] }];
    }),
  );
  const porCoach = [...new Set(porHora.flatMap((h) => h.coaches))]
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((nombre) => {
      const horas = porHora.filter((h) => h.coaches.includes(nombre));
      return { ...horas.filter((h) => h.suya === nombre).reduce<Cuenta>(mas, NADA), coachId: nombre, nombre, nombreCompleto: nombre, horas };
    });
  const [pct, faltas] = e.antes ?? [0, 0];
  return {
    total: { ...porHora.reduce<Cuenta>(mas, NADA), cancelaronTarde: e.tarde ?? 0, sinMarcar: e.sinMarcar ?? 0 },
    // Solo se ven su ocupación y sus faltas de cada 100: se arman para que den las del dibujo.
    anterior: e.antes ? { ...NADA, clases: 200, lugares: 1000, vinieron: pct * 10, faltaron: Math.round((pct * 10 * faltas) / (100 - faltas)) } : null,
    canceladasPorEstudio: e.canceladas ?? 0,
    aproximadas: e.aproximadas ?? 0,
    porHora,
    porCoach,
    quienRepite: (e.repite ?? []).map(([nombre, f, t], i) => ({ studentId: conFicha ? `muestra-${i}` : null, nombre, faltas: f, tarde: t })),
  };
}

const LUNES: Hora[][] = unDia(0, [[5, 5, 1, 0], [4, 5, 1, 1], [3, 5, 1, 0]]);
const ESTE_MES: Escena = { horas: MARZO, antes: [75, 8], tarde: 9, sinMarcar: 6, canceladas: 1, repite: REPITE, entre: { '0 19:00': ['Andy', 'José'] } };
const VACIA: Escena = { horas: [] };
const ESCENAS = {
  mes: ESTE_MES,
  semana: { horas: SEMANA, antes: [81, 4], tarde: 2 },
  febrero: { horas: otro(4, 0.95, 1, 0.62), antes: [71, 9], tarde: 21, sinMarcar: 9, canceladas: 2, repite: REPITE_FEB, entre: { '2 18:00': ['Andy', 'Cami', 'Mary Tere'] } },
  enero: { horas: otro((i) => (i >= 4 ? 5 : 4), 0.9, 2, 0.7), tarde: 26, sinMarcar: 14, canceladas: 3, aproximadas: 31, repite: REPITE_FEB.slice(1, 6) },
  dosFechas: { horas: otro(3, 0.98, 5, 0.5), antes: [72, 7], tarde: 14, sinMarcar: 3, canceladas: 1, repite: REPITE_FEB.slice(0, 3) },
  grande: { horas: GRANDE, cuales: HORAS_GRANDE, antes: [75, 8], tarde: 12, repite: REPITE },
  nuevo: { horas: otro((i, j) => (i === 3 || (i === 2 && j > 2) ? 2 : 3), 0.87, 3, 0.45), tarde: 11, sinMarcar: 8, canceladas: 1, aproximadas: 22, repite: REPITE_FEB.slice(2, 5) },
  nadieReservo: { horas: unDia(5, [[0, 5, 1, 0], [0, 5, 1, 0], [0, 5, 1, 0]]), antes: [78, 6] },
  unLunes: { horas: LUNES, antes: [80, 0], sinMarcar: 1 },
  unLunesSemana: { horas: LUNES, antes: [87, 7], sinMarcar: 1 },
  unViernes: { horas: unDia(4, [[5, 5, 1, 0], [4, 5, 1, 0], [2, 5, 1, 1], [4, 5, 1, 0], [3, 5, 1, 0]]), antes: [73, 4], tarde: 1 },
  semanaPasada: { horas: otro(1, 0.97, 8, 0.3), antes: [74, 6], tarde: 5, sinMarcar: 2, repite: REPITE_FEB.slice(4, 6) },
  hastaFuturo: { ...ESTE_MES, entre: undefined, antes: [71, 9] },
  enero28: { horas: otro((i) => (i === 5 ? 1 : 2), 1, 3, 0.4), antes: [75, 7], tarde: 8, sinMarcar: 3, repite: REPITE },
  marzo27: { horas: otro(4, 0.98, 4, 0.6), antes: [75, 8], tarde: 18, sinMarcar: 4, canceladas: 2, repite: REPITE_FEB.slice(2, 6) },
  diciembre27: { horas: otro(4, 0.97, 13, 0.6), antes: [77, 6], tarde: 27, sinMarcar: 6, canceladas: 2, repite: REPITE_FEB.slice(2, 6) },
  cruza: { horas: otro(2, 0.96, 5, 0.5), antes: [74, 8], tarde: 11, sinMarcar: 2, canceladas: 2, repite: REPITE_FEB.slice(0, 3) },
} satisfies Record<string, Escena>;

/** Los días de hoy del dibujo, y los meses con clases dadas que había cada uno. */
const [HOY, DIA_1, ENE_1, NUEVO, ENERO_28] = ['2027-03-12', '2027-03-01', '2027-01-01', '2027-01-20', '2028-01-14'];
const MESES_DE: Record<string, string[]> = {
  [ENE_1]: [],
  [NUEVO]: [],
  [ENERO_28]: Array.from({ length: 12 }, (_, i) => `2027-${String(12 - i).padStart(2, '0')}-01`),
};
export const mesesDe = (hoy: string): string[] => MESES_DE[hoy] ?? ['2027-02-01', '2027-01-01'];

export type EstadoDeClases = {
  hoy: string;
  periodo: Periodo;
  reporte: ReporteClases;
  /** La hora y la coach que ya vienen abiertas. */
  abre?: { hora?: Lugar; coach?: string };
  hoja?: { paso: 'lista' | 'meses' | 'fechas'; fechas?: DosFechas };
  /** Se pidió otro periodo y todavía no llega. */
  espera?: EnEspera;
};

const mes = (dia: string): Seleccion => ({ tipo: 'mes', dia });
const semana = (dia: string): Seleccion => ({ tipo: 'semana', dia });
const fechas = (desde: string, hasta: string): Seleccion => ({ tipo: 'fechas', desde, hasta });
function estado(s: Seleccion, escena: Escena, mas: Omit<Partial<EstadoDeClases>, 'periodo' | 'reporte'> & { sinFicha?: boolean } = {}): EstadoDeClases {
  const { hoy = HOY, sinFicha = false, ...resto } = mas;
  const periodo = periodoDe(s, hoy);
  if (!periodo) throw new Error(`El periodo del muestrario no se entiende: ${JSON.stringify(s)}`);
  return { hoy, periodo, reporte: reporteDe(escena, !sinFicha), ...resto };
}

const [ESTE, E] = [mes(HOY), ESCENAS];
/** Se pidió Febrero y todavía se ve marzo. */
export const PIDE_FEBRERO = (fase: EnEspera['fase']): EnEspera => ({ periodo: periodoDe(mes('2027-02-01'), HOY)!, fase });
/** Cada estado de Clases y de escoger el periodo, con el nombre que tiene en el dibujo. */
export const CLASES: Record<string, EstadoDeClases> = {
  // 2 · Escoger el periodo
  per: estado(ESTE, E.mes, { hoja: { paso: 'lista' } }),
  'per-fechas': estado(ESTE, E.mes, { hoja: { paso: 'fechas' } }),
  'per-fechas-ok': estado(ESTE, E.mes, { hoja: { paso: 'fechas', fechas: { desde: '2027-02-15', hasta: '2027-03-05' } } }),
  'per-largo': estado(ESTE, E.mes, { hoja: { paso: 'fechas', fechas: { desde: '2026-03-02', hasta: '2027-03-05' } } }),
  'per-sem': estado(semana(HOY), E.semana),
  'per-feb': estado(mes('2027-02-01'), E.febrero),
  'per-ene': estado(mes('2027-01-01'), E.enero),
  'per-fec': estado(fechas('2027-02-15', '2027-03-05'), E.dosFechas),
  // 3 a 6 · Clases
  clases: estado(ESTE, E.mes),
  'clases-otra': estado(ESTE, E.mes, { abre: { hora: { dia: 3, hora: '10:00' } } }),
  'clases-grande': estado(ESTE, E.grande),
  'coach-abierta': estado(ESTE, E.mes, { abre: { coach: 'Mary Tere' } }),
  // 11 · Estados
  'vac-clases': estado(fechas('2027-03-29', '2027-04-04'), VACIA, { hoy: '2027-04-12' }),
  'vac-canceladas': estado(fechas('2027-03-29', '2027-04-04'), { ...VACIA, canceladas: 12 }, { hoy: '2027-04-12' }),
  'solo-clases': estado(ESTE, E.mes, { sinFicha: true }),
  'clases-nuevo': estado(mes(NUEVO), E.nuevo, { hoy: NUEVO }),
  // La vuelta chica
  'p1-clases': estado(mes(DIA_1), VACIA, { hoy: DIA_1 }),
  'p1-canceladas': estado(mes(DIA_1), { ...VACIA, canceladas: 3 }, { hoy: DIA_1 }),
  p3: estado(fechas('2027-03-06', '2027-03-07'), E.nadieReservo),
  'p4-dos': estado(ESTE, E.mes, { abre: { hora: { dia: 0, hora: '19:00' } } }),
  'p4-tres': estado(mes('2027-02-01'), E.febrero, { abre: { hora: { dia: 2, hora: '18:00' } } }),
  'p5-lista': estado(mes(ENERO_28), E.enero28, { hoy: ENERO_28, hoja: { paso: 'lista' } }),
  'p5-meses': estado(mes(ENERO_28), E.enero28, { hoy: ENERO_28, hoja: { paso: 'meses' } }),
  'p5-otro': estado(mes('2027-03-01'), E.marzo27, { hoy: ENERO_28, hoja: { paso: 'lista' } }),
  'p5-dic': estado(mes('2027-12-01'), E.diciembre27, { hoy: ENERO_28 }),
  'p5-mes': estado(mes(ENERO_28), E.enero28, { hoy: ENERO_28 }),
  'p5-cruza': estado(fechas('2027-12-27', '2028-01-09'), E.cruza, { hoy: ENERO_28 }),
  'p5-ene1': estado(semana(ENE_1), VACIA, { hoy: ENE_1, hoja: { paso: 'lista' } }),
  'p6-mes': estado(mes(DIA_1), E.unLunes, { hoy: DIA_1 }),
  'p6-sem': estado(semana(DIA_1), E.unLunesSemana, { hoy: DIA_1 }),
  'p6-hoja': estado(ESTE, E.mes, { hoja: { paso: 'fechas', fechas: { desde: '2027-03-05', hasta: '2027-03-05' } } }),
  'p6-fec': estado(fechas('2027-03-05', '2027-03-05'), E.unViernes),
  'p7-sem': estado(semana(DIA_1), E.semanaPasada),
  'p7-lista': estado(semana(DIA_1), E.semanaPasada, { hoja: { paso: 'lista' } }),
  'p7-fut': estado(fechas(DIA_1, addDays(DIA_1, 30)), E.hastaFuturo),
  // La señal al escoger un periodo (rep-s-esc.js). «s-lento» se abre igual que «s-toca»; «s-falla» es «mal-clases».
  's-toca': estado(ESTE, E.mes, { hoja: { paso: 'lista' } }),
  's-espera': estado(ESTE, E.mes, { espera: PIDE_FEBRERO('tarde') }),
  's-fechas': estado(ESTE, E.mes, { hoja: { paso: 'fechas', fechas: { desde: '2027-02-15', hasta: '2027-03-05' } } }),
  's-tarda': estado(ESTE, E.mes, { espera: PIDE_FEBRERO('mucho') }),
  's-lento': estado(ESTE, E.mes, { hoja: { paso: 'lista' } }),
};
