import type { CosaPorRevisar, CosaRevisada } from '@/lib/dinero/revisar';
import { nombreDePila } from '@/lib/alumna-borrada';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { addDays, daysBetween, studioDate, studioTime } from '@/lib/booking/time';
import { laOLas, timeLabel } from '@/lib/dates';
import { diaConNumero, diaDeMes } from '@/lib/fechas-es';
import { formatMXN } from '@/lib/formato-dinero';
import { NOTAS_AVISO } from '@/lib/pagos/notas-aviso';
import { capitalizar } from '@/lib/text';

/*
 * Las frases de cada tarjeta de «Por revisar» (H7, plan de las pantallas del panel, T3; R1). Los textos son los de los
 * dibujos aprobados: `p16.js` (P16C y P16H; `DIBUJO-q.md` §4, 6) y las doce de la vuelta chica, `p16b.js` (P16B;
 * `DIBUJO-s.md` §3, versión 1797790293-4a3b), con el nombre de pila de la alumna en lugar del de ejemplo (`nombreDePila`: de
 * `venta.alumna.nombre`, que es nombre y apellido juntos). Lo que ningún
 * dibujo trae da `null`: la página no lo esconde, lo pinta solo con quién, cuánto y cuándo (`datosDe`).
 */

/** Cómo está hoy ese dinero: su ícono Lucide (el «reloj» del dibujo es `clock`, `ic('reloj')` de p13-lucide.js; el «aviso», `triangle-alert`) y su frase. */
export type IconoEstado = 'banknote' | 'landmark' | 'circle-help' | 'circle-check' | 'rotate-cw' | 'clock' | 'triangle-alert';

/** Lo que toda tarjeta enseña, haya o no frase: quién, cuánto y cuándo. */
export type DatosPorRevisar = {
  id: string;
  /** null: «No sabemos de quién es», con el círculo de línea y sin ligas. */
  alumna: { id: string; nombre: string } | null;
  /** null: no se puede saber de su dato (el aviso ya no se lee, o no se sabe que sea en pesos); no se adivina (`montoDe`). */
  montoCents: number | null;
  cuando: Date;
  ventaId: string | null;
};

export type TarjetaPorRevisar = DatosPorRevisar & {
  /** La frase de arriba («Mariana pagó dos veces la misma compra.»). */
  que: string;
  /** Cómo está hoy ese dinero: su ícono Lucide y su frase. null: el pago de más cuya devolución ya avisó Conekta y no está anotada (`avisadoSinAnotar`). */
  estado: { icono: IconoEstado; frase: string } | null;
};

/** Lo ya revisado: la misma tarjeta, con la nota y «{Nombre corto} · {cuándo}» en lugar de cómo está. */
export type RevisadaPorRevisar = DatosPorRevisar & {
  /** null: frase que ningún dibujo trae. */
  que: string | null;
  nota: string;
  por: string;
};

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

/**
 * Un aviso que mete dinero (spec §7: `cobro.pagado` y `spei.recibido`). Un rechazo, un vencido, uno «en proceso» o uno de
 * reembolso no es un pago que llegó: nunca dicen «Llegó un pago…».
 */
const esPagoQueLlega = (tipo: string) => tipo === 'cobro.pagado' || tipo === 'spei.recibido';

/**
 * Cuánto, con **una sola regla por tipo de cosa** (la tarjeta, lo ya revisado y la hoja la usan por `datosDe`):
 * - un aviso (que no cuadra o en error): el monto que trae el aviso (un pago por otro monto, ese monto; un contracargo, el
 *   del cargo o el de la orden que trae su aviso: `charge.chargeback` o `order.charged_back`, conekta-traduce.ts; no se sabe
 *   si Conekta manda contracargos parciales). Solo si el aviso dice que son pesos («MXN», sin importar mayúsculas): en otra
 *   moneda, sin moneda, con la nota «No es en pesos.», «por otro monto» con el mismo monto que su pago o si ya no se lee,
 *   sin monto. No se toma el del pago ni se supone que son pesos (la nota de `aplicarAvisoTx` sola no basta: revisa el
 *   monto antes que la moneda).
 * - sin entregar: el del renglón que no se entregó (`sale_line.total_cents`), no el total de la venta.
 * - pago de más: el del pago. Un reembolso: el del reembolso.
 */
