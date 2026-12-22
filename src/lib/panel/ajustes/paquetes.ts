import type { ActionResult } from '@/lib/action-result';
import type { PaqueteAjuste } from '@/lib/equipo/paquetes';
import { formatMXN } from '@/lib/formato-dinero';

/*
 * Ajustes › Paquetes (spec del panel, sección 9; dibujo `paqs`, fuente/p3-linea.js:165-211). Cómo se dice cada paquete y
 * lo que lee y manda su hoja. Puro: lo usa el navegador (de `@/lib/equipo/paquetes` solo el tipo). Los mensajes de lo que
 * no se acepta son los del servidor (`datosPaqueteSchema`, la 2b): aquí no se repiten. Lo que no se entiende va como NaN
 * y el servidor contesta con su texto y su campo.
 */

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Como lo guarda el servidor (`nombreGuardado`, paquetes.ts:47): el acento en un carácter y los espacios juntos. */
const limpio = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
export const clasesTexto = (c: number | null) => (c === null ? 'Sin límite' : c === 1 ? '1 clase' : `${c} clases`);
export const vigenciaTexto = (d: number) => (d === 1 ? '1 día' : `${d} días`);

/** El renglón de la tarjeta (`pqDet`, p3-linea.js:173): sin repetir las clases si el nombre ya las dice («12 clases»). */
export function detalleDe(p: Pick<PaqueteAjuste, 'nombre' | 'clases' | 'vigenciaDias'>): string {
  const c = clasesTexto(p.clases);
  return p.clases !== null && p.clases > 1 && p.nombre === c ? vigenciaTexto(p.vigenciaDias) : `${c} · ${vigenciaTexto(p.vigenciaDias)}`;
}

export type Sena = 'fuera' | 'recomendado' | 'muestra';
/** La seña (`pqSena`, p3-linea.js:175): no se vende, el recomendado o la clase muestra, en ese orden. */
export function senaDe(p: Pick<PaqueteAjuste, 'aLaVenta' | 'recomendado' | 'muestra'>): Sena | null {
  if (!p.aLaVenta) return 'fuera';
  if (p.recomendado) return 'recomendado';
  return p.muestra ? 'muestra' : null;
}
export const TEXTO_SENA: Readonly<Record<Sena, string>> = { fuera: 'No se vende', recomendado: 'El recomendado', muestra: 'Una vez por alumna' };
/**
 * «Cada clase» de la tabla (p8; `cada`, p3-linea.js:178): el precio entre las clases, con la misma cuenta que la app de la
 * alumna (`planFrom`, alumna/precios.ts): centavos redondeados y luego pesos. El Ilimitado, «—».
 */
export const costoPorClase = (p: Pick<PaqueteAjuste, 'precioCents' | 'clases'>) => (p.clases ? formatMXN(Math.round(p.precioCents / p.clases)) : '—');

export const SOLO_GERENCIA = 'Solo Gerencia los cambia.';
export const DONDE_SALEN = 'Así salen en la app y en lumapilates.mx';
export const VACIO_TITULO = 'No hay paquetes a la venta';
export const vacioTexto = (puede: boolean) => (puede ? 'Las alumnas no pueden comprar hasta que haya uno.' : 'Gerencia todavía no pone ninguno a la venta.');

/* ---- La hoja (`paqHoja`, p3-linea.js:191-198) ---- */

export type FormaPaquete = { nombre: string; subtitulo: string; precio: string; clases: string; vigencia: string; recomendado: boolean };
export type DatosPaquete = { nombre: string; subtitulo: string; precioCents: number; clases: number | null; vigenciaDias: number; recomendado: boolean };

export function formaDe(p: PaqueteAjuste | null): FormaPaquete {
  if (!p) return { nombre: '', subtitulo: '', precio: '', clases: '', vigencia: '', recomendado: false };
  return { nombre: p.nombre, subtitulo: p.subtitulo, precio: formatMXN(p.precioCents), clases: p.clases === null ? 'Sin límite' : String(p.clases), vigencia: String(p.vigenciaDias), recomendado: p.recomendado };
}
/** «$2,100», «2100» o «99.50» → centavos; lo demás, NaN. */
export function leerPesos(s: string): number {
  const t = s.replace(/[$,\s]/g, '');
  return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : Number.NaN;
}
export function leerEntero(s: string): number {
  const t = s.trim();
  return /^\d{1,6}$/.test(t) ? Number(t) : Number.NaN;
}
/** Lo que se manda. La muestra siempre es de 1 y nunca la recomendada; el Ilimitado sigue sin límite (no se cambia aquí). */
export function datosDe(f: FormaPaquete, p: PaqueteAjuste | null): DatosPaquete {
  return {
    nombre: f.nombre,
    subtitulo: f.subtitulo,
    precioCents: leerPesos(f.precio),
    clases: p && (p.clases === null || p.muestra) ? p.clases : leerEntero(f.clases),
    vigenciaDias: leerEntero(f.vigencia),
    recomendado: p?.muestra ? false : f.recomendado,
  };
}
/**
 * Lo de la hoja de un paquete tal como está en `p`, para mandarlo otra vez con `cambiarPaqueteAction` desde «Deshacer»
 * (`deshacerPaquete`): lo de antes de este paquete (paso 3) y el que era el recomendado, que vuelve a serlo (paso 1). Sin
 * la marca: la pone quien lo manda, la de su propio guardado (decisiones del usuario, 2026-12-13).
 */
