import { and, count, desc, eq, gt, gte, inArray, isNull, like, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { auditLog, booking, classSession, setting, student, studentNotification } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { kickDelivery } from '@/lib/avisos/empujon';
import { inBookingTx } from '@/lib/booking/core';
import { HOUR } from '@/lib/booking/decide';
import { avisoReglaDe, notices, type AvisoRegla, type Notice } from '@/lib/booking/notices';
import {
  BOOKING_RULES_KEY,
  DEFAULT_BOOKING_RULES,
  META_MAX,
  bookingRulesSchema,
  getBookingRules,
  guardarReglasTx,
  reglasDe,
  type BookingRules,
} from '@/lib/booking/rules';
import { addDays, dayMonth, isRealDate, studioDate, studioInstant } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { enTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';
import { cuantasUsanLaApp, usanLaApp } from './alcance';

/*
 * Ajustes › Políticas (dibujo del bloque 3, p9 y p10; plan de la 2b, rama 2, decisión 4). Las reglas de
 * `bookingRulesSchema` menos `abreDias` (va en el horario). El tipo y los límites salen del esquema; aquí solo el
 * grupo, el título y la unidad. Cada regla trae su marca (el valor que se leyó): dos personas chocan solo si tocan la
 * misma. Recepción lee (`ajustes.ver`); cambiar pide `politicas.editar`. Subir «Cancela sin perder su clase» pide desde
 * cuándo vale (decisión 12, tarea 2b): hasta ese día vale la de antes para todas. `valeDesde` no es una regla: guarda ese
 * cambio.
 */

export const ABRE_DIAS_EN_HORARIO = 'Cuántos días ven las alumnas se cambia en «El horario de siempre».';
const REVISA = 'Revisa los datos.';
const METAS = 'Elige de 1 a 12 metas.';
const UNA_META = `Cada meta es un número de clases, de 1 a ${META_MAX.toLocaleString('es-MX')}.`;

export type Unidad = 'minutos' | 'horas' | 'días' | 'clases';
type Definicion = { clave: string; titulo: string; unidad?: Unidad };
type Grupo = { id: string; titulo: string; reglas: readonly Definicion[] };

/**
 * Los grupos, en el orden del dibujo (p9). Una regla que el esquema aún no trae no sale, y un grupo sin reglas
 * tampoco («Para seguimiento» llega con `sinVenirDias` y `nuevaDias`, del plan del Inicio, y `renuevaDias`, de la 4b §7.4). Una regla nueva del
 * esquema va aquí, en su grupo, con su título (la prueba lo exige).
 */
export const GRUPOS_POLITICAS: readonly Grupo[] = [
  {
    id: 'reservar',
    titulo: 'Reservar',
    reglas: [
      { clave: 'cierraMinutos', titulo: 'Se puede reservar', unidad: 'minutos' },
      { clave: 'llegaMinutosAntes', titulo: 'Le pedimos llegar', unidad: 'minutos' },
    ],
  },
  { id: 'cancelar', titulo: 'Cancelar', reglas: [{ clave: 'cancelarHoras', titulo: 'Cancela sin perder su clase', unidad: 'horas' }] },
  {
    id: 'espera',
    titulo: 'Lista de espera',
    reglas: [
      { clave: 'esperaMinutosOferta', titulo: 'Tiempo para tomar un lugar', unidad: 'minutos' },
      { clave: 'esperaDejaDeOfrecerMinutos', titulo: 'El lugar va por turnos', unidad: 'minutos' },
      { clave: 'esperaSinTurnos', titulo: 'Sin turnos: es de quien lo tome' },
      { clave: 'esperaEnsenaLugar', titulo: 'Enseñarle su lugar en la fila' },
    ],
  },
  {
    id: 'ilimitado',
    titulo: 'Ilimitado',
    reglas: [
      { clave: 'ilimitadoPorDia', titulo: 'Clases por día', unidad: 'clases' },
      { clave: 'ilimitadoTardeGastaDia', titulo: 'Cancelar tarde gasta su día' },
    ],
  },
  { id: 'pausas', titulo: 'Pausas', reglas: [{ clave: 'pausaDiasMax', titulo: 'Días de pausa por paquete', unidad: 'días' }] },
  {
    id: 'avisos',
    titulo: 'Avisos a la alumna',
    reglas: [
      { clave: 'recordatorioHoras', titulo: 'Recordarle su clase', unidad: 'horas' },
      { clave: 'venceAvisoDias', titulo: 'Avisarle que su paquete vence', unidad: 'días' },
      { clave: 'pocasClases', titulo: 'Avisarle que le quedan pocas', unidad: 'clases' },
    ],
  },
  { id: 'camino', titulo: 'Tu camino', reglas: [{ clave: 'metas', titulo: 'Las metas que se festejan' }] },
  {
    id: 'equipo',
    titulo: 'El equipo',
    reglas: [
      { clave: 'listaAbreMinutos', titulo: 'Se puede pasar lista', unidad: 'minutos' },
      { clave: 'saludDiasAtras', titulo: 'Quien da la clase ve lo de salud', unidad: 'días' },
    ],
  },
  {
    id: 'seguimiento',
    titulo: 'Para seguimiento',
    reglas: [
      { clave: 'sinVenirDias', titulo: 'Sin venir', unidad: 'días' },
      { clave: 'nuevaDias', titulo: 'Nuevas', unidad: 'días' },
      { clave: 'renuevaDias', titulo: 'Renovación', unidad: 'días' },
    ],
  },
];

/** Un cambio que todavía no llega: las horas nuevas y el día de Cancún desde cuyas 00:00 valen. */
export type Programado = { valor: number; desde: string };
export type ReglaAjuste =
  | {
      clave: string;
      titulo: string;
      tipo: 'numero';
      unidad: Unidad;
      min: number;
      max: number;
      /** Lo que vale hoy. */
      valor: number;
      marca: string;
      /** Subirla pide «¿Desde cuándo vale?» (`REGLAS_CON_FECHA`). */
      conFecha: boolean;
      /** El cambio que viene, si hay uno. */
      programado: Programado | null;
    }
  | { clave: string; titulo: string; tipo: 'interruptor'; valor: boolean; marca: string }
  | { clave: string; titulo: string; tipo: 'metas'; valor: number[]; marca: string };
export type LecturaPoliticas = { grupos: { id: string; titulo: string; reglas: ReglaAjuste[] }[]; puedeCambiar: boolean };
export type ReglaCambiada = {
  regla: ReglaAjuste;
  /** Lo que valía (para el «Deshacer» de un interruptor y para la hoja). En una regla con fecha, lo que valía hoy. */
  antes: unknown;
  /** false si ya estaba así: no se escribió nada. */
  cambio: boolean;
  /**
   * Lo que los textos legales siguen diciendo con otro número (decisión 5), contra lo último decidido: la hoja avisa con
   * un botón a esa sección de Ajustes › Textos.
   */
  enTextos: EnTexto[];
  /**
   * Cambió una regla de `REGLAS_CON_FECHA`: la hoja ofrece «Avisar a las alumnas» (`avisarCambioRegla`) y dice cuál sale
   * y a cuántas. «Quitar el cambio» solo si a las alumnas se les había avisado que venía (decisión del usuario,
   * 2026-12-08); null: no se ofrece.
   */
  aviso: AvisoDeLaHoja | null;
};
/**
 * El aviso que ofrece la hoja al guardar: `cambia` («Cambia…» o «Cambió…», a las que usan la app) o `yaNoCambia` (solo a
 * las que sabían del cambio que se quitó), y a cuántas les llegaría.
 */
export type AvisoDeLaHoja = { tipo: 'cambia' | 'yaNoCambia'; alumnas: number };
/** «Avisar a las alumnas» cuando lo último que se guardó no tiene aviso (o es un «Quitar el cambio» del que no sabían). */
export const NADA_QUE_AVISAR = 'No hay nada que avisar.';
/** Lo que se guarda en `fields` de la bitácora de un «Quitar el cambio»: así se sabe sin leer el resumen. */
const QUITO_EL_CAMBIO = 'quitoElCambio';

/** Lo que enseña la ventana «¿Desde cuándo vale?» antes de guardar. */
export type VistaPrevia = {
  /** Reservas de pie a las que el cambio les quita tiempo para cancelar sin costo. */
  reservas: number;
  /** De cuántas alumnas son. */
  alumnas: number;
  /** A cuántas les llegaría el aviso en la campana (las que usan la app). */
  avisarA: number;
  /** El primer y el último día que se pueden elegir. */
  desdeMin: string;
  desdeMax: string;
};
export type CambioRegla = { clave: string; valor: unknown; marca: string; desde?: string };

type Forma = { tipo: 'numero'; min: number; max: number } | { tipo: 'interruptor' } | { tipo: 'metas' };

const CAMPOS = bookingRulesSchema.shape as unknown as Record<string, z.ZodDefault<z.ZodType>>;
const DEFINICIONES = new Map(GRUPOS_POLITICAS.flatMap((g) => g.reglas.map((d) => [d.clave, d] as const)));

/** El tipo y los límites, del esquema. null: no es una regla de Políticas (o el esquema aún no la trae). */
function formaDe(clave: string): Forma | null {
  if (clave === 'abreDias' || !Object.hasOwn(CAMPOS, clave)) return null;
  if (clave === 'metas') return { tipo: 'metas' };
  const dentro = CAMPOS[clave].unwrap();
  if (dentro instanceof z.ZodNumber) return { tipo: 'numero', min: dentro.minValue ?? 0, max: dentro.maxValue ?? 0 };
  if (dentro instanceof z.ZodBoolean) return { tipo: 'interruptor' };
  return null;
}

const valorEn = (reglas: BookingRules, clave: string): unknown => (reglas as Record<string, unknown>)[clave];

/**
 * Las reglas que se suben «desde una fecha» (decisión 12): subirlas le quita a lo ya reservado tiempo para cancelar
 * sin perder la clase. Hoy solo una; si se suma otra, `valeDesde` (rules.ts) y `estadoDe` se hacen por clave.
 */
export const REGLAS_CON_FECHA: readonly string[] = ['cancelarHoras'];
/** Hasta cuántos días adelante se elige «desde». */
export const DESDE_MAX_DIAS = 90;
export const FALTA_DESDE = 'Elige desde cuándo vale.';
export const BAJAR_VALE_HOY = 'Bajar las horas vale desde hoy.';
export const desdeFuera = (hoy: string) => `Elige un día de hoy al ${dayMonth(addDays(hoy, DESDE_MAX_DIAS))}.`;
const conFecha = (clave: string) => REGLAS_CON_FECHA.includes(clave);

type Estado = { valor: number; programado: Programado | null };

/** «Cancela sin perder su clase» como la ve la hoja: lo que vale hoy y el cambio que viene, si hay uno. */
function estadoDe(reglas: BookingRules, hoy: string): Estado {
  const c = reglas.valeDesde.cancelarHoras;
  if (c && hoy < c.dia) return { valor: c.antes, programado: { valor: reglas.cancelarHoras, desde: c.dia } };
  return { valor: reglas.cancelarHoras, programado: null };
}

/** Sin cambio que venga, la marca es la del número (como las demás reglas); con uno, la de los dos. */
const marcaEstado = (s: Estado) => marcaDe(s.programado ? s : s.valor);

/**
 * Cómo queda con lo que se mandó, o el mensaje si no se puede. Bajarla o dejarla igual vale ya (nadie pierde nada) y
 * quita el cambio que viniera («Quitar el cambio» es mandar lo de hoy). Subirla pide el día: hoy vale ya; otro día
 * queda programada y hasta entonces vale lo de hoy. Uno solo que venga: el nuevo reemplaza al otro.
 */
function destinoDe(s: Estado, valor: number, desde: string | undefined, hoy: string): Estado | string {
  if (valor <= s.valor) {
    if (valor < s.valor && desde !== undefined && desde !== hoy) return BAJAR_VALE_HOY;
    return { valor, programado: null };
  }
  if (desde === undefined) return FALTA_DESDE;
  if (desde === hoy) return { valor, programado: null };
  return { valor: s.valor, programado: { valor, desde } };
}

/** Lo que se escribe: arriba, lo último decidido; en `valeDesde`, lo de hoy y el día del cambio, o nada si ya vale. */
function conCambio(actuales: BookingRules, s: Estado): Partial<BookingRules> {
  const valeDesde: BookingRules['valeDesde'] = { ...actuales.valeDesde };
  delete valeDesde.cancelarHoras;
  if (s.programado) valeDesde.cancelarHoras = { dia: s.programado.desde, antes: s.valor };
  return { cancelarHoras: s.programado?.valor ?? s.valor, valeDesde };
}

/** El día que llegó: que exista, que la regla lleve fecha y que vaya de hoy a hoy + `DESDE_MAX_DIAS`. */
function desdeValido(clave: string, desde: string, hoy: string): void {
  if (!conFecha(clave) || !isRealDate(desde)) throw new UserFacingError(REVISA, 'desde');
  if (desde < hoy || desde > addDays(hoy, DESDE_MAX_DIAS)) throw new UserFacingError(desdeFuera(hoy), 'desde');
}

function reglaDe(d: Definicion, f: Forma, reglas: BookingRules, hoy: string): ReglaAjuste {
  if (f.tipo === 'numero') {
    const base = { clave: d.clave, titulo: d.titulo, tipo: 'numero' as const, unidad: d.unidad ?? 'minutos', min: f.min, max: f.max };
    if (!conFecha(d.clave)) {
      const valor = valorEn(reglas, d.clave) as number;
      return { ...base, valor, marca: marcaDe(valor), conFecha: false, programado: null };
    }
    const s = estadoDe(reglas, hoy);
    return { ...base, valor: s.valor, marca: marcaEstado(s), conFecha: true, programado: s.programado };
  }
  const valor = valorEn(reglas, d.clave);
  const marca = marcaDe(valor);
  if (f.tipo === 'interruptor') return { clave: d.clave, titulo: d.titulo, tipo: 'interruptor', valor: valor as boolean, marca };
  return { clave: d.clave, titulo: d.titulo, tipo: 'metas', valor: valor as number[], marca };
}

function gruposDe(reglas: BookingRules, hoy: string): LecturaPoliticas['grupos'] {
  return GRUPOS_POLITICAS.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    reglas: g.reglas.flatMap((d) => {
      const f = formaDe(d.clave);
      return f ? [reglaDe(d, f, reglas, hoy)] : [];
    }),
  })).filter((g) => g.reglas.length > 0);
}

