import { sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { conCentavos } from '@/components/alumna/recibos/formato';
import { auditLog } from '@/db/schema';
import { rangoCorto } from '@/lib/alumna/calendario-pausa';
import { logAudit } from '@/lib/audit';
import type { Equipo } from '@/lib/equipo/acceso';
import { NOTA_MAX } from '@/lib/equipo/nota';
import { diaDeMes } from '@/lib/fechas-es';
import { formatMXN } from '@/lib/formato-dinero';
import { sinTextoVisible } from '@/lib/validation';
import { NominaError } from './errores';
import type { PeriodoN } from './tipos';

/** «$1,590», «$1,590.50» y «−$250»: los centavos solo si los hay, sin redondear. */
export function pesos(cents: number): string {
  const c = Math.abs(cents);
  return `${cents < 0 ? '−' : ''}${c % 100 === 0 ? formatMXN(c) : conCentavos(c)}`;
}

/** «del 1 al 15 de enero», «del 29 de marzo al 4 de abril»; entre dos años, con los dos; de un solo día, «del 31 de enero». */
export function delAl({ desde, hasta }: Pick<PeriodoN, 'desde' | 'hasta'>): string {
  if (desde === hasta) return `del ${diaDeMes(desde)}`;
  const [a, b] = [desde.slice(0, 4), hasta.slice(0, 4)];
  return a === b ? rangoCorto(desde, hasta) : `del ${diaDeMes(desde)} de ${a} al ${diaDeMes(hasta)} de ${b}`;
}

/** Un motivo o una nota: sin espacios a los lados, y '' si no se ve nada. Más de 140 letras se rechaza (spec §12, 15): nunca se corta. */
export function textoCorto(v: string | null | undefined): string {
  if (!v || sinTextoVisible(v)) return '';
  const t = v.trim();
  if ([...t].length > NOTA_MAX || t.includes('\u0000')) throw new NominaError('DATOS');
  return t;
}

/** El renglón de la bitácora, en la transacción de lo que anota. Con la hora real: los que esperan el candado quedan en orden. */
export async function anotar(tx: Tx, e: Equipo, accion: `nomina.${string}`, ref: string | null, frase: string): Promise<void> {
  await logAudit(tx, { actorId: e.id, action: accion, entity: 'nomina', entityId: ref ?? undefined, summary: frase, horaReal: true });
}

export type Anotacion = [accion: `nomina.${string}`, ref: string, frase: string];
/** Varios renglones de una vez, como los de `anotar`. A cada uno, un microsegundo más: así se leen en el orden en que vienen. */
export async function anotarVarios(tx: Tx, e: Equipo, renglones: readonly Anotacion[]): Promise<void> {
  await tx.insert(auditLog).values(
    renglones.map(([action, entityId, summary], i) => ({ actorId: e.id, action, entity: 'nomina', entityId, summary, createdAt: sql`clock_timestamp() + ${i}::int * interval '1 microsecond'` })),
  );
}
