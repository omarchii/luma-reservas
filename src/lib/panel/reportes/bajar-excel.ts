import type { CuerpoDeBajar, NoBajo } from '@/lib/reportes/bajar';

/*
 * «Bajar a Excel» desde la pantalla (dibujo de Reportes, puntos 9 y 10), sin pintar nada: pide el archivo, entiende lo que
 * contesta el servidor y pone el texto de cada falla.
 */

const RUTA = '/api/panel/reportes/exportar';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type NoSeBajo = { tipo: 'tope' | 'permiso'; texto: string } | { tipo: 'fallo' };
export type RespuestaDeBajar = { tipo: 'listo'; nombre: string; contenido: Blob } | { tipo: 'sesion' } | NoSeBajo;

export const SE_BAJO = 'Listo, se bajó el archivo.';
export const NO_SE_BAJO = 'No se pudo bajar. Intenta de nuevo en un momento.';
export const NO_SE_BAJO_TODO = 'No se pudo bajar. Revisa tu internet y vuelve a intentar.';

/** El aviso de arriba, al bajar una parte. */
export const enElAviso = (r: NoSeBajo): string => (r.tipo === 'fallo' ? NO_SE_BAJO : r.texto);
/** En la hoja «Bajar todo» solo el tope lleva el texto del servidor: dice a qué hora se puede otra vez. */
export const enLaHoja = (r: NoSeBajo): string => (r.tipo === 'tope' ? r.texto : NO_SE_BAJO_TODO);

const nombreDe = (r: Response) => /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1];

function porQueNo(crudo: unknown): RespuestaDeBajar {
  const { error, message } = (crudo ?? {}) as Partial<NoBajo>;
  if (error === 'sesion') return { tipo: 'sesion' };
  return (error === 'tope' || error === 'permiso') && message ? { tipo: error, texto: message } : { tipo: 'fallo' };
}

/** Nunca lanza. Solo es el archivo si dice que es un Excel y trae su nombre: una página de entrada también contesta 200. */
export async function pedirExcel(cuerpo: CuerpoDeBajar, signal?: AbortSignal): Promise<RespuestaDeBajar> {
  try {
    const r = await fetch(RUTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal });
    // Sin la cookie, el proxy manda a Entrar antes de llegar a la ruta.
    if (r.redirected && new URL(r.url).pathname === '/entrar') return { tipo: 'sesion' };
    if (!r.ok) return porQueNo(await r.json());
    const nombre = nombreDe(r);
    return nombre && r.headers.get('content-type') === XLSX ? { tipo: 'listo', nombre, contenido: await r.blob() } : { tipo: 'fallo' };
  } catch {
    return { tipo: 'fallo' };
  }
}
