import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { addDays, daysBetween, studioDate, studioTime } from '@/lib/booking/time';
import { laOLas, timeLabel } from '@/lib/dates';
import { diaConNumero, diaDeMes } from '@/lib/fechas-es';
import { formatMXN } from '@/lib/formato-dinero';
import { capitalizar } from '@/lib/text';

/*
 * Las frases de cada tarjeta de «Por revisar» (H7, plan de las pantallas del panel, T3). Los textos son los del dibujo
 * aprobado (`p16.js`, P16C y P16H; `DIBUJO-q.md` §4, 6), con el nombre de pila de la alumna en lugar del de ejemplo.
 * Lo que el dibujo no trae da `null` (apartado A2 del plan: Fable escribe esas frases): la página no lo esconde, lo
 * pinta solo con quién, cuánto y cuándo (`datosDe`).
 */

/** Cómo está hoy ese dinero: su ícono Lucide (el «reloj» del dibujo es `timer`, `p16-lucide.js`) y su frase. */
export type IconoEstado = 'banknote' | 'landmark' | 'circle-help' | 'rotate-cw' | 'timer';

/** Lo que toda tarjeta enseña, haya o no frase: quién, cuánto y cuándo. */
export type DatosPorRevisar = {
  id: string;
  /** null: «No sabemos de quién es», con el círculo de línea y sin ligas. */
  alumna: { id: string; nombre: string } | null;
  /** null: el aviso ya no se puede leer y no hay pago, reembolso ni venta de dónde tomarlo. */
  montoCents: number | null;
  cuando: Date;
  ventaId: string | null;
};

export type TarjetaPorRevisar = {
  id: string;
  /** La frase de arriba («Mariana pagó dos veces la misma compra.»). */
  que: string;
  /** null: «No sabemos de quién es», con el círculo de línea y sin ligas. */
  alumna: { id: string; nombre: string } | null;
  montoCents: number;
  cuando: Date;
  /** Cómo está hoy ese dinero: su ícono Lucide y su frase. */
  estado: { icono: IconoEstado; frase: string };
  ventaId: string | null;
};

/** Lo ya revisado: la misma tarjeta, con la nota y «{Nombre corto} · {cuándo}» en lugar de cómo está. */
export type RevisadaPorRevisar = Omit<TarjetaPorRevisar, 'que' | 'estado' | 'montoCents'> & {
  /** null: frase que el dibujo no trae (apartado A2). */
  que: string | null;
  montoCents: number | null;
  nota: string;
  por: string;
};

/** «Regina Canul» → «Regina» (`venta.alumna.nombre` es nombre y apellido juntos). */
const pila = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? nombre;

/** «2 de diciembre» este año; «2 de diciembre de 2025» si es de otro (día de Cancún). */
function fechaDe(d: Date, now: Date): string {
  const dia = studioDate(d);
  return dia.slice(0, 4) === studioDate(now).slice(0, 4) ? diaDeMes(dia) : `${diaDeMes(dia)} de ${dia.slice(0, 4)}`;
}

/** El día de un instante, como lo dice el dibujo: «sábado 5» dentro de la semana, «2 de diciembre» después. */
function diaDe(d: Date, now: Date): string {
  const dia = studioDate(d);
  return daysBetween(dia, studioDate(now)) < 7 ? diaConNumero(dia) : fechaDe(d, now);
}

/** Quién revisó y cuándo, siempre con la fecha: «3 de diciembre, 10:15 AM» (P16H, `por`). */
export const fechaYHoraDe = (d: Date, now: Date) => `${fechaDe(d, now)}, ${timeLabel(studioTime(d))}`;

/** «Hoy, 8:14 AM» · «Ayer, 7:42 PM» · «Lunes 7, 9:20 PM» · «2 de diciembre, 6:15 PM» (hora de Cancún). */
export function cuandoDe(d: Date, now: Date): string {
  const hora = timeLabel(studioTime(d));
  const dia = studioDate(d);
  const hoy = studioDate(now);
  if (daysBetween(dia, hoy) <= 0) return `Hoy, ${hora}`;
  if (dia === addDays(hoy, -1)) return `Ayer, ${hora}`;
  return `${capitalizar(diaDe(d, now))}, ${hora}`;
}

const esPagoEntrante = (tipo: string) => tipo.startsWith('cobro.') || tipo === 'spei.recibido';

/** Quién, cuánto y cuándo de cualquier cosa (también de las que no tienen frase). */
export function datosDe(c: CosaPorRevisar): DatosPorRevisar {
  const montoCents = c.pago?.montoCents ?? c.reembolso?.montoCents ?? c.aviso?.montoCents ?? c.venta?.totalCents ?? null;
  const cuando = c.kind === 'reembolso_sin_respuesta' && c.reembolso ? c.reembolso.pedidoEn : (c.aviso?.recibido ?? c.createdAt);
  return { id: c.id, alumna: c.venta?.alumna ?? null, montoCents, cuando, ventaId: c.venta?.id ?? null };
}

