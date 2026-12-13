import { addDays, dayLabelShort, dayMonth } from '@/lib/booking/time';
import type { AvisoDeLaHoja, ReglaAjuste, ReglaCambiada, Unidad, VistaPrevia } from '@/lib/equipo/politicas';

/*
 * Ajustes › Políticas (spec del panel, sección 9; dibujo `pol`, fuente/p3-linea.js:216-258, y el grupo F del bloque 10,
 * hojas-2026-12-11/def/e3.cjs). Cómo se dice cada regla, su pregunta, su paso y lo que dicen la hoja y el «Listo». Puro:
 * lo usa el navegador (de `@/lib/equipo/politicas` solo tipos).
 */

export type ReglaNumero = Extract<ReglaAjuste, { tipo: 'numero' }>;
export type ReglaInterruptor = Extract<ReglaAjuste, { tipo: 'interruptor' }>;
export type ReglaMetas = Extract<ReglaAjuste, { tipo: 'metas' }>;

/** La primera letra en minúscula: «Guardar: hasta 6 horas antes» (el dibujo baja el valor; solo la primera es mayúscula). */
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
 * 2026-12-11): se quedan los que evitan un error o dicen que mueve otra cosa. «Avisarle que su paquete vence»,
 * «Sin venir» y «Nuevas», del grupo F (`e3-vence`, `e3-seguimiento`).
 */
const APOYO: Readonly<Record<string, string>> = {
  llegaMinutosAntes: 'Se lo dice su reserva y su recordatorio.',
  cancelarHoras: 'Después de eso, la clase se le descuenta.',
  esperaMinutosOferta: 'Si no lo toma, pasa a la siguiente de la fila.',
  esperaDejaDeOfrecerMinutos: 'Después, el lugar es de quien lo tome primero.',
  venceAvisoDias: 'Desde ese día sale en Vencen pronto, en Alumnas.',
  saludDiasAtras: 'Gerencia lo ve siempre.',
  sinVenirDias: 'Sale en Sin venir, en Alumnas y en el Inicio.',
  nuevaDias: 'Sale en Nuevas, en Alumnas y en el Inicio.',
};
export const apoyoDe = (clave: string): string | null => APOYO[clave] ?? null;
/** Las de «Para seguimiento» llevan la lupa en su renglón (`e3-seguimiento`); las demás, la persona. */
export const apoyoConLupa = (clave: string) => clave === 'sinVenirDias' || clave === 'nuevaDias';

/* ---- La hoja de un número (`numHoja`, p3-linea.js:59-66) ---- */

export const CAMBIA_PRIMERO = 'Cambia el número primero';
/** Subirla pide «¿Desde cuándo vale?» (`REGLAS_CON_FECHA`: hoy solo «Cancela sin perder su clase»). Bajarla vale ya. */
export const pideDesde = (r: Pick<ReglaNumero, 'conFecha' | 'valor'>, v: number) => r.conFecha && v > r.valor;
/**
 * El botón dice cómo va a quedar: «Guardar: » y el valor (`e3-boton`, opción A); al subir las horas, «Seguir: », porque
 * falta elegir desde cuándo. null si es lo de hoy (va apagado con `CAMBIA_PRIMERO`).
 */
export const textoBoton = (r: ReglaNumero, v: number) => (v === r.valor ? null : `${pideDesde(r, v) ? 'Seguir' : 'Guardar'}: ${minuscula(valorTexto(r, v))}`);
export const bajoElNumero = (r: ReglaNumero, v: number) => (v === r.valor ? 'Como está hoy' : `Hoy: ${minuscula(valorTexto(r, r.valor))}`);

/* ---- «¿Desde cuándo vale?» (`e3-desde`): el segundo paso, solo al subir las horas ---- */

