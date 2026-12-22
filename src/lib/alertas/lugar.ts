import { readFile, stat } from 'node:fs/promises';
import { SourceMap, type SourceMapPayload } from 'node:module';
import type { Marco } from './falla';

/*
 * De la pila de un error, el primer renglón del propio código: «src/lib/pagos/cobrar.ts:228». En producción la pila apunta
 * al archivo compilado (.next/server/chunks/…): se lee su mapa, que la compilación deja junto. Sin mapa, el archivo
 * compilado con su renglón y columna.
 */

const NUESTRO = /^(src|\.next)\/(?:[\w\-./()[\]~]|(?<=\/)@)+\.(ts|tsx|js|mjs|cjs)$/;
const MAPA_MAX = 16 * 1024 * 1024;
const GUARDADOS = 300;
/** Por donde pasan todas las acciones del panel: no dicen cuál fue. */
const ENVOLTORIO = /^src\/lib\/(action-result|equipo\/sesion|tiempos)\.ts:/;
/** Los mapas abiertos durante una vuelta. */
const MAPAS = 4;

export type Buscador = {
  /** `sinEnvoltorios`: se salta los que solo corren lo de otro. */
  buscar: (marcos: readonly Marco[], sinEnvoltorios?: boolean) => Promise<string | null>;
  /** Suelta los mapas leídos (pesan); lo ya encontrado se recuerda. */
  soltar: () => void;
};

const deSrc = (archivo: string): string | null => {
  if (archivo.includes('/node_modules/') || archivo.includes('/.next/')) return null;
  const i = archivo.lastIndexOf('/src/');
  const corto = i < 0 ? null : archivo.slice(i + 1);
  return corto && NUESTRO.test(corto) && !corto.includes('..') && !corto.startsWith('src/lib/alertas/') ? corto : null;
};

/** `raiz`: la carpeta de la app. Solo se leen mapas de su `.next`. Recuerda lo ya buscado: un mapa se lee una vez por renglón. */
export function crearBuscador(raiz: string): Buscador {
  const compilado = `${raiz.replaceAll('\\', '/').replace(/\/$/, '')}/.next/`;
  const vistos = new Map<string, string | null | 'sin mapa'>();
  const mapas = new Map<string, SourceMap | null>();

  /** El mapa de un archivo compilado; null si no hay o no se entiende. */
  const abrir = async (archivo: string): Promise<SourceMap | null> => {
    const abierto = mapas.get(archivo);
    if (abierto !== undefined) return abierto;
    let mapa: SourceMap | null = null;
    try {
      const ruta = `${archivo}.map`;
      if ((await stat(/* turbopackIgnore: true */ ruta)).size <= MAPA_MAX) {
        mapa = new SourceMap(JSON.parse(await readFile(/* turbopackIgnore: true */ ruta, 'utf8')) as SourceMapPayload);
      }
    } catch {
      // Sin mapa.
    }
    if (mapas.size >= MAPAS) mapas.delete(mapas.keys().next().value!);
    mapas.set(archivo, mapa);
    return mapa;
  };

  /** El lugar en src; null si es de una librería. */
  const enElMapa = async (m: Marco): Promise<string | null | 'sin mapa'> => {
    const clave = `${m.archivo}:${m.renglon}:${m.columna}`;
    const visto = vistos.get(clave);
    if (visto !== undefined) return visto;
    const mapa = await abrir(m.archivo);
    let lugar: string | null | 'sin mapa' = mapa ? null : 'sin mapa';
    if (mapa) {
      const e = mapa.findEntry(m.renglon - 1, m.columna - 1);
      const fuente = 'originalSource' in e ? deSrc(`/${e.originalSource}`) : null;
      if (fuente && 'originalLine' in e) lugar = `${fuente}:${e.originalLine + 1}`;
    }
    if (vistos.size >= GUARDADOS) vistos.clear();
    vistos.set(clave, lugar);
    return lugar;
  };

  const buscar = async (marcos: readonly Marco[], sinEnvoltorios = false) => {
    const sirve = (lugar: string) => !sinEnvoltorios || !ENVOLTORIO.test(lugar);
    let sinMapa: string | null = null;
    for (const m of marcos) {
      const directo = deSrc(m.archivo);
      if (directo) {
        if (sirve(`${directo}:`)) return `${directo}:${m.renglon}`;
        continue;
      }
      if (!m.archivo.startsWith(compilado) || m.archivo.includes('..')) continue;
      const lugar = await enElMapa(m);
      if (lugar !== 'sin mapa') {
        if (lugar && sirve(lugar)) return lugar;
        continue;
      }
      const corto = m.archivo.slice(compilado.length - '.next/'.length);
      if (!sinMapa && !corto.includes('node_modules') && NUESTRO.test(corto)) sinMapa = `${corto}:${m.renglon}:${m.columna}`;
    }
    return sinMapa;
  };
  return { buscar, soltar: () => mapas.clear() };
}
