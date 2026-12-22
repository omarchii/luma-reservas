/*
 * Quitar a una alumna de los textos ya guardados (borrar-alumna.ts): la bitácora, las notas del dinero y los avisos de la
 * pasarela. Sin base. Solo se le pasan renglones que ya se sabe que son suyos (por su id, su venta o su reserva).
 */

export const NOMBRE_BORRADA = 'Alumna borrada';
export const BORRADO = '[borrado]';

export type QuienEra = { nombre: RegExp | null; correo: RegExp; celular: RegExp | null };

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '');
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

/** Los últimos 10 dígitos de un celular; null si no los tiene. */
export function diezDigitos(phone: string | null): string | null {
  const d = (phone ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
}

/** Cada palabra de su nombre como puede venir escrita: tal cual, con mayúscula, toda en mayúsculas, con y sin acentos. */
function escrituras(palabra: string): string[] {
  const formas = [palabra, palabra[0].toUpperCase() + palabra.slice(1), palabra.toUpperCase()];
  return [...new Set([...formas, ...formas.map(sinAcentos)])];
}

/**
 * Qué buscar de ella. Del nombre, cualquier palabra suya (o varias seguidas) como palabra entera y con mayúscula: «sol» no
 * es Sol, ni «Mariana» es Ana.
 */
export function quienEra(s: { name: string; lastName: string; email: string; phone: string | null }): QuienEra {
  const palabras = `${s.name} ${s.lastName}`.normalize('NFC').split(/\s+/).filter((p) => [...p].length >= 2 && !PARTICULAS.has(p.toLowerCase()));
  const una = [...new Set(palabras.flatMap(escrituras))].sort((a, b) => b.length - a.length).map(escapar).join('|');
  const diez = diezDigitos(s.phone);
  return {
    nombre: una ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${una})(?:\\s+(?:(?:${[...PARTICULAS].join('|')})\\s+)*(?:${una}))*(?![\\p{L}\\p{N}])`, 'gu') : null,
    correo: new RegExp(`(?<![\\p{L}\\p{N}._%+-])${escapar(s.email)}(?![\\p{L}\\p{N}-])`, 'giu'),
    celular: diez ? new RegExp(`(?<!\\d)(?:\\+?52[ ().-]*(?:1[ ().-]*)?)?\\(?${[...diez].join('[ ().-]*')}(?!\\d)`, 'g') : null,
  };
}

/** El texto sin su nombre, su correo ni su celular, cortado al tope de la columna (en letras, como `char_length`). */
export function limpiaTexto(texto: string, q: QuienEra, tope?: number): string {
  let t = texto.replace(q.correo, BORRADO);
  if (q.celular) t = t.replace(q.celular, BORRADO);
  if (q.nombre) t = t.replace(q.nombre, NOMBRE_BORRADA);
  return t !== texto && tope !== undefined ? [...t].slice(0, tope).join('') : t;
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
  'venta.pago_de_mas': [/^(Llegó un pago de más de \S+ de ).+()$/],
  'venta.pago_en_linea': [/^().+?( pagó .*)$/],
  'venta.reembolso_hecho': [/^(La pasarela devolvió \S+ a ).+( \([^)]*\))$/],
  'venta.reembolso_fallido': [/^(La pasarela no pudo devolver \S+ a ).+()$/, /^(La devolución de \S+ a ).+?((?: \([^)]*\))? se revirtió.*)$/],
  'venta.reembolso_sin_respuesta': [/^(La pasarela no responde por la devolución de \S+ a ).+(: queda por revisar)$/],
  'aviso.enterada': [/^(Le avisó a ).+( de la clase .*)$/],
};
/** «Ya lo revisé»: no siempre dice de quién es, así que sin nombre se queda como está. */
const REVISADO = [
  /^(Revisó un pago de más de \S+ de ).+?(: [\s\S]*)$/,
  /^(Revisó un paquete sin entregar de ).+?(: [\s\S]*)$/,
  /^(Revisó una devolución de \S+ a ).+?( (?:que no salió|sin respuesta): [\s\S]*)$/,
] as const;

/** El motivo de devolver o ajustar puede hablar de su salud (`MOTIVO_TEXTO`, equipo/saldo.ts). */
const MOTIVO_DE_SALUD = / · (?:Se enfermó|Salud o viaje)$/;

/** Una frase suya de la bitácora, sin ella. Si es de las que llevan nombre y no se reconoce, queda solo «Alumna borrada». */
export function limpiaBitacora(accion: string, frase: string, q: QuienEra): string {
  const conNombre = FRASES[accion];
  const plantilla = (conNombre ?? (accion === 'por_revisar.revisado' ? REVISADO : [])).find((r) => r.test(frase));
  const t = plantilla ? frase.replace(plantilla, (_, antes: string, despues: string) => `${antes}${NOMBRE_BORRADA}${despues}`) : frase;
  const limpia = limpiaTexto(t, q).replace(MOTIVO_DE_SALUD, ' · Otro');
  return conNombre && !plantilla ? NOMBRE_BORRADA : limpia;
}

/** De `customer_info` se va quién es; si la pasarela manda un id de clienta, se queda: sirve para encontrarla allá. */
const DE_LA_CLIENTA = new Set(['name', 'email', 'phone']);
const DIRECCIONES = new Set(['shipping_contact', 'fiscal_entity']);

/**
 * El aviso de la pasarela sin sus datos personales. Se quedan los ids, montos, fechas, estados y la tarjeta (marca y
 * últimos 4): lo que lee `traducirAviso`. Los de `customer_info` se quitan por su llave, porque pudieron ser otros ese día.
 */
export function sinDatosEnAviso(v: unknown, q: QuienEra, dentroDe?: 'clienta' | 'direccion'): unknown {
  if (typeof v === 'string') return dentroDe === 'direccion' ? BORRADO : limpiaTexto(v, q);
  if (Array.isArray(v)) return v.map((x) => sinDatosEnAviso(x, q, dentroDe));
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (dentroDe === 'clienta' && DE_LA_CLIENTA.has(k) && x !== null) return [k, BORRADO];
      const dentro = k === 'customer_info' ? 'clienta' : DIRECCIONES.has(k) ? 'direccion' : dentroDe;
      return [k, sinDatosEnAviso(x, q, dentro)];
    }),
  );
}