/** La pista: hoy, en una semana y en dos («Hoy · Vie 18 dic · Vie 25 dic»). */
export const fechasDesde = (hoy: string) => [
  { value: hoy, label: 'Hoy' },
  { value: addDays(hoy, 7), label: dayLabelShort(addDays(hoy, 7)) },
  { value: addDays(hoy, 14), label: dayLabelShort(addDays(hoy, 14)) },
];
export const botonDesde = (hoy: string, desde: string) => (desde === hoy ? 'Guardar, desde hoy' : `Guardar, desde el ${minuscula(dayLabelShort(desde))}`);
/** Bajo el título, solo en computadora: «Cancela sin perder su clase: hasta 8 horas antes». */
export const bajoTituloDesde = (r: ReglaNumero, v: number) => `${r.titulo}: ${minuscula(valorTexto(r, v))}`;
export const etiquetaReservas = (n: number) => (n === 1 ? 'reserva ya hecha' : 'reservas ya hechas');
export const etiquetaAlumnas = (n: number) => (n === 1 ? 'alumna' : 'alumnas');
export const NO_SE_CARGO_VISTA = 'No se pudo cargar. Revisa tu internet y vuelve a intentar.';
/**
 * Un solo renglón: con reservas ya hechas, que les queda menos tiempo («Le…» con una alumna); sin reservas y otra fecha,
 * que hasta ese día vale lo de hoy; con Hoy y sin reservas, ninguno.
 */
export function renglonDesde(v: Pick<VistaPrevia, 'reservas' | 'alumnas'> | null, otroDia: boolean): { icono: 'user' | 'cal'; texto: string } | null {
  if (v && v.reservas > 0) return { icono: 'user', texto: `${v.alumnas === 1 ? 'Le' : 'Les'} queda menos tiempo para cancelar sin perderla.` };
  return otroDia ? { icono: 'cal', texto: 'Hasta ese día vale lo de hoy.' } : null;
}

/* ---- «Ya quedó guardado» (`e3-guardado`): una cosa por paso, primero el aviso y después los Términos ---- */

export const YA_QUEDO = 'Ya quedó guardado';
export const usanLaApp = (n: number) => (n === 1 ? 'alumna usa la app' : 'alumnas usan la app');
export const enLaCampana = (n: number) => `${n === 1 ? 'Le' : 'Les'} llega en la campana de su app.`;
/** «Avisar a las 12 alumnas» / «Avisarle a la alumna»; el de «Ya no cambia», «Avisarles que ya no cambia». */
export function botonAvisar(a: AvisoDeLaHoja): string {
  if (a.tipo === 'yaNoCambia') return a.alumnas === 1 ? 'Avisarle que ya no cambia' : 'Avisarles que ya no cambia';
  return a.alumnas === 1 ? 'Avisarle a la alumna' : `Avisar a las ${a.alumnas} alumnas`;
}
export const AVISANDO = 'Avisando…';
export const NO_SE_AVISO = 'No se pudo avisar. Revisa tu internet y vuelve a intentar.';
export const textoAvisadas = (n: number) => (n === 1 ? 'Listo. Le avisamos a 1 alumna.' : `Listo. Les avisamos a ${n} alumnas.`);

/**
 * ¿Sale «Los Términos dicen otra cosa»? Cuando existe Ajustes › Textos legales (`existe`, el de su renglón; decisión del
 * usuario, 2026-12-11) o, solo en pruebas, con `?terminos=1` (`forzada`); y siempre que la persona pueda abrirlos
 * (`textos.editar`): sin el permiso, «Abrir los Términos» daría «No tienes acceso», así que va el «Listo · Deshacer».
 */
export function saleHojaDeTerminos(permisos: ReadonlySet<string>, o: { existe: boolean; forzada: boolean }): boolean {
  return permisos.has('textos.editar') && (o.existe || o.forzada);
}

/* ---- El cambio guardado para otro día (`e3-cambio`) ---- */

