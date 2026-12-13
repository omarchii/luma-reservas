/*
 * Los textos y las decisiones sin base de la lista de espera (spec 2A, regla 7 y sección 5, «Lista de espera»;
 * dibujo cerrado en ELECCIONES-2E.md). Lo importan las piezas del navegador: aquí no entra nada del servidor.
 */

import { laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import { DIAS } from './fechas';

/** La marca de la liga del aviso para todas (G15): `/clase/<id>?aviso=lugar`. */
export const AVISO_LUGAR = 'lugar';

/** «30 minutos», «1 hora», «2 horas», «1 hora y 30 minutos» (G21). La regla va de 5 a 240 minutos. */
export function duracionTexto(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const horas = h === 1 ? '1 hora' : `${h} horas`;
  const mins = m === 1 ? '1 minuto' : `${m} minutos`;
  if (h === 0) return mins;
  if (m === 0) return horas;
  return `${horas} y ${mins}`;
}

/** Los segundos que le quedan, con la hora del servidor (lectura 23). Nunca menos de cero. */
export function segundosRestantes(expiresAt: string, servidor: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - servidor) / 1000));
}

/**
 * Primero el lugar, después la meta (decidido el 2026-12-05): mientras tenga un lugar liberado con su reloj corriendo, la
 * meta lograda espera (no se pinta ni se anota como vista). Toda oferta en pie está a la vista en alguna parte: la ventana
 * al abrir la app, su clase o la tarjeta de Mis clases. La meta no vence: sale en una carga posterior.
 */
export function metaEspera(ofertas: readonly { oferta: { expiresAt: string } }[], servidor: number): boolean {
  return ofertas.some((o) => segundosRestantes(o.oferta.expiresAt, servidor) > 0);
}

/** Desde 100 minutos el reloj se lee en horas y minutos (G25; `LARGO` de mas-2e.js). */
export const RELOJ_LARGO = 6000;

