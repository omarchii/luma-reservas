import type { ReglaAjuste, ReglaCambiada, Unidad } from '@/lib/equipo/politicas';

/*
 * Ajustes › Políticas (spec del panel, sección 9; dibujo `pol`, fuente/p3-linea.js:216-258). Cómo se dice cada regla, su
 * pregunta, su paso y lo que dicen la hoja y el «Listo». Puro: lo usa el navegador (de `@/lib/equipo/politicas` solo
 * tipos).
 */

export type ReglaNumero = Extract<ReglaAjuste, { tipo: 'numero' }>;
export type ReglaInterruptor = Extract<ReglaAjuste, { tipo: 'interruptor' }>;
export type ReglaMetas = Extract<ReglaAjuste, { tipo: 'metas' }>;

/**
 * Los grupos que el servidor ya trae y el dibujo aprobado (bloque 3) no: no se pintan hasta tener dibujo (CLAUDE.md,
 * «Nada que se vea se programa sin dibujo aprobado»). «Para seguimiento» llegó con el plan del Inicio.
 */
export const GRUPOS_SIN_DIBUJO: ReadonlySet<string> = new Set(['seguimiento']);

/** La primera letra en minúscula: «Dejarlo en hasta 6 horas antes» (el dibujo baja el valor; solo la primera es mayúscula). */
export const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const horas = (v: number) => (v === 1 ? '1 hora' : `${v} horas`);
const dias = (v: number) => (v === 1 ? '1 día' : `${v} días`);
const clases = (v: number) => (v === 1 ? '1 clase' : `${v} clases`);
/** «1 h 30 min», «1 h», «45 min» (`falta`, libre-d.js:84). */
function falta(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** Cómo se dice el valor de cada regla de número (los `u` de `POL`, p3-linea.js:220-235; «Sin venir» y «Nuevas», del plan). */
export const COMO_SE_DICE: Readonly<Record<string, (v: number) => string>> = {
  cierraMinutos: (v) => (v ? `${v} min antes` : 'Hasta que empieza'),
  llegaMinutosAntes: (v) => `${v} min antes`,
  cancelarHoras: (v) => (v ? `Hasta ${horas(v)} antes` : 'Hasta que empieza'),
  esperaMinutosOferta: (v) => `${v} min`,
  esperaDejaDeOfrecerMinutos: (v) => (v ? `Hasta ${falta(v)} antes` : 'Hasta que empieza'),
  ilimitadoPorDia: clases,
  pausaDiasMax: dias,
  recordatorioHoras: (v) => `${horas(v)} antes`,
  venceAvisoDias: (v) => `${dias(v)} antes`,
  pocasClases: (v) => `Al llegar a ${v}`,
  listaAbreMinutos: (v) => (v ? `${v} min antes` : 'Desde que empieza'),
  saludDiasAtras: (v) => (v ? `Hoy y ${dias(v)} atrás` : 'Solo hoy'),
  sinVenirDias: (v) => `Después de ${dias(v)}`,
  nuevaDias: (v) => `Sus primeros ${dias(v)}`,
};
/** Una regla que el esquema sume después y aún no esté arriba se dice con su unidad. */
const POR_UNIDAD: Readonly<Record<Unidad, (v: number) => string>> = { minutos: (v) => `${v} min`, horas, 'días': dias, clases };

export function valorTexto(r: Pick<ReglaNumero, 'clave' | 'unidad'>, v: number): string {
  return (COMO_SE_DICE[r.clave] ?? POR_UNIDAD[r.unidad])(v);
}

/** El título de la hoja de cada regla (los `q` de `POL`; «Sin venir» y «Nuevas», del plan). */
export const PREGUNTA: Readonly<Record<string, string>> = {
  cierraMinutos: '¿Hasta cuándo se puede reservar?',
  llegaMinutosAntes: '¿Cuánto antes le pedimos llegar?',
  cancelarHoras: '¿Hasta cuándo cancela sin perderla?',
  esperaMinutosOferta: '¿Cuánto tiene para tomar el lugar?',
  esperaDejaDeOfrecerMinutos: '¿Hasta cuándo va por turnos?',
  ilimitadoPorDia: '¿Cuántas clases por día?',
  pausaDiasMax: '¿Cuántos días puede pausar?',
  recordatorioHoras: '¿Cuánto antes se le recuerda?',
  venceAvisoDias: '¿Cuánto antes se le avisa?',
  pocasClases: '¿Con cuántas clases se le avisa?',
  listaAbreMinutos: '¿Desde cuándo se pasa lista?',
  saludDiasAtras: '¿De cuántos días atrás lo ve?',
  sinVenirDias: '¿Después de cuántos días sin venir?',
  nuevaDias: '¿Cuántos días cuenta como nueva?',
};
export const preguntaDe = (r: Pick<ReglaNumero, 'clave' | 'titulo'>) => PREGUNTA[r.clave] ?? `¿${r.titulo}?`;

/** Cuánto mueven − y + (los `st` de `POL`). Las demás, de 1 en 1. */
const PASO: Readonly<Record<string, number>> = {
  cierraMinutos: 15, llegaMinutosAntes: 5, esperaMinutosOferta: 5, esperaDejaDeOfrecerMinutos: 15, listaAbreMinutos: 5, sinVenirDias: 5, nuevaDias: 5,
};

/** El número de al lado, dentro de sus límites (el esquema, `min` y `max`); null en la orilla: el botón se apaga. */
export function siguiente(r: Pick<ReglaNumero, 'clave' | 'min' | 'max'>, v: number, dir: 1 | -1): number | null {
  if ((dir < 0 && v <= r.min) || (dir > 0 && v >= r.max)) return null;
  return Math.min(r.max, Math.max(r.min, v + dir * (PASO[r.clave] ?? 1)));
}

/**
 * El renglón de apoyo de cada hoja (los `pie` de `POL`), repasado con D-54 como dice el plan (decisión del usuario,
 * 2026-12-11): se quedan los que evitan un error o dicen que mueve otra cosa. «Avisarle que su paquete vence» va sin
 * renglón hasta que su texto nuevo tenga dibujo.
 */
const APOYO: Readonly<Record<string, string>> = {
  llegaMinutosAntes: 'Se lo dice su reserva y su recordatorio.',
  cancelarHoras: 'Después de eso, la clase se le descuenta.',
  esperaMinutosOferta: 'Si no lo toma, pasa a la siguiente de la fila.',
  esperaDejaDeOfrecerMinutos: 'Después, el lugar es de quien lo tome primero.',
  saludDiasAtras: 'Gerencia lo ve siempre.',
  sinVenirDias: 'Sale en Sin venir, en Alumnas y en el Inicio.',
  nuevaDias: 'Sale en Nuevas, en Alumnas y en el Inicio.',
};
export const apoyoDe = (clave: string): string | null => APOYO[clave] ?? null;

/* ---- La hoja de un número (`numHoja`, p3-linea.js:59-66) ---- */

export const CAMBIA_PRIMERO = 'Cambia el número primero';
/** El botón dice cómo va a quedar; null si es lo de hoy (va apagado con `CAMBIA_PRIMERO`). */
export const textoBoton = (r: ReglaNumero, v: number) => (v === r.valor ? null : `Dejarlo en ${minuscula(valorTexto(r, v))}`);
/**
 * «Cancela sin perder su clase» (`REGLAS_CON_FECHA`): − y + van apagados hasta que «¿Desde cuándo vale?» y «Ya quedó
 * guardado» tengan dibujo (decisión del usuario, 2026-12-11). La hoja se abre para verla.
 */
export const sinCambiar = (r: Pick<ReglaNumero, 'conFecha'>) => r.conFecha;
export const bajoElNumero = (r: ReglaNumero, v: number) => (v === r.valor ? 'Como está hoy' : `Hoy: ${minuscula(valorTexto(r, r.valor))}`);

/* ---- Los interruptores (`nS` de `POL`): cambian al momento, con «Deshacer» ---- */

const FRASES: Readonly<Record<string, { si: string; no: string }>> = {
  esperaSinTurnos: { si: 'El lugar libre ya es de quien lo tome primero.', no: 'El lugar libre vuelve a ir por turnos.' },
  esperaEnsenaLugar: { si: 'Cada alumna ya ve su lugar en la fila.', no: 'Las alumnas ya no ven su lugar en la fila.' },
  ilimitadoTardeGastaDia: { si: 'Cancelar tarde ya gasta su clase del día.', no: 'Cancelar tarde ya no gasta su clase del día.' },
};
export function fraseInterruptor(clave: string, titulo: string, on: boolean): string {
  const f = FRASES[clave];
  return f ? (on ? f.si : f.no) : `${titulo}: ${on ? 'sí' : 'no'}.`;
}

/* ---- Las metas (p3-linea.js:236-242) ---- */

export const METAS_A_ELEGIR = [1, 5, 10, 25, 50, 75, 100, 150, 200] as const;
/** El renglón bajo el título y el de apoyo de la hoja, como el dibujo. */
export const SON_CLASES_TOMADAS = 'Son clases tomadas.';
export const FELICITA = 'Al llegar a cada una, la app la felicita.';
const ordenar = (a: readonly number[]) => [...a].sort((x, y) => x - y);
/** Las de elegir y, si hoy hay alguna que no está entre ellas (se guardó antes), también esa. */
export const opcionesMetas = (hoy: readonly number[]) => ordenar([...new Set([...METAS_A_ELEGIR, ...hoy])]);
export const alternarMeta = (metas: readonly number[], m: number) => (metas.includes(m) ? metas.filter((x) => x !== m) : ordenar([...metas, m]));
const mismas = (a: readonly number[], b: readonly number[]) => a.length === b.length && ordenar(a).every((x, i) => x === ordenar(b)[i]);
export function botonMetas(hoy: readonly number[], elegidas: readonly number[]): { texto: string; puede: boolean } {
  if (mismas(hoy, elegidas)) return { texto: 'Cambia alguna primero', puede: false };
  // Con cero, el texto del dibujo, apagado (el servidor pide al menos una). «1 meta» en singular, anotado para el dibujo.
  return { texto: `Guardar ${elegidas.length} ${elegidas.length === 1 ? 'meta' : 'metas'}`, puede: elegidas.length > 0 };
}
const junta = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a.join(''));
export const metasTexto = (m: readonly number[]) => `${junta(ordenar(m).map((x) => x.toLocaleString('es-MX')))} clases`;

/* ---- Después de guardar: el «Listo» (`t3`, p3-linea.js:244-246) ---- */

export function textoListo(c: ReglaCambiada): string {
  const r = c.regla;
  if (r.tipo === 'interruptor') return `Listo. ${fraseInterruptor(r.clave, r.titulo, r.valor)}`;
  if (r.tipo === 'metas') return `Listo. ${r.valor.length === 1 ? 'Ya es 1 meta.' : `Ya son ${r.valor.length} metas.`}`;
  return `Listo. ${r.titulo}: ${minuscula(valorTexto(r, r.valor))}.`;
}
