import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession } from '@/db/schema';
import { saldoResumen } from '@/lib/alumna/saldo';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { alumnasActivas, evaluarAlumnas } from './filtros-datos';
import { digitosDeTelefono, planoJs } from './reservas';
import { contarFiltros, ultimoDia, type Filtro, type Sena } from './senas';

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
 * texto no trae letras ni «@») y uno de los siete filtros (`senas.ts`, spec del panel, parte 2, sección 4); trae la cuenta
 * de cada filtro con la búsqueda aplicada. Lee todas a la vez (alumnas, paquetes con sus saldos y pausas, las cuatro
 * consultas de los filtros en `datosDeFiltros`, las reglas y las próximas clases): el estudio tiene cientos, no miles.
 * Solo con «Ver las alumnas». Nada de salud ni la nota.
 *
 * El botón «Alumna nueva» no sale de aquí: sale de los permisos de la sesión (`alumnas.alta`), como en el bloque 1.
 */
export async function listaAlumnas(db: DbOrTx, e: Equipo, input: { filtro: Filtro; q: string }, now: Date) {
  puede(e, 'alumnas.ver');
  const hoy = studioDate(now);
  const todas = await alumnasActivas(db);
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
  const evaluadas = await evaluarAlumnas(db, halladas, now);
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
  const cuentas = contarFiltros([...evaluadas.values()].map((x) => x.filtros));
  const alumnas: RenglonAlumna[] = [];
  for (const s of halladas) {
    const ev = evaluadas.get(s.id)!;
    if (input.filtro !== 'todas' && !ev.filtros.includes(input.filtro)) continue;
    const saldo = saldoResumen(ev.datos.pkgs, hoy);
    alumnas.push({
      id: s.id,
      name: s.name,
      lastName: s.lastName,
      phone: s.phone,
      image: s.image,
      sena: ev.sena,
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(ev.datos.pkgs, hoy),
      proxima: proxima.get(s.id) ?? null,
    });
  }
  return { cuentas, alumnas };
}
