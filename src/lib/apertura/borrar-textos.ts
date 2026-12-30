import { NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { NOTA_MAX } from '@/lib/equipo/nota';
import { DIAS, MESES } from '@/lib/fechas-es';
/*
 * Quitar a una alumna de los textos ya guardados (borrar-alumna.ts): la bitácora, las notas del dinero y los avisos de la
 * pasarela. Sin base. Solo se le pasan renglones que ya se sabe que son suyos (por su id, su venta o su reserva).
 */

export const BORRADO = '[borrado]';

/**
 * Las notas de su dinero que escribe la app y no una persona (`dinero/devuelto-fuera.ts`; una prueba cuida que digan lo
 * mismo). Una nota fija nueva se agrega aquí; mientras no esté, se borra como las demás.
 */
const NOTAS_DE_LA_APP: ReadonlySet<string> = new Set(['Se devolvió desde Conekta.', 'Se devolvió desde la pasarela, por fuera del sistema.']);
export const esNotaDeLaApp = (nota: string) => NOTAS_DE_LA_APP.has(nota);

/** `nombre`: con mayúscula, para lo que puede ser de otra persona. `suyo`: sobre el texto plegado (`plegar`), para lo que es solo suyo. */
export type QuienEra = { nombre: RegExp | null; suyo: RegExp | null; correo: RegExp; celular: RegExp | null };

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
/** Nombres que también son un mes: «el 3 de abril» no es Abril. */
const LOS_MESES: ReadonlySet<string> = new Set(MESES);
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

/** Los últimos 10 dígitos de un celular; null si no los tiene. */
export function diezDigitos(phone: string | null): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
}

/**
 * Cada palabra de su nombre como puede venir escrita: con mayúscula, toda en mayúsculas y tal cual, con y sin acentos. Tal
 * cual no, si la guardaron en minúsculas: «mar» y «paz» son también palabras de todos.
 */
function escrituras(palabra: string): string[] {
  const conMayuscula = palabra[0].toUpperCase() + palabra.slice(1);
  const formas = [...(palabra[0] === palabra[0].toLowerCase() ? [] : [palabra]), conMayuscula, palabra.toUpperCase()];
  return [...new Set([...formas, ...formas.map(sinAcentos)])];
}

/** El texto letra por letra, sin acentos ni mayúsculas, y de qué lugar del original salió cada una. */
function plegar(texto: string): { plano: string; lugar: number[] } {
  let plano = '';
  const lugar: number[] = [];
  let i = 0;
  for (const letra of texto) {
    const base = sinAcentos(letra).toLowerCase();
    for (let n = 0; n < base.length; n++) lugar.push(i);
    plano += base;
    i += letra.length;
  }
  return { plano, lugar };
}

