import { inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { esperaEnFila, haySiguiente, type PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, dayMonth, daysBetween, studioDate } from '@/lib/booking/time';
import { loadPausas, type Pausa } from './congelar';
import { MESES, weekdayDateLabel } from './fechas';
import { filaTexto, nombrePaquete, pausaAceptadaTexto } from './mis-clases-textos';
import { finDePausa } from './pausa';

/*
 * Tu paquete, como lo pinta el boleto de Paquetes (spec, sección 5; `tuPaq` y `PAQ` del diseño). Solo lee.
 * Con las mismas convenciones que el saldo (`saldo.ts`) y Mis clases (`paquetesVigentes`):
 * - vigente es `expiresOn >= hoy` (el día que vence todavía cuenta);
 * - «con clases» es Ilimitado (`classes === null`) o saldo mayor a cero;
 * - la pausa aceptada sale de `p.pauses` (`loadPackages`): «en pausa» es una que no ha terminado (`to >= hoy`), la que
 *   empieza primero, y ya empezó si `from <= hoy`. No sale de `loadPausas`, que con una solicitud en revisión del mismo
 *   paquete devuelve solo esa y escondería la pausa en curso. La solicitud en revisión sí sale de `loadPausas` (2d).
 *   Al aceptarse, `expiresOn` ya trae los días de la pausa (`resolveFreeze`), así que la fecha no se vuelve a sumar.
 *   Dos pausas pegadas (del 8 al 10 y del 11 al 15) son una sola, del 8 al 15 (`finDePausa`).
 * - los paquetes en fila (`esperaEnFila`, H2) no se pintan: el boleto enseña el que usa y «Después: …» (decisión 7,
 *   2026-12-04). Uno cuyo paquete de adelante ya no tiene clases y empieza otro día no espera a nada: se pinta como «un
 *   paquete que empieza otro día» (el caso raro, decidido por Fable el 2026-12-05). Con varios a la vez y otro en fila,
 *   también «Después: …» (decidido por el usuario el 2026-12-05).
 * - por vencer («vence en 5 días» en tierra) solo si no tiene otro paquete que lo siga (`haySiguiente`, como Mis clases y
 *   el aviso de vencer): con otro en fila sus clases siguen con ese (decidido por el usuario el 2026-12-05).
 * - con varios a la vez y todos los que ya corren en pausa hoy, la pausa se dice como con uno: el copo y «Sigue el…», el
 *   día más próximo en que vuelve a poder usar uno (decidido por el usuario el 2026-12-05).
 * - con varios a la vez y solo uno con su pausa o su solicitud en revisión, el renglón del estado lo dice como con uno y
 *   nombra cuál, en un segundo renglón como `subPc` de Mis clases (E5 y J3, decidido por el usuario el 2026-12-08).
 *   Con dos o más a la vez, sigue como antes: está por decidir.
 */

type Uno = { quedan: number | null; de: number | null; empieza: string; vence: string; venceEnDias: number | null };
/** La pausa aceptada que no ha terminado (`ya`: ya empezó) y la solicitud en revisión de un paquete. */
type EstadoPausa = { pausa: { from: string; to: string; ya: boolean } | null; revision: { from: string; to: string } | null };
export type TuPaquete =
  | { kind: 'sin' }
  | { kind: 'terminado' }
  | (Uno &
      EstadoPausa & {
      kind: 'uno';
      /** El nombre del primero que espera en fila, o null. */
      despues: string | null;
      /** Las clases que le quedan a cada uno de los que esperan en fila (null = Ilimitado), para la tarjeta del menú. */
      fila: { quedan: number | null }[];
    })
  | {
      kind: 'varios';
      quedan: number;
      ilimitado: boolean;
      paquetes: (Pick<Uno, 'quedan' | 'de' | 'vence'> & EstadoPausa & { nombre: string | null })[];
      /** Los que esperan en fila detrás (no se pintan en el boleto; la tarjeta del menú los suma). */
      fila: { quedan: number | null }[];
      /** El nombre del primero que espera en fila, o null («Después: …», como con uno). */
      despues: string | null;
      /** Todos los que ya corren están en pausa hoy: el día más próximo en que vuelve a poder usar uno. Si no, null. */
      sigue: string | null;
    };

/** Del que vence primero al último («Se usan primero las que vencen antes»); si empatan, el que empezó antes. */
const porVencer = (a: PackageView, b: PackageView) => a.expiresOn.localeCompare(b.expiresOn) || a.startsOn.localeCompare(b.startsOn) || a.id.localeCompare(b.id);

export function tuPaquete(pkgs: PackageView[], pausas: Map<string, Pausa>, today: string, rules: Pick<BookingRules, 'venceAvisoDias'>, nombres: Map<string, string> = new Map()): TuPaquete {
  if (pkgs.length === 0) return { kind: 'sin' };
  const conClases = (p: PackageView) => p.expiresOn >= today && (p.classes === null || p.balance > 0);
  // Los que esperan en fila (H2) no cuentan para «varios» ni para «empieza otro día»: el primero sale en «Después: …».
  const espera = (p: PackageView) => esperaEnFila(p, pkgs, today);
  const fila = pkgs.filter((p) => espera(p) && conClases(p)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const vivos = pkgs.filter((p) => conClases(p) && !espera(p)).sort(porVencer);
  if (vivos.length === 0) return { kind: 'terminado' };
  const quedan = (p: PackageView) => (p.classes === null ? null : p.balance);
  const despues = fila[0] ? (nombres.get(fila[0].id) ?? null) : null;
  if (vivos.length > 1) {
    return {
      kind: 'varios',
      quedan: vivos.reduce((n, p) => n + (p.classes === null ? 0 : p.balance), 0),
      ilimitado: vivos.some((p) => p.classes === null),
      paquetes: vivos.map((p) => ({ quedan: quedan(p), de: p.classes, vence: p.expiresOn, ...estadoPausa(p, pausas, today), nombre: nombres.get(p.id) ?? null })),
      fila: fila.map((x) => ({ quedan: quedan(x) })),
      despues,
      sigue: sigueTodos(vivos, today),
    };
  }
  const p = vivos[0];
  const dias = daysBetween(today, p.expiresOn);
  return {
    kind: 'uno',
    quedan: quedan(p),
    de: p.classes,
    empieza: p.startsOn,
    vence: p.expiresOn,
    venceEnDias: p.startsOn <= today && dias <= rules.venceAvisoDias && !haySiguiente(pkgs, p.id, today) ? dias : null,
    ...estadoPausa(p, pausas, today),
    despues,
    fila: fila.map((x) => ({ quedan: quedan(x) })),
  };
}

/** La pausa aceptada que no ha terminado (la que empieza primero; dos pegadas son una) y la solicitud en revisión. */
function estadoPausa(p: PackageView, pausas: Map<string, Pausa>, today: string): EstadoPausa {
  const pz = pausas.get(p.id);
  const enPausa = p.pauses.filter((x) => x.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
  return {
    pausa: enPausa ? { from: enPausa.from, to: finDePausa(p.pauses, enPausa.to), ya: enPausa.from <= today } : null,
    revision: pz?.estado === 'revision' ? { from: pz.from, to: pz.to } : null,
  };
}

/**
 * El renglón del estado de la pausa (H3), el mismo con uno y con varios: en pausa («En pausa · sigue el…», el día
 * siguiente al último de la pausa, decisión 3), la pausa aceptada que todavía no empieza (con sus fechas, como Mis
 * clases, revisión C3) o la solicitud en revisión. `nombre`: con varios, cuál paquete, en el segundo renglón (E5).
 */
function estadoTexto(e: EstadoPausa, nombre: string | null): TuPaqueteVista['estado'] {
  const con = (...partes: (string | null)[]) => partes.filter((x) => x !== null).join(' · ') || null;
  if (e.pausa?.ya) return { texto: `En pausa · sigue el ${dayMonth(addDays(e.pausa.to, 1))}`, detalle: con(nombre), href: '/mis-clases' };
  if (e.pausa) return { texto: 'Pausa aceptada', detalle: con(nombre, pausaAceptadaTexto(e.pausa.from, e.pausa.to)), href: '/mis-clases' };
  if (e.revision) return { texto: 'En revisión', detalle: con(nombre), href: '/mis-clases' };
  return null;
}

/**
 * Con varios a la vez: si todos los que ya corren están en pausa hoy, el día en que vuelve a poder usar uno (el siguiente
 * al último de la pausa que termina primero; o el día que empieza uno que todavía no empieza, si es antes). Si alguno
 * corre sin pausa, o ninguno empezó, null.
 */
function sigueTodos(vivos: PackageView[], today: string): string | null {
  const corren = vivos.filter((p) => p.startsOn <= today);
  if (corren.length === 0) return null;
  const dias: string[] = [];
  for (const p of corren) {
    const hoy = p.pauses.find((x) => x.from <= today && today <= x.to);
    if (!hoy) return null;
    dias.push(addDays(finDePausa(p.pauses, hoy.to), 1));
  }
  for (const p of vivos) if (p.startsOn > today) dias.push(p.startsOn);
  return dias.sort()[0];
}

export type PieAccion = { id: 'movimientos'; label: string; href: string };
export type TuPaqueteVista = {
  /** El número del talón; null = ∞. */
  big: number | null;
  /** Abajo del número: «clases», «clase» o «sin límite». */
  unidad: string;
  titulo: string;
  sub: string;
  /** Lo que va en tierra después de `sub` («vence en 5 días»). */
  acento: string | null;
  /** El número apagado (en pausa). */
  apagado: boolean;
  /** Con varios paquetes: uno por renglón. */
  renglones: { titulo: string; sub: string }[];
  nota: string | null;
  /** Abajo del boleto: el paquete que empieza otro día. */
  aviso: { icono: 'cal'; texto: string } | null;
  /**
   * H3: el estado de la pausa en palabras; al tocarlo lleva a Mis clases. `detalle`: un segundo renglón, en la pausa
   * aceptada que todavía no empieza («Del 8 al 12 de diciembre. Esos días no corren y no podrás reservar.», revisión C3)
   * y, con varios paquetes, el nombre del que tiene la pausa («Paquete 8 clases», E5; unido a las fechas con « · »).
   */
  estado: { texto: string; detalle: string | null; href: '/mis-clases' } | null;
  /** Decisión 7: «Después: Paquete 12 clases», sin la frase. */
  despues: string | null;
  /**
   * Lo que la tarjeta del saldo del menú (`saldoCardTexto`) dice distinto del boleto; null = lo mismo que el boleto.
   * - En pausa: «Sigue el 16 dic» con el copo (`.lado-p.en-pausa`); el boleto ya lo dice en el renglón del estado (H3).
   * - Con uno en fila: la suma de todas sus clases, como `saldoResumen` y Tu cuenta (decisión 4 del 2026-12-04), con la
   *   forma de «varios» («20 clases te quedan · en 2 paquetes»); el boleto enseña solo el que usa.
   */
  tarjeta: Tarjeta | null;
  /** Solo «Ver movimientos» (H3). Vacío sin paquete. */
  pie: PieAccion[];
  /** Abajo del título de «Ver movimientos»: «Te quedan 7 de 8 · vence 30 dic». */
  resumen: string;
  /** Lo que dice el lector de pantalla del boleto. */
  aria: string;
};

/** H3 (2026-12-04): «Congelar», «Quitar la pausa» y «Ver mi solicitud» viven en Mis clases; el pie se queda con este. */
const MOV: PieAccion = { id: 'movimientos', label: 'Ver movimientos', href: '/paquetes?ver=movimientos' };

const clases = (n: number) => (n === 1 ? 'clase' : 'clases');
const venceEn = (n: number) => (n === 0 ? 'vence hoy' : n === 1 ? 'vence mañana' : `vence en ${n} días`);
const masPaquetes = (n: number) => `${n} ${n === 1 ? 'paquete' : 'paquetes'} más`;

/** «del 8 al 15 de diciembre»; en meses distintos, «del 28 de noviembre al 3 de diciembre». */
export function rangoLargo(from: string, to: string): string {
  const [, m1, d1] = from.split('-').map(Number);
  const [, m2, d2] = to.split('-').map(Number);
  return m1 === m2 ? `del ${d1} al ${d2} de ${MESES[m2 - 1]}` : `del ${d1} de ${MESES[m1 - 1]} al ${d2} de ${MESES[m2 - 1]}`;
}

/** Lo que dice la tarjeta del menú cuando no es lo del boleto (`TuPaqueteVista.tarjeta`). */
type Tarjeta = { big: number | null; titulo: string; sub: string; acento: string | null; copo: boolean; apagado: boolean };

const vacia: Pick<TuPaqueteVista, 'acento' | 'apagado' | 'renglones' | 'nota' | 'aviso' | 'estado' | 'despues' | 'tarjeta'> = {
  acento: null,
  apagado: false,
  renglones: [],
  nota: null,
  aviso: null,
  estado: null,
  despues: null,
  tarjeta: null,
};

/**
 * La tarjeta del menú con uno o más en fila: todas sus clases sumadas, como `saldoResumen` (un Ilimitado que espera no
 * corre todavía: solo cuenta el que usa). En pausa dice la pausa con el número sumado; si no, la forma de «varios».
 */
function tarjetaConFila(t: Extract<TuPaquete, { kind: 'uno' }>, verbo: ['queda', 'quedan'] | ['espera', 'esperan'], sigue: string | null): Tarjeta {
  const otros = t.fila.length;
  if (t.quedan === null) {
    return sigue
      ? { big: null, titulo: 'Ilimitado, en pausa', sub: sigue, acento: null, copo: true, apagado: true }
      : { big: null, titulo: 'Paquete ilimitado', sub: `y ${masPaquetes(otros)}`, acento: null, copo: false, apagado: false };
  }
  const total = t.fila.reduce((n, x) => n + (x.quedan ?? 0), t.quedan);
  return sigue
    ? { big: total, titulo: `${clases(total)}, en pausa`, sub: sigue, acento: null, copo: true, apagado: true }
    : { big: total, titulo: `${clases(total)} te ${total === 1 ? verbo[0] : verbo[1]}`, sub: `en ${otros + 1} paquetes`, acento: null, copo: false, apagado: false };
}

/** Lo que oye el lector de pantalla: el número con su título y lo de abajo. Sin paquete, sin el 0 (revisión del plan, 26). */
function ariaDe(v: Omit<TuPaqueteVista, 'aria'>, sin: boolean): string {
  if (sin) return `Tu paquete: aún sin paquete. ${v.sub}`;
  return `Tu paquete: ${v.big === null ? v.titulo.replace(/^Paquete /, '').toLowerCase() : `${v.big} ${v.titulo}`}, ${v.sub.charAt(0).toLowerCase()}${v.sub.slice(1)}${v.acento ?? ''}`;
}

/** Los textos del boleto (`PAQ` de mas-comp.js y mas-2c.js) y lo que lleva su pie (F2). */
export function tuPaqueteVista(t: TuPaquete, today: string): TuPaqueteVista {
  const armar = (v: Omit<TuPaqueteVista, 'aria'>): TuPaqueteVista => ({ ...v, aria: ariaDe(v, t.kind === 'sin') });
  switch (t.kind) {
    case 'sin':
      return armar({ ...vacia, big: 0, unidad: 'clases', titulo: 'Aún sin paquete', sub: 'Elige el tuyo', pie: [], resumen: '' });
    case 'terminado':
      return armar({ ...vacia, big: 0, unidad: 'clases', titulo: 'clases te quedan', sub: 'Se terminó', pie: [MOV], resumen: 'Tu paquete se terminó' });
    case 'varios': {
      const otros = t.paquetes.length - 1;
      // Con otros en fila, la tarjeta del menú los suma (decisión 4); el boleto enseña los que usa.
      const enFila = t.fila.length;
      const total = t.fila.reduce((n, x) => n + (x.quedan ?? 0), t.quedan);
      // Todos en pausa hoy: como con uno (el número apagado, el renglón «En pausa · sigue el…» y, en el menú, el copo
      // con «Sigue el…» y el número sumado; decidido por el usuario el 2026-12-05).
      const sigue = t.sigue ? dayMonth(t.sigue) : null;
      // E5 (2026-12-08): si solo uno tiene su pausa o su solicitud en revisión, el renglón lo dice como con uno y nombra
      // cuál. Con dos o más, como antes (todos en pausa: «En pausa · sigue el…» sin nombre; si no, nada): por decidir.
      // Con todos los que corren en pausa manda el día en que vuelve a poder usar uno (M2, 2026-12-05): el nombre va solo
      // si ese día es el de su pausa (si otro empieza antes, la fecha no es la suya y se dice como antes).
      const conEstado = t.paquetes.filter((p) => p.pausa || p.revision);
      const suyo = conEstado.length === 1 ? estadoTexto(conEstado[0], conEstado[0].nombre && nombrePaquete(conEstado[0].nombre)) : null;
      const estado = sigue
        ? suyo?.texto === `En pausa · sigue el ${sigue}`
          ? suyo
          : { texto: `En pausa · sigue el ${sigue}`, detalle: null, href: '/mis-clases' as const }
        : suyo;
      const enPausa = (n: number) => (t.ilimitado ? 'Ilimitado, en pausa' : `${clases(n)}, en pausa`);
      const tarjeta: Tarjeta | null = sigue
        ? { big: t.ilimitado ? null : total, titulo: enPausa(total), sub: `Sigue el ${sigue}`, acento: null, copo: true, apagado: true }
        : enFila === 0
          ? null
          : t.ilimitado
            ? { big: null, titulo: 'Paquete ilimitado', sub: `y ${masPaquetes(otros + enFila)}`, acento: null, copo: false, apagado: false }
            : { big: total, titulo: `${clases(total)} te ${total === 1 ? 'queda' : 'quedan'}`, sub: `en ${t.paquetes.length + enFila} paquetes`, acento: null, copo: false, apagado: false };
      return armar({
        ...vacia,
        big: t.ilimitado ? null : t.quedan,
        unidad: t.ilimitado ? 'sin límite' : clases(t.quedan),
        titulo: sigue ? enPausa(t.quedan) : t.ilimitado ? 'Paquete ilimitado' : `${clases(t.quedan)} te ${t.quedan === 1 ? 'queda' : 'quedan'}`,
        apagado: !!sigue,
        estado,
        despues: t.despues ? filaTexto(t.despues).titulo : null,
        sub: t.ilimitado ? `y ${masPaquetes(otros)}` : `en ${t.paquetes.length} paquetes`,
        renglones: t.paquetes.map((p) => ({
          titulo: p.quedan === null ? 'Ilimitado' : `${p.quedan} de ${p.de} ${clases(p.de ?? 0)}`,
          sub: `${p.quedan === null || p.quedan === 1 ? 'vence' : 'vencen'} el ${dayMonth(p.vence)}`,
        })),
        nota: 'Se usan primero las que vencen antes.',
        tarjeta,
        pie: [MOV],
        resumen: sigue ? `En pausa · sigue el ${sigue}` : t.ilimitado ? `Ilimitado y ${masPaquetes(otros)}` : `Te quedan ${t.quedan} en ${t.paquetes.length} paquetes`,
      });
    }
    case 'uno': {
      const big = t.quedan;
      const unidad = big === null ? 'sin límite' : clases(big);
      // Decisión 7: solo el título, sin la frase «Empieza cuando…» (`filaTexto` da `{ titulo, detalle }`, tarea 24).
      const despues = t.despues ? filaTexto(t.despues).titulo : null;
      if (t.empieza > today) {
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: big === null ? 'Paquete ilimitado' : `${clases(big)} te ${big === 1 ? 'espera' : 'esperan'}`,
          sub: `Empieza el ${dayMonth(t.empieza)}`,
          aviso: { icono: 'cal', texto: `Empieza el ${weekdayDateLabel(t.empieza)}. Ya puedes apartar clases de ese día en adelante.` },
          despues,
          tarjeta: t.fila.length > 0 ? tarjetaConFila(t, ['espera', 'esperan'], null) : null,
          pie: [MOV],
          resumen: `Empieza el ${dayMonth(t.empieza)} · vence ${dayMonth(t.vence)}`,
        });
      }
      // Por vencer: la fecha cambia por el acento en tierra («de 8 · » + «vence en 5 días», como el diseño). En pausa no:
      // sus días no corren.
      const acento = t.venceEnDias === null || t.pausa?.ya ? null : venceEn(t.venceEnDias);
      const fecha = acento ? '' : `vence ${dayMonth(t.vence)}`;
      const sub = big === null ? fecha : `de ${t.de} · ${fecha}`;
      if (t.pausa?.ya) {
        // Una sola fecha en todos lados: el día en que vuelve a reservar, el siguiente al último de la pausa (decisión 3).
        // Con el estado en su renglón, `sub` vuelve a la fecha de siempre (`expiresOn` ya trae los días de la pausa).
        const sigue = dayMonth(addDays(t.pausa.to, 1));
        return armar({
          ...vacia,
          big,
          unidad,
          titulo: big === null ? 'Ilimitado, en pausa' : `${clases(big)}, en pausa`,
          sub,
          apagado: true,
          estado: estadoTexto(t, null),
          despues,
          tarjeta:
            t.fila.length > 0
              ? tarjetaConFila(t, ['queda', 'quedan'], `Sigue el ${sigue}`)
              : { big, titulo: big === null ? 'Ilimitado, en pausa' : `${clases(big)}, en pausa`, sub: `Sigue el ${sigue}`, acento: null, copo: true, apagado: true },
          pie: [MOV],
          resumen: `En pausa · sigue el ${sigue}`,
        });
      }
      // Una pausa aceptada que todavía no empieza: el mismo texto que Mis clases (revisión C3); o la solicitud en revisión.
      const estado = estadoTexto(t, null);
      return armar({
        ...vacia,
        big,
        unidad,
        titulo: big === null ? 'Paquete ilimitado' : `${clases(big)} te ${big === 1 ? 'queda' : 'quedan'}`,
        sub,
        acento,
        estado,
        despues,
        tarjeta: t.fila.length > 0 ? tarjetaConFila(t, ['queda', 'quedan'], null) : null,
        pie: [MOV],
        resumen: big === null ? `Ilimitado · vence ${dayMonth(t.vence)}` : `Te quedan ${big} de ${t.de} · vence ${dayMonth(t.vence)}`,
      });
    }
  }
}

/** Lo que dice la tarjeta del saldo del menú de computadora. */
export type SaldoCardTexto = {
  /** El número grande; «∞» si es ilimitado. */
  big: number | '∞';
  title: string;
  sub: string;
  /** Lo que va en tierra después de `sub` («vence en 5 días»). */
  acento: string | null;
  /** El copo junto a `sub` (en pausa). */
  copo: boolean;
  /** El número apagado (en pausa). */
  apagado: boolean;
  /** Sin paquete: el lector de pantalla no dice el 0. */
  sinNumero?: true;
};

/**
 * La tarjeta del saldo del menú de computadora (`.lado-p` del diseño) dice lo mismo que el boleto de Paquetes: sale de
 * la misma vista, así que no se separan (por vencer, dos paquetes, empieza otro día, Ilimitado). En pausa y con uno en
 * fila dice lo suyo (`TuPaqueteVista.tarjeta`).
 */
export function saldoCardTexto(v: TuPaqueteVista, sinPaquete: boolean): SaldoCardTexto {
  const c: Tarjeta = v.tarjeta ?? { big: v.big, titulo: v.titulo, sub: v.sub, acento: v.acento, copo: false, apagado: v.apagado };
  return { big: c.big ?? '∞', title: c.titulo, sub: c.sub, acento: c.acento, copo: c.copo, apagado: c.apagado, ...(sinPaquete ? { sinNumero: true as const } : {}) };
}

/** Tu paquete de hoy, con sus textos. */
export async function loadTuPaquete(db: DbOrTx, studentId: string, now: Date): Promise<{ t: TuPaquete; vista: TuPaqueteVista; rules: BookingRules }> {
  const today = studioDate(now);
  const [pkgs, pausas, rules] = await Promise.all([loadPackages(db, studentId), loadPausas(db, studentId, now), getBookingRules(db)]);
  // Los nombres: de los que esperan en fila, para «Después: …» (decisión 7), y con varios a la vez, el del que tiene su
  // pausa o su solicitud (E5). Con uno solo no hacen falta.
  const ids = pkgs.length > 1 ? pkgs.map((p) => p.id) : [];
  const nombres = new Map(
    ids.length === 0
      ? []
      : (await db.select({ id: studentPackage.id, name: studentPackage.name }).from(studentPackage).where(inArray(studentPackage.id, ids))).map((r) => [r.id, r.name] as const),
  );
  const t = tuPaquete(pkgs, pausas, today, rules, nombres);
  return { t, vista: tuPaqueteVista(t, today), rules };
}
