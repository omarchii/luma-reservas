import { addDays, daysBetween, isRealDate, lunesDe } from '@/lib/booking/time';
import { MESES } from '@/lib/fechas-es';
import { PERIODO_DIAS_MAX, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';
import { capitalizar } from '@/lib/text';
import { hrefReporte } from './direccion';
import { delAl, mesesParaEscoger, nombrePeriodo, type MesParaEscoger } from './textos';

/*
 * Lo que ofrece la hoja «¿Qué periodo quieres ver?», sin la pantalla: qué opciones salen, cuál va marcada y las dos cajas de
 * «Otras fechas». Puro: se puede importar desde el navegador.
 */

export type IconoDePeriodo = 'semana' | 'este-mes' | 'mes' | 'otro-mes' | 'fechas';
export type OpcionDePeriodo = {
  clave: string;
  nombre: string;
  frase: string;
  icono: IconoDePeriodo;
  puesta: boolean;
  /** Escogerla lleva a ese periodo (null: este mes, sin periodo en la dirección) o abre otro paso. */
  va: { ver: Seleccion | null } | { paso: 'meses' | 'fechas' };
};

export function opcionesDePeriodo(p: Periodo, hoy: string, meses: readonly string[]): { opciones: OpcionDePeriodo[]; otroMes: { ano: string; meses: MesParaEscoger[] }[] | null } {
  const lunes = lunesDe(hoy);
  const { lista, otroMes } = mesesParaEscoger(meses, hoy);
  const enCurso = (tipo: Periodo['tipo']) => p.tipo === tipo && p.enCurso;
  // Un mes que ya pasó: su renglón de la lista o, si no está ahí, «Otro mes» con su nombre.
  const mesPasado = p.tipo === 'mes' && !p.enCurso;
  const enLista = lista.some((m) => m.dia === p.desde);
  // Una semana que ya pasó se lee como dos fechas.
  const porFechas = p.tipo === 'fechas' || (p.tipo === 'semana' && !p.enCurso);
  const opciones: OpcionDePeriodo[] = [
    { clave: 'semana', nombre: 'Esta semana', frase: delAl({ desde: lunes, hasta: addDays(lunes, 6) }, hoy), icono: 'semana', puesta: enCurso('semana'), va: { ver: { tipo: 'semana', dia: lunes } } },
    { clave: 'este-mes', nombre: 'Este mes', frase: capitalizar(MESES[Number(hoy.slice(5, 7)) - 1]), icono: 'este-mes', puesta: enCurso('mes'), va: { ver: null } },
    ...lista.map((m): OpcionDePeriodo => ({ clave: m.dia, nombre: m.nombre, frase: '', icono: 'mes', puesta: mesPasado && m.dia === p.desde, va: { ver: { tipo: 'mes', dia: m.dia } } })),
  ];
  if (otroMes) {
    const puesta = mesPasado && !enLista;
    opciones.push({ clave: 'otro-mes', nombre: 'Otro mes', frase: puesta ? nombrePeriodo(p, hoy) : '', icono: 'otro-mes', puesta, va: { paso: 'meses' } });
  }
  opciones.push({ clave: 'otras-fechas', nombre: 'Otras fechas', frase: porFechas ? delAl({ desde: p.desde, hasta: p.fin }, hoy) : 'Tú escoges los dos días', icono: 'fechas', puesta: porFechas, va: { paso: 'fechas' } });
  return { opciones, otroMes };
}

/** ¿Escoger esto deja la pantalla como está? Entonces solo se cierra la lista: no suma un paso a Atrás. */
export function yaSeVe(p: Periodo, s: Seleccion | null): boolean {
  const esta: Seleccion | null = p.tipo === 'mes' && p.enCurso ? null : p.tipo === 'fechas' ? { tipo: 'fechas', desde: p.desde, hasta: p.fin } : { tipo: p.tipo, dia: p.desde };
  return hrefReporte('clases', esta) === hrefReporte('clases', s);
}

/** Las dos cajas de «Otras fechas»; '' mientras no se escoge. */
export type DosFechas = { desde: string; hasta: string };

/**
 * Se escogió un día. Ninguno pasa de hoy (aunque el aparato lo deje tocar). Si con el nuevo quedan al revés, manda el nuevo
 * y el otro se vuelve a escoger.
 */
export function ponerFecha(f: DosFechas, caja: keyof DosFechas, dia: string, hoy: string): DosFechas {
  if (!isRealDate(dia) || dia > hoy) return f;
  const n = { ...f, [caja]: dia };
  if (n.desde && n.hasta && n.desde > n.hasta) return { desde: '', hasta: '', [caja]: dia };
  return n;
}

/** Las dos fechas mientras una se teclea: una a medias, que no existe o que pasa de hoy cuenta como vacía. */
export function conBorrador(f: DosFechas, caja: keyof DosFechas, dia: string, hoy: string): DosFechas {
  return !isRealDate(dia) || dia > hoy ? { ...f, [caja]: '' } : ponerFecha(f, caja, dia, hoy);
}

/** Lo que dice el botón, si se puede tocar y si las dos fechas pasan de un año. */
export function botonDeFechas({ desde, hasta }: DosFechas, hoy: string): { texto: string; listo: boolean; largo: boolean } {
  if (!desde || !hasta) return { texto: 'Escoge los dos días', listo: false, largo: false };
  if (daysBetween(desde, hasta) + 1 > PERIODO_DIAS_MAX) return { texto: 'Ver estas fechas', listo: false, largo: true };
  return { texto: `Ver ${delAl({ desde, hasta }, hoy).toLowerCase()}`, listo: true, largo: false };
}
