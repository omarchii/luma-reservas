import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';
import { opcionParaTipo, ultimoParaRepetir, type OpcionCompra } from '@/lib/compra/opciones';
import { MESES } from './fechas';

/** Su último paquete (el que vence al último), para el aviso de «sin clases». */
export type LastPackage = { name: string; classes: number | null; /** Las que usó. */ used: number; expired: boolean; /** El día en que vence ("2026-11-28"). */ expiresOn: string };

export async function lastPackage(db: DbOrTx, studentId: string, now: Date): Promise<LastPackage | null> {
  const pkgs = await loadPackages(db, studentId);
  if (pkgs.length === 0) return null;
  const [p] = [...pkgs].sort((a, b) => b.expiresOn.localeCompare(a.expiresOn));
  const [row] = await db.select({ name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, p.id));
  // Vencido como en el saldo: `expiresOn < hoy` (el día que vence todavía cuenta).
  return { name: row.name, classes: p.classes, used: p.classes === null ? 0 : Math.max(0, p.classes - p.balance), expired: p.expiresOn < studioDate(now), expiresOn: p.expiresOn };
}

/** Computadora: si su paquete venció con clases sin usar, sin palomitas ni cuenta (`fin2c`, «suave»); null si no. */
export function vencioTexto(last: LastPackage | null): string | null {
  if (!last || !last.expired) return null;
  if (last.classes !== null && last.used >= last.classes) return null;
  const [, m, d] = last.expiresOn.split('-').map(Number);
  return `Venció el ${d} de ${MESES[m - 1]}. Elige el siguiente y aparta tu lugar.`;
}

const TAIL = ' Cuando quieras compras más y apartas tu lugar.';

/** El texto del aviso en celular («Tu paquete de 8 clases se terminó. Cuando quieras…»). */
export function noClassesLead(last: LastPackage | null): string {
  if (!last) return `Todavía no tienes clases.${TAIL}`;
  if (last.classes === null) return `Tu Ilimitado se terminó.${TAIL}`;
  const sobran = last.used < last.classes;
  if (last.classes === 1) return `${sobran ? 'Tu clase venció.' : 'Ya tomaste tu clase.'}${TAIL}`;
  return `Tu paquete de ${last.classes} clases ${sobran ? 'venció' : 'se terminó'}.${TAIL}`;
}

/** Las palomitas del aviso en computadora («8 de 8 clases tomadas»), o null para enseñar el aro en cero. */
export function palomitas(last: LastPackage | null): { total: number; tomadas: number } | null {
  if (!last || last.classes === null || last.classes < 2 || last.classes > 16) return null;
  return { total: last.classes, tomadas: last.used };
}

/** Lo que enseña el aviso con «Cobrar en línea» encendido (N3 de la compra). */
export type VistaSinClases = {
  /** Las clases de su paquete, para el renglón de apoyo; null si es Ilimitado (con `vencioEl`) o no hay. */
  clases: number | null;
  /** El día en que venció con clases sin usar («2026-11-28»); null si se le acabaron. */
  vencioEl: string | null;
  palomitas: { total: number; tomadas: number } | null;
  /** «Comprar otro igual», con el precio de hoy; null: solo «Ver paquetes». */
  igual: OpcionCompra | null;
};

/**
 * `igual` solo si de verdad es otro igual al del renglón (las mismas clases) y le sirve para la clase que tocó. Con una clase
 * suelta no va (apartado por el usuario, 2026-12-20): queda «Ver paquetes».
 */
export function vistaSinClases(last: LastPackage | null, igual: OpcionCompra | null): VistaSinClases {
  const vencio = vencioTexto(last) !== null;
  const va = igual !== null && last !== null && igual.classes === last.classes && igual.classes !== 1 && igual.sirveParaClase !== false;
  return { clases: last?.classes ?? null, vencioEl: vencio ? last!.expiresOn : null, palomitas: vencio ? null : palomitas(last), igual: va ? igual : null };
}

/** El último paquete que recibió, con el precio de hoy y medido contra esa clase; null si ya no se vende. */
export async function igualParaClase(db: DbOrTx, studentId: string, classId: string, now: Date): Promise<OpcionCompra | null> {
  const ultimo = await ultimoParaRepetir(db, studentId, now);
  return ultimo ? opcionParaTipo(db, studentId, ultimo.typeId, { classId }, now) : null;
}