export const datosDeAntes = (p: PaqueteAjuste): DatosPaquete & { id: string } => ({
  id: p.id,
  nombre: p.nombre,
  subtitulo: p.subtitulo,
  precioCents: p.precioCents,
  clases: p.clases,
  vigenciaDias: p.vigenciaDias,
  recomendado: p.recomendado,
});
type Lista = { paquetes: PaqueteAjuste[] };
/** Lo que «Deshacer» le pide al servidor (`paquetesAction`, `cambiarPaqueteAction` y `ponerALaVentaAction`). */
export type AccionesDeshacer = {
  leer: () => Promise<ActionResult<Lista>>;
  cambiar: (d: DatosPaquete & { id: string; marca: string; con?: { id: string; marca: string } }) => Promise<ActionResult<Lista>>;
  vender: (d: { id: string; aLaVenta: boolean; marca: string }) => Promise<ActionResult<Lista>>;
};
/**
 * «Deshacer» lo regresa todo (decisiones del usuario, 2026-12-13): lo de antes, «Se vende» si se quitó y la marca de
 * recomendado al paquete que la tenía. Lee la lista fresca y hace hasta tres guardados, en el orden que nunca deja dos
 * recomendados ni ninguno:
 * 1. si este pasó a ser el recomendado y lo sigue siendo, la marca vuelve al de antes (el servidor se la quita a este, y
 *    con `con` revisa en la misma transacción que este siga con la marca de su guardado: revisión de los arreglos, M1);
 * 2. vuelve a venderse;
 * 3. lo de antes.
 * Cada guardado de este paquete va con la marca que devolvió su propio guardado (`marca`) y, encadenada, la del paso
 * anterior; nunca con la recién leída (spec del panel, sección 9, «Dos personas cambian lo mismo»; revisión de la rama E6,
 * Importante 2). Si alguien le cambió algo a este paquete entre el guardado y «Deshacer» (también quitarle el recomendado
 * al marcar a un tercero), no se toca a ningún otro: el primer guardado de este va con esa marca y el servidor contesta
 * con su choque («Alguien cambió esto mientras lo veías.» y lo de ahora), sin pisar nada. Si alguien marcó a un tercero
 * después de que a este se le quitó la marca, ese tercero se queda con ella: en el 3 este no la recupera (revisión C4,
 * B6). Si un paso falla, los siguientes no se mandan y se devuelve su error; lo guardado antes se queda (no se puede
 * retirar sin otro guardado que también fallaría).
 */