/** Gerencia y Recepción (`ajustes.ver`), o quien las cambia. `now`: lo que vale hoy y lo que viene. */
export async function leerPoliticas(db: DbOrTx, e: Equipo, now: Date): Promise<LecturaPoliticas> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('politicas.editar')) throw new UserFacingError(SIN_PERMISO);
  return { grupos: gruposDe(await getBookingRules(db), studioDate(now)), puedeCambiar: e.permissions.has('politicas.editar') };
}

/** El valor que llegó, revisado contra su tipo y sus límites, con el mensaje de la hoja. */
function valorValido(d: Definicion, f: Forma, valor: unknown): number | boolean | number[] {
  if (f.tipo === 'interruptor') {
    if (typeof valor !== 'boolean') throw new UserFacingError(REVISA, 'valor');
    return valor;
  }
  if (f.tipo === 'numero') {
    if (typeof valor !== 'number' || !Number.isFinite(valor)) throw new UserFacingError(REVISA, 'valor');
    if (!Number.isInteger(valor) || valor < f.min || valor > f.max) throw new UserFacingError(`Va de ${f.min} a ${f.max} ${d.unidad ?? 'minutos'}.`, 'valor');
    return valor;
  }
  if (!Array.isArray(valor)) throw new UserFacingError(REVISA, 'valor');
  // Lo mismo que pide el esquema (`metas`, en rules.ts), con sus mensajes: cada una de 1 a META_MAX, y de 1 a 12 sin
  // contar las repetidas.
  if (!valor.every((m) => typeof m === 'number' && Number.isInteger(m) && m >= 1 && m <= META_MAX)) throw new UserFacingError(UNA_META, 'valor');
  const metas = [...new Set(valor as number[])].sort((a, b) => a - b);
  if (metas.length < 1 || metas.length > 12) throw new UserFacingError(METAS, 'valor');
  return metas;
}