function montoDe(c: CosaPorRevisar): number | null {
  switch (c.kind) {
    case 'aviso_no_cuadra':
    case 'aviso_error':
      if (!c.aviso || c.aviso.moneda?.toUpperCase() !== 'MXN') return null;
      // También sin monto con la nota «No es en pesos.»: la consulta a la pasarela pudo decir otra moneda aunque el aviso diga MXN.
      if (c.aviso.nota === NOTAS_AVISO.moneda) return null;
      // «Por otro monto» con el mismo monto que su pago: el que difería era el de la consulta (aplicar.ts), y no se sabe cuál
      // se cobró. No se enseña uno (revisión de Fable de T1 y T2, 3).
      if (c.aviso.nota === NOTAS_AVISO.monto && c.pago && c.aviso.montoCents === c.pago.montoCents) return null;
      return c.aviso.montoCents;
    case 'sin_entregar':
      return c.renglon?.montoCents ?? null;
    case 'pago_de_mas':
      return c.pago?.montoCents ?? null;
    case 'reembolso_fallido':
    case 'reembolso_sin_respuesta':
      return c.reembolso?.montoCents ?? null;
  }
}

/** Quién, cuánto y cuándo de cualquier cosa (también de las que no tienen frase). */
export function datosDe(c: CosaPorRevisar): DatosPorRevisar {
  const cuando = c.kind === 'reembolso_sin_respuesta' && c.reembolso ? c.reembolso.pedidoEn : (c.aviso?.recibido ?? c.createdAt);
  return { id: c.id, alumna: c.venta?.alumna ?? null, montoCents: montoDe(c), cuando, ventaId: c.venta?.id ?? null };
}

/** Por qué no cuadró un aviso que mete dinero con venta conocida (DIBUJO-s §3): por la nota que le dejó `aplicarAvisoTx`. */
type CausaConVenta = 'monto' | 'noconf' | 'ref' | 'gen';
function causaDe(a: NonNullable<CosaPorRevisar['aviso']>): CausaConVenta {
  if (!esPagoQueLlega(a.tipo)) return 'gen';
  switch (a.nota) {
    case NOTAS_AVISO.monto:
    case NOTAS_AVISO.moneda:
    case NOTAS_AVISO.noCubre:
      return 'monto';
    case NOTAS_AVISO.noConfirma:
      return 'noconf';
    case NOTAS_AVISO.otraReferencia:
    case NOTAS_AVISO.sinReferencia:
      return 'ref';
    default:
      // Cualquier otra causa, también las que se sumen después: la general (DIBUJO-s §6.10).
      return 'gen';
  }
}

/** El aviso en error: ya lo aplicó el reloj, el reloj lo sigue intentando, o ya no se intenta solo. */
type EnError = 'listo' | 'reintenta' | 'ya_no';
function enErrorDe(a: NonNullable<CosaPorRevisar['aviso']>): EnError {
  if (a.aplicado) return 'listo';
  // `next_try_at` se queda al procesarse: solo cuenta mientras el aviso siga en `error` (lo toma el reloj, reloj.ts).
  return a.result === 'error' && a.siguienteIntento !== null ? 'reintenta' : 'ya_no';
}

/**
 * La frase de arriba, si un dibujo la trae. En lo ya revisado, el aviso en error lleva la de P16H («Lo seguimos
 * intentando», como el de Elena Koh, que se anotó solo): lo revisado no enseña cómo está hoy.
 */