/** La frase de arriba, si el dibujo la trae. No mira cómo está hoy el dinero (lo ya revisado también la usa). */
function queDe(c: CosaPorRevisar): string | null {
  const alumna = c.venta?.alumna;
  switch (c.kind) {
    case 'sin_entregar':
      return alumna && c.renglon?.problema === MUESTRA_UNA_VEZ ? `${pila(alumna.nombre)} pagó la clase muestra, pero ya la había tomado.` : null;
    case 'pago_de_mas':
      return alumna && c.pago ? `${pila(alumna.nombre)} pagó dos veces la misma compra.` : null;
    case 'aviso_error':
      return c.aviso ? 'Un pago no se pudo anotar. Lo seguimos intentando.' : null;
    case 'aviso_no_cuadra': {
      const a = c.aviso;
      if (!a) return null;
      if (a.tipo === 'contracargo') return alumna ? `El banco de ${pila(alumna.nombre)} reclamó un pago.` : null;
      if (a.tipo === 'reembolso.externo') return c.venta ? 'Se devolvió dinero desde Conekta.' : null;
      return esPagoEntrante(a.tipo) && !c.venta && !c.pago && !c.reembolso && a.montoCents !== null ? 'Llegó un pago que no reconocemos.' : null;
    }
    case 'reembolso_fallido':
      return alumna && c.reembolso ? `No se pudo devolver el dinero a ${pila(alumna.nombre)}.` : null;
    case 'reembolso_sin_respuesta':
      return alumna && c.reembolso ? `La devolución de ${pila(alumna.nombre)} lleva más de 3 días sin respuesta.` : null;
  }
}

/** Cómo está hoy ese dinero, si el dibujo trae su frase para ese estado. */
function estadoDe(c: CosaPorRevisar, now: Date): TarjetaPorRevisar['estado'] | null {
  switch (c.kind) {
    case 'sin_entregar':
      return { icono: 'banknote', frase: 'Cobrado. No se ha devuelto.' };
    case 'pago_de_mas': {
      const sobran = c.venta?.porDevolverCents ?? 0;
      // Sin nada por devolver, «Sobran $0» sería falso: frase pendiente (A2).
      return sobran > 0 ? { icono: 'banknote', frase: `Sobran ${formatMXN(sobran)}. No se han devuelto.` } : null;
    }
    case 'aviso_error': {
      const a = c.aviso;
      // Ya se anotó solo, o el reloj ya no lo intenta: frase pendiente (A2, b).
      if (!a || a.aplicado || !a.siguienteIntento) return null;
      const hora = studioTime(a.siguienteIntento);
      return { icono: 'rotate-cw', frase: `Sin anotar. Se intenta otra vez a ${laOLas(hora)} ${timeLabel(hora)}.` };
    }
    case 'aviso_no_cuadra':
      // Contracargo y reembolso externo: «Ya está anotado en su venta» no se puede saber en el 3b-1 (revisión del plan, 5).
      if (!c.aviso || c.aviso.tipo === 'contracargo' || c.aviso.tipo === 'reembolso.externo') return null;
      return { icono: 'circle-help', frase: 'Está en Conekta, sin venta.' };
    case 'reembolso_fallido':
      // Ya se volvió a pedir (un reintento que no falló): «Sigue en la cuenta» sería falso; frase pendiente (A2).
      return c.reembolso?.reintento && c.reembolso.reintento.status !== 'fallido' ? null : { icono: 'banknote', frase: 'Sigue en la cuenta del estudio.' };
    case 'reembolso_sin_respuesta':
      return c.reembolso ? { icono: 'timer', frase: `Pedida el ${diaDe(c.reembolso.pedidoEn, now)}. El banco no ha contestado.` } : null;
  }
}

/** La tarjeta de una cosa por revisar, con sus dos frases; null si el dibujo no trae alguna (apartado A2). */
export function tarjetaDe(c: CosaPorRevisar, now: Date): TarjetaPorRevisar | null {
  const que = queDe(c);
  const estado = que === null ? null : estadoDe(c, now);
  if (que === null || estado === null) return null;
  const d = datosDe(c);
  let montoCents = d.montoCents;
  if (c.kind === 'sin_entregar') montoCents = c.venta?.totalCents ?? null;
  if (c.kind === 'aviso_no_cuadra') montoCents = c.aviso?.montoCents ?? null;
  if (montoCents === null) return null;
  return { id: d.id, que, alumna: d.alumna, montoCents, cuando: d.cuando, estado, ventaId: d.ventaId };
}

/** La tarjeta de lo ya revisado: la frase de arriba (o null), la nota y quién · cuándo. */
export function revisadaDe(c: CosaRevisada, now: Date): RevisadaPorRevisar {
  const d = datosDe(c);
  return { ...d, que: queDe(c), nota: c.revision.nota, por: `${c.revision.porNombre} · ${fechaYHoraDe(c.revision.en, now)}` };
}
