import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { saldoResumen } from '@/lib/alumna/saldo';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';
import { alumnasActivas, evaluarAlumnas } from './filtros-datos';
import { digitosDeTelefono, planoJs } from './reservas';
import { contarFiltros, senaDe, ultimoDia, type Filtro, type Sena } from './senas';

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
  /** Dentro de «No han vuelto», el día en que se le acabó su último paquete; en los demás filtros, null. */
  desde: string | null;
  proxima: { classId: string; localDate: string; time: string } | null;
};

/**
 * Los días de las frases de los filtros («Les quedan 5 días o menos», «30 días o más sin clase»; plan de Alumnas, tarea 6):
 * los mismos con que se evaluó cada seña.
 */
export type DiasDeFiltros = { venceAvisoDias: number; sinVenirDias: number; renuevaDias: number };

/**
 * Alumnas (D-36, 1): las activas, con buscador (nombre, apellido o correo sin acentos; o los dígitos del teléfono, si el
 * texto no trae letras ni «@») y uno de los ocho filtros (`senas.ts`, spec del panel, parte 2, sección 4); trae la cuenta
 * de cada filtro con la búsqueda aplicada y los días de sus frases (`dias`). Lee todas a la vez (alumnas, paquetes con sus
 * saldos y pausas, las consultas de los filtros en `datosDeFiltros`, las reglas y las próximas clases): el estudio
 * tiene cientos, no miles. Solo con «Ver las alumnas». Nada de salud ni la nota. `total`: las activas del estudio, sin la
 * búsqueda (el antetítulo «154 alumnas», también al buscar; Fable 3, 2026-12-11).
 *
 * El botón «Alumna nueva» no sale de aquí: sale de los permisos de la sesión (`alumnas.alta`), como en el bloque 1.
 */
export async function listaAlumnas(
  db: Db,
  e: Equipo,
  input: { filtro: Filtro; q: string },
  now: Date,
): Promise<{ total: number; cuentas: Record<Filtro, number>; alumnas: RenglonAlumna[]; dias: DiasDeFiltros }> {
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
  // Una sola lectura de las reglas: la seña y las frases de los filtros dicen los mismos días.
  const reglas = await getBookingRules(db);
  const evaluadas = await evaluarAlumnas(db, halladas, now, reglas);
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
      // Dentro de un filtro, la seña de ese filtro (2026-12-11); en «Todas», la que más urge (`ev.sena`).
      sena: input.filtro === 'todas' ? ev.sena : senaDe(ev.datos, hoy, reglas, input.filtro),
      quedan: saldo.kind === 'ilimitado' ? 'ilimitado' : saldo.kind === 'clases' ? saldo.quedan : 0,
      de: saldo.kind === 'clases' ? saldo.de : null,
      vence: ultimoDia(ev.datos.pkgs, hoy),
      desde: input.filtro === 'no_han_vuelto' ? (ev.datos.seLeAcabo?.fin ?? null) : null,
      proxima: proxima.get(s.id) ?? null,
    });
  }
  // «No han vuelto», de la más reciente a la más vieja, igual que en Reportes (usuario, 2026-12-28); en empate queda el
  // orden de `todas`, por nombre. Los demás filtros, por nombre.
  if (input.filtro === 'no_han_vuelto') alumnas.sort((a, b) => (a.desde! > b.desde! ? -1 : a.desde! < b.desde! ? 1 : 0));
  return { total: todas.length, cuentas, alumnas, dias: { venceAvisoDias: reglas.venceAvisoDias, sinVenirDias: reglas.sinVenirDias, renuevaDias: reglas.renuevaDias } };
}