const SINGULAR: Record<Unidad, string> = { minutos: 'minuto', horas: 'hora', días: 'día', clases: 'clase' };
const cuanto = (n: number, u: Unidad) => `${n} ${n === 1 ? SINGULAR[u] : u}`;

/** La bitácora, en tercera persona: «Cambió «Cancela sin perder su clase»: de 6 a 8 horas». */
function resumen(d: Definicion, f: Forma, antes: unknown, despues: unknown): string {
  if (f.tipo === 'interruptor') return `${despues ? 'Encendió' : 'Apagó'} «${d.titulo}»`;
  if (f.tipo === 'metas') return `Cambió «${d.titulo}»: ${joinEs((despues as number[]).map(String))}`;
  return `Cambió «${d.titulo}»: de ${antes} a ${cuanto(despues as number, d.unidad ?? 'minutos')}`;
}

/**
 * La bitácora de una regla con fecha: «…: de 6 a 24 horas, desde el 12 dic», «Quitó el cambio de «…» del 12 dic: sigue
 * en 6 horas» o, si al bajarla se quitó el que venía, «…: de 6 a 4 horas; quitó el cambio a 24 horas del 12 dic».
 */
function resumenConFecha(d: Definicion, antes: Estado, despues: Estado): string {
  const u = d.unidad ?? 'minutos';
  if (despues.programado) return `Cambió «${d.titulo}»: de ${antes.valor} a ${cuanto(despues.programado.valor, u)}, desde el ${dayMonth(despues.programado.desde)}`;
  if (antes.programado && despues.valor === antes.valor) return `Quitó el cambio de «${d.titulo}» del ${dayMonth(antes.programado.desde)}: sigue en ${cuanto(despues.valor, u)}`;
  const quito = antes.programado ? `; quitó el cambio a ${cuanto(antes.programado.valor, u)} del ${dayMonth(antes.programado.desde)}` : '';
  return `Cambió «${d.titulo}»: de ${antes.valor} a ${cuanto(despues.valor, u)}${quito}`;
}

const cambioReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
  /** El día de Cancún desde el que vale: solo las de `REGLAS_CON_FECHA`, al subirlas. Sin él, vale ya. */
  desde: z.string({ error: REVISA }).max(10, REVISA).optional(),
});

/**
 * Cambia una regla. La marca es la de esa regla: otra regla cambiada mientras tanto no choca. En una regla con fecha,
 * primero si ya está así, luego la marca (un choque trae lo de ahora) y al final lo que falte del día.
 */
export async function cambiarRegla(db: Db, e: Equipo, raw: CambioRegla, now: Date): Promise<ReglaCambiada> {
  puede(e, 'politicas.editar');
  const input = parseInput(cambioReglaSchema, raw);
  if (input.clave === 'abreDias') throw new UserFacingError(ABRE_DIAS_EN_HORARIO, 'clave');
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor);
  const hoy = studioDate(now);
  if (input.desde !== undefined) desdeValido(d.clave, input.desde, hoy);
  const fecha = conFecha(d.clave);
  const r = await inBookingTx(db, async (tx) => {
    const g = await guardarReglasTx(tx, e.id, now, (actuales) => {
      if (fecha) {
        const antes = estadoDe(actuales, hoy);
        const destino = destinoDe(antes, valor as number, input.desde, hoy);
        if (typeof destino !== 'string' && marcaEstado(destino) === marcaEstado(antes)) return null;
        if (marcaEstado(antes) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales, hoy));
        if (typeof destino === 'string') throw new UserFacingError(destino, 'desde');
        return conCambio(actuales, destino);
      }
      const actual = valorEn(actuales, d.clave);
      // Primero si ya está así (como `guardarAbreDias`): quien lo dejó como lo quería no choca aunque su marca sea vieja.
      if (marcaDe(actual) === marcaDe(valor)) return null;
      if (marcaDe(actual) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales, hoy));
      const parte: Record<string, unknown> = { [d.clave]: valor };
      return parte as Partial<BookingRules>;
    });
    let aviso: AvisoDeLaHoja | null = null;
    if (g.cambio) {
      const quitado = fecha && quito(estadoDe(g.antes, hoy), estadoDe(g.despues, hoy));
      await logAudit(tx, {
        actorId: e.id, action: 'politica.cambiar', entity: 'politica', entityId: d.clave,
        summary: fecha ? resumenConFecha(d, estadoDe(g.antes, hoy), estadoDe(g.despues, hoy)) : resumen(d, f, valorEn(g.antes, d.clave), valorEn(g.despues, d.clave)),
        ...(quitado ? { fields: [QUITO_EL_CAMBIO] } : {}),
        // Con la hora real: `avisoQueToca` ordena por ella, y así el orden es el del candado (re-revisión, R-1).
        horaReal: true,
      });
      if (fecha) {
        // La misma decisión que tomará «Avisar a las alumnas», con la fila aún bloqueada.
        const [row] = await tx.select({ version: setting.version }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY));
        const t = await avisoQueToca(tx, d.clave, estadoDe(g.despues, hoy), hoy, row.version);
        if (t.toca === 'aviso') aviso = { tipo: t.tipo, alumnas: await cuantasFaltan(tx, t.n, t.quienes) };
      }
    }
    return { ...g, aviso };
  });
  return {
    regla: reglaDe(d, f, r.despues, hoy),
    antes: fecha ? estadoDe(r.antes, hoy).valor : valorEn(r.antes, d.clave),
    cambio: r.cambio,
    enTextos: enTextos(await getLegalTexts(db), d.clave, valorEn(r.despues, d.clave)),
    aviso: r.aviso,
  };
}