/** En el renglón, en gris: «Cambia a 8 horas el 18 dic». */
export const programadoTexto = (r: ReglaNumero) => (r.programado ? `Cambia a ${POR_UNIDAD[r.unidad](r.programado.valor)} el ${dayMonth(r.programado.desde)}` : null);
/** La liga bajo el número, en su hoja. */
export const quitarCambioTexto = (r: ReglaNumero) => (r.programado ? `Quitar el cambio del ${dayMonth(r.programado.desde)}` : null);
export const QUITANDO = 'Quitando el cambio…';
export const NO_SE_QUITO = 'No se pudo quitar. Revisa tu internet y vuelve a intentar.';
export const yaNoCambia = (desde: string) => `Ya no cambia el ${dayMonth(desde)}`;
export const listoYaNoCambia = (desde: string) => `Listo. ${yaNoCambia(desde)}.`;
export const sabianDelCambio = (n: number) => (n === 1 ? 'alumna sabía del cambio' : 'alumnas sabían del cambio');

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
/** El renglón bajo el título y el de apoyo de la hoja, como el dibujo (tableta y computadora, bloque 3). */
export const SON_CLASES_TOMADAS = 'Son clases tomadas.';
export const FELICITA = 'Al llegar a cada una, la app la felicita.';
/** En celular, un solo renglón que dice las dos cosas (`e3-metas`). */
export const FELICITA_CEL = 'Al llegar a esas clases, la app la felicita.';
const ordenar = (a: readonly number[]) => [...a].sort((x, y) => x - y);
/** Las de elegir y, si hoy hay alguna que no está entre ellas (se guardó antes), también esa. */
export const opcionesMetas = (hoy: readonly number[]) => ordenar([...new Set([...METAS_A_ELEGIR, ...hoy])]);
export const alternarMeta = (metas: readonly number[], m: number) => (metas.includes(m) ? metas.filter((x) => x !== m) : ordenar([...metas, m]));
const mismas = (a: readonly number[], b: readonly number[]) => a.length === b.length && ordenar(a).every((x, i) => x === ordenar(b)[i]);
export function botonMetas(hoy: readonly number[], elegidas: readonly number[]): { texto: string; puede: boolean } {
  if (mismas(hoy, elegidas)) return { texto: 'Cambia alguna primero', puede: false };
  // Sin ninguna, «Elige al menos una», apagado (el servidor pide al menos una); con una, «Guardar 1 meta» (`e3-metas`).
  if (elegidas.length === 0) return { texto: 'Elige al menos una', puede: false };
  return { texto: `Guardar ${elegidas.length} ${elegidas.length === 1 ? 'meta' : 'metas'}`, puede: true };
}
const junta = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a.join(''));
export const metasTexto = (m: readonly number[]) => `${junta(ordenar(m).map((x) => x.toLocaleString('es-MX')))} clases`;

/* ---- Después de guardar: el «Listo» (`t3`, p3-linea.js:244-246) ---- */

/**
 * Cómo quedó una regla de número: «Cancela sin perder su clase: hasta 8 horas antes desde el 18 dic.» si se guardó para
 * otro día. Va en el «Listo» y, en computadora, bajo el título de «Ya quedó guardado» y de los Términos.
 */
export function resumenCambio(c: ReglaCambiada): string {
  const r = c.regla;
  if (r.tipo !== 'numero') return textoListo(c).replace(/^Listo\. /, '');
  if (r.programado) return `${r.titulo}: ${minuscula(valorTexto(r, r.programado.valor))} desde el ${dayMonth(r.programado.desde)}.`;
  return `${r.titulo}: ${minuscula(valorTexto(r, r.valor))}.`;
}

/**
 * El «Listo» lleva «Deshacer» solo si se escribió algo (`cambio`) y antes no había un cambio guardado para otro día:
 * deshacer lo borraría sin ofrecer «Ya no cambia».
 */
export const conDeshacer = (c: Pick<ReglaCambiada, 'cambio'>, habiaOtroDia: boolean) => c.cambio && !habiaOtroDia;

export function textoListo(c: ReglaCambiada): string {
  const r = c.regla;
  if (r.tipo === 'interruptor') return `Listo. ${fraseInterruptor(r.clave, r.titulo, r.valor)}`;
  if (r.tipo === 'metas') return `Listo. ${r.valor.length === 1 ? 'Ya es 1 meta.' : `Ya son ${r.valor.length} metas.`}`;
  return `Listo. ${resumenCambio(c)}`;
}
