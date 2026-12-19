import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { escribirCsv } from '@/lib/acuity/csv';
import { ARCHIVOS, ENCABEZADOS, type Archivo, type DatosAcuity } from '@/lib/acuity/formato';

/** Una fila de un CSV del formato propio: columna → valor. */
export type FilaCsv = Record<string, string>;

/** Hora del export de omisión (R1: la misma en `paquetes.csv` y `reservas.csv`). */
export const EXPORTADO_EL = '2026-12-29T22:00:00-05:00';

/**
 * Los cinco archivos con valores válidos y datos inventados: una clienta `ana@ejemplo.mx`, un paquete `P-1` de
 * `8 clases` con 5 restantes que vence el 2027-01-31, una reserva `A-1` el 2027-01-04 a las 08:00 con `P-1`, el mapa
 * `8 clases → 8` y una sola decisión: el tipo de esa reserva es de grupo (R7: sin `tipo_grupo` el seco se niega).
 */
export const OMISION: Record<Archivo, FilaCsv[]> = {
  clientas: [{ correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567' }],
  paquetes: [
    {
      codigo: 'P-1', correo: 'ana@ejemplo.mx', nombre_de_quien: 'Ana Prueba', producto: '8 clases', restantes: '5',
      vence_el: '2027-01-31', comprado_el: '2026-12-01', tipos: 'Reformer grupal', exportado_el: EXPORTADO_EL,
    },
  ],
  reservas: [
    {
      id_acuity: 'A-1', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567',
      inicio: '2027-01-04 08:00', tipo: 'Reformer grupal', coach: 'Coach Uno', codigo: 'P-1', pagada: 'no',
      pagado_en_linea: '0', reservada_el: '2026-12-20T10:15:00-05:00', cancelada: 'no', exportado_el: EXPORTADO_EL,
    },
  ],
  mapa: [{ producto: '8 clases', tipo_luma: '8', nombre_en_luma: '' }],
  decisiones: [{ caso: 'tipo_grupo', clave: 'Reformer grupal', decision: '', dato: '' }],
};

/**
 * Los mismos datos de omisión que `OMISION`, ya como `DatosAcuity` (sin pasar por archivos): lo que `leerDatos` da
 * para la carpeta de omisión. Cada lista de `parcial` reemplaza entera a la de omisión.
 */
export function datosDePrueba(parcial: Partial<DatosAcuity> = {}): DatosAcuity {
  return {
    clientas: [{ correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567', fila: 2 }],
    paquetes: [
      {
        codigo: 'P-1', correo: 'ana@ejemplo.mx', nombreDeQuien: 'Ana Prueba', producto: '8 clases', restantes: 5,
        venceEl: '2027-01-31', compradoEl: '2026-12-01', tipos: ['Reformer grupal'], fila: 2,
      },
    ],
    reservas: [
      {
        idAcuity: 'A-1', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567',
        fecha: '2027-01-04', hora: '08:00', tipo: 'Reformer grupal', coach: 'Coach Uno', codigo: 'P-1', pagada: false,
        pagadoEnLineaCents: 0, reservadaEl: '2026-12-20T10:15:00-05:00', cancelada: false, fila: 2,
      },
    ],
    mapa: [{ producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' }],
    decisiones: [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }],
    exportadoEl: EXPORTADO_EL,
    ...parcial,
  };
}

/** Una carpeta nueva y vacía en el temporal del sistema (nunca dentro del repo). */
export function carpetaTemporal(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'acuity-'));
}

/**
 * Escribe los cinco archivos en `carpeta` (la crea si no existe). Lo que no venga en `parcial` va con `OMISION`.
 * Cada archivo puede venir como filas (se escriben con el encabezado del formato) o como texto crudo, para probar
 * encabezados y CSV mal formados. `null` no escribe ese archivo.
 */
export async function escribirDatos(
  carpeta: string,
  parcial: Partial<Record<Archivo, FilaCsv[] | string | null>> = {},
): Promise<string> {
  await mkdir(carpeta, { recursive: true });
  for (const archivo of Object.keys(ARCHIVOS) as Archivo[]) {
    const dato = archivo in parcial ? parcial[archivo] : OMISION[archivo];
    if (dato === null || dato === undefined) continue;
    const texto = typeof dato === 'string' ? dato : escribirCsv([...ENCABEZADOS[archivo]], dato);
    await writeFile(path.join(carpeta, ARCHIVOS[archivo]), texto, 'utf8');
  }
  return carpeta;
}