/** «Quitar el cambio»: venía uno y ya no, y hoy vale lo mismo que antes. */
const quito = (antes: Estado, despues: Estado) => antes.programado !== null && despues.programado === null && despues.valor === antes.valor;

/**
 * El último aviso de la regla que se les mandó, con versión de las reglas menor que `antesDe` (sin él, cualquiera).
 * Las versiones solo suben, así que el de versión más alta es el último.
 */
async function ultimoAviso(db: DbOrTx, antesDe?: number): Promise<(AvisoRegla & { clave: string }) | null> {
  const claves = await db
    .selectDistinct({ clave: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.kind, 'regla_cambia'), like(studentNotification.dedupeKey, 'regla:cancelarHoras:%')));
  let ultimo: (AvisoRegla & { clave: string }) | null = null;
  for (const { clave } of claves) {
    const a = avisoReglaDe(clave);
    if (!a || (antesDe !== undefined && a.version >= antesDe)) continue;
    if (!ultimo || a.version > ultimo.version) ultimo = { ...a, clave };
  }
  return ultimo;
}

/**
 * Si lo último que se les dijo fue un cambio que viene, todavía no llega, ya no está y hoy vale lo mismo que entonces
 * (se quitó): la clave de ese aviso, para decirles «Ya no cambia» a las que lo tienen. Si no, null. Se sabe por la
 * clave del aviso (`avisoReglaDe`), sin migración.
 */