function queDe(c: CosaPorRevisar, revisada: boolean): string | null {
  const alumna = c.venta?.alumna;
  switch (c.kind) {
    case 'sin_entregar': {
      const r = c.renglon;
      if (!alumna || !r) return null;
      if (!r.muestra) return `${nombreDePila(alumna.nombre)} pagó ${r.nombre}, pero no se le pudieron cargar.`;
      // La muestra que tomó otra cuenta con su celular (MUESTRA_YA_USADA): «ya la había tomado» no sería cierto. Sin dibujo.
      return r.problema === MUESTRA_UNA_VEZ ? `${nombreDePila(alumna.nombre)} pagó la clase muestra, pero ya la había tomado.` : null;
    }
    case 'pago_de_mas':
      if (!alumna || !c.pago) return null;
      // La cancelada o vencida con un pago de más es el pago tardío de T1 y M5 (aplicar.ts, `cerradaConOtraPagada`): otra
      // compra ya pagada. Ninguna de las dos frases dice cómo se cerró.
      return c.venta?.status === 'cancelada' || c.venta?.status === 'vencida' ? `${nombreDePila(alumna.nombre)} pagó una compra que ya se había cerrado.` : `${nombreDePila(alumna.nombre)} pagó dos veces la misma compra.`;
    case 'aviso_error': {
      const a = c.aviso;
      if (!a) return null;
      if (revisada) return 'Un pago no se pudo anotar. Lo seguimos intentando.';
      const e = enErrorDe(a);
      return e === 'listo' ? 'Un pago tardó en anotarse. Ya quedó.' : e === 'reintenta' ? 'Un pago no se pudo anotar. Lo seguimos intentando.' : 'Un pago no se pudo anotar.';
    }
    case 'aviso_no_cuadra': {
      const a = c.aviso;
      if (!a) return null;
      if (a.tipo === 'contracargo') return !c.venta ? 'Un banco reclamó un pago que no reconocemos.' : alumna ? `El banco de ${nombreDePila(alumna.nombre)} reclamó un pago.` : null;
      if (a.tipo === 'reembolso.externo') return 'Se devolvió dinero desde Conekta.';
      if (!c.venta) return esPagoQueLlega(a.tipo) && !c.pago && !c.reembolso ? 'Llegó un pago que no reconocemos.' : null;
      if (!alumna) return null;
      const nombre = nombreDePila(alumna.nombre);
      switch (causaDe(a)) {
        case 'monto':
          return `Llegó un pago de ${nombre} por otro monto.`;
        case 'noconf':
          return `Llegó un aviso de pago de ${nombre}, pero Conekta no lo confirma.`;
        case 'ref':
          return `Llegó un pago de ${nombre} con otra referencia.`;
        case 'gen':
          return `Llegó un aviso de la compra de ${nombre} que no cuadra.`;
      }
    }
    case 'reembolso_fallido':
      return alumna && c.reembolso ? `No se pudo devolver el dinero a ${nombreDePila(alumna.nombre)}.` : null;
    case 'reembolso_sin_respuesta':
      return alumna && c.reembolso ? `La devolución de ${nombreDePila(alumna.nombre)} lleva más de 3 días sin respuesta.` : null;
  }
}

/**
 * El pago de más del que ya llegó una devolución desde Conekta, se puede anotar y todavía no hay nada anotado: va sin frase de
 * dinero (aprobado el 2026-12-22). «No se han devuelto» junto a «Se devolvió dinero desde Conekta.», en la otra tarjeta, se contradice.
 */
const avisadoSinAnotar = (c: CosaPorRevisar) => c.kind === 'pago_de_mas' && !!c.pago && c.pago.devolucionOContracargo && c.sePuedeAnotarDevuelto && c.pago.devueltoCents === 0;