export async function deshacerPaquete(
  a: AccionesDeshacer,
  {
    antes,
    marca: marcaDelGuardado,
    recomendadoId,
    cambio,
    quitado,
  }: { antes: PaqueteAjuste; marca: string; recomendadoId: string | null; cambio: boolean; quitado: boolean },
): Promise<ActionResult<unknown>> {
  const otroId = !antes.recomendado && recomendadoId && recomendadoId !== antes.id ? recomendadoId : null;
  const l = await a.leer();
  if (!l.ok) return l;
  let lista = l.data.paquetes;
  const de = (id: string) => lista.find((p) => p.id === id);
  let ahora = de(antes.id);
  if (!ahora) return l;
  let marca = marcaDelGuardado;
  // Nadie lo tocó desde el guardado: lo leído es lo que dejó el propio guardado.
  const intacto = ahora.marca === marca;
  const viejo = intacto && otroId && ahora.recomendado ? de(otroId) : undefined;
  if (viejo) {
    // Si alguien guardó este entre la lectura y este paso, el servidor choca con lo de este y no se toca a ninguno.
    const r = await a.cambiar({ ...datosDeAntes(viejo), recomendado: true, marca: viejo.marca, con: { id: antes.id, marca } });
    if (!r.ok) return r;
    lista = r.data.paquetes;
    ahora = de(antes.id) ?? ahora;
    marca = ahora.marca;
  }
  // Con un cambio de otra persona, «Se vende» va aunque ya se venda: su marca vieja trae el choque del servidor.
  if (quitado && (!intacto || !ahora.aLaVenta)) {
    const r = await a.vender({ id: antes.id, aLaVenta: true, marca });
    if (!r.ok || !cambio) return r;
    lista = r.data.paquetes;
    ahora = de(antes.id) ?? ahora;
    marca = ahora.marca;
  }
  if (!cambio) return l;
  const otroLaTiene = lista.some((p) => p.recomendado && p.id !== antes.id);
  return a.cambiar({ ...datosDeAntes(antes), recomendado: antes.recomendado && !otroLaTiene, marca });
}
/** Si lo escrito es distinto de lo guardado (como lo compara el servidor); sin cambios, «Guardar» solo cierra. */
export function hayCambios(f: FormaPaquete, p: PaqueteAjuste): boolean {
  const d = datosDe(f, p);
  return limpio(d.nombre) !== p.nombre || d.subtitulo.trim() !== p.subtitulo || d.precioCents !== p.precioCents || d.clases !== p.clases || d.vigenciaDias !== p.vigenciaDias || d.recomendado !== p.recomendado;
}
export const puedeGuardar = (f: FormaPaquete) => f.nombre.trim() !== '' && f.precio.trim() !== '';
export const ESCRIBE_PRIMERO = 'Escribe su nombre y su precio';
/** Uno que pasa de 30 letras no se repite en el botón: solo «Guardar» (`nombre`, p15n-a-zvc-ficha.js). */
export const textoGuardar = (f: FormaPaquete) => (letrasDe(f.nombre) > NOMBRE_MAX ? 'Guardar' : `Guardar ${minuscula(limpio(f.nombre))}`);

/*
 * Los topes de la vitrina de Caja (3c, F6; dibujo `xf-tope`, `xf-nombre`, `xf-nombre-viejo` y `xf-nombre-error`,
 * p15n-a-zvc-ficha.js, versión 1797927650-94fc). Los revisa el servidor (`@/lib/equipo/paquetes`); aquí van los números y los
 * textos, los mismos para los dos lados.
 */
/** Cuentan todos los que se venden, también la clase muestra y la suelta. */
export const A_LA_VENTA_MAX = 10;
export const NOMBRE_MAX = 30;
/** Hasta dónde llega el campo de un nombre largo de antes: lo que ya podía haber guardado. */
const NOMBRE_MAX_DE_ANTES = 40;
const CONTADOR_DESDE = 21;
export const HAY_TOPE = `Hay ${A_LA_VENTA_MAX} a la venta, que es el tope. Para vender otro, deja de vender uno.`;
export const TOPE_A_LA_VENTA = `Ya hay ${A_LA_VENTA_MAX} a la venta: deja de vender uno primero.`;
export const NOMBRE_LARGO = `El nombre va hasta ${NOMBRE_MAX} letras.`;
export const SALE_CORTADO = `Pasa de ${NOMBRE_MAX} letras: en Caja sale cortado.`;
export const ACORTA_NOMBRE = 'Acorta el nombre';
/** Las letras de un nombre tal como se guarda; un emoji es una. */
export const letrasDe = (nombre: string) => [...limpio(nombre)].length;
/** «21 de 30», desde la letra 21; antes, nada. */
export function contadorNombre(nombre: string): string | null {
  const n = letrasDe(nombre);
  return n >= CONTADOR_DESDE ? `${n} de ${NOMBRE_MAX}` : null;
}
/** El guardado ya pasaba de 30 cuando se abrió la hoja. */
export const eraLargo = (p: Pick<PaqueteAjuste, 'nombre'> | null) => p !== null && letrasDe(p.nombre) > NOMBRE_MAX;
/** No cabe: pasa de 30 y no es el que ya estaba guardado (ese se queda mientras no cambie). */
export const nombreLargo = (f: Pick<FormaPaquete, 'nombre'>, p: Pick<PaqueteAjuste, 'nombre'> | null) =>
  letrasDe(f.nombre) > NOMBRE_MAX && (p === null || limpio(f.nombre) !== limpio(p.nombre));
/** El `maxLength` del campo. El navegador cuenta un emoji como dos: se le repone lo que sobra. */
export const maximoNombre = (escrito: string, p: Pick<PaqueteAjuste, 'nombre'> | null) =>
  (eraLargo(p) ? NOMBRE_MAX_DE_ANTES : NOMBRE_MAX) + escrito.length - [...escrito].length;