async function yaNoLlega(db: DbOrTx, s: Estado, hoy: string, antesDe?: number): Promise<string | null> {
  if (s.programado) return null;
  const u = await ultimoAviso(db, antesDe);
  return u?.programado && u.programado.desde > hoy && u.programado.antes === s.valor ? u.clave : null;
}

type Toca = { toca: 'nada' } | { toca: 'ya' } | { toca: 'aviso'; tipo: AvisoDeLaHoja['tipo']; n: Notice; quienes: SQL };

/**
 * Qué aviso toca por lo último que se guardó de la regla. Lo dice la bitácora, sin migración: su último «cambiar» o
 * «avisar» (los dos se escriben en la transacción de su cambio, con la fila de reglas bloqueada y con `horaReal`: su
 * orden es el del candado, aunque un cambio haya empezado antes que un aviso que tomó el candado primero).
 * - Sin cambios guardados: `nada`. Si lo último fue avisar: `ya` (otra regla guardada entre los dos no lo repite).
 * - Si se quitó un cambio que se les había avisado (`yaNoLlega`): «Ya no cambia», a las que tenían ese aviso y siguen
 *   usando la app. Un «Quitar el cambio» del que no sabían: `nada`.
 * - Si no: «Cambia…» o «Cambió…», a todas las que usan la app.
 * `version` es la de las reglas ahora: solo cuentan los avisos de antes, así que repetirlo decide lo mismo.
 * La usan `cambiarRegla` (lo que ofrece la hoja) y `avisarCambioRegla` (lo que manda): no pueden decidir distinto.
 */