const ENTRE = `\\s+(?:(?:${[...PARTICULAS].join('|')})\\s+)*`;
/** Cualquiera de esas formas, o varias seguidas, como palabras enteras. Las más largas primero. null si no hay ninguna. */
function comoPalabras(formas: string[]): RegExp | null {
  if (formas.length === 0) return null;
  const una = [...new Set(formas)].sort((a, b) => b.length - a.length).map((f) => f.split(/\s+/).map(escapar).join('\\s+')).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${una})(?:${ENTRE}(?:${una}))*(?![\\p{L}\\p{N}])`, 'gu');
}

/**
 * Qué buscar de ella. Del nombre, cualquier palabra suya (o varias seguidas) como palabra entera y con mayúscula: «sol» no
 * es Sol, ni «Mariana» es Ana. En lo que es solo suyo (`suyo`), sin mirar mayúsculas ni acentos, y también su apellido
 * completo, que puede ser de puras partículas («De la O»).
 */
export function quienEra(s: { name: string; lastName: string; email: string; phone: string | null }): QuienEra {
  const palabras = `${s.name} ${s.lastName}`.normalize('NFC').split(/\s+/).filter((p) => [...p].length >= 2 && !PARTICULAS.has(p.toLowerCase()));
  const seguido = (x: string) => x.normalize('NFC').trim().split(/\s+/).join(' ');
  const completo = seguido(`${s.name} ${s.lastName}`);
  const deVarias = (x: string) => (x.includes(' ') ? [x] : []);
  const diez = diezDigitos(s.phone);
  return {
    nombre: comoPalabras([...deVarias(completo), ...deVarias(sinAcentos(completo)), ...palabras.flatMap(escrituras)]),
    suyo: comoPalabras([...deVarias(completo), ...deVarias(seguido(s.lastName)), ...palabras].map((x) => plegar(x).plano)),
    correo: new RegExp(`(?<![\\p{L}\\p{N}._%+-])${escapar(s.email)}(?![\\p{L}\\p{N}-])`, 'giu'),
    celular: diez ? new RegExp(`(?<!\\d)(?:\\+?52[ ().-]*(?:1[ ().-]*)?)?\\(?${[...diez].join('[ ().-]*')}(?!\\d)`, 'g') : null,
  };
}

const sinContacto = (texto: string, q: QuienEra) => {
  const t = texto.replace(q.correo, BORRADO);
  return q.celular ? t.replace(q.celular, BORRADO) : t;
};
/** Cortado al tope de la columna (en letras, como `char_length`), solo si cambió. */
const alTope = (t: string, antes: string, tope?: number) => (t !== antes && tope !== undefined ? [...t].slice(0, tope).join('') : t);

/** El texto sin su nombre, su correo ni su celular. Para lo que también puede hablar de otra persona: el nombre, con mayúscula. */
export function limpiaTexto(texto: string, q: QuienEra, tope?: number): string {
  const t = sinContacto(texto, q);
  return alTope(q.nombre ? t.replace(q.nombre, NOMBRE_BORRADA) : t, texto, tope);
}

/**
 * Lo mismo en un texto que es solo suyo (como el nombre de quien compró): su nombre, sin mirar mayúsculas ni acentos.
 * Sola y en minúsculas, un mes o una palabra de dos letras («su») se queda: casi siempre no es ella, y lo quitado no regresa.
 */
export function limpiaSuyo(texto: string, q: QuienEra, tope?: number): string {
  const t = sinContacto(texto, q);
  if (!q.suyo) return alTope(t, texto, tope);
  const { plano, lugar } = plegar(t);
  let limpio = '';
  let desde = 0;
  for (const m of plano.matchAll(q.suyo)) {
    const fin = lugar[m.index + m[0].length] ?? t.length;
    const comun = LOS_MESES.has(m[0]) || m[0].length <= 2;
    const escrito = t.slice(lugar[m.index], fin);
    if (comun && escrito === escrito.toLowerCase()) continue;
    limpio += t.slice(desde, lugar[m.index]) + NOMBRE_BORRADA;
    desde = fin;
  }
  return alTope(limpio + t.slice(desde), texto, tope);
}

const DIA = '(?:lun|mar|mié|jue|vie|sáb|dom) \\d';
/**
 * Dónde va el nombre en cada frase de la bitácora: lo de antes y lo de después, en los grupos 1 y 2. Hace falta porque la
 * frase guarda el nombre de ese día, y ella pudo cambiarlo después. Las frases salen de `src/lib/equipo`,
 * `src/lib/pagos` y `src/lib/dinero/revisar.ts`; una que cambie se borra entera (`limpiaBitacora`).
 */
const FRASES: Readonly<Record<string, readonly RegExp[]>> = {
  'alumna.alta': [/^(Dio de alta a ).+()$/],
  'alumna.datos': [/^(Corrigió los datos de ).+?(: .*)$/],
  'alumna.nota': [/^((?:Cambió|Borró) la nota de ).+()$/],
  'alumna.devolver': [/^(Le regresó a ).+?( una clase.*)$/],
  'alumna.ajustar': [/^(Ajustó el paquete de ).+?(: .*)$/],
  'alumna.deshacer': [/^(Deshizo (?:la clase que le regresó|el ajuste del paquete) a ).+()$/],
  'alumna.vender': [/^(Le (?:vendió|dio) [^·]+? a )[^·]+?((?: · .*)?)$/],
  'reserva.reservar': [/^((?:Reservó|Recibió sin reserva) a ).+( en la clase del .*)$/],
  'reserva.cambiar': [new RegExp(`^(Cambió la reserva de ).+?( del ${DIA}.* a la del .*)$`)],
  'reserva.cancelar': [new RegExp(`^(Canceló (?:a tiempo|tarde) la reserva de ).+( del ${DIA}.*)$`)],
  'venta.devuelto_fuera': [/^(Anotó una devolución de \S+ a ).+(, hecha desde Conekta \([^)]*\))$/],
  'venta.pago_de_mas': [/^(Llegó un pago de más de \S+ de ).+()$/],
  'venta.pago_en_linea': [/^().+?( pagó .*)$/],
  'venta.reembolso_hecho': [/^(La pasarela devolvió \S+ a ).+( \([^)]*\))$/],
  'venta.reembolso_fallido': [/^(La pasarela no pudo devolver \S+ a ).+()$/, /^(La devolución de \S+ a ).+?((?: \([^)]*\))? se revirtió.*)$/],
  'venta.reembolso_sin_respuesta': [/^(La pasarela no responde por la devolución de \S+ a ).+(: queda por revisar)$/],
  'aviso.enterada': [/^(Le avisó a ).+( de la clase .*)$/],
};
/** «Ya lo revisé» (`fraseDe`, dinero/revisar.ts): lo de antes de su nombre, su nombre (no siempre va), lo de después y la nota. */
const REVISADO = [
  /^(Revisó un pago de más de [^\s:]+)( de .+?)?(): ([\s\S]*)$/,
  /^(Revisó un paquete sin entregar)( de .+?)?(): ([\s\S]*)$/,
  /^(Revisó una devolución de \S+)( a .+?)?( que no salió| sin respuesta): ([\s\S]*)$/,
  /^(Revisó el aviso de la pasarela)()(): ([\s\S]*)$/,
] as const;

/** Su frase sin su nombre y con la nota borrada: es la misma de `money_review`. Una que no se reconoce se borra entera. */
function limpiaRevisado(frase: string): string {
  const m = REVISADO.map((r) => r.exec(frase)).find((x) => x !== null);
  if (!m) return BORRADO;
  const [, antes, quien, despues, nota] = m;
  return `${antes}${quien ? `${quien.slice(0, quien.indexOf(' ', 1))} ${NOMBRE_BORRADA}` : ''}${despues}: ${esNotaDeLaApp(nota) ? nota : BORRADO}`;
}

/** El motivo de devolver o ajustar puede hablar de su salud (`MOTIVO_TEXTO`, equipo/saldo.ts). */
const MOTIVO_DE_SALUD = / · (?:Se enfermó|Salud o viaje)$/;

/** Una frase suya de la bitácora, sin ella. Si es de las que llevan nombre y no se reconoce, queda solo «Alumna borrada». */
export function limpiaBitacora(accion: string, frase: string, q: QuienEra): string {
  if (accion === 'por_revisar.revisado') return limpiaRevisado(frase);
  const conNombre = FRASES[accion];
  const plantilla = conNombre?.find((r) => r.test(frase));
  const t = plantilla ? frase.replace(plantilla, (_, antes: string, despues: string) => `${antes}${NOMBRE_BORRADA}${despues}`) : frase;
  const limpia = limpiaTexto(t, q).replace(MOTIVO_DE_SALUD, ' · Otro');
  return conNombre && !plantilla ? NOMBRE_BORRADA : limpia;
}

/** Palabras que también son una fecha o una cantidad («las clases de Abril», «Dos clases»), plegadas. */
const DE_FECHA_O_CANTIDAD: ReadonlySet<string> = new Set([
  ...MESES, ...DIAS, 'uno', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'quince', 'veinte', 'treinta', 'cien', 'mil', 'medio', 'media',
].map((x) => plegar(x).plano));
/** «Mar 5», «3 Abr»: solo junto a un número. */
const ABREVIADAS: ReadonlySet<string> = new Set([...MESES, ...DIAS].map((x) => plegar(x).plano.slice(0, 3)).concat('sept'));
const enPalabras = (x: string) => plegar(x).plano.split(/[^\p{L}\p{N}]+/u).filter((p) => p !== '' && !PARTICULAS.has(p));

function puedeSerFecha(hallado: string, antes: string, despues: string): boolean {
  const palabras = enPalabras(hallado);
  const juntoANumero = /(?:\d\S*|\bprimero)\s+(?:de\s+)?$/i.test(antes) || /^\.?\s+(?:del?\s+)?\d/.test(despues);
  return /\d/.test(hallado) || palabras.every((p) => DE_FECHA_O_CANTIDAD.has(p)) || (juntoANumero && palabras.some((p) => DE_FECHA_O_CANTIDAD.has(p) || ABREVIADAS.has(p)));
}
/** Los 10 dígitos de su celular, escritos como dinero («$998…», «998….50») o con la forma de una fecha con guiones o puntos. */
const FECHA_CON_GUIONES = /(?<!\d)(?:(?:0?[1-9]|[12]\d|3[01])[.-](?:0?[1-9]|1[0-2])[.-](?:20)?\d\d|20\d\d[.-](?:0?[1-9]|1[0-2])[.-](?:0?[1-9]|[12]\d|3[01]))(?!\d)/;
const puedeSerCantidad = (hallado: string, antes: string, despues: string) => /\$\s*$/.test(antes) || /^[.,]\d/.test(despues) || FECHA_CON_GUIONES.test(hallado);

export type Motivo = {
  limpio: string;
  /** Su nombre como venía; dos unidos con «y» van aparte, porque pueden ser dos personas. */
  nombres: string[];
  /** Lo encontrado puede ser una fecha o una cantidad: `limpio` es el texto sin cambiar. */
  dudoso: boolean;
  /** Su nombre puede seguir en `limpio`: lo dudoso, o escrito en minúsculas. */
  sigue: boolean;
};
/**
 * Un motivo del pago a coaches sin su nombre, su correo ni su celular (spec 4c §16, 41). Es el texto de una cantidad: ningún
 * número ni fecha cambia, y nunca se corta. Si con «Alumna borrada» no cabe, en su lugar va «…», que siempre es más corto.
 */
export function limpiaMotivo(texto: string, q: QuienEra): Motivo {
  const t = texto.normalize('NFC');
  let nombres: string[] = [];
  let dudoso = false;
  const con = (nombre: string, contacto: string): string => {
    nombres = [];
    let x = t.replace(q.correo, contacto);
    if (q.celular) {
      x = x.replace(q.celular, (m: string, lugar: number, todo: string) => {
        const suyo = /\(?\d(?:[ ().-]*\d){9}$/.exec(m)![0];
        if (puedeSerCantidad(suyo, todo.slice(0, lugar), todo.slice(lugar + m.length))) dudoso = true;
        // Un «52» sin su «+» puede ser una cantidad de al lado.
        return m.startsWith('+') ? contacto : m.slice(0, -suyo.length) + contacto;
      });
    }
    if (!q.nombre) return x;
    return x.replace(q.nombre, (m: string, lugar: number, todo: string) => {
      if (puedeSerFecha(m, todo.slice(0, lugar), todo.slice(lugar + m.length))) dudoso = true;
      nombres.push(...m.split(/\s+[ye]\s+/i));
      return nombre;
    });
  };
  let limpio = con(NOMBRE_BORRADA, BORRADO);
  if (limpio !== t && [...limpio].length > NOTA_MAX) limpio = con('…', '…');
  if (limpio === t || dudoso) limpio = texto;
  // En minúsculas puede ser cualquier palabra («hacía sol»): solo se dice. Un mes, un número o dos letras, ni eso.
  const comun = (p: string) => p.length <= 2 || DE_FECHA_O_CANTIDAD.has(p) || ABREVIADAS.has(p);
  const enMinusculas = !dudoso && q.suyo !== null && [...plegar(limpio.normalize('NFC')).plano.matchAll(q.suyo)].some((m) => !enPalabras(m[0]).every(comun));
  return { limpio, nombres, dudoso, sigue: dudoso || enMinusculas };
}

/** ¿El nombre encontrado puede ser el de esta otra persona? Sí, si ella lleva todas esas palabras. */
export function puedeSerDe(hallado: string, otra: string): boolean {
  const suyas = new Set(enPalabras(otra));
  const palabras = enPalabras(hallado);
  return palabras.length > 0 && palabras.every((p) => suyas.has(p));
}

/**
 * Dónde va el motivo en cada frase de la bitácora del pago a coaches (`src/lib/nomina`): los grupos pares son lo escrito a
 * mano, y los nones, lo de la app, que puede nombrar a una coach o a alguien del equipo que se llame igual y no se toca.
 */
const UN_MOTIVO = /^([^«]*: «)([\s\S]*)(»)$/;
const MOTIVOS: Readonly<Record<string, readonly RegExp[]>> = {
  'nomina.bono': [UN_MOTIVO],
  'nomina.quitar_bono': [UN_MOTIVO],
  'nomina.correccion': [UN_MOTIVO],
  'nomina.quitar_correccion': [UN_MOTIVO],
  'nomina.no_pagarla': [UN_MOTIVO],
  'nomina.decidir_clase': [/^([^«]*: «)([\s\S]*)(» \(antes, (?:no )?pagarla: «)([\s\S]*)(»\))$/, UN_MOTIVO],
  'nomina.regresar_clase': [/^([^«]*\(antes, (?:no )?pagarla: «)([\s\S]*)(»\))$/],
  'nomina.regresar_diferencia': [/^([\s\S]*? había decidido no pagarla \(«)([\s\S]*)(»\))$/],
  'nomina.sueldo_periodo': [/^([^«]*: «)([\s\S]*)(»; antes, [^«»]*\(«)([\s\S]*)(»\)[^«»]*)$/, /^([^«]*: «)([\s\S]*)(»; antes, [^«»]*)$/, /^([^«]*; antes, [^«»]*\(«)([\s\S]*)(»\)[^«»]*)$/],
  'nomina.sueldo_periodo_quitar': [/^([^«]*\(«)([\s\S]*)(»\)[^«»]*)$/],
  'nomina.pagada': [/^([^«]*, «)([\s\S]*)(»)$/],
  'nomina.pagada_corregir': [/^([^«]*, «)([\s\S]*)(»\. Ahora: [^«]*, «)([\s\S]*)(»)$/, /^([^«]*, «)([\s\S]*)(»\. Ahora: [^«]*)$/, /^([^«]*\. Ahora: [^«]*, «)([\s\S]*)(»)$/],
  'nomina.pagada_quitar': [/^(Le quitó «Pagada»[^«]*, «)([\s\S]*)(»)$/],
};
/** La frase en partes: en los lugares nones (1, 3…), cada motivo. null si no trae ninguno o no se reconoce. */
export function partesDeNomina(accion: string, frase: string): string[] | null {
  for (const r of MOTIVOS[accion] ?? []) {
    const m = r.exec(frase);
    if (m) return m.slice(1);
  }
  return null;
}

/** De `customer_info` se va quién es; si la pasarela manda un id de clienta, se queda: sirve para encontrarla allá. */
const DE_LA_CLIENTA = new Set(['name', 'email', 'phone']);
const DIRECCIONES = new Set(['shipping_contact', 'fiscal_entity']);

/**
 * El aviso de la pasarela sin sus datos personales. Se quedan los ids, montos, fechas, estados y la tarjeta (marca y
 * últimos 4): lo que lee `traducirAviso`. Los de `customer_info`, y los de un aviso de un `customer` con los que tenía antes,
 * se quitan por su llave, porque pudieron ser otros ese día. Los avisos nuevos ya se guardan sin ellos (`sinDatosDeClienta`,
 * pagos/aviso.ts). Lo demás es de la máquina, no escrito a mano: el nombre se busca con mayúscula, para no tocar un id.
 */
export function sinDatosEnAviso(v: unknown, q: QuienEra, dentroDe?: 'clienta' | 'direccion'): unknown {
  if (typeof v === 'string') return dentroDe === 'direccion' ? BORRADO : limpiaTexto(v, q);
  if (Array.isArray(v)) return v.map((x) => sinDatosEnAviso(x, q, dentroDe));
  if (v === null || typeof v !== 'object') return v;
  const esClienta = (x: unknown) => x !== null && typeof x === 'object' && (x as Record<string, unknown>).object === 'customer';
  const aqui = dentroDe ?? (esClienta(v) ? 'clienta' : undefined);
  const eraClienta = esClienta((v as Record<string, unknown>).object);
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (aqui === 'clienta' && DE_LA_CLIENTA.has(k) && x !== null) return [k, BORRADO];
      const dentro = k === 'customer_info' || (k === 'previous_attributes' && eraClienta) ? 'clienta' : DIRECCIONES.has(k) ? 'direccion' : aqui;
      return [k, sinDatosEnAviso(x, q, dentro)];
    }),
  );
}