/**
 * Bajo el título (p3-linea.js:197): lo nuevo se vende al guardarlo; lo que ya tienen no cambia. Uno que ya no se vende,
 * «lo usan hasta que venza» (`c1bHoja`, c1-b.js:61). Sin alumnas, nada que decir.
 */
export function bajoTituloDe(p: PaqueteAjuste | null): string | undefined {
  if (!p) return 'Se empieza a vender al guardarlo.';
  if (p.alumnas === 0) return p.muestra ? 'Es la clase muestra.' : undefined;
  const tienen = !p.aLaVenta
    ? p.alumnas === 1
      ? '1 alumna lo usa hasta que venza.'
      : `${p.alumnas} alumnas lo usan hasta que venza.`
    : p.alumnas === 1
      ? '1 alumna lo tiene hoy; lo suyo no cambia.'
      : `${p.alumnas} alumnas lo tienen hoy; lo suyo no cambia.`;
  return p.muestra ? `Es la clase muestra · ${tienen}` : tienen;
}

/** El campo de cada error del servidor (`field`: la ruta del esquema). */
const CAMPOS: Readonly<Record<string, keyof FormaPaquete>> = { nombre: 'nombre', subtitulo: 'subtitulo', precioCents: 'precio', clases: 'clases', vigenciaDias: 'vigencia' };
export const campoDelError = (field: string | undefined): keyof FormaPaquete | null => (field ? (CAMPOS[field] ?? null) : null);

export const preguntaQuitar = (nombre: string) => `¿Dejar de vender ${minuscula(nombre)}?`;
/**
 * El renglón de la pregunta (bloque 13, parte 5): con varias, «Ellas…»; con una, «Ella…»; con ninguna, «Nadie lo tiene hoy.»
 * (y la pregunta va sin los dos números).
 */
export const siguenUsandolo = (alumnas: number) => (alumnas === 0 ? 'Nadie lo tiene hoy.' : alumnas === 1 ? 'Ella lo sigue usando hasta que venza.' : 'Ellas lo siguen usando hasta que venza.');
/** El renglón de «Es el recomendado» (solo en ventana y sin error; bloque 13, parte 4). */
export const detalleRecomendado = (muestra: boolean) => (muestra ? 'La clase muestra no puede serlo' : 'Solo uno a la vez');
/** El error de un campo de la fila de tres (precio, clases y días) va bajo la fila, a todo lo ancho (bloque 13, parte 6). */
export const enLaFila = (campo: keyof FormaPaquete) => campo === 'precio' || campo === 'clases' || campo === 'vigencia';
/** «Listo» de crear (duda nueva 8), cambiar, dejar de vender y volver a vender (p3-linea.js:203-204). */
export const listoCreado = (nombre: string) => `Listo. ${nombre} ya se vende en la app y en la web.`;
export const listoCambiado = (nombre: string) => `Listo. ${nombre} ya cambió en la app y en la web.`;
export const listoFuera = (nombre: string) => `Listo. ${nombre} ya no se vende.`;
export const listoOtraVez = (nombre: string) => `Listo. ${nombre} se vende otra vez.`;

/**
 * Alguien compró el paquete entre que se abrió la pregunta y «Sí, eliminarlo» (crítica 1, F5; aprobado con la spec el
 * 2026-12-15). Lo dice el servidor (`eliminarPaquete`) y la hoja lo reconoce para dejar de ofrecer «Eliminar».
 */
export const VENDIDO_MIENTRAS = 'Alguien acaba de comprarlo: ya no se puede eliminar.';

/** La lista de abajo (`c1cDes`, c1-c.js:162-164): siempre cerrada al abrir la página y no sale si está vacía. */
export const YA_NO_SE_VENDEN = 'Ya no se venden';
/** Cuántas lo tienen, corto (`c1bTienen`, c1-b.js:34): en la tarjeta de uno que ya no se vende. */
export const tienenTexto = (n: number) => (n === 0 ? 'Nadie lo tiene' : n === 1 ? '1 lo tiene' : `${n} lo tienen`);
/** «Eliminar» solo en uno que nunca se vendió y que no es la clase muestra (spec §8). */
export const puedeEliminar = (p: Pick<PaqueteAjuste, 'muestra' | 'seVendio'>) => !p.muestra && !p.seVendio;
/** La pregunta de eliminar (`c1bBorra`, c1-b.js:66-69): se pierde, así que pregunta con su «No…» y sin ✕ (D-69). */
export const preguntaEliminar = (nombre: string) => `¿Eliminar ${minuscula(nombre)}?`;
export const SE_BORRA = 'Se borra para siempre.';
export const listoEliminado = (nombre: string) => `Listo. ${nombre} ya no existe.`;