async function avisoQueToca(tx: DbOrTx, clave: string, s: Estado, hoy: string, version: number): Promise<Toca> {
  const [ultimo] = await tx
    .select({ action: auditLog.action, fields: auditLog.fields })
    .from(auditLog)
    .where(and(eq(auditLog.entity, 'politica'), eq(auditLog.entityId, clave), inArray(auditLog.action, ['politica.cambiar', 'politica.avisar'])))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(1);
  if (!ultimo) return { toca: 'nada' };
  if (ultimo.action === 'politica.avisar') return { toca: 'ya' };
  const loSabian = await yaNoLlega(tx, s, hoy, version);
  if (loSabian) {
    return {
      toca: 'aviso',
      tipo: 'yaNoCambia',
      n: notices.cancelarYaNoCambia(version),
      quienes: sql`${usanLaApp} and exists (select 1 from student_notification x where x.student_id = ${student.id} and x.dedupe_key = ${loSabian})`,
    };
  }
  if (ultimo.fields?.includes(QUITO_EL_CAMBIO)) return { toca: 'nada' };
  const n = notices.cancelarCambia(version, s.programado?.valor ?? s.valor, s.programado ? { desde: s.programado.desde, antes: s.valor } : null);
  return { toca: 'aviso', tipo: 'cambia', n, quienes: usanLaApp };
}

/** A cuántas de `quienes` les llegaría `n` (las que aún no lo tienen). */
async function cuantasFaltan(tx: DbOrTx, n: Notice, quienes: SQL): Promise<number> {
  const [r] = await tx
    .select({ n: count() })
    .from(student)
    .where(sql`${quienes} and not exists (select 1 from student_notification y where y.student_id = ${student.id} and y.dedupe_key = ${n.dedupeKey})`);
  return r.n;
}

const vistaPreviaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  desde: z.string({ error: REVISA }).max(10, REVISA).optional(),
});

/**
 * Lo que enseña la ventana «¿Desde cuándo vale?» antes de guardar (decisión 12). Pierde tiempo para cancelar sin costo
 * la reserva de pie cuyo límite con las horas de hoy cae desde que vale el cambio: la clase empieza desde el cambio
 * (hoy, desde ya; otro día, desde sus 00:00) más las horas de hoy. La clase que el estudio movió después de que reservó
 * no cuenta: se cancela sin costo hasta que empieza. Bajar la regla no le quita nada a nadie: 0 y 0.
 */
