import type { Db } from '@/db';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { reporteAlumnas, type ReporteAlumnas } from './alumnas';
import { reporteClases, reporteMeses, type ReporteClases } from './clases';
import { reportePaquetes, type ReportePaquetes } from './paquetes';
import type { Periodo } from './periodo';

/*
 * La única entrada de las pantallas de Reportes (spec 4b §8): piden `reportes.ver` y, además, el permiso del dato, que
 * revisa cada reporte. Ninguna página importa un `reporteX` directo: lo comprueba `tests/reportes-puerta.test.ts`.
 */

export async function clasesDeReportes(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReporteClases> {
  puede(e, 'reportes.ver');
  return reporteClases(db, e, p, now);
}

export async function alumnasDeReportes(db: Db, e: Equipo, now: Date): Promise<ReporteAlumnas> {
  puede(e, 'reportes.ver');
  return reporteAlumnas(db, e, now);
}

export async function paquetesDeReportes(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReportePaquetes> {
  puede(e, 'reportes.ver');
  return reportePaquetes(db, e, p, now);
}

/** Los meses anteriores que ofrece la hoja del periodo de esa parte: su día 1, del más reciente al más viejo. */
export async function mesesDeReportes(db: Db, e: Equipo, parte: 'clases' | 'paquetes', now: Date): Promise<string[]> {
  puede(e, 'reportes.ver');
  return reporteMeses(db, e, parte, now);
}
