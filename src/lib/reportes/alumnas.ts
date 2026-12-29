import type { Db } from '@/db';
import { ordenRegla1, type PackageView } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import type { DiasDeFiltros } from '@/lib/equipo/alumnas';
import { alumnasActivas, evaluarAlumnas } from '@/lib/equipo/filtros-datos';
import { diasSinVenir, ultimoDia } from '@/lib/equipo/senas';
import { conTope } from './lecturas';

/*
 * Los tres grupos de Alumnas (spec de reportes, §6): siempre de hoy y solo con cuentas activas. Los tres son
 * filtros de Alumnas (`evaluarAlumnas`): quién entra lo dice `senas.ts`; aquí solo se arma su renglón.
 */

/**
 * `desde`: en «Sin venir», el día desde el que se cuenta (su última clase, el inicio de su paquete o el fin de su pausa);
 * en «No han vuelto», el día en que se le acabó; en «Vencen pronto», el último día en que puede venir.
 * `leQuedan`: del paquete que se nombra, no la suma de los que tenga (usuario, 2026-12-28); null con el Ilimitado.
 */
export type RenglonAlumna = { studentId: string; nombre: string; telefono: string | null; desde: string; paquete: string; leQuedan: number | null };
/** `dias`: los de las reglas con que se armó cada grupo, para decir quién entra («30 días o más sin clase»). */
export type ReporteAlumnas = { sinVenir: RenglonAlumna[]; noHanVuelto: RenglonAlumna[]; vencenPronto: RenglonAlumna[]; dias: DiasDeFiltros };

/** El paquete que se nombra y lo que le queda de ese. */
const suPaquete = (p: PackageView | undefined) => ({ paquete: p?.name ?? '', leQuedan: !p ? 0 : p.classes === null ? null : p.balance });
/** Los que le sirven, en el orden en que se usan al reservar: el que vence primero y, si vencen el mismo día, siempre el mismo. */
const sirven = (pkgs: PackageView[], hoy: string) => pkgs.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort(ordenRegla1(pkgs));

/** Los tres grupos, de hoy. Con «Ver las alumnas». */
export async function reporteAlumnas(db: Db, e: Equipo, now: Date): Promise<ReporteAlumnas> {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const turno = conTope();
  const [reglas, activas] = await Promise.all([turno(() => getBookingRules(db)), turno(() => alumnasActivas(db))]);
  // Se le pasa el turno, sin formarla: cada una de sus consultas se forma adentro (`conTope`).
  const evaluadas = await evaluarAlumnas(db, activas, now, reglas, { turno });

  const { venceAvisoDias, sinVenirDias, renuevaDias } = reglas;
  const out: ReporteAlumnas = { sinVenir: [], noHanVuelto: [], vencenPronto: [], dias: { venceAvisoDias, sinVenirDias, renuevaDias } };
  for (const a of activas) {
    const { datos, filtros } = evaluadas.get(a.id)!;
    const ella = { studentId: a.id, nombre: `${a.name} ${a.lastName}`.trim(), telefono: a.phone };
    const vigentes = sirven(datos.pkgs, hoy);
    if (filtros.includes('sin_venir')) {
      out.sinVenir.push({ ...ella, desde: addDays(hoy, -diasSinVenir(datos, hoy)!), ...suPaquete(vigentes.find((p) => p.startsOn <= hoy)) });
    }
    if (filtros.includes('vencen_pronto')) {
      out.vencenPronto.push({ ...ella, desde: ultimoDia(datos.pkgs, hoy)!, ...suPaquete(vigentes.at(-1)) });
    }
    if (filtros.includes('no_han_vuelto')) {
      const { paquete, fin } = datos.seLeAcabo!;
      out.noHanVuelto.push({ ...ella, desde: fin, paquete, leQuedan: 0 });
    }
  }
  // «No han vuelto», de la más reciente a la más vieja: a quien más conviene llamar. Las otras, por lo que más urge. En
  // empate queda el orden de `activas`, por nombre.
  const porDesde = (a: RenglonAlumna, b: RenglonAlumna) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0);
  out.sinVenir.sort(porDesde);
  out.vencenPronto.sort(porDesde);
  out.noHanVuelto.sort((a, b) => porDesde(b, a));
  return out;
}