export async function vistaPreviaRegla(db: DbOrTx, e: Equipo, raw: { clave: string; valor: unknown; desde?: string }, now: Date): Promise<VistaPrevia> {
  puede(e, 'politicas.editar');
  const input = parseInput(vistaPreviaSchema, raw);
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f || !conFecha(d.clave)) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor) as number;
  const hoy = studioDate(now);
  const desde = input.desde ?? hoy;
  desdeValido(d.clave, desde, hoy);
  const vigente = estadoDe(await getBookingRules(db), hoy).valor;
  const base = { avisarA: await cuantasUsanLaApp(db), desdeMin: hoy, desdeMax: addDays(hoy, DESDE_MAX_DIAS) };
  if (valor <= vigente) return { reservas: 0, alumnas: 0, ...base };
  const empieza = desde === hoy ? now.getTime() : studioInstant(desde, '00:00').getTime();
  const corte = new Date(empieza + vigente * HOUR);
  const [c] = await db
    .select({ reservas: sql<number>`count(*)::int`, alumnas: sql<number>`count(distinct ${booking.studentId})::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        gt(classSession.startsAt, now),
        gte(classSession.startsAt, corte),
        or(isNull(classSession.movedAt), gte(booking.createdAt, classSession.movedAt)),
      ),
    );
  return { reservas: c.reservas, alumnas: c.alumnas, ...base };
}

const avisoReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

/**
 * «Avisar a las alumnas» después de cambiar una regla con fecha (decisión 12): `regla_cambia`, en la campana y como aviso
 * emergente (R23; entra sin entregar y lo manda la vuelta de envíos), a las que usan la app (`usanLaApp`), una vez por versión de las reglas. La marca es la que devolvió el
 * cambio: se avisa de lo que Gerencia vio, con la fila bloqueada como al guardar. Devuelve a cuántas les llegó (0 si ya
 * lo tenían o si ya se avisó de lo último que se guardó). Qué aviso y a quiénes lo decide `avisoQueToca`, lo mismo que
 * le ofreció la hoja: si no hay nada que avisar (ningún cambio guardado, o un «Quitar el cambio» del que no sabían), se
 * niega con `NADA_QUE_AVISAR`.
 */
export async function avisarCambioRegla(db: Db, e: Equipo, raw: { clave: string; marca: string }, now: Date): Promise<{ avisadas: number }> {
  puede(e, 'politicas.editar');
  const input = parseInput(avisoReglaSchema, raw);
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f || !conFecha(d.clave)) throw new UserFacingError(REVISA, 'clave');
  const hoy = studioDate(now);
  return inBookingTx(db, async (tx) => {
    const [row] = await tx.select({ value: setting.value, version: setting.version }).from(setting).where(eq(setting.key, BOOKING_RULES_KEY)).for('update');
    const reglas = row ? reglasDe(row.value) : structuredClone(DEFAULT_BOOKING_RULES);
    const s = estadoDe(reglas, hoy);
    if (marcaEstado(s) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, reglas, hoy));
    const t = await avisoQueToca(tx, d.clave, s, hoy, row?.version ?? 0);
    if (t.toca === 'nada') throw new UserFacingError(NADA_QUE_AVISAR);
    if (t.toca === 'ya') return { avisadas: 0 };
    const { n, quienes } = t;
    const hora = now.toISOString();
    const r = await tx.execute(sql`
      insert into student_notification (student_id, kind, title, body, href, dedupe_key, created_at)
      select ${student.id}, ${n.kind}::text, ${n.title}::text, ${n.body}::text, ${n.href}::text, ${n.dedupeKey}::text, ${hora}::timestamptz
      from ${student}
      where ${quienes}
      on conflict (student_id, dedupe_key) do nothing
      returning student_id`);
    const avisadas = r.rows.length;
    if (avisadas > 0) {
      kickDelivery();
      await logAudit(tx, {
        actorId: e.id, action: 'politica.avisar', entity: 'politica', entityId: d.clave,
        horaReal: true,
        summary: `Avisó en la campana a ${avisadas} ${avisadas === 1 ? 'alumna' : 'alumnas'}${t.tipo === 'yaNoCambia' ? ' que ya no cambia' : ':'} «${d.titulo}»`,
      });
    }
    return { avisadas };
  });
}