/** Cómo está hoy ese dinero, si un dibujo trae su frase para ese estado. */
function estadoDe(c: CosaPorRevisar, now: Date): TarjetaPorRevisar['estado'] | null {
  switch (c.kind) {
    case 'sin_entregar':
      return { icono: 'banknote', frase: 'Cobrado. No se ha devuelto.' };
    case 'pago_de_mas': {
      if (!c.pago) return null;
      const { devueltoCents } = c.pago;
      // Ya llegó una devolución desde Conekta o un contracargo de este pago: «No se han devuelto» no se sabe. Sin frase. Solo con
      // una parte ya anotada y sin contracargo (`sePuedeAnotarDevuelto`), la del dibujo: dice lo anotado (DIBUJO-v §3).
      if (c.pago.devolucionOContracargo && (!c.sePuedeAnotarDevuelto || avisadoSinAnotar(c))) return null;
      // Lo de la venta, topado por lo que falta de este pago: dos pagos tardíos de la misma venta no dicen cada uno que sobra todo.
      const sobran = Math.min(c.venta?.porDevolverCents ?? 0, c.pago.faltaCents);
      // Sin nada por devolver, «Sobran $0» sería falso, y ningún dibujo trae otra.
      if (sobran <= 0) return null;
      return { icono: 'banknote', frase: `Sobran ${formatMXN(sobran)}. ${devueltoCents > 0 ? `Ya se devolvieron ${formatMXN(devueltoCents)}.` : 'No se han devuelto.'}` };
    }
    case 'aviso_error': {
      const a = c.aviso;
      if (!a) return null;
      const e = enErrorDe(a);
      if (e === 'listo') return { icono: 'circle-check', frase: 'Ya está anotado en su venta.' };
      if (e === 'ya_no') return { icono: 'triangle-alert', frase: 'Sin anotar, y ya no se intenta solo. Avísale a Soporte.' };
      const siguiente = a.siguienteIntento as Date;
      // Una hora ya pasada (el reloj aún no lo toma) u otro día: el dibujo no trae frase para decirlo; no se inventa.
      if (siguiente.getTime() <= now.getTime() || studioDate(siguiente) !== studioDate(now)) return null;
      const hora = studioTime(siguiente);
      return { icono: 'rotate-cw', frase: `Sin anotar. Se intenta otra vez a ${laOLas(hora)} ${timeLabel(hora)}.` };
    }
    case 'aviso_no_cuadra': {
      const a = c.aviso;
      if (!a) return null;
      // El contracargo todavía no se anota (llega con el 3d).
      if (a.tipo === 'contracargo') return { icono: 'landmark', frase: c.venta ? 'Lo retuvo el banco. No está anotado en su venta.' : 'Lo retuvo el banco. No tiene venta.' };
      if (a.tipo === 'reembolso.externo' && c.pago && c.pago.devueltoCents > 0) {
        // Con algo ya anotado de ese pago (DIBUJO-v §3). Lo que sobra solo se dice si se puede anotar (con un contracargo no se sabe).
        if (c.pago.faltaCents === 0) return { icono: 'banknote', frase: 'Ya está anotado.' };
        return c.sePuedeAnotarDevuelto ? { icono: 'banknote', frase: `Ya está anotado. Sobran ${formatMXN(c.pago.faltaCents)}.` } : null;
      }
      if (a.tipo === 'reembolso.externo') return { icono: 'banknote', frase: c.venta ? 'Ya salió de la cuenta. No está anotado en su venta.' : 'Ya salió de la cuenta. No sabemos de qué venta.' };
      if (!c.venta) return { icono: 'circle-help', frase: 'Está en Conekta, sin venta.' };
      switch (causaDe(a)) {
        case 'monto':
          return { icono: 'banknote', frase: `Está en Conekta, sin anotar. Su compra es de ${formatMXN(c.venta.totalCents)}.` };
        case 'noconf':
          return { icono: 'circle-help', frase: 'No sabemos si se cobró. Revísalo en Conekta.' };
        case 'ref':
          return { icono: 'banknote', frase: 'Está en Conekta, sin anotar en su venta.' };
        case 'gen':
          return { icono: 'circle-help', frase: 'No se anotó en su venta. Revísalo en Conekta.' };
      }
    }
    case 'reembolso_fallido':
      // Ya se volvió a pedir (un reintento que no falló): «Sigue en la cuenta» sería falso, y ningún dibujo trae otra.
      return c.reembolso?.reintento && c.reembolso.reintento.status !== 'fallido' ? null : { icono: 'banknote', frase: 'Sigue en la cuenta del estudio.' };
    case 'reembolso_sin_respuesta':
      return c.reembolso ? { icono: 'clock', frase: `Pedida el ${diaDe(c.reembolso.pedidoEn, now)}. El banco no ha contestado.` } : null;
  }
}

/** La tarjeta de una cosa por revisar, con sus dos frases; null si algún dibujo no trae alguna (salvo `avisadoSinAnotar`, que va solo con la de arriba). El monto, de `datosDe`. */
export function tarjetaDe(c: CosaPorRevisar, now: Date): TarjetaPorRevisar | null {
  const que = queDe(c, false);
  const estado = que === null ? null : estadoDe(c, now);
  if (que === null || (estado === null && !avisadoSinAnotar(c))) return null;
  return { ...datosDe(c), que, estado };
}

/** La tarjeta de lo ya revisado: la frase de arriba (o null), el mismo monto que en «Por revisar», la nota y quién · cuándo. */
export function revisadaDe(c: CosaRevisada, now: Date): RevisadaPorRevisar {
  return { ...datosDe(c), que: queDe(c, true), nota: c.revision.nota, por: `${c.revision.porNombre} · ${fechaYHoraDe(c.revision.en, now)}` };
}
