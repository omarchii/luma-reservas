import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { packageType, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { horasPara, type SlotVigente } from '@/lib/booking/horario-version';
import { addDays } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import { getLegalTexts, type LegalDocument } from '@/lib/legal/texts';

/*
 * Lo que la web lee al momento, fuera de la foto de la publicación (plan de la 2b, rama 2, decisión 9): el horario de
 * siempre, los paquetes a la venta, los Términos y la Privacidad, y quién del equipo publicado sigue visible. Salen en la
 * web al guardarlos (la acción pide reconstruirla), sin pasar por «Publicar»; lo demás sigue esperando a «Publicar».
 */

/**
 * Un turno del horario de siempre como viene en los próximos 7 días (como lo ve la alumna en la app). `dia`: 0 lunes … 6
 * domingo. `horas`: «08:00», en orden. `minutos`: lo que dura la mayoría de sus clases. `coach`: su nombre de todos los
 * días; null si su ficha no sale en la página (no está en lo publicado, o hoy está escondida o quitada del equipo) o si el
 * turno lo dan dos coaches.
 */
export type ClaseWeb = { dia: number; turno: Turno; horas: string[]; minutos: number; coach: string | null };
/** Un paquete a la venta, en el orden de Ajustes. `clases` null = Ilimitado. `muestra`: la clase muestra. */
export type PaqueteWeb = {
  clave: string;
  nombre: string;
  subtitulo: string;
  precioCentavos: number;
  clases: number | null;
  vigenciaDias: number;
  recomendado: boolean;
  muestra: boolean;
};

/** El valor que más se repite; si empatan, el menor. */
function masComun(xs: number[]): number {
  const veces = new Map<number, number>();
  for (const x of xs) veces.set(x, (veces.get(x) ?? 0) + 1);
  return [...veces].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

const ordenTurno = (t: Turno) => (t === 'manana' ? 0 : 1);

/**
 * Del equipo de la foto publicada (`SiteSnapshot.equipo`), quienes hoy siguen visibles y en el equipo, en su orden. Su
 * ficha espera a «Publicar»; esconderla, quitarla o volver a enseñarla sale al momento (decidido por el usuario el
 * 2026-12-08).
 */
export async function enLaPagina<T extends { id: string }>(db: DbOrTx, publicados: readonly T[]): Promise<T[]> {
  if (publicados.length === 0) return [];
  const fichas = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(inArray(teamMember.id, publicados.map((m) => m.id)), eq(teamMember.visible, true), isNull(teamMember.removedAt)));
  const siguen = new Set(fichas.map((f) => f.id));
  return publicados.filter((m) => siguen.has(m.id));
}

/**
 * `hoy`: la fecha de Cancún. `publicados`: el equipo de la foto publicada (`SiteSnapshot.equipo`): la ficha de la coach
 * espera a «Publicar», así que su nombre también.
 */
export async function clasesDeLaWeb(db: DbOrTx, hoy: string, publicados: readonly { id: string; name: string }[]): Promise<ClaseWeb[]> {
  // Como la app de la alumna (decidido por el usuario el 2026-12-08): de cada día de la semana, su próxima fecha desde hoy
  // (`[hoy, hoy+6]`), con la versión que vale esa fecha. Un cambio que empieza el lunes 21 sale desde el martes 15, el día
  // después de la última clase con el horario de antes (el reloj pide reconstruir ese día: `reconstruirWebSiToca`).
  const porFecha = await horasPara(db, hoy, addDays(hoy, 6));
  const turnos = new Map<string, { dia: number; turno: Turno; slots: SlotVigente[] }>();
  for (const slots of porFecha.values()) {
    for (const s of slots) {
      const k = `${s.weekday}-${s.turno}`;
      const t = turnos.get(k) ?? { dia: s.weekday, turno: s.turno, slots: [] };
      t.slots.push(s);
      turnos.set(k, t);
    }
  }
  // Solo se nombra a quien sale en la página (Equipo), con su nombre de ahí. Esconderla, quitarla o volver a enseñarla
  // pide reconstruir la web en seguida (las acciones del equipo, con `conLaWeb`; decidido por el usuario el 2026-12-08).
  const nombres = new Map((await enLaPagina(db, publicados)).map((m) => [m.id, coachShortName(m.name)]));
  return [...turnos.values()]
    .sort((a, b) => a.dia - b.dia || ordenTurno(a.turno) - ordenTurno(b.turno))
    .map(({ dia, turno, slots }) => ({
      dia,
      turno,
      horas: slots.map((s) => s.startTime).sort(),
      minutos: masComun(slots.map((s) => s.durationMinutes)),
      coach: new Set(slots.map((s) => s.coachId)).size === 1 ? (nombres.get(slots[0].coachId) ?? null) : null,
    }));
}

/** Los que se venden (`visible`), en el orden de la lista de Ajustes (el mismo de `leerPaquetes`). */
export async function paquetesDeLaWeb(db: DbOrTx): Promise<PaqueteWeb[]> {
  const filas = await db
    .select()
    .from(packageType)
    .where(eq(packageType.visible, true))
    .orderBy(asc(packageType.sortOrder), asc(packageType.createdAt), asc(packageType.id));
  return filas.map((t) => ({
    clave: t.key,
    nombre: t.name,
    subtitulo: t.subtitle,
    precioCentavos: t.priceCents,
    clases: t.classes,
    vigenciaDias: t.validityDays,
    recomendado: t.recommended,
    muestra: t.isTrial,
  }));
}

/**
 * Términos y Privacidad como los guarda el estudio (Ajustes › Textos legales): la fecha («2026-10-31»), la intro (la de
 * Términos puede ir vacía, D-62: la web no la pinta) y las secciones, en texto llano (párrafos, listas con su título y el lugar del contacto). Sin la versión ni el permiso de
 * salud: son de la app.
 */
export type TextosWeb = { terminos: LegalDocument; privacidad: LegalDocument };

/** Los vigentes; sin fila, o con una que no pasa su esquema, los de arranque (`getLegalTexts`). */
export async function textosDeLaWeb(db: DbOrTx): Promise<TextosWeb> {
  const t = await getLegalTexts(db);
  // Solo estos tres campos, aunque el documento sume otros algún día.
  const doc = (d: LegalDocument): LegalDocument => ({ actualizado: d.actualizado, intro: d.intro, secciones: d.secciones });
  return { terminos: doc(t.terminos), privacidad: doc(t.privacidad) };
}
