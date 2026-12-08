import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { META_MAX, bookingRulesSchema, getBookingRules, guardarReglasTx, type BookingRules } from '@/lib/booking/rules';
import { UserFacingError } from '@/lib/errors';
import { enTextos, type EnTexto } from '@/lib/legal/reglas-en-textos';
import { getLegalTexts } from '@/lib/legal/texts';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';

/*
 * Ajustes › Políticas (dibujo del bloque 3, p9 y p10; plan de la 2b, rama 2, decisión 4). Las reglas de
 * `bookingRulesSchema` menos `abreDias` (va en el horario). El tipo y los límites salen del esquema; aquí solo el
 * grupo, el título y la unidad. Cada regla trae su marca (el valor que se leyó): dos personas chocan solo si tocan la
 * misma. Recepción lee (`ajustes.ver`); cambiar pide `politicas.editar`.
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
 * tampoco («Para seguimiento» llega con `sinVenirDias` y `nuevaDias`, del plan del Inicio). Una regla nueva del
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
    ],
  },
];

export type ReglaAjuste =
  | { clave: string; titulo: string; tipo: 'numero'; unidad: Unidad; min: number; max: number; valor: number; marca: string }
  | { clave: string; titulo: string; tipo: 'interruptor'; valor: boolean; marca: string }
  | { clave: string; titulo: string; tipo: 'metas'; valor: number[]; marca: string };
export type LecturaPoliticas = { grupos: { id: string; titulo: string; reglas: ReglaAjuste[] }[]; puedeCambiar: boolean };
export type ReglaCambiada = {
  regla: ReglaAjuste;
  /** Lo que tenía antes (para el «Deshacer» de un interruptor y para la hoja). */
  antes: unknown;
  /** false si se mandó el mismo valor que ya tenía: no se escribió nada. */
  cambio: boolean;
  /** Lo que los textos legales siguen diciendo con otro número (decisión 5): la hoja avisa con un botón a esa sección. */
  enTextos: EnTexto[];
};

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

function reglaDe(d: Definicion, f: Forma, reglas: BookingRules): ReglaAjuste {
  const valor = valorEn(reglas, d.clave);
  const marca = marcaDe(valor);
  if (f.tipo === 'numero') return { clave: d.clave, titulo: d.titulo, tipo: 'numero', unidad: d.unidad ?? 'minutos', min: f.min, max: f.max, valor: valor as number, marca };
  if (f.tipo === 'interruptor') return { clave: d.clave, titulo: d.titulo, tipo: 'interruptor', valor: valor as boolean, marca };
  return { clave: d.clave, titulo: d.titulo, tipo: 'metas', valor: valor as number[], marca };
}

function gruposDe(reglas: BookingRules): LecturaPoliticas['grupos'] {
  return GRUPOS_POLITICAS.map((g) => ({
    id: g.id,
    titulo: g.titulo,
    reglas: g.reglas.flatMap((d) => {
      const f = formaDe(d.clave);
      return f ? [reglaDe(d, f, reglas)] : [];
    }),
  })).filter((g) => g.reglas.length > 0);
}

/** Gerencia y Recepción (`ajustes.ver`), o quien las cambia. */
export async function leerPoliticas(db: DbOrTx, e: Equipo): Promise<LecturaPoliticas> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('politicas.editar')) throw new UserFacingError(SIN_PERMISO);
  return { grupos: gruposDe(await getBookingRules(db)), puedeCambiar: e.permissions.has('politicas.editar') };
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

const cambioReglaSchema = z.object({
  clave: z.string({ error: REVISA }).min(1, REVISA).max(60, REVISA),
  valor: z.unknown(),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

/** Cambia una regla. La marca es la de esa regla: otra regla cambiada mientras tanto no choca. */
export async function cambiarRegla(db: Db, e: Equipo, raw: { clave: string; valor: unknown; marca: string }, now: Date): Promise<ReglaCambiada> {
  puede(e, 'politicas.editar');
  const input = parseInput(cambioReglaSchema, raw);
  if (input.clave === 'abreDias') throw new UserFacingError(ABRE_DIAS_EN_HORARIO, 'clave');
  const d = DEFINICIONES.get(input.clave);
  const f = d ? formaDe(d.clave) : null;
  if (!d || !f) throw new UserFacingError(REVISA, 'clave');
  const valor = valorValido(d, f, input.valor);
  const r = await inBookingTx(db, async (tx) => {
    const g = await guardarReglasTx(tx, e.id, now, (actuales) => {
      const actual = valorEn(actuales, d.clave);
      // Primero si ya está así (como `guardarAbreDias`): quien lo dejó como lo quería no choca aunque su marca sea vieja.
      if (marcaDe(actual) === marcaDe(valor)) return null;
      if (marcaDe(actual) !== input.marca) throw new CambioMientrasError(reglaDe(d, f, actuales));
      const parte: Record<string, unknown> = { [d.clave]: valor };
      return parte as Partial<BookingRules>;
    });
    if (g.cambio) {
      await logAudit(tx, {
        actorId: e.id, action: 'politica.cambiar', entity: 'politica', entityId: d.clave,
        summary: resumen(d, f, valorEn(g.antes, d.clave), valorEn(g.despues, d.clave)),
      });
    }
    return g;
  });
  const despues = valorEn(r.despues, d.clave);
  return { regla: reglaDe(d, f, r.despues), antes: valorEn(r.antes, d.clave), cambio: r.cambio, enTextos: enTextos(await getLegalTexts(db), d.clave, despues) };
}