/** «3 h 56 min», «2 h» (los minutos en cero no se dicen): hacia abajo, como «mm:ss» (`relojTxt` de mas-2e.js). */
function horasMinutos(seg: number): string {
  const m = Math.floor(seg / 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

/** «26:41»; con 100 minutos o más, «3 h 56 min» (G25). */
export function relojTexto(seg: number): string {
  if (seg >= RELOJ_LARGO) return horasMinutos(seg);
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

/** Para el lector de pantalla: «27 minutos», «45 segundos»; con 100 minutos o más, «3 horas 56 minutos» (`relojVoz` de mas-2e.js). */
export function relojVoz(seg: number): string {
  if (seg >= RELOJ_LARGO) {
    const m = Math.floor(seg / 60);
    const h = Math.floor(m / 60);
    const r = m % 60;
    return `${h === 1 ? '1 hora' : `${h} horas`}${r ? ` ${r === 1 ? '1 minuto' : `${r} minutos`}` : ''}`;
  }
  if (seg >= 60) {
    // Hacia arriba, pero sin llegar a 100 (de 5941 a 5999 s), para no decir «100 minutos».
    const m = Math.min(99, Math.ceil(seg / 60));
    return m === 1 ? '1 minuto' : `${m} minutos`;
  }
  return seg === 1 ? '1 segundo' : `${seg} segundos`;
}

/**
 * Lo que lee el lector de pantalla en el reloj: «Te quedan 27 minutos para tomarlo», «Te queda 1 minuto para tomarlo».
 * Con horas siempre «Te quedan», también con 1 hora («Te quedan 1 hora 41 minutos», como el dibujo).
 */
export function relojVozFrase(seg: number): string {
  const voz = relojVoz(seg);
  return `${seg < RELOJ_LARGO && voz.startsWith('1 ') ? 'Te queda' : 'Te quedan'} ${voz} para tomarlo`;
}

/**
 * El renglón de arriba del horario en la página de una clase (`tiraE` de mas-2e.js): «27 min», y en el último minuto «45 s». Con 100 minutos o más,
 * «3 h 56 min», con las reglas del reloj grande (decidido el 2026-12-05). Por debajo, los minutos van hacia arriba y se
 * quedan en 99: de 5941 a 5999 segundos dirían «100 min».
 */
export function relojCorto(seg: number): string {
  if (seg >= RELOJ_LARGO) return horasMinutos(seg);
  return seg >= 60 ? `${Math.min(99, Math.ceil(seg / 60))} min` : `${seg} s`;
}

/** Lo que dice el aviso que flota al llegar al horario. `cuando`: null con dos o más. `voz`: el nombre de la liga. */
export type AvisoOferta = { titulo: string; cuando: string | null; accion: string; voz: string; href: string };

/**
 * El aviso que flota al llegar al horario (D-63), sin reloj: con un lugar, cuándo es y «Verlo», que va a esa clase con el
 * filtro de coach que traía (lectura 33); con dos o más, cuántos son y «Verlos», que va a Mis clases.
 */
export function avisoOferta(ofertas: readonly { classId: string; time: string; day: { tag: string; short: string; title: string } }[], coach: string | null): AvisoOferta | null {
  const [o] = ofertas;
  if (!o) return null;
  const n = ofertas.length;
  if (n > 1) return { titulo: `Te esperan ${n} lugares`, cuando: null, accion: 'Verlos', voz: `Verlos: tus ${n} lugares, en Mis clases`, href: '/mis-clases' };
  const hoy = o.day.tag === 'HOY';
  return {
    titulo: 'Se liberó tu lugar',
    cuando: `${hoy ? 'Hoy' : o.day.short} ${timeLabel(o.time)}`,
    accion: 'Verlo',
    voz: `Verlo: tu lugar ${hoy ? 'de hoy' : `del ${o.day.title.toLowerCase()}`} a ${laHora(o.time)}`,
    href: claseHref(o.classId, { coach }),
  };
}

/** Con 5 minutos o menos, el reloj va en tierra. */
export const POCO_TIEMPO = 300;

export type PantallaEspera = 'ofrecida' | 'en_lista' | 'tiempo' | 'llena';

/**
 * Qué enseña `/clase/[id]` de la lista de espera (lectura 20), o null si es lo del 2c (Elegir lugar o la clase que ya no
 * se puede reservar). `razon` es `Clase.razon` del 2c; `hayLugar`, si algún reformer está libre.
 */
export function pantallaEspera(estado: 'nada' | 'en_lista' | 'ofrecida' | 'tiempo', c: { mine: boolean; razon: string | null; hayLugar: boolean }): PantallaEspera | null {
  if (c.mine) return null;
  if (c.razon === 'quito' || c.razon === 'empezo' || c.razon === 'abre') return null;
  if (estado === 'ofrecida') return 'ofrecida';
  if (c.hayLugar || c.razon === 'cerro') return null;
  if (estado === 'en_lista') return 'en_lista';
  if (estado === 'tiempo') return 'tiempo';
  return 'llena';
}

export type MomentoLista = 'recien' | 'vuelve' | 'tarde';

/** El momento de «Estás en la lista» (lectura 21), de las marcas de la dirección. */
export function momentoLista(q: { anotada?: string | null; aviso?: string | null }): MomentoLista {
  if (q.anotada === '1') return 'recien';
  if (q.aviso === AVISO_LUGAR) return 'tarde';
  return 'vuelve';
}

/** Un título del dibujo: lo de antes y la última palabra, que va en `<em>` derecha y en carbón, como el título (lectura 29). */
export type Titulo = { antes: string; enfasis: string };

const TITULOS_LISTA: Record<MomentoLista, Titulo & { lead: string[]; palomita: boolean }> = {
  recien: { antes: 'Ya estás en la', enfasis: 'lista.', lead: [], palomita: true },
  vuelve: { antes: 'Sigues en la', enfasis: 'lista.', lead: ['Aún no hay lugar.', 'Te avisamos en cuanto se libere uno.'], palomita: false },
  tarde: { antes: 'Ese lugar ya lo', enfasis: 'tomaron.', lead: ['Sigues en la lista.', 'Te avisamos si se libera otro.'], palomita: false },
};

export function tituloLista(m: MomentoLista): Titulo & { lead: string[]; palomita: boolean } {
  return TITULOS_LISTA[m];
}

export const TITULO_LLENA: Titulo = { antes: 'Esta clase está', enfasis: 'llena.' };
export const TITULO_TIEMPO: Titulo = { antes: 'Se acabó el', enfasis: 'tiempo.' };
export const TITULO_OFERTA: Titulo = { antes: 'Se liberó tu', enfasis: 'lugar.' };
export const TITULO_NO_SE_PUDO: Titulo = { antes: 'No se pudo tomar el', enfasis: 'lugar.' };

/** Un renglón con ícono, con una parte en negritas (`.ur-d` y `.e2-d` del dibujo). */
export type Linea = { icono: 'campana' | 'reloj' | 'gente' | 'boleto'; antes: string; fuerte: string; despues: string };

const NO_USA: Linea = { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' };
const PARA_TODAS = (antes: string): Linea => ({ icono: 'gente', antes, fuerte: 'quien lo reserve primero', despues: '' });

/** «Esta clase está llena» (G4). */
export function lineasLlena(modo: 'turnos' | 'todas', tiempo: string): Linea[] {
  return [
    { icono: 'campana', antes: 'Te avisamos si alguien cancela', fuerte: '', despues: '' },
    modo === 'todas' ? PARA_TODAS('El lugar es de ') : { icono: 'reloj', antes: 'Tendrás ', fuerte: tiempo, despues: ' para tomar el lugar' },
  ];
}

/** «Estás en la lista» (G7). Quien llegó tarde al aviso para todas lee lo de para todas. */
export function lineasLista(modo: 'turnos' | 'todas', tiempo: string, lugar: number | null, momento: MomentoLista): Linea[] {
  const out: Linea[] = [];
  if (lugar !== null) out.push({ icono: 'gente', antes: 'Vas en el ', fuerte: `lugar ${lugar}`, despues: ' de la lista' });
  out.push(modo === 'todas' || momento === 'tarde' ? PARA_TODAS('Será de ') : { icono: 'reloj', antes: 'Tendrás ', fuerte: tiempo, despues: ' para tomarlo' });
  out.push(NO_USA);
  return out;
}

/** `/clase/<id>`, con la marca de recién anotada y el filtro de coach que traía (lectura 33). */
export function claseHref(classId: string, q: { anotada?: boolean; coach?: string | null }): string {
  const s = new URLSearchParams();
  if (q.anotada) s.set('anotada', '1');
  if (q.coach) s.set('coach', q.coach);
  const t = s.toString();
  return `/clase/${classId}${t ? `?${t}` : ''}`;
}

/** Lo que oye el lector de pantalla de una clase llena del horario, por día y por semana (tarea 16, G1 a G3). */
export function vozLlena(lista: 'esperando' | 'ofrecida' | null): string {
  return lista === 'ofrecida' ? 'tu lugar te espera' : lista === 'esperando' ? 'estás en la lista de espera' : 'llena. Abre la lista de espera';
}

/** Una frase por renglón (`dosR` del dibujo). */
export function frases(texto: string): string[] {
  return texto.split(/(?<=\.)\s+/).filter(Boolean);
}

export const TIEMPO_TEXTO = 'Ese lugar pasó a quien seguía en la lista. No se usó ninguna clase de tu paquete.';
/**
 * El apoyo de «Se acabó el tiempo»: un solo renglón en la hoja de celular y tableta (grupo 5 de la sexta página de la 4c) y,
 * desde el 2026-12-12, también en computadora (la columna derecha y la ventana de «Se liberó tu lugar» cuando vence).
 */
export const TIEMPO_APOYO = 'No se usó ninguna clase de tu paquete.';
export const SIN_CLASE_OTRA_VEZ = 'Para anotarte otra vez necesitas tener una clase disponible para ese día.';
/** «Ver paquetes» junto a la frase de por qué no (`SinClaseRenglon`), para la ventana de la oferta (tarea 11), que no trae `Clase.credit`. */
export const VER_PAQUETES = { label: 'Ver paquetes', href: '/paquetes' };
/** Lectura 14 del plan; el texto es el del dibujo (G9). */
export const SIN_CLASE_AL_TOMAR = 'Ya no tienes una clase disponible para ese día. El lugar pasó a quien seguía en la lista.';
/** G18. */
export const FUERA_DE_USO = 'Ese reformer salió de uso y la clase quedó llena. Si se libera otro lugar, te avisamos.';
/**
 * Lectura 7, en la ventana de su lugar liberado. Corto, en un renglón (D-60): cómo cancelarla ya lo enseña Mis clases. El
 * mismo en Mis clases, en el aviso blanco de la página, al tocar «Salir de la lista» de un lugar que ya tomó (4c, `e-ya-lista`).
 */
export const YA_TOMADO = 'Ya tomaste este lugar.';
/** Lo mismo al tocar «Salir de la lista» en la página de la clase: el texto de antes, sin dibujo nuevo. */
export const YA_TOMADO_LISTA = 'Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.';
/**
 * Al salir bien de la lista desde una de sus filas en Mis clases (4c, quinta página, grupo 5) o con «No lo quiero» de un
 * lugar liberado (sexta página, grupo 11): el aviso de «Listo».
 */
export const SALISTE_LISTO = 'Listo: saliste de la lista.';
export const ERROR_ANOTAR = 'No pudimos anotarte. Revisa tu internet e inténtalo otra vez.';
export const ERROR_SALIR = 'No pudimos sacarte de la lista. Revisa tu internet e inténtalo otra vez.';
export const ERROR_TOMAR = 'No pudimos tomar tu lugar. Revisa tu internet e inténtalo otra vez.';

/** «de hoy» o «del jueves 3»: para los nombres de los botones («Salir de la lista de espera del jueves 3 a las 10:00 AM»). */
export function delDia(date: string, today: string): string {
  return date === today ? 'de hoy' : `del ${DIAS[weekdayOf(date)]} ${Number(date.slice(8))}`;
}

/**
 * Sus filas en Mis clases (tarea 12, G14): las que esperan, por hora de la clase, van en el bloque «Lista de espera»;
 * las de su lugar liberado van arriba de todo, primero la que vence antes (como el aviso al abrir la app, G10).
 */
export function filasMisClases<F extends { estado: 'esperando' | 'ofrecida'; oferta: { expiresAt: string } | null }>(filas: F[]): { esperando: F[]; ofertas: (F & { oferta: NonNullable<F['oferta']> })[] } {
  const ofertas = filas.filter((f): f is F & { oferta: NonNullable<F['oferta']> } => f.estado === 'ofrecida' && f.oferta !== null);
  return {
    esperando: filas.filter((f) => f.estado === 'esperando'),
    ofertas: [...ofertas].sort((a, b) => a.oferta.expiresAt.localeCompare(b.oferta.expiresAt)),
  };
}
