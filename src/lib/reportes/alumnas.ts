import type { Db } from '@/db';
import { saldoResumen } from '@/lib/alumna/saldo';
import type { PackageView } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, daysBetween, studioDate } from '@/lib/booking/time';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { alumnasActivas, evaluarAlumnas } from '@/lib/equipo/filtros-datos';
import { diasSinVenir, ultimoDia } from '@/lib/equipo/senas';
import { conTope } from './lecturas';
import { leerPaquetesR, type PaqueteR } from './paquetes';

/*
 * Los tres grupos de Alumnas (spec de reportes, §6): siempre de hoy y solo con cuentas activas. «Sin venir» y «Vencen
 * pronto» son los filtros de Alumnas (`evaluarAlumnas`); aquí solo se define «No han vuelto».
 */

/**
 * `desde`: en «Sin venir», el día desde el que se cuenta (su última clase, el inicio de su paquete o el fin de su pausa);
 * en «No han vuelto», el día en que se le acabó; en «Vencen pronto», el último día en que puede venir.
 * `leQuedan`: null con el Ilimitado.
 */
export type RenglonAlumna = { studentId: string; nombre: string; telefono: string | null; desde: string; paquete: string; leQuedan: number | null };
export type ReporteAlumnas = { sinVenir: RenglonAlumna[]; noHanVuelto: RenglonAlumna[]; vencenPronto: RenglonAlumna[] };

/**
 * Si una alumna no ha vuelto, su último paquete y el día en que se acabó; si no, null. Recibe todos los suyos no anulados.
 * La muestra no cuenta como paquete que tuvo; la cortesía sí. Solo con sueltas no entra, pero una suelta después de su
 * paquete sí mueve la fecha.
 */
export function noHaVuelto(paquetes: Pick<PaqueteR, 'id' | 'name' | 'fin' | 'muestra' | 'suelta'>[], hoy: string, renuevaDias: number): { paquete: string; fin: string } | null {
  if (!paquetes.some((p) => !p.muestra && !p.suelta)) return null;
  let ultimo: { id: string; paquete: string; fin: string } | null = null;
  for (const { id, name, fin, muestra } of paquetes) {
    if (fin === null) return null;
    if (muestra) continue;
    if (ultimo === null || fin > ultimo.fin || (fin === ultimo.fin && id > ultimo.id)) ultimo = { id, paquete: name, fin };
  }
  return ultimo && daysBetween(ultimo.fin, hoy) >= renuevaDias ? { paquete: ultimo.paquete, fin: ultimo.fin } : null;
}

const leQuedan = (pkgs: PackageView[], hoy: string): number | null => {
  const s = saldoResumen(pkgs, hoy);
  return s.kind === 'ilimitado' ? null : s.kind === 'clases' ? s.quedan : 0;
};
const sirven = (pkgs: PackageView[], hoy: string) =>
  pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => (a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : 0));

/** Los tres grupos, de hoy. Con «Ver las alumnas». */
export async function reporteAlumnas(db: Db, e: Equipo, now: Date): Promise<ReporteAlumnas> {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const turno = conTope();
  const [reglas, activas, paquetes] = await Promise.all([turno(() => getBookingRules(db)), turno(() => alumnasActivas(db)), leerPaquetesR(db, hoy, turno)]);
  // Sus consultas van una tras otra: ocupa una conexión.
  const evaluadas = await turno(() => evaluarAlumnas(db, activas, now, reglas));
  const suyos = new Map<string, PaqueteR[]>(activas.map((a) => [a.id, []]));
  for (const p of paquetes) suyos.get(p.studentId)?.push(p);

  const out: ReporteAlumnas = { sinVenir: [], noHanVuelto: [], vencenPronto: [] };
  for (const a of activas) {
    const { datos, filtros } = evaluadas.get(a.id)!;
    const ella = { studentId: a.id, nombre: `${a.name} ${a.lastName}`.trim(), telefono: a.phone };
    const vigentes = sirven(datos.pkgs, hoy);
    if (filtros.includes('sin_venir')) {
      const enUso = vigentes.find((p) => p.startsOn <= hoy);
      out.sinVenir.push({ ...ella, desde: addDays(hoy, -diasSinVenir(datos, hoy)!), paquete: enUso?.name ?? '', leQuedan: leQuedan(datos.pkgs, hoy) });
    }
    if (filtros.includes('vencen_pronto')) {
      out.vencenPronto.push({ ...ella, desde: ultimoDia(datos.pkgs, hoy)!, paquete: vigentes.at(-1)?.name ?? '', leQuedan: leQuedan(datos.pkgs, hoy) });
    }
    const v = noHaVuelto(suyos.get(a.id)!, hoy, reglas.renuevaDias);
    if (v) out.noHanVuelto.push({ ...ella, desde: v.fin, paquete: v.paquete, leQuedan: 0 });
  }
  // «No han vuelto», de la más reciente a la más vieja: a quien más conviene llamar. Las otras, por lo que más urge. En
  // empate queda el orden de `activas`, por nombre.
  const porDesde = (a: RenglonAlumna, b: RenglonAlumna) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0);
  out.sinVenir.sort(porDesde);
  out.vencenPronto.sort(porDesde);
  out.noHanVuelto.sort((a, b) => porDesde(b, a));
  return out;
}
