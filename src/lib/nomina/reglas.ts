import { weekdayOf } from '@/lib/booking/time';
import type { Ajustes, BonoDeRegla, Condicion, PeriodoN, Regla } from './tipos';

export type ClaseParaBonos = { coachId: string; dia: string; hora: string; cuentan: number; lugares: number; suplencia: boolean; vacia: boolean };
export type Bonos = { ganan: BonoDeRegla[]; noSuman: BonoDeRegla[] };
const paraElla = (r: Regla, coachId: string) => r.coachIds.length === 0 || r.coachIds.includes(coachId);
const deUnaVacia: readonly Condicion[] = ['cubrio', 'dia_hora'];

function leDa(r: Regla, c: ClaseParaBonos): number {
  switch (r.condicion) {
    case 'vinieron': return c.cuentan >= r.n! ? r.cents : 0;
    case 'por_alumna': return c.cuentan >= r.n! ? r.cents * (c.cuentan - r.n! + 1) : 0;
    case 'se_lleno': return c.lugares >= 1 && c.cuentan >= c.lugares ? r.cents : 0;
    case 'dia_hora': return (r.dias.length === 0 || r.dias.includes(weekdayOf(c.dia))) && (r.horas.length === 0 || r.horas.includes(c.hora)) ? r.cents : 0;
    case 'cubrio': return c.suplencia ? r.cents : 0;
    case 'n_clases': return 0;
  }
}
/** De cada condición gana la que más da; en empate, la más antigua. Las distintas se suman. */
function escoger(da: { r: Regla; cents: number }[]): Bonos {
  const ganan: BonoDeRegla[] = [];
  const noSuman: BonoDeRegla[] = [];
  for (const [condicion, suyas] of Map.groupBy(da.filter((x) => x.cents > 0), (x) => x.r.condicion)) {
    suyas.sort((a, b) => b.cents - a.cents || a.r.orden - b.r.orden).forEach((x, i) => (i === 0 ? ganan : noSuman).push({ reglaId: x.r.id, condicion, cents: x.cents }));
  }
  return { ganan, noSuman };
}
export function bonosDeClase(reglas: readonly Regla[], c: ClaseParaBonos): Bonos {
  const valen = reglas.filter((r) => paraElla(r, c.coachId) && r.desde !== null && r.desde <= c.dia && (r.hasta === null || c.dia <= r.hasta) && (!c.vacia || deUnaVacia.includes(r.condicion)));
  return escoger(valen.map((r) => ({ r, cents: leDa(r, c) })));
}
/** «Dio N clases o más»: vale en un periodo si empezó con él o antes, y no termina antes que él. */
export function bonoDePeriodo(reglas: readonly Regla[], coachId: string, p: PeriodoN, van: number): BonoDeRegla | null {
  const valen = reglas.filter((r) => r.condicion === 'n_clases' && r.por === p.cada && paraElla(r, coachId) && (r.desde === null || r.desde <= p.desde) && (r.hasta === null || r.hasta >= p.hasta) && van >= r.n!);
  return escoger(valen.map((r) => ({ r, cents: r.cents }))).ganan[0] ?? null;
}
/** El ejemplo que se mueve (§5.2): de 0 a los lugares, con las que ya existen y la nueva. Con «pagar vacías» apagado, en 0 no da nada. No guarda nada. */
export const ejemploDeRegla = (reglas: readonly Regla[], ajustes: Pick<Ajustes, 'pagarVacias'>, clase: Omit<ClaseParaBonos, 'cuentan' | 'vacia'>): (Bonos & { vinieron: number })[] =>
  Array.from({ length: clase.lugares + 1 }, (_, vinieron) =>
    vinieron === 0 && !ajustes.pagarVacias ? { vinieron, ganan: [], noSuman: [] } : { vinieron, ...bonosDeClase(reglas, { ...clase, cuentan: vinieron, vacia: vinieron === 0 }) });
