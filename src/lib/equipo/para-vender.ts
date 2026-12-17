import { and, asc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { packageType, student, studentPackage } from '@/db/schema';
import { muestraConMismoCelular } from '@/lib/booking/muestra';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { isStudentId } from '@/lib/validation';
import type { Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';

/** Un paquete que se puede vender, como lo enseña la hoja: la misma forma que tenía `Ficha['paquetesParaVender'][number]`. */
export type PaqueteParaVender = {
  key: string;
  name: string;
  /** null = Ilimitado. */
  classes: number | null;
  validityDays: number;
  priceCents: number;
  isTrial: boolean;
  recommended: boolean;
  /** Solo la muestra: ella ya la tomó u otra cuenta con su mismo celular la tomó. Sale apagada. */
  yaLaTomo: boolean;
  /** Si la tomó otra cuenta con su celular, el nombre de esa cuenta (para el equipo con «Ver las alumnas»; nunca a la alumna). */
  conOtraCuenta: string | null;
};
/**
 * Lo que una hoja que vende necesita leer (la ficha, el alta, «Llegó sin reserva» y «Vender y reservar»): los paquetes y
 * qué puede la persona. Las entradas dentro de Clases no reciben la ficha: de aquí sacan los permisos. El servidor vuelve a
 * revisar todo al vender.
 */
export type ParaVender = { paquetes: PaqueteParaVender[]; puede: { vender: boolean; cortesia: boolean; alta: boolean } };

/**
 * Los paquetes que se venden (`visible`), en su orden (`sortOrder`); vacío sin «Vender» ni «Cortesía» (no es error: «Llegó
 * sin reserva» con una alumna que tiene clases no vende). La muestra sale apagada si ya la tomó ella o otra cuenta con su
 * mismo celular (`muestraConMismoCelular`), y entonces `conOtraCuenta` trae ese nombre, solo a quien tiene «Ver las alumnas»
 * (la acción no lo pide, D-T1: quien solo vende no ve el nombre de otra alumna). Sin alumna (`null`, la alumna nueva)
 * nada sale apagado: su celular lo revisa el servidor al vender (`muestraOtraCuenta`). Un id que no es de una alumna activa,
 * `NO_ALUMNA`, haya o no permisos de venta. En «Ver como» lee con los permisos de la persona vista (`runEquipoRead`).
 */
export async function paquetesParaVender(db: DbOrTx, e: Equipo, studentId: string | null): Promise<ParaVender> {
  if (studentId !== null) {
    if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
    const [s] = await db.select({ id: student.id }).from(student).where(and(eq(student.id, studentId), eq(student.active, true)));
    if (!s) throw new UserFacingError(NO_ALUMNA);
  }
  const has = (k: PermissionKey) => e.permissions.has(k);
  const puede = { vender: has('paquetes.vender'), cortesia: has('paquetes.cortesia'), alta: has('alumnas.alta') };
  const vende = puede.vender || puede.cortesia;
  const tipos = vende ? await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder)) : [];
  const hayMuestra = tipos.some((t) => t.isTrial);
  const tomoMuestra =
    studentId !== null &&
    hayMuestra &&
    (
      await db
        .select({ id: studentPackage.id })
        .from(studentPackage)
        .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
        .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true), isNull(studentPackage.voidedAt)))
        .limit(1)
    ).length > 0;
  // Por celular (2026-12-08): si otra cuenta con su mismo celular ya la tomó, también sale apagada, con el nombre de esa cuenta.
  const otraCuenta = studentId !== null && hayMuestra && !tomoMuestra ? await muestraConMismoCelular(db, studentId) : null;
  return {
    paquetes: tipos.map((t) => ({
      key: t.key,
      name: t.name,
      classes: t.classes,
      validityDays: t.validityDays,
      priceCents: t.priceCents,
      isTrial: t.isTrial,
      recommended: t.recommended,
      yaLaTomo: t.isTrial && (tomoMuestra || otraCuenta !== null),
      conOtraCuenta: t.isTrial && otraCuenta && has('alumnas.ver') ? otraCuenta.nombre : null,
    })),
    puede,
  };
}
