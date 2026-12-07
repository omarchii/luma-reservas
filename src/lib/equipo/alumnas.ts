import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student } from '@/db/schema';
import { saldoResumen } from '@/lib/alumna/saldo';
import { loadPackagesMany } from '@/lib/booking/core';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { digitosDeTelefono, planoJs } from './reservas';
import { filtrosDe, senaDe, ultimoDia, type Filtro, type Sena } from './senas';

export type RenglonAlumna = {
  id: string;
  name: string;
  lastName: string;
  phone: string | null;
  /** Su foto (la de Google, si entró así), o null: el renglón lleva su círculo (`c-av`, p2-linea.js:49) y sin foto va su inicial. */
  image: string | null;
  sena: Sena | null;
  /** Cuántas le quedan hoy, o 'ilimitado'. */
  quedan: number | 'ilimitado';
  /** De cuántas era su paquete (para la barra), si es uno solo de clases. */
  de: number | null;
  /** Hasta cuándo tiene algo que tomar. */
  vence: string | null;
  proxima: { classId: string; localDate: string; time: string } | null;
};

/**
 * Alumnas (D-36, 1): las activas, con buscador (nombre, apellido o correo sin acentos; o los dígitos del teléfono, si el
 * texto no trae letras ni «@») y un filtro; trae la cuenta de cada filtro con la búsqueda aplicada. Lee todas a la vez
 * (cinco consultas: alumnas, paquetes, saldos, pausas y próximas clases): el estudio tiene
 * cientos, no miles. Solo con «Ver las alumnas». Nada de salud ni la nota.
 *
 * El botón «Alumna nueva» no sale de aquí: sale de los permisos de la sesión (`alumnas.alta`), como en el bloque 1.
 */
export async function listaAlumnas(db: DbOrTx, e: Equipo, input: { filtro: Filtro; q: string }, now: Date) {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const todas = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone, image: student.image, createdAt: student.createdAt })
    .from(student)
    .where(eq(student.active, true))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id));
  const t = planoJs(input.q.trim());
  const digitos = digitosDeTelefono(input.q);
  const halladas =
    t.length < 2 && digitos.length < 3
      ? todas
      : todas.filter(
          (s) =>
            (t.length >= 2 && planoJs(`${s.name} ${s.lastName} ${s.email}`).includes(t)) ||
            (digitos.length >= 3 && (s.phone ?? '').replace(/\D/g, '').includes(digitos)),
        );
  const ids = halladas.map((s) => s.id);
  const paquetes = await loadPackagesMany(db, ids);
  const proximas =
    ids.length === 0
      ? []
      : await db
          .selectDistinctOn([booking.studentId], { studentId: booking.studentId, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt })
          .from(booking)
          .innerJoin(classSession, eq(classSession.id, booking.classId))
          .where(and(inArray(booking.studentId, ids), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
          .orderBy(booking.studentId, asc(classSession.startsAt));
  const proxima = new Map(proximas.map((p) => [p.studentId, { classId: p.classId, localDate: p.localDate, time: studioTime(p.startsAt) }]));
  const cuentas: Record<Filtro, number> = { todas: 0, sin_clases: 0, vencen_pronto: 0, en_pausa: 0, nuevas: 0 };
  const alumnas: RenglonAlumna[] = [];
  for (const s of halladas) {
    const pkgs = paquetes.get(s.id)!;
    const alta = studioDate(s.createdAt);
    const en = filtrosDe(pkgs, hoy, alta);
    cuentas.todas++;
    for (const f of en) cuentas[f]++;
    if (input.filtro !== 'todas' && !en.includes(input.filtro)) continue;
    const saldo = saldoResumen(pkgs, hoy);
    alumnas.push({
      id: s.id,
      name: s.name,
      lastName: s.lastName,
      phone: s.phone,
      image: s.image,
      sena: senaDe(pkgs, hoy, alta),
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(pkgs, hoy),
      proxima: proxima.get(s.id) ?? null,
    });
  }
  return { cuentas, alumnas };
}
