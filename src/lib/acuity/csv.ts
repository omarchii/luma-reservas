import { ErrorAcuity } from './errores';

/** CSV de RFC 4180: coma, comillas dobles, "" dentro de comillas, saltos \n o \r\n. Quita el BOM. */
export type CsvLeido = { encabezado: string[]; filas: { fila: number; valores: Record<string, string> }[] };

/**
 * Lee un CSV con encabezado. `fila` cuenta registros del archivo (el primero es el 1), contando los vacíos, que se
 * quitan (solo comas o espacios); no cuenta líneas físicas: un campo con un salto dentro sigue siendo un solo
 * renglón. Lanza `ErrorAcuity` con todas las filas que traen otro número de columnas que el encabezado, o si unas
 * comillas no se cierran.
 */
export function leerCsv(texto: string): CsvLeido {
  const t = texto.replace(/^\uFEFF/, '');
  const renglones: string[][] = [];
  let campo = '';
  let renglon: string[] = [];
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') {
      renglon.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      renglon.push(campo);
      renglones.push(renglon);
      renglon = [];
      campo = '';
    } else campo += c;
  }
  if (comillas) throw new ErrorAcuity(['El archivo termina con unas comillas sin cerrar.']);
  if (campo !== '' || renglon.length > 0) {
    renglon.push(campo);
    renglones.push(renglon);
  }
  // Se numera antes de quitar los vacíos, para que «renglón N» sea el del archivo. Vacío: solo comas o espacios.
  const conNumero = renglones.map((r, i) => ({ fila: i + 1, r })).filter(({ r }) => r.some((c) => c.trim() !== ''));
  const [cabeza, ...resto] = conNumero;
  const encabezado = cabeza?.r ?? [];
  const errores: string[] = [];
  const filas: CsvLeido['filas'] = [];
  for (const { fila, r } of resto) {
    if (r.length !== encabezado.length) errores.push(`renglón ${fila}: trae ${r.length} columnas y el encabezado ${encabezado.length}`);
    else filas.push({ fila, valores: Object.fromEntries(encabezado.map((h, j) => [h.trim(), r[j]])) });
  }
  if (errores.length > 0) throw new ErrorAcuity(errores);
  return { encabezado: encabezado.map((h) => h.trim()), filas };
}

const celda = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** Escribe un CSV con encabezado; lo que falte en una fila va vacío. Termina con salto de línea. */
export function escribirCsv(encabezado: string[], filas: Record<string, string>[]): string {
  return [encabezado.map(celda).join(','), ...filas.map((f) => encabezado.map((h) => celda(f[h] ?? '')).join(','))].join('\n') + '\n';
}
