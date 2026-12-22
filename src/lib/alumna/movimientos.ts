import { and, asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, studentPackage, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { USES_DAY, loadPackages } from '@/lib/booking/core';
import { NOTA_SIN_LUGAR, NOTA_VENTA_ANULADA, SIN_USAR_VENCIDO } from '@/lib/booking/notas';
import { addDays, dayLabelShort, dayMonth, studioDate, studioInstant, studioTime, timeLabel } from '@/lib/booking/time';
import { nombrePaquete } from './mis-clases-textos';
import { finDePausa } from './pausa';

/*
 * «Ver movimientos» (F4; spec, sección 5): todo lo que sumó o restó clases, por paquete, lo más nuevo arriba
 * (lectura 25). Solo lee. Los movimientos son de `credit_movement` (2a); la pausa, de su solicitud aceptada.
 *
 * - Salen los paquetes en uso (el más nuevo arriba) y, cerrado, solo el último que terminó («Paquete anterior»).
 * - Cambiar de clase deja dos `cambio` (+1 en la reserva que suelta, −1 en la nueva): sale uno, sin número.
 * - La nota del equipo en un ajuste no se lee (puede ser interna).
 * - En tierra (`regreso`) va solo lo que regresó a su paquete; lo que recibe (el «+12») va en carbón.
 * - Aquí salen todos los renglones de cada paquete: la pantalla enseña 5 y «Ver los N movimientos» (tarea 20).
 *
 * Quién escribe cada motivo hoy: `alta` (grantPackage), `reserva` (book y aceptar la oferta de la lista de espera),
 * `cambio` (moveBooking), `cancelacion` y `cancelacion_tarde` (cancelBooking), `clase_cancelada` (cancelClass, y sacar
 * un reformer de uso con la nota `NOTA_SIN_LUGAR`) y `pausa` (resolveFreeze). `devolucion` y `ajuste` los escribirá el panel (2B).
 * - La pausa que mueve la fila (tarea 29, `pasarAlDeAdelante`) pasa una reserva del de la fila al de adelante con dos:
 *   `pausa` +1 en el que la suelta y `reserva` −1 en el que la toma. Se reconocen así: el `reserva` que no es el primer
 *   movimiento de su reserva es el que la tomó («Tu pausa pasó una clase a este paquete»); el `pausa` de una reserva
 *   que ya es de otro paquete es el que la soltó («Tu pausa pasó una clase a tu otro paquete», en tierra). Una reserva
 *   solo pasa a uno de adelante en su fila, nunca de regreso, así que la que ya es de otro nunca vuelve a este.
 *
 * Lo que hace el equipo por ella (`actorKind = 'equipo'`: reservarle, cancelarle) hoy sale como si lo hubiera hecho
 * ella («Reservaste una clase», «Cancelaste a tiempo»). El panel (2B) pondrá sus textos («El estudio te reservó…»).
 */

export type IconoMov = 'paquete' | 'reserva' | 'regreso' | 'tarde' | 'pausa' | 'ajuste' | 'cambio';
export type FilaMov = {
  id: string;
  icono: IconoMov;
  titulo: string;
  /** null: el renglón lleva solo su título (el ajuste del estudio, B8). */
  detalle: string | null;
  /** Solo lo que cambió; null si no cambió nada (y siempre en el Ilimitado). */
  delta: number | null;
  /** En tierra: lo que regresó a su paquete. */
  regreso: boolean;
  /** «Hoy» o «27 nov», en hora de Cancún. */
  cuando: string;
};
export type GrupoMov = {
  id: string;
  titulo: string;
  /** «te quedan 7» o «sin límite»; null si ya terminó. */
  derecha: string | null;
  /** «8 clases · lo terminaste el 27 nov» si es el paquete anterior (va cerrado); null si está en uso. */
  anterior: string | null;
  filas: FilaMov[];
};
export type Movimientos = { grupos: GrupoMov[] };

const clasesDe = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;

export async function loadMovimientos(db: DbOrTx, studentId: string, now: Date): Promise<Movimientos> {
  const today = studioDate(now);
  // Con los anulados (3a): un paquete anulado sigue en «Tus movimientos» (spec del dinero, §15).
  const pkgs = await loadPackages(db, studentId, { conAnulados: true });
  if (pkgs.length === 0) return { grupos: [] };
  const info = await db
    .select({ id: studentPackage.id, name: studentPackage.name, createdAt: studentPackage.createdAt })
    .from(studentPackage)
    .where(eq(studentPackage.studentId, studentId));
  const nombre = new Map(info.map((p) => [p.id, p]));

  const movs = await db
    .select({
      id: creditMovement.id,
      packageId: creditMovement.packageId,
      delta: creditMovement.delta,
      reason: creditMovement.reason,
      // Solo para reconocer las notas fijas (`SIN_USAR_VENCIDO`); la nota del equipo nunca se enseña.
      note: creditMovement.note,
      bookingId: creditMovement.bookingId,
      createdAt: creditMovement.createdAt,
      status: booking.status,
      bookingPackageId: booking.packageId,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      coach: teamMember.name,
    })
    .from(creditMovement)
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .leftJoin(classSession, eq(classSession.id, booking.classId))
    .leftJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(eq(creditMovement.studentId, studentId))
    // Los de una misma transacción tienen la misma hora (una pausa que regresa varias reservas, cancelar una clase):
    // entre ellos, por la hora de su clase y al final por id, para que el orden no cambie de una vez a otra.
    .orderBy(asc(creditMovement.createdAt), asc(classSession.startsAt), asc(creditMovement.id));
  const pausas = await db
    .select({ id: freezeRequest.id, packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate, decidedAt: freezeRequest.decidedAt })
    .from(freezeRequest)
    .where(and(eq(freezeRequest.studentId, studentId), eq(freezeRequest.status, 'aceptada')));

  // Cambiar de clase deja dos `cambio`, cada uno en su reserva: el que suelta la vieja (+1) y el que toma la nueva (−1).
  // Sale solo el que toma la nueva, que es el primer movimiento de su reserva (lectura 25). Los dos son de la misma
  // transacción, pero de reservas distintas: el orden entre ellos no importa.
  const primero = new Map<string, string>();
  for (const m of movs) if (m.bookingId && !primero.has(m.bookingId)) primero.set(m.bookingId, m.id);

  const cuando = (d: Date) => (studioDate(d) === today ? 'Hoy' : dayMonth(studioDate(d)));
  const clase = (m: (typeof movs)[number], conCoach: boolean) => {
    if (!m.date || !m.startsAt) return 'Una clase';
    const hora = timeLabel(studioTime(m.startsAt));
    const dia = m.date === today ? `Hoy, ${hora}` : `${dayLabelShort(m.date)}, ${hora}`;
    return conCoach && m.coach ? `${dia} con ${coachShortName(m.coach)}` : dia;
  };

  // Menor 2 de la revisión de la rama de la 2b: a una reserva cancelada tarde el estudio le puede regresar la clase
  // (`devolucion`, que se deshace con un `ajuste` en la misma reserva). Si sigue regresada, su «Cancelaste tarde» no dice
  // que no regresa. Si se regresó en la misma transacción («Cancelar tarde y regresar», misma hora), va en un solo renglón.
  const regresada = new Map<string, number>();
  for (const m of movs) if (m.bookingId && (m.reason === 'devolucion' || m.reason === 'ajuste')) regresada.set(m.bookingId, (regresada.get(m.bookingId) ?? 0) + m.delta);
  const sigueRegresada = (bookingId: string | null) => !!bookingId && (regresada.get(bookingId) ?? 0) > 0;
  const tardes = new Set(movs.filter((m) => m.reason === 'cancelacion_tarde').map((m) => `${m.bookingId}|${m.createdAt.getTime()}`));
  const juntas = new Set(movs.filter((m) => m.reason === 'devolucion' && sigueRegresada(m.bookingId) && tardes.has(`${m.bookingId}|${m.createdAt.getTime()}`)).map((m) => m.id));
  const conSuDevolucion = new Set(movs.filter((m) => juntas.has(m.id)).map((m) => `${m.bookingId}|${m.createdAt.getTime()}`));

  type Con = FilaMov & { at: number; packageId: string };
  const filas: Con[] = [];
  for (const m of movs) {
    const pkg = pkgs.find((p) => p.id === m.packageId);
    if (!pkg) continue;
    const il = pkg.classes === null;
    const d = m.delta === 0 ? null : m.delta;
    const base = { id: m.id, packageId: m.packageId, at: m.createdAt.getTime(), cuando: cuando(m.createdAt), delta: d, regreso: false };
    // En el Ilimitado no regresa ninguna clase (no las cuenta): sin «regresó a tu paquete» y sin tierra, como el dibujo.
    const regreso = (titulo: string): Con => ({ ...base, icono: 'regreso', titulo, detalle: il ? clase(m, true) : `${clase(m, false)} · regresó a tu paquete`, regreso: !il });
    switch (m.reason) {
      case 'alta': {
        const n = nombre.get(m.packageId)?.name ?? '';
        const titulo = il ? 'Recibiste tu paquete ilimitado' : pkg.classes === 1 ? `Recibiste tu ${n.toLowerCase()}` : `Recibiste tu paquete de ${clasesDe(pkg.classes ?? 0)}`;
        // El 3 cambia «Recibiste» por «Compraste» con el precio, según el `origin` del paquete.
        filas.push({ ...base, icono: 'paquete', titulo, detalle: `Te lo registró el estudio · vence el ${dayMonth(pkg.expiresOn)}` });
        break;
      }
      case 'reserva':
        // No es el primer movimiento de su reserva: la pausa la pasó a este paquete desde el de la fila (tarea 29).
        filas.push({ ...base, icono: 'reserva', titulo: m.bookingId && primero.get(m.bookingId) !== m.id ? 'Tu pausa pasó una clase a este paquete' : 'Reservaste una clase', detalle: clase(m, true) });
        break;
      case 'cambio':
        if (m.bookingId && primero.get(m.bookingId) === m.id) filas.push({ ...base, icono: 'cambio', titulo: 'Cambiaste de clase', detalle: `Ahora: ${clase(m, true)}`, delta: null });
        break;
      case 'cancelacion':
        filas.push(regreso('Cancelaste a tiempo'));
        break;
      case 'cancelacion_tarde':
        if (!sigueRegresada(m.bookingId)) filas.push({ ...base, icono: 'tarde', titulo: 'Cancelaste tarde', detalle: `${clase(m, false)} · esa clase no regresa`, delta: null });
        // Con su devolución de la misma vez, el +1 va aquí y la devolución no sale aparte.
        else if (conSuDevolucion.has(`${m.bookingId}|${m.createdAt.getTime()}`)) filas.push({ ...base, icono: 'tarde', titulo: 'Cancelaste tarde', detalle: `${clase(m, false)} · te la regresamos`, delta: 1, regreso: true });
        else filas.push({ ...base, icono: 'tarde', titulo: 'Cancelaste tarde', detalle: `${clase(m, false)} · te la regresamos`, delta: null });
        break;
      case 'clase_cancelada':
        // Un reformer salió de uso y se quedó sin lugar (I-3), o se anuló la venta de su paquete (3c): la clase sigue, lo que
        // se canceló fue su reserva.
        filas.push(regreso(m.note === NOTA_SIN_LUGAR || m.note === NOTA_VENTA_ANULADA ? 'El estudio canceló tu reserva' : 'El estudio canceló una clase'));
        break;
      case 'pausa':
        // La reserva ya es de otro paquete: la pausa la pasó al de adelante y aquí regresó la clase (tarea 29).
        filas.push(regreso(m.bookingPackageId && m.bookingPackageId !== m.packageId ? 'Tu pausa pasó una clase a tu otro paquete' : 'Tu pausa regresó una clase'));
        break;
      case 'devolucion':
        if (juntas.has(m.id)) break; // ya salió en su «Cancelaste tarde»
        filas.push({ ...base, icono: 'regreso', titulo: 'El estudio te regresó una clase', detalle: m.date ? clase(m, false) : 'Te la regresó el estudio', regreso: !il && (d ?? 0) > 0 });
        break;
      case 'cambio_paquete':
        break; // el estudio le cambió el paquete (3c): pasar una reserva al nuevo no le mueve clases, así que no sale (dibujo J3)
      default:
        // `anulacion` (3a: un paquete anulado, o clases quitadas al reembolsar) cae en «El estudio ajustó tus clases» hasta
        // que Fable dibuje su renglón (con el 3c); en el 3a nadie anula.
        // El equipo le devolvió una clase con el paquete vencido: las que no usó se cierran (B4). Renglón propio y amable.
        if (m.note === SIN_USAR_VENCIDO) {
          filas.push({ ...base, icono: 'ajuste', titulo: 'Se cerraron las clases que no usaste', detalle: 'Tu paquete ya había vencido' });
          break;
        }
        // `ajuste`: solo el título; la nota del equipo no sale (puede ser interna). No es algo que regresó: va en carbón.
        filas.push({ ...base, icono: 'ajuste', titulo: 'El estudio ajustó tus clases', detalle: null });
    }
  }
  for (const p of pausas) {
    const ok = p.decidedAt?.getTime() ?? null;
    if (p.decidedAt) filas.push({ id: `${p.id}-ok`, packageId: p.packageId, at: p.decidedAt.getTime(), cuando: cuando(p.decidedAt), icono: 'pausa', titulo: 'El estudio aceptó tu solicitud', detalle: `Congelar del ${dayMonth(p.from)} al ${dayMonth(p.to)}`, delta: null, regreso: false });
    // Solo si ya empezó. Si se aceptó el mismo día en que empieza, va después de aceptarse (arriba de él).
    // Dice el día en que sigue, el siguiente a `to`, como en todos lados (lectura 23); si ya pasó, en pasado. Con otra
    // pausa pegada del mismo paquete, sigue al terminar la última (`finDePausa`), y la pegada no vuelve a decir que entró
    // en pausa: ya estaba (para ella es una sola).
    const delPaquete = pausas.filter((x) => x.packageId === p.packageId);
    const continua = delPaquete.some((x) => x.id !== p.id && x.from < p.from && addDays(x.to, 1) >= p.from);
    if (p.from <= today && !continua) {
      const inicio = Math.max(studioInstant(p.from, '00:00').getTime(), ok ?? 0);
      const fin = finDePausa(delPaquete, p.to);
      const sigue = dayMonth(addDays(fin, 1));
      const detalle = fin >= today ? `Sigue el ${sigue} · tus días no corren` : `Siguió el ${sigue}`;
      filas.push({ id: `${p.id}-en`, packageId: p.packageId, at: inicio, cuando: p.from === today ? 'Hoy' : dayMonth(p.from), icono: 'pausa', titulo: 'Tu paquete entró en pausa', detalle, delta: null, regreso: false });
    }
  }

  type Pkg = (typeof pkgs)[number];
  // Lo más nuevo arriba. Con la misma hora manda el orden en que entraron a `filas` (el fijo de la consulta y, después,
  // las de la pausa), al revés: el resultado es siempre el mismo.
  const filasDe = (id: string) =>
    filas
      .map((f, i) => [f, i] as const)
      .filter(([f]) => f.packageId === id)
      .sort(([a, i], [b, j]) => b.at - a.at || j - i)
      .map(([f]) => f);
  const terminadaDe = (p: Pkg) => p.classes !== null && p.balance <= 0;
  /** El día en que terminó: el de su última clase si se acabó las clases, o el día en que venció. */
  const cierreDe = (p: Pkg, suyas: Con[]): string => {
    if (!terminadaDe(p)) return p.expiresOn;
    // Como el dibujo: la del «Vie 27 nov» → «lo terminaste el 27 nov». Si esa clase todavía no llega, o no hay
    // ninguna, el día de su último movimiento.
    // Las clases que son suyas (la reserva es de este paquete): una que la pausa pasó al de adelante ya no (tarea 29).
    // `USES_DAY` y no `usesDay(rules)`: aquí solo hay paquetes de clases (`terminadaDe`), y en ellos una cancelada
    // tarde siempre gasta su clase. El ajuste del Ilimitado (H9) no aplica.
    const clases = movs.filter((m) => m.packageId === p.id && m.bookingPackageId === p.id && m.date && m.status && USES_DAY.includes(m.status)).map((m) => m.date as string);
    const ultimaClase = clases.length > 0 ? clases.reduce((a, b) => (b > a ? b : a)) : null;
    if (ultimaClase && ultimaClase <= today) return ultimaClase;
    return suyas[0] ? studioDate(new Date(suyas[0].at)) : p.expiresOn;
  };

  // Las mismas convenciones que el boleto (`tu-paquete.ts`): vigente es `expiresOn >= hoy`; con clases, Ilimitado o saldo > 0.
  const enUso = (p: Pkg) => !p.anulado && p.expiresOn >= today && (p.classes === null || p.balance > 0);
  const creado = (id: string) => nombre.get(id)?.createdAt.getTime() ?? 0;
  const usados = pkgs.filter(enUso).sort((a, b) => creado(b.id) - creado(a.id));
  // «El último que terminó» es el de la fecha de cierre más reciente, no el que vence más tarde: uno que se acabó las
  // clases hace semanas puede vencer lejos.
  const terminados = pkgs
    .filter((p) => !enUso(p))
    .map((p) => {
      const suyas = filasDe(p.id);
      return { p, suyas, cierre: cierreDe(p, suyas) };
    })
    .sort((a, b) => b.cierre.localeCompare(a.cierre) || creado(b.p.id) - creado(a.p.id));

  const grupo = (p: Pkg, suyas: Con[], cierre: string | null): GrupoMov => {
    const titulo = p.classes === null ? 'Paquete ilimitado' : nombrePaquete(nombre.get(p.id)?.name ?? clasesDe(p.classes));
    const fin =
      cierre === null
        ? null
        : `${p.classes === null ? 'Ilimitado' : clasesDe(p.classes)} · ${terminadaDe(p) ? `${p.classes === 1 ? 'la' : 'lo'} terminaste el ${dayMonth(cierre)}` : `venció el ${dayMonth(cierre)}`}`;
    return {
      id: p.id,
      titulo,
      derecha: cierre !== null ? null : p.classes === null ? 'sin límite' : `te ${p.balance === 1 ? 'queda' : 'quedan'} ${p.balance}`,
      anterior: fin,
      filas: suyas.map((f): FilaMov => ({ id: f.id, icono: f.icono, titulo: f.titulo, detalle: f.detalle, delta: f.delta, regreso: f.regreso, cuando: f.cuando })),
    };
  };
  return { grupos: [...usados.map((p) => grupo(p, filasDe(p.id), null)), ...terminados.slice(0, 1).map((t) => grupo(t.p, t.suyas, t.cierre))] };
}
